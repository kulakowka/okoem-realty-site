// TODO(lot): заглушка острова <genplan-map> (§7.3 Ж, data-load intent) — генплан T10 ≤ 1,5 КБ br (hash `#k2-e7`, D29).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('genplan-map', class GenplanMap extends HTMLElement {});
