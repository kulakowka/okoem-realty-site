// TODO(buy): заглушка острова <mortgage-calc> (§7.3 Ж, data-load intent) — калькулятор ипотеки ≤ 3,4 КБ br (T18, T08 `#raschet`, D85).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('mortgage-calc', class MortgageCalc extends HTMLElement {});
