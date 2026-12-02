// <mortgage-calc> (§7.3 Ж, intent, ≤ 3,4 КБ br; 70 §70.4.5, 40 §40.7.6): расчёт на вводе — мгновенно, без анимаций;
// тексты — calc-view.ts (тот же модуль, что SSR) по data-slot. Состояние — в hash (replaceState через 400 мс), там же —
// параметр визита calc_change; «Покажу квартиры до X» — calc_to_catalog (80 §80.14). Заход с hash (без него — программа
// квиза quiz.v1, 80 §80.12): тронутые до загрузки поля не трогаем; секция вне экрана — применяем сразу; на экране — только
// в окне ввода (CLS 0): остров загрузило касание (активация, :active, фокус) не дольше 400 мс назад — по Resource Timing
// своего модуля (L1 зовёт import() на том же pointerdown; FamilyCheck будит остров синтетическим focusin с первым ответом —
// окно тогда считается от старта загрузки модуля, а касание было на круг сети раньше: ревью r3 perf; ревью r2 perf P1-1:
// при RTT 600 остров приходит через 710 мс, сдвиг ±594 px давал CLS 0,2), иначе — на следующем касании. Любой ввод (и
// FamilyCheck: поля + input) отменяет отложенное состояние; поле, тронутое до загрузки (L1 не повторяет клик по радио —
// D126 б), — тот же ввод: при подключении расчёт по полям и hash. head и body раскрытия — из <template> по программе.
// Цена вне 1–500 млн: расчёт держит последнюю верную, полю — aria-invalid (строку .field__err показывает кит), в aria-live —
// текст этой строки (SSR, в JS его нет); результат той цены — .calc__res aria-hidden = aria-invalid поля (CSS приглушает
// его, сумму взноса и прячет «Покажу квартиры до X»; ревью сайта r1 functional № 10). Пустое поле — последняя верная
// цена (10 §10.18.2), «0» — ошибка, как < 1 млн.
import type { Prog } from '~/lib/mortgage';
import { calcView, type CalcIsland, type CalcView } from '../calc-view';
import { quizHash, readHash, writeHash, type CalcHash } from '../hash';
import { PRICE, num } from '../fmt';

/** Параметр визита (80 §80.14): событие `param`, как param() convert (lib/metrika) — без импорта */
const param = (name: string, value: object) => document.dispatchEvent(new CustomEvent('param', { detail: { name, value } }));
/** Окно ввода (hadRecentInput — 500 мс) ещё открыто: загрузка модуля началась ≤ 400 мс назад; записи нет — закрыто */
const fresh = () => {
  const e = performance.getEntriesByName(import.meta.url)[0];
  return !!e && performance.now() - e.startTime <= 400;
};
/** поле тронуто пользователем — не значение SSR (у флажка без value: value «on», defaultValue «») */
const moved = (el: HTMLInputElement) => el.checked !== el.defaultChecked || (el.type != 'checkbox' && el.value !== el.defaultValue);

class MortgageCalc extends HTMLElement {
  #ac?: AbortController;
  #cfg!: CalcIsland;
  #price = 0;
  #prog = '';
  #timer?: ReturnType<typeof setTimeout>;
  /** состояние hash или квиза, отложенное до первого касания */
  #h?: CalcHash;
  /** раскрытие по программе: [head, body] — текущее в DOM, другие — из <template data-slot> секции */
  #ad = new Map<string, Element[]>();
  /** data-slot → узел: ввод не ищет узлы заново */
  #s = new Map<string, HTMLElement>();
  /** последний расчёт: программа и бюджет для calc_to_catalog */
  #v?: CalcView;

  connectedCallback() {
    this.#ac = new AbortController();
    const o = { signal: this.#ac.signal };
    this.#cfg = JSON.parse(this.dataset.json!) as CalcIsland;
    for (const el of this.querySelectorAll<HTMLElement>('[data-slot]')) this.#s.set(el.dataset.slot!, el);
    // раскрытие в DOM — от программы SSR (cfg.prog), даже если радио переключили до загрузки
    const sec = this.closest('[data-ad]')!;
    this.#prog = this.#cfg.prog;
    this.#ad.set(this.#prog, [...sec.querySelectorAll(':scope > .ad-head, :scope > .ad-body')]);
    for (const t of sec.querySelectorAll<HTMLTemplateElement>(':scope > template')) this.#ad.set(t.dataset.slot!, [...t.content.children]);
    this.#price = this.#cfg.price;
    this.addEventListener(
      'input',
      () => {
        this.#h = undefined;
        this.#update();
      },
      o,
    );
    // цена — разрядами после ввода (расчёт уже сделал input): пустая — последняя верная (10 §10.18.2); вне 1–500 млн —
    // остаётся как введена, с ошибкой у поля и в aria-live (ввод окончен — меньше 1 млн тоже ошибка)
    this.addEventListener(
      'change',
      (e) => {
        const f = this.#el('price');
        if (f && e.target === f) {
          // пусто — последняя верная (10 §10.18.2); «0» — введённое значение, ошибка
          const raw = /\d/.test(f.value) ? this.#num(f.value) : this.#price;
          f.value = num(raw);
          // ошибка — полю и (пересчётом без записи hash) в aria-live после паузы; восстановленная цена её снимает
          if (raw !== this.#price || f.ariaInvalid == 'true') {
            f.ariaInvalid = `${raw !== this.#price}`;
            this.#update(false);
          }
        }
      },
      o,
    );
    const h = readHash(location.hash);
    this.#h = Object.keys(h).length ? h : readHash(quizHash()); // пустой — касание только пересчитает
    for (const ev of ['pointerdown', 'keydown', 'focusin', 'click']) this.addEventListener(ev, () => this.#hash(), { ...o, capture: true });
    this.#s
      .get('budget')
      ?.addEventListener('click', () => param('calc_to_catalog', { program: this.#v!.program, budget: this.#v!.budget }), o);
    const r = sec.getBoundingClientRect();
    // касание, которое разбудило остров, своих pointerdown/click уже не даст (ползунок на тач — и focusin): оно — активация
    // или :active, клавиатура — фокус; пришли позже окна ввода — ждём следующего касания
    const woke = navigator.userActivation?.isActive || this.matches(':focus-within,:active');
    // ввод до загрузки (D126 б): отложенное состояние отменено, расчёт и hash — по полям
    if ([...this.#all('input')].some(moved)) {
      this.#h = undefined;
      this.#update();
    } else if (r.bottom < 0 || r.top > innerHeight || (woke && fresh())) this.#hash();
    else this.#update(false);
  }

  disconnectedCallback() {
    this.#ac?.abort();
    clearTimeout(this.#timer);
  }

  #all(s: string) {
    return this.querySelectorAll<HTMLInputElement>(s);
  }
  #el(name: string) {
    return this.querySelector<HTMLInputElement>(`[name$="${name}"]`); // имя может быть с префиксом витрины
  }
  #val(name: string) {
    return (this.querySelector<HTMLInputElement>(`[name$="${name}"]:checked`) ?? this.#el(name))?.value;
  }
  #num(s?: string | null) {
    return +(s?.replace(/\D/g, '') ?? 0) || 0;
  }

  /** отложенный hash → поля (значения проверил readHash): тронутое пользователем (не по умолчанию SSR) — мимо */
  #hash() {
    const h = this.#h;
    if (!h) return;
    this.#h = undefined;
    for (const [k, v] of Object.entries(h)) {
      const g = [...this.#all(`[name$="${k}"]`)];
      if (g.some(moved)) continue;
      for (const el of g)
        if (el.type === 'range')
          el.value = `${v}`; // браузер сам приводит к [min; max]
        else el.checked = el.value === `${v}`;
    }
    this.#update(false);
  }

  #update(save = true) {
    const f = this.#el('price');
    const raw = this.#num(f?.value);
    const ok = raw >= PRICE[0] && raw <= PRICE[1];
    // пустое и вне 1–500 млн — последнее верное значение (10 §10.18.2). Ошибка у поля: верная цена снимает её сразу,
    // больше 500 млн — ставит сразу (дописыванием не исправить), меньше 1 млн — на change (ввод ещё идёт)
    if (ok) this.#price = raw;
    if (f && (ok || raw > PRICE[1])) f.ariaInvalid = `${!ok}`;
    const x = {
      price: this.#price,
      downPct: +this.#val('down')!,
      termYears: +this.#val('term')!,
      prog: this.#val('prog') as Prog,
      children: +(this.#val('children') ?? 1),
      insurance: this.#el('ins')!.checked,
    };
    const v = (this.#v = calcView(this.#cfg, x));
    const slot = (k: string) => this.#s.get(k);
    if (f) slot('res')!.ariaHidden = f.ariaInvalid;

    // программа: раскрытие (head, body) — только при смене; «Детей в семье» прячет CSS по отмеченной программе
    if (x.prog !== this.#prog) {
      const to = this.#ad.get(x.prog);
      if (to) this.#ad.get(this.#prog)!.forEach((el, i) => el.replaceWith(to[i]!));
      this.#prog = x.prog;
    }
    // заливка трека — <progress> под ползунком (inline style запрещён)
    for (const el of this.#all('[type="range"]')) (el.previousElementSibling as HTMLProgressElement).value = +el.value - +el.min;
    // тексты по слотам; пустой .calc__opt — скрыт; блоки договоров и итог — по числу договоров
    for (const [k, el] of this.#s) {
      const t = v.s[k];
      if (t === undefined) continue;
      el.textContent = t;
      if (el.classList.contains('calc__opt')) el.hidden = !t;
    }
    slot('k0')!.hidden = v.parts < 1;
    slot('k1')!.hidden = slot('k2')!.hidden = v.parts < 2;
    // «Покажу квартиры до X →»: ссылка [data-slot="budget"] (подпись — слот budget-t, рядом стрелка-иконка)
    const b = slot('budget');
    if (b) {
      b.hidden = !v.budget;
      b.dataset.carry = JSON.stringify({ price: `-${v.budget}` });
    }
    const z = slot('z');
    if (z) z.dataset.ctx = v.ctx;
    // озвучка, hash и calc_change — после паузы ввода (Safari ограничивает частоту replaceState); в параметре — только программа
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      slot('live')!.textContent = f?.ariaInvalid == 'true' ? slot('price-err')!.textContent! : v.live;
      if (!save) return;
      history.replaceState(null, '', writeHash({ prog: x.prog, children: x.children, down: x.downPct, term: x.termYears }));
      param('calc_change', { program: v.program });
    }, 400);
  }
}

customElements.define('mortgage-calc', MortgageCalc);
