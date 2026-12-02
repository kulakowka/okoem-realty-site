// Фокус в горизонтальных лентах (2.4.11; порт track-focus «Сажени»): элемент в фокусе прокручивается в ленте целиком,
// страница по вертикали не дёргается. Лента — контейнер с overflow-x: auto (крошки, подменю, чипы); ленты зон —
// классом .u-track (D119: атрибута data-track в каноне §7.3 Е нет).
import { reduce } from './env';

export function initTrackFocus() {
  // крошки без scroll-timeline (WebKit до 26): край ленты тает классом .is-cut, пока она прокручена от начала (маска
  // layout.css — только scroll-driven; ревью r1 mobile P2-7: у края обрубок глифа)
  if (!CSS.supports('animation-timeline: scroll()'))
    for (const o of document.querySelectorAll('.crumbs ol')) {
      const cut = () => o.parentElement?.classList.toggle('is-cut', o.scrollLeft > 0);
      cut();
      o.addEventListener('scroll', cut, { passive: true });
    }
  document.addEventListener('focusin', (e) => {
    const el = e.target as Element | null;
    const track = el?.closest?.('.crumbs ol, .subnav__list, .chips, .u-track');
    if (!el || !track || el === track) return;
    let item: Element = el;
    while (item.parentElement && item.parentElement !== track) item = item.parentElement;
    item.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
  });
}

/**
 * Возврат фокуса после закрытия диалога (§6.2, 2.4.3): браузер возвращает его на invoker сам, но если в момент close()
 * кнопка была скрыта (бар уходит при модальном диалоге), фокус падает в <body> — тогда ставим его на invoker сами.
 */
export function initFocusReturn() {
  const by = new Map<string, HTMLElement>();
  document.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element).closest?.<HTMLElement>('[commandfor]');
      const id = b?.getAttribute('commandfor');
      if (b && id && /^(show-modal|(toggle|show)-popover)$/.test(b.getAttribute('command') ?? '')) by.set(id, b);
    },
    true,
  );
  document.addEventListener(
    'close',
    (e) => {
      const b = by.get((e.target as Element).id);
      const lost = !document.activeElement || document.activeElement === document.body;
      if (b?.isConnected && lost) b.focus({ preventScroll: true });
    },
    true,
  );
}
