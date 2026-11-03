// <lot-filter> (§7.3 Ж, 60 §60.8.3): оболочка выборщика — тег = файл, движок вне islands/ (D121). data-load: `query` —
// L1 будит остров сразу при html.q (заход с ?фильтрами, T15q), иначе — первым вводом внутри (шторка, полоса, «Ещё»);
// ввод до загрузки не теряется: группу кнопки шторки движок берёт из `want`, кнопки выдачи («Показать ещё»,
// «Вид дальше 5 км», «Повторить») ждут движок и нажимаются им повторно. mode="chess" — фильтр шахматки T09 (lot, D91 п. 7).
customElements.define(
  'lot-filter',
  class LotFilter extends HTMLElement {
    /** Группа кнопки, открывшей шторку до загрузки движка: L1 повторяет клик после define — ловим его здесь */
    want = '';
    connectedCallback() {
      const early: HTMLElement[] = [];
      let ready = false;
      document.addEventListener(
        'click',
        (e) => {
          const t = e.target as Element;
          const b = t.closest?.<HTMLButtonElement>('[commandfor="filters"][command="show-modal"]');
          if (b) this.want = b.value;
          // до движка у кнопок выдачи нет обработчика — придержать клик и повторить после start()
          const x = ready ? null : t.closest?.<HTMLButtonElement>('button:not([commandfor])');
          if (x && this.contains(x)) {
            e.stopImmediatePropagation();
            if (!early.includes(x)) early.push(x);
          }
        },
        true,
      );
      const mode = this.getAttribute('mode') === 'chess' ? import('../chess') : import('../engine');
      void mode.then((m) => {
        m.start(this);
        ready = true;
        for (const x of early.splice(0)) x.click();
      });
    }
  },
);
