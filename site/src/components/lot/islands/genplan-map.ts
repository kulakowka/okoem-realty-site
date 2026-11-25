// <genplan-map> (§7.3 Ж, data-load intent, ≤ 1,5 КБ br; 20 §20.12, 40 §40.7.4, D29): генплан T10 — подсветка корпуса
// ↔ строки списка. Пара — ссылки с одним href (корпус на схеме <GenplanSvg full> и строка списка: шахматка, `#k{n}`,
// лот ТХ); у «другой половины» — класс is-active (вид = hover, CSS plans и lot). Hash `#k2`, `#k2-e7` (D29) — им
// подсвечивается корпус открытого раскрытия; само раскрытие — :target, 0 JS.
customElements.define(
  'genplan-map',
  class GenplanMap extends HTMLElement {
    #ac?: AbortController;
    #on: Element[] = [];

    connectedCallback() {
      this.#ac = new AbortController();
      const o = { signal: this.#ac.signal };
      const at = (e: Event) => this.#light((e.target as Element).closest?.('a[href]'));
      this.addEventListener('pointerover', at, o);
      this.addEventListener('focusin', at, o);
      this.addEventListener('pointerleave', () => this.#light(null), o);
      this.addEventListener('focusout', (e) => !this.contains(e.relatedTarget as Node | null) && this.#light(null), o);
      addEventListener('hashchange', () => this.#hash(), o);
      // остров поднят первым фокусом или касанием — подсветить уже активное
      const a = document.activeElement;
      if (a && this.contains(a)) this.#light(a.closest('a[href]'));
      else this.#hash();
    }

    disconnectedCallback() {
      this.#ac?.abort();
    }

    /** Подсветка пары ссылки (кроме самой ссылки — у неё свой :hover/:focus) */
    #light(a: Element | null | undefined, self = false) {
      for (const x of this.#on) x.classList.remove('is-active');
      const href = a?.getAttribute('href');
      this.#on = href ? [...this.querySelectorAll(`a[href="${CSS.escape(href)}"]`)].filter((x) => self || x !== a) : [];
      for (const x of this.#on) x.classList.add('is-active');
    }

    /** `#k2-e7` → корпус `#k2` на схеме и в списке */
    #hash() {
      const k = /^#(k\d{1,2})(?:-e\d{1,2})?$/.exec(location.hash)?.[1];
      const a = k ? this.querySelector(`a[href="#${k}"]`) : null;
      this.#light(a, true);
    }
  },
);
