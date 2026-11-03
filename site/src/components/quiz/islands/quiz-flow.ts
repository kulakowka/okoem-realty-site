// TODO(convert): заглушка острова <quiz-flow> (§7.3 Ж, data-load intent) — квиз `#quiz` ≤ 6 КБ br + JSON (80 §80.10).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('quiz-flow', class QuizFlow extends HTMLElement {});
