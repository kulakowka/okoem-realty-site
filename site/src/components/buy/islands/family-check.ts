// <family-check> (§7.3 Ж, intent, ≤ 1,5 КБ br; 80 §80.11, 40 §40.7.6): шаги по одному, автопереход через 250 мс после
// выбора указателем (с клавиатуры — «Далее»), фокус — на вопрос; результат — клон <template data-slot="r-…">.
// [Рассчитать…] ставит поля и hash калькулятора и переводит фокус в #raschet — фокус грузит <mortgage-calc> (L1).
const ORDER = ['under7', 'children', 'pref', 'spouse'] as const;

class FamilyCheck extends HTMLElement {
  #ac?: AbortController;
  #i = 0;
  #t0 = 0;
  #timer = 0;

  connectedCallback() {
    this.#ac = new AbortController();
    this.#t0 = performance.now();
    this.addEventListener('click', (e) => this.#click(e), { signal: this.#ac.signal });
  }

  disconnectedCallback() {
    this.#ac?.abort();
    clearTimeout(this.#timer);
  }

  #slot<T extends HTMLElement>(s: string) {
    return this.querySelector<T>(`[data-slot="${s}"]`);
  }
  #answer(name: (typeof ORDER)[number]) {
    return this.querySelector<HTMLInputElement>(`[name="fam-${name}"]:checked`)?.value;
  }

  #click(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (t instanceof HTMLInputElement) {
      clearTimeout(this.#timer);
      // первый клик L1 повторяет программно (detail 0) — он тоже от указателя
      if (e.detail > 0 || performance.now() - this.#t0 < 1000) this.#timer = window.setTimeout(() => this.#go(1), 250);
      return;
    }
    const s = t.closest<HTMLElement>('[data-slot]')?.dataset.slot;
    if (s === 'next') this.#go(1);
    else if (s === 'back') this.#go(-1);
    else if (s === 'again') this.#reset();
    else if (s === 'calc') {
      // поля калькулятора — сразу в DOM (остров калькулятора прочтёт их при загрузке), hash — для ссылки
      e.preventDefault();
      const set: [string, string][] =
        this.#verdict() === 'fit'
          ? [
              ['prog', 'family'],
              ['children', this.#answer('children') ?? '1'],
            ]
          : [['prog', 'market']];
      location.hash = set.map((p) => p.join('=')).join('&');
      const calc = document.querySelector('#raschet mortgage-calc');
      for (const [n, v] of set) {
        const el = calc?.querySelector<HTMLInputElement>(`[name="${n}"][value="${v}"]`);
        if (el) el.checked = true;
      }
      calc?.dispatchEvent(new Event('input', { bubbles: true }));
      document
        .getElementById('raschet')
        ?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      calc?.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true }); // focusin грузит <mortgage-calc> (L1)
    }
  }

  /** Итог по ответам до текущего шага: null — спрашиваем дальше */
  #verdict() {
    const i = this.#i;
    if (this.#answer('under7') === 'no') return 'no-child';
    if (i >= 2 && this.#answer('pref') === 'yes') return 'pref';
    if (i < 3) return null;
    return this.#answer('spouse') === 'no' ? 'spouse' : 'fit';
  }

  #go(d: 1 | -1) {
    const steps = [...this.querySelectorAll<HTMLElement>('.fam__q')];
    if (d > 0 && !this.#answer(ORDER[this.#i]!)) {
      steps[this.#i]?.querySelector('input')?.focus();
      return;
    }
    const v = d > 0 ? this.#verdict() : null;
    if (v) return this.#result(v);
    this.#show(Math.min(Math.max(this.#i + d, 0), steps.length - 1));
  }

  #show(i: number, focus = true) {
    this.#i = i;
    this.querySelectorAll('.fam__q').forEach((el, k) => el.classList.toggle('is-on', k === i));
    this.querySelectorAll('.fam__bar li').forEach((el, k) => el.classList.toggle('is-on', k <= i));
    const step = this.#slot('step');
    if (step) step.textContent = `Шаг ${i + 1} из ${ORDER.length}`;
    const back = this.#slot('back');
    if (back) back.hidden = i === 0;
    if (focus) this.querySelector<HTMLElement>('.fam__q.is-on legend')?.focus({ preventScroll: true });
  }

  #result(v: string) {
    const tpl = this.#slot<HTMLTemplateElement>(`r-${v}`);
    const res = this.#slot('res');
    if (!tpl || !res) return;
    res.replaceChildren(tpl.content.cloneNode(true));
    res.hidden = false;
    this.classList.add('is-done');
    res.querySelector<HTMLElement>('[tabindex]')?.focus({ preventScroll: true });
    // параметр визита (80 §80.14), не цель: событие `param` = param() из lib/metrika (convert), без импорта — тот же формат
    const result = v === 'fit' ? 'fit' : 'not_fit';
    document.dispatchEvent(new CustomEvent('param', { detail: { name: 'family_check', value: { result } } }));
  }

  #reset() {
    this.querySelectorAll<HTMLInputElement>('input:checked').forEach((el) => (el.checked = false));
    this.#slot('res')!.hidden = true;
    this.classList.remove('is-done');
    this.#show(0);
  }
}

customElements.define('family-check', FamilyCheck);
