// TODO(catalog): заглушка острова <fav-list> (§7.3 Ж, data-load idle) — избранное T29 ≤ 3 КБ br (`fav.v1` ≤ 50, D91 п. 5).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('fav-list', class FavList extends HTMLElement {});
