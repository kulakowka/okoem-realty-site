// <family-check> (§7.3 Ж, intent, ≤ 1,5 КБ br; 80 §80.11, 40 §40.7.6): шаги по одному, автопереход через 250 мс только
// после выбора указателем (с клавиатуры — «Далее», WCAG 3.2.2), фокус — на вопрос; результат — клон
// <template data-slot="r-…">, итог — famVerdict() (family.ts). С первым вводом в проверку грузим <mortgage-calc>
// (намерение L1: focusin в острове; 1,1 + 3,4 КБ ≤ 6) — к итогу он уже здесь: [Рассчитать…] и итог «льготная уже есть»
// (10 §10.18.2: рыночная, «Программа» скрыта до «Пройти заново») меняют программу калькулятора в том же вводе — сдвиг
// смены раскрытия попадает в окно ввода (CLS 0). Остров ещё грузится — ждём его ≤ 1 с. Ответ, отмеченный до загрузки
// (L1 не повторяет клик по радио — D126 б), остров читает при подключении: итог или автопереход, как после выбора.
import { FAM_ORDER, famVerdict, type FamAnswers, type FamQ } from '../family';

const CALC = 'mortgage-calc';
const calc = () => document.querySelector(`#raschet ${CALC}`);
/** Остров калькулятора готов — сразу, иначе ждём его ≤ 1 с */
const ready = (f: () => void) =>
  customElements.get(CALC) ? f() : void Promise.race([customElements.whenDefined(CALC), new Promise((r) => setTimeout(r, 1000))]).then(f);
/** Поля калькулятора по [name, value] и input острову (он пересчитает и отменит отложенный hash) */
const setCalc = (set: [string, string][]) => {
  const c = calc();
  for (const [n, v] of set) {
    const el = c?.querySelector<HTMLInputElement>(`[name="${n}"][value="${v}"]`);
    if (el) el.checked = true;
  }
  c?.dispatchEvent(new Event('input', { bubbles: true }));
};

class FamilyCheck extends HTMLElement {
  #ac?: AbortController;
  #i = 0;
  /** последний ввод после загрузки: клавиатура (true) или указатель; до загрузки не знаем */
  #kb?: boolean;
  #timer = 0;

  connectedCallback() {
    this.#ac = new AbortController();
    const o = { signal: this.#ac.signal };
    this.addEventListener('click', (e) => this.#click(e), o);
    this.addEventListener('pointerdown', () => (this.#kb = false), o);
    this.addEventListener('keydown', () => (this.#kb = true), o);
    // намерение: калькулятор — следующий шаг; L1 грузит остров по focusin внутри [data-load]
    calc()?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const t = this.querySelector<HTMLInputElement>('.fam__q.is-on input:checked');
    if (t) this.#pick(!t.matches(':focus-visible'));
  }

  disconnectedCallback() {
    this.#ac?.abort();
    clearTimeout(this.#timer);
  }

  #slot<T extends HTMLElement>(s: string) {
    return this.querySelector<T>(`[data-slot="${s}"]`);
  }
  #answers(): FamAnswers {
    const a: FamAnswers = {};
    for (const q of FAM_ORDER) a[q] = this.querySelector<HTMLInputElement>(`[name="fam-${q}"]:checked`)?.value;
    return a;
  }

  #click(e: MouseEvent) {
    const t = e.target as HTMLElement;
    // клик без detail (стрелки, программный): указатель ли это — по кольцу фокуса (стрелки дают :focus-visible, касание
    // и мышь — нет)
    if (t instanceof HTMLInputElement) return this.#pick(e.detail > 0 || !(this.#kb ?? t.matches(':focus-visible')));
    const s = t.closest<HTMLElement>('[data-slot]')?.dataset.slot;
    if (s === 'next') this.#go(1);
    else if (s === 'back') this.#go(-1);
    else if (s === 'again') this.#reset();
    else if (s === 'calc') {
      e.preventDefault();
      const set: [string, string][] =
        famVerdict(this.#answers(), this.#i) === 'fit'
          ? [
              ['prog', 'family'],
              ['children', this.#answers().children ?? '1'],
            ]
          : [['prog', 'market']];
      ready(() => {
        setCalc(set);
        location.hash = set.map((p) => p.join('=')).join('&'); // hash — для ссылки
        document
          .getElementById('raschet')
          ?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        calc()?.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true });
      });
    }
  }

  /** выбор ответа: указателем — автопереход через 250 мс, с клавиатуры — «Далее» */
  #pick(ptr: boolean) {
    clearTimeout(this.#timer);
    if (ptr) this.#timer = window.setTimeout(() => this.#go(1), 250);
  }

  #go(d: 1 | -1) {
    clearTimeout(this.#timer); // «Далее» раньше автоперехода — шаг один
    const steps = [...this.querySelectorAll<HTMLElement>('.fam__q')];
    const a = this.#answers();
    if (d > 0 && !a[FAM_ORDER[this.#i] as FamQ]) {
      steps[this.#i]?.querySelector('input')?.focus();
      return;
    }
    const v = d > 0 ? famVerdict(a, this.#i) : null;
    if (v) return this.#result(v);
    this.#show(Math.min(Math.max(this.#i + d, 0), steps.length - 1));
  }

  #show(i: number) {
    this.#i = i;
    this.querySelectorAll('.fam__q').forEach((el, k) => el.classList.toggle('is-on', k === i));
    this.querySelectorAll('.fam__bar li').forEach((el, k) => el.classList.toggle('is-on', k <= i));
    this.#slot('step')!.textContent = `Шаг ${i + 1} из ${FAM_ORDER.length}`;
    this.#slot('back')!.hidden = i === 0;
    this.querySelector<HTMLElement>('.fam__q.is-on legend')?.focus({ preventScroll: true });
  }

  #result(v: string) {
    const tpl = this.#slot<HTMLTemplateElement>(`r-${v}`);
    const res = this.#slot('res');
    if (!tpl || !res) return;
    res.replaceChildren(tpl.content.cloneNode(true));
    res.hidden = false;
    this.classList.add('is-done');
    res.querySelector<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
    if (v === 'pref') this.#family(false);
    // параметр визита (80 §80.14), не цель: событие `param` = param() из lib/metrika (convert), без импорта — тот же формат
    const result = v === 'fit' ? 'fit' : 'not_fit';
    document.dispatchEvent(new CustomEvent('param', { detail: { name: 'family_check', value: { result } } }));
  }

  /** «Уже есть семейная» → программа скрыта (10 §10.18.2): расчёт по рыночной, без «Программы» и детей; on — вернуть */
  #family(on: boolean) {
    const f = calc()?.querySelector<HTMLElement>('.calc__prog');
    if (!f) return;
    f.hidden = !on;
    if (!on) ready(() => setCalc([['prog', 'market']]));
  }

  #reset() {
    this.querySelectorAll<HTMLInputElement>('input:checked').forEach((el) => (el.checked = false));
    this.#slot('res')!.hidden = true;
    this.classList.remove('is-done');
    this.#family(true);
    this.#show(0);
  }
}

customElements.define('family-check', FamilyCheck);
