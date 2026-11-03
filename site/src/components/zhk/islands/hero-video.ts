// TODO(complex): заглушка острова <hero-video> (§7.3 Ж, data-load idle) — видео V1 ≤ 0,9 КБ br, только ≥ 64em и по клику (D39).
// Пустой define нужен L1: ранний клик по острову повторяется после customElements.whenDefined (60 §60.8.3).
customElements.define('hero-video', class HeroVideo extends HTMLElement {});
