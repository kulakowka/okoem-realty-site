// <fav-list> (§7.3 Ж, data-load idle, T29): оболочка избранного и сравнения (≤ 3 КБ br) — тег = файл, движки вне
// islands/ (D121): ../fav — список fav.v1, ../compare — таблица cmp.v1 (mode="cmp"). Без статических импортов и с
// import() отдельным выражением: иначе в остров и L1 попадает обёртка предзагрузки зависимостей (no-preload-helper).
customElements.define(
  'fav-list',
  class FavList extends HTMLElement {
    connectedCallback() {
      const m = this.getAttribute('mode') === 'cmp' ? import('../compare') : import('../fav');
      void m.then((x) => x.start(this));
    }
  },
);
