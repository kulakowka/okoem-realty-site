// <installment-calc> (§7.3 Ж, intent, ≤ 2,5 КБ br; 70 §70.5): график рассрочки на вводе, тексты — inst-view.ts (как SSR).
// Смена ЖК — новый предел срока и раскрытие очереди (head, body) из <template data-slot> секции. После паузы ввода —
// озвучка и параметр визита calc_change (80 §80.14, событие `param`, как param() convert).
import type { Step } from '~/lib/installment';
import { instView, type InstConfig } from '../inst-view';
import { monthsS, num } from '../fmt?inst';

const PRICE = [1e6, 5e8] as const;

class InstallmentCalc extends HTMLElement {
  #ac?: AbortController;
  #cfg!: InstConfig;
  #price = 0;
  #qi = 0;
  #timer = 0;
  #ad = new Map<number, Element[]>();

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
    this.addEventListener('input', () => this.#update(), o);
    // цена — разрядами после ввода (расчёт уже сделал input)
    this.addEventListener(
      'change',
      (e) => {
        const f = this.#el('price');
        if (f && e.target === f) f.value = num(this.#price);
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
    const down = this.#el('down')!;
    const months = this.#el('months')!;
    // смена ЖК: пределы взноса и срока, раскрытие очереди
    if (qi !== this.#qi) {
      const from = this.#ad.get(this.#qi);
      const to = this.#ad.get(qi);
      if (from && to) from.forEach((el, i) => to[i] && el.replaceWith(to[i]!));
      down.min = String(q.downMin);
      months.max = String(q.max);
      if (Number(months.value) > q.max) months.value = String(q.max);
      this.#qi = qi;
    }
    const raw = this.#num(this.#el('price')?.value);
    if (raw >= PRICE[0] && raw <= PRICE[1]) this.#price = raw;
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
    text('ready', `Ввод — ${q.ready}`);
    text('down-v', v.downV);
    text('months-v', monthsS(x.months));
    // заливка трека — <progress> под ползунком (inline style запрещён)
    for (const el of [down, months]) {
      const p = el.previousElementSibling as HTMLProgressElement;
      p.max = Math.max(+el.max - +el.min, 1);
      p.value = +el.value - +el.min;
    }
    for (const s of ['pay', 'per', 'down', 'rest', 'last', 'date', 'ex'] as const) text(s, v[s]);
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => {
      text('live', `${v.pay} ${v.per}, последний платёж ${v.last} — не позднее ${v.date}`);
      if (save) document.dispatchEvent(new CustomEvent('param', { detail: { name: 'calc_change', value: { program: 'installment' } } }));
    }, 400);
  }
}

customElements.define('installment-calc', InstallmentCalc);
