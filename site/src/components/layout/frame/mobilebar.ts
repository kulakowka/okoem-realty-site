// Нижний бар (D53, D88 п. 3–4, 40 §40.6.4): виден по умолчанию, прячется CSS-ом при html.cta-in-view, модальном диалоге,
// #cell-preview и фокусе в текстовом поле. Здесь — только --dock-base: сколько снизу окна занимает нижний слой — бар или
// cookie (что выше; cookie видна и при спрятанном баре, SPEC §6.2 «не под … cookie») — для scroll-padding-bottom и тоста.
// Пишется без анимации; cookie ≥ 64em — карточка с отступом 24: берём расстояние от её верха до низа окна.
import { root } from './env';

/** Нижний бар (после initMobilebar; header.ts читает его в IO ◀) */
export let bar: HTMLElement | null = null;
let cookie: HTMLElement | null = null;

const shown = (el: HTMLElement | null): el is HTMLElement => !!el && getComputedStyle(el).display !== 'none';

export function syncDock() {
  const b = shown(bar) && !root.classList.contains('cta-in-view') ? bar.offsetHeight : 0;
  const c = shown(cookie) ? Math.max(0, Math.round(innerHeight - cookie.getBoundingClientRect().top)) : 0;
  root.style.setProperty('--dock-base', `${Math.max(b, c)}px`);
}

export function initMobilebar() {
  bar = document.querySelector<HTMLElement>('.mobile-bar');
  cookie = document.querySelector<HTMLElement>('.cookie');
  // Порядок Tab (2.4.3, ревью r1 perf-a11y п. 6): SSR держит бар до <main> ради первой отрисовки (спайк a), L2 переносит
  // его в конец <body> — в своей обёртке data-nosnippet; слой fixed, вид тот же. Фокус уже в баре — не трогаем
  if (bar && !bar.contains(document.activeElement)) {
    const w = document.createElement('div');
    w.dataset.nosnippet = '';
    w.append(bar);
    document.body.append(w);
  }
  // размер, согласие (cookie → display: none) и «Настройки cookie» (снова видна) меняют размер слоя
  const ro = new ResizeObserver(() => requestAnimationFrame(syncDock));
  for (const el of [bar, cookie]) if (el) ro.observe(el);
}
