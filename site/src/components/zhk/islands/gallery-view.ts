// TODO(complex): заглушка острова <gallery-view> (§7.3 Ж, data-load intent) — лайтбокс T13 ≤ 1,5 КБ br.
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('gallery-view', class GalleryView extends HTMLElement {});
