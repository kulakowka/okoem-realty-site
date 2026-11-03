// <lot-filter> (§7.3 Ж, 60 §60.8.3): оболочка выборщика — тег = файл, движок вне islands/ (D121). data-load: `query` —
// L1 будит остров сразу при html.q (заход с ?фильтрами, T15q), иначе — первым вводом внутри (шторка, полоса, «Ещё»);
// ввод до загрузки не теряется: движок читает состояние из URL и DOM. mode="chess" — фильтр шахматки T09 (lot, D91 п. 7).
customElements.define(
  'lot-filter',
  class LotFilter extends HTMLElement {
    /** Группа кнопки, открывшей шторку до загрузки движка: L1 повторяет клик после define — ловим его здесь */
    want = '';
    connectedCallback() {
      document.addEventListener(
        'click',
        (e) => {
          const b = (e.target as Element).closest?.<HTMLButtonElement>('[commandfor="filters"][command="show-modal"]');
          if (b) this.want = b.value;
        },
        true,
      );
      const mode = this.getAttribute('mode') === 'chess' ? import('../chess') : import('../engine');
      void mode.then((m) => m.start(this));
    }
  },
);
