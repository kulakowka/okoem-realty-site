// TODO(catalog): заглушка острова <lot-filter> (§7.3 Ж, data-load idle; query) — выборщик: оболочка ≤ 3 КБ br + движок ≤ 5 (`import('../engine')` — вне islands/, D121); `mode="chess"` ≤ 4,5 (D91 п. 7).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('lot-filter', class LotFilter extends HTMLElement {});
