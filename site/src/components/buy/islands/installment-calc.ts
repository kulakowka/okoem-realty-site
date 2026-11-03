// TODO(buy): заглушка острова <installment-calc> (§7.3 Ж, data-load intent) — калькулятор рассрочки ≤ 2,5 КБ br (`#rassrochka`).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('installment-calc', class InstallmentCalc extends HTMLElement {});
