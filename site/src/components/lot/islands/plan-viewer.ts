// TODO(lot): заглушка острова <plan-viewer> (§7.3 Ж, data-load intent) — вьюер плана T07, T08 ≤ 2 КБ br (`#plan-viewer`).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('plan-viewer', class PlanViewer extends HTMLElement {});
