// TODO(lot): заглушка острова <chess-grid> (§7.3 Ж, data-load intent) — шахматка T09: превью ячейки `#cell-preview` ≤ 3 КБ br (D91 п. 6).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('chess-grid', class ChessGrid extends HTMLElement {});
