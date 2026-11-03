// Нижний бар (D53, D88 п. 3–4, 40 §40.6.4): виден по умолчанию, прячется CSS-ом при html.cta-in-view, модальном диалоге,
// #cell-preview и фокусе в текстовом поле. Здесь — только --dock-base: высота видимого нижнего слоя (бар или cookie)
// для scroll-padding-bottom и тоста; пишется без анимации.
const root = document.documentElement;
let bar: HTMLElement | null = null;

export function syncDock() {
  const hidden = !bar || root.classList.contains('cta-in-view') || getComputedStyle(bar).display === 'none';
  root.style.setProperty('--dock-base', hidden ? '0px' : `${bar!.offsetHeight}px`);
}

export function initMobilebar() {
  bar = document.querySelector<HTMLElement>('.mobile-bar');
  if (!bar) return;
  new ResizeObserver(() => requestAnimationFrame(syncDock)).observe(bar);
}
