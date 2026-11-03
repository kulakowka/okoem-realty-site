// TODO(convert): заглушка острова <lead-form> (§7.3 Ж, data-load intent) — формы `LeadForm` ≤ 6 КБ br (80 §80.2).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('lead-form', class LeadForm extends HTMLElement {});
