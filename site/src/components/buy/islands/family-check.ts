// TODO(buy): заглушка острова <family-check> (§7.3 Ж, data-load intent) — `FamilyCheck` ≤ 1,5 КБ br (4 вопроса, D52).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('family-check', class FamilyCheck extends HTMLElement {});
