// Фокус в горизонтальных лентах (2.4.11; порт track-focus «Сажени»): элемент в фокусе прокручивается в ленте целиком,
// страница по вертикали не дёргается. Лента — контейнер с overflow-x: auto (крошки, подменю, чипы); ленты зон —
// классом .u-track (D119: атрибута data-track в каноне §7.3 Е нет).
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

export function initTrackFocus() {
  document.addEventListener('focusin', (e) => {
    const el = e.target as Element | null;
    const track = el?.closest?.('.crumbs ol, .subnav__list, .chips, .u-track');
    if (!el || !track || el === track) return;
    let item: Element = el;
    while (item.parentElement && item.parentElement !== track) item = item.parentElement;
    item.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
  });
}
