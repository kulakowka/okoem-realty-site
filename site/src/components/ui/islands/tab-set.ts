// <tab-set> (§7.3 Ж, core, intent, ≤ 0,8 КБ br): вкладки APG — клик, ← → Home End, roving tabindex.
// Состояние читаем из DOM (aria-selected): ввод до загрузки не теряется, L1 повторит клик после define.
class TabSet extends HTMLElement {
  #ac?: AbortController;
  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.addEventListener(
      'click',
      (e) => {
        // вкладка вложенного <tab-set> — его, не наша: иначе снимаем выбор со всех своих вкладок
        const tab = (e.target as Element).closest<HTMLElement>('[role="tab"]');
        if (tab && tab.closest('tab-set') === this) this.select(tab);
      },
      { signal },
    );
    this.addEventListener('keydown', (e) => this.key(e), { signal });
    // клавиша, нажатая до define (L1 кладёт последнюю на остров): первая стрелка после Tab не теряется (ревью r1
    // perf-a11y п. 5); фокус уже не на вкладке — key() ничего не делает
    const k = (this as { k?: KeyboardEvent }).k;
    if (k) this.key(k);
  }
  key(e: KeyboardEvent) {
    const tabs = this.tabs();
    const i = tabs.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    if (next) this.select(next, true);
  }
  disconnectedCallback() {
    this.#ac?.abort();
  }
  tabs() {
    return [...this.querySelectorAll<HTMLElement>(':scope > [role="tablist"] > [role="tab"]')];
  }
  select(tab: HTMLElement, focus = false) {
    for (const t of this.tabs()) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls') ?? '')?.classList.toggle('is-on', on);
    }
    if (focus) tab.focus();
  }
}
customElements.define('tab-set', TabSet);
