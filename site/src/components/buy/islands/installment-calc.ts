// <installment-calc> (§7.3 Ж, intent, ≤ 2,5 КБ br; 70 §70.5): график рассрочки на вводе, тексты — inst-view.ts (как SSR).
// Смена ЖК — новый предел срока и раскрытие очереди (head, body) из <template data-slot> секции; нетронутые поля
// (взнос, срок, цена) берут значения очереди — минимум взноса, max срока и «от», тронутые только приводим к пределам
// (ревью r2 spec P2-9). После паузы ввода — озвучка и параметр визита calc_change (80 §80.14, событие `param`). Цена вне
// 1–500 млн — как у <mortgage-calc>: расчёт держит последнюю верную, полю — aria-invalid (строка .field__err кита), в
// aria-live — её текст. data-ctx «Обсудить рассрочку →» — по вводу.
import type { Step } from '~/lib/installment';
import { instView, type InstConfig } from '../inst-view';
import { NB, PRICE, monthsS, num } from '../fmt?inst';

class InstallmentCalc extends HTMLElement {
  #ac?: AbortController;
  #cfg!: InstConfig;
  #price = 0;
  #qi = 0;
  #timer = 0;
  #ad = new Map<number, Element[]>();
  /** имена полей, которые менял пользователь (ЖК — не в счёт) */
  #touched = new Set<string>();

  connectedCallback() {
    this.#ac = new AbortController();
    const o = { signal: this.#ac.signal };
    this.#cfg = JSON.parse(this.dataset.json ?? '{}') as InstConfig;
    // раскрытие в DOM — очереди из SSR (defaultSelected), даже если ЖК сменили до загрузки
    const sec = this.closest('[data-ad]');
    const opts = [...(this.querySelector<HTMLSelectElement>('[name="q"]')?.options ?? [])];
    this.#qi = Math.max(
      0,
      opts.findIndex((o) => o.defaultSelected),
    );
    this.#ad.set(this.#qi, sec ? [...sec.querySelectorAll(':scope > .ad-head, :scope > .ad-body')] : []);
    sec?.querySelectorAll<HTMLTemplateElement>(':scope > template[data-slot]').forEach((t) => {
      this.#ad.set(Number(t.dataset.slot), [...(t.content.cloneNode(true) as DocumentFragment).children]);
    });
    this.#price = this.#num(this.#el('price')?.value) || this.#num(this.querySelector('.calc__fix .num')?.textContent);
    this.addEventListener(
      'input',
      (e) => {
        this.#touched.add((e.target as HTMLInputElement).name);
        this.#update();
      },
      o,
    );
    // цена — разрядами после ввода (расчёт уже сделал input): пустая — последняя верная; вне 1–500 млн — как введена,
    // с ошибкой у поля и в aria-live (ввод окончен — меньше 1 млн тоже ошибка)
    this.addEventListener(
      'change',
      (e) => {
        const f = this.#el('price');
        if (f && e.target === f) {
          const raw = this.#num(f.value);
          f.value = num(raw || this.#price);
          // ошибка — полю и (пересчётом без параметра визита) в aria-live после паузы
          if (raw && raw !== this.#price) {
            f.ariaInvalid = 'true';
            this.#update(false);
          }
        }
      },
      o,
    );
    this.#update(false);
  }

  disconnectedCallback() {
    this.#ac?.abort();
    clearTimeout(this.#timer);
  }

  #num(s?: string | null) {
    return Number(s?.replace(/\D/g, '')) || 0;
  }
  #el(name: string) {
    return this.querySelector<HTMLInputElement>(`[name="${name}"]`);
  }

  #update(save = true) {
    const qi = Number(this.querySelector<HTMLSelectElement>('[name="q"]')?.value ?? 0);
    const q = this.#cfg.q[qi]!;
    // имя i-down, не down: на лоте (T07, T08) <Raschet> ставит ипотеку и рассрочку рядом, вне <form> — html-validate form-dup-name
    const down = this.#el('i-down')!;
    const months = this.#el('months')!;
    // смена ЖК: пределы взноса и срока, раскрытие очереди; нетронутое — по очереди, тронутое браузер приводит к пределам
    if (qi !== this.#qi) {
      const from = this.#ad.get(this.#qi);
      const to = this.#ad.get(qi);
      if (from && to) from.forEach((el, i) => to[i] && el.replaceWith(to[i]!));
      const fresh = (n: string) => !this.#touched.has(n);
      down.min = String(q.downMin);
      months.max = String(q.max);
      if (fresh('i-down')) down.value = String(q.downMin);
      if (fresh('months')) months.value = String(q.max);
      const price = this.#el('price');
      if (price && q.from && fresh('price')) price.value = num(q.from);
      this.#qi = qi;
    }
    const f = this.#el('price');
    const raw = this.#num(f?.value);
    const ok = raw >= PRICE[0] && raw <= PRICE[1];
    // ошибка у поля: верная цена снимает её сразу, больше 500 млн — ставит сразу, меньше 1 млн — на change
    if (ok) this.#price = raw;
    if (f && (ok || raw > PRICE[1])) f.ariaInvalid = `${!ok}`;
    const x = {
      price: this.#price,
      downPct: Number(down.value),
      months: Number(months.value),
      step: Number(this.querySelector<HTMLInputElement>('[name="step"]:checked')?.value ?? 1) as Step,
      qi,
    };
    const v = instView(this.#cfg, x);
    const text = (s: string, t: string) => {
      const el = this.querySelector(`[data-slot="${s}"]`);
      if (el) el.textContent = t;
    };
    text('ready', `Ввод${NB}— ${q.ready}`);
    text('down-v', v.downV);
    text('months-v', monthsS(x.months));
    // заливка трека — <progress> под ползунком (inline style запрещён)
    for (const el of [down, months]) {
      const p = el.previousElementSibling as HTMLProgressElement;
      p.max = Math.max(+el.max - +el.min, 1);
      p.value = +el.value - +el.min;
    }
    for (const s of ['pay', 'per', 'down', 'rest', 'last', 'date', 'ex'] as const) text(s, v[s]);
    const z = this.querySelector<HTMLElement>('[data-ctx]');
    if (z) z.dataset.ctx = v.ctx;
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => {
      text(
        'live',
        f?.ariaInvalid == 'true'
          ? this.querySelector('[data-slot="price-err"]')!.textContent!
          : `${v.pay} ${v.per}, последний платёж ${v.last}${NB}— не${NB}позднее ${v.date}`,
      );
      if (save) document.dispatchEvent(new CustomEvent('param', { detail: { name: 'calc_change', value: { program: 'installment' } } }));
    }, 400);
  }
}

customElements.define('installment-calc', InstallmentCalc);
