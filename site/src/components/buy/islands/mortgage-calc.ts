// <mortgage-calc> (§7.3 Ж, intent, ≤ 3,4 КБ br; 70 §70.4.5, 40 §40.7.6): расчёт на вводе — мгновенно, без анимаций;
// тексты — calc-view.ts (тот же модуль, что SSR) по data-slot. Состояние — в hash (replaceState через 400 мс), заход
// с hash применяется; FamilyCheck ставит поля сам и шлёт input. head и body раскрытия меняются только сменой программы — из <template>.
import { calcMortgage, type Prog } from '~/lib/mortgage';
import { calcView, type CalcConfig } from '../calc-view';
import { readHash, writeHash } from '../hash';
import { num } from '../fmt';

class MortgageCalc extends HTMLElement {
  #ac?: AbortController;
  #cfg!: CalcConfig;
  #price = 0;
  #prog = '';
  #timer = 0;
  /** раскрытие по программе: [head, body] — текущее в DOM, другие — из <template data-slot> секции */
  #ad = new Map<string, Element[]>();

  connectedCallback() {
    this.#ac = new AbortController();
    const o = { signal: this.#ac.signal };
    this.#cfg = JSON.parse(this.dataset.json!) as CalcConfig;
    // раскрытие в DOM — от программы SSR (defaultChecked), даже если радио переключили до загрузки
    const sec = this.closest('[data-ad]')!;
    this.#prog = [...this.#all('[name$="prog"]')].find((el) => el.defaultChecked)?.value ?? this.#el('prog')!.value;
    this.#ad.set(this.#prog, [...sec.querySelectorAll(':scope > .ad-head, :scope > .ad-body')]);
    for (const t of sec.querySelectorAll<HTMLTemplateElement>(':scope > template')) this.#ad.set(t.dataset.slot!, [...t.content.children]);
    this.#price = this.#num(this.#el('price')?.value) || this.#num(this.querySelector('.calc__fix .num')?.textContent);
    this.addEventListener('input', () => this.#update(), o);
    this.addEventListener(
      'change',
      (e) => {
        const f = this.#el('price');
        if (f && e.target === f) f.value = num(this.#price);
        this.#update();
      },
      o,
    );
    this.#hash();
    this.#update(false);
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
    return Number(s?.replace(/\D/g, '')) || 0;
  }

  /** hash → поля (неверное — мимо) */
  #hash() {
    const h = readHash(location.hash);
    for (const [k, v] of Object.entries(h)) {
      const radio = this.querySelector<HTMLInputElement>(`[type="radio"][name$="${k}"][value="${v}"]`);
      const el = this.#el(k);
      if (radio) radio.checked = true;
      else if (el?.type === 'range') el.value = String(v); // браузер сам приводит к [min; max]
    }
    if (Object.keys(h).length) this.#update(false);
  }

  #update(save = true) {
    const raw = this.#num(this.#el('price')?.value);
    // пустое и вне 1–500 млн — последнее верное значение (10 §10.18.2)
    if (raw >= 1e6 && raw <= 5e8) this.#price = raw;
    const x = {
      price: this.#price,
      downPct: +this.#val('down')!,
      termYears: +this.#val('term')!,
      prog: this.#val('prog') as Prog,
      children: +(this.#val('children') ?? 1),
      insurance: this.#el('ins')!.checked,
    };
    const v = calcView(this.#cfg, x, calcMortgage(this.#cfg.t, x));
    const slot = (k: string) => this.querySelector<HTMLElement>(`[data-slot="${k}"]`);

    // программа: дети и раскрытие (head, body) — только при смене
    const kids = this.querySelector<HTMLElement>('.calc__kids');
    if (kids) kids.hidden = x.prog !== 'family';
    if (x.prog !== this.#prog) {
      const to = this.#ad.get(x.prog);
      if (to) this.#ad.get(this.#prog)!.forEach((el, i) => el.replaceWith(to[i]!));
      this.#prog = x.prog;
    }
    // заливка трека — <progress> под ползунком (inline style запрещён)
    for (const el of this.#all('[type="range"]')) (el.previousElementSibling as HTMLProgressElement).value = +el.value - +el.min;
    // тексты по слотам; пустой .calc__opt — скрыт; блоки договоров, итог и сводка — по числу договоров
    for (const el of this.querySelectorAll<HTMLElement>('[data-slot]')) {
      const t = v.s[el.dataset.slot!];
      if (t === undefined) continue;
      el.textContent = t;
      if (el.classList.contains('calc__opt')) el.hidden = !t;
    }
    slot('k0')!.hidden = v.parts < 1;
    slot('k1')!.hidden = slot('k2')!.hidden = v.parts < 2;
    slot('dl')!.hidden = !v.parts;
    const b = slot('budget');
    if (b) b.dataset.carry = JSON.stringify({ price: `-${v.budget}` });
    const z = this.querySelector<HTMLElement>('[data-ctx]');
    if (z)
      z.dataset.ctx = JSON.stringify({
        purchase: x.prog === 'family' ? 'family' : 'mortgage',
        calc: { program: v.parts > 1 ? 'combo' : x.prog, downPct: x.downPct, kids: x.prog === 'family' ? x.children : undefined },
      });
    // озвучка и hash — после паузы ввода (Safari ограничивает частоту replaceState)
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => {
      slot('live')!.textContent = v.live;
      if (save) history.replaceState(null, '', writeHash({ prog: x.prog, children: x.children, down: x.downPct, term: x.termYears }));
    }, 400);
  }
}

customElements.define('mortgage-calc', MortgageCalc);
