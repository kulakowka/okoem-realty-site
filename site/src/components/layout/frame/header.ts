// Шапка, подменю ЖК, мега-меню и ◀ (40 §40.6.4, D88; порт header.ts «Сажени»): скролл passive + rAF, layout не читаем.
//   < 64em без подменю: вниз > 4 px при y ≥ 200 → .is-hidden; вверх, y < 200, фокус в шапке, диалог, поповер — снять.
//   /zhk/** < 64em: y > --header-h → шапка .is-hidden и .subnav.is-on; обратно — y ≤ --header-h. ≥ 64em шапка не прячется.
//   IO на [data-hero-cta]: доля ≥ 0,99 → html.cta-in-view (бар спрятан); ушёл вверх → html.hero-passed (CTA шапки — Primary).
//   Мега-меню: disclosure aria-expanded, панель — в <li> за кнопкой; hover-intent 150/300 мс при (hover: hover);
//   Esc, уход фокуса из шапки и фокус на другом пункте закрывают.
//   «При нехватке» в рантайме (D88 п. 1, WCAG 1.4.12): ряд ≥ 64em шире себя (межбуквенные, крупный шрифт) — ступени
//   .is-fit-1…4 на .site-header (накопительно): хвост CTA → «Написать» → «Акции» и «Стройка» в «О компании ▾» →
//   номер текстом — иконкой ☎ (как < 64em).
import { syncDock } from './mobilebar';

const root = document.documentElement;
const mq = (q: string) => matchMedia(q);

export function initHeader() {
  const header = document.querySelector<HTMLElement>('.site-header');
  if (!header) return;
  const subnav = document.querySelector<HTMLElement>('.subnav');
  const H = parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 56;
  const desk = mq('(width >= 64em)');
  const reduce = mq('(prefers-reduced-motion: reduce)');
  let lastY = NaN;
  let ticking = false;
  const busy = () => header.contains(document.activeElement) || !!document.querySelector('dialog[open], :popover-open');
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY;
      if (Number.isNaN(lastY)) lastY = y;
      if (desk.matches) {
        header.classList.remove('is-hidden');
        subnav?.classList.remove('is-on');
      } else if (subnav) {
        const past = y > H;
        header.classList.toggle('is-hidden', past);
        subnav.classList.toggle('is-on', past);
      } else if (!reduce.matches) {
        const down = y > lastY + 4;
        const upw = y < lastY - 4;
        if (y < 200 || upw || busy()) header.classList.remove('is-hidden');
        else if (down) header.classList.add('is-hidden');
      }
      if (Math.abs(y - lastY) > 4) lastY = y;
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
  desk.addEventListener('change', onScroll);
  onScroll();
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));

  const cta = document.querySelector('[data-hero-cta]');
  if (cta) {
    new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        root.classList.toggle('cta-in-view', e.intersectionRatio >= 0.99);
        root.classList.toggle('hero-passed', !!e.rootBounds && e.boundingClientRect.bottom <= e.rootBounds.top);
        syncDock();
      },
      { rootMargin: `-${H}px 0px 0px 0px`, threshold: [0, 0.99] },
    ).observe(cta);
  }
  initMega(header);
  initFit(header, desk);
}

/** Ступени «при нехватке»: с нуля, пока ряд .hdr шире себя (≤ 4 замеров на изменение размера пункта или окна) */
function initFit(header: HTMLElement, desk: MediaQueryList) {
  const row = header.querySelector<HTMLElement>('.hdr');
  if (!row) return;
  const steps = ['is-fit-1', 'is-fit-2', 'is-fit-3', 'is-fit-4'];
  const fit = () => {
    header.classList.remove(...steps);
    if (desk.matches) for (const c of steps) if (row.scrollWidth > row.clientWidth) header.classList.add(c);
  };
  // размер самого ряда не меняется от межбуквенных — смотрим и на пункты (конечное состояние то же — без цикла RO)
  const ro = new ResizeObserver(fit);
  for (const el of [row, ...row.children]) ro.observe(el);
}

function initMega(header: HTMLElement) {
  const triggers = [...header.querySelectorAll<HTMLButtonElement>('button[aria-controls^="mega-"]')];
  const hover = mq('(hover: hover) and (pointer: fine)').matches;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const panel = (b: HTMLButtonElement) => document.getElementById(b.getAttribute('aria-controls') ?? '');
  const set = (b: HTMLButtonElement, open: boolean) => {
    const p = panel(b);
    if (!p) return;
    b.setAttribute('aria-expanded', String(open));
    p.hidden = !open;
    if (open) p.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((i) => (i.loading = 'eager'));
  };
  const closeAll = (except?: HTMLButtonElement) => triggers.forEach((b) => b !== except && set(b, false));
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
  for (const b of triggers) {
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-expanded') !== 'true';
      closeAll(b);
      set(b, open);
    });
    if (!hover) continue;
    const zone = [b, panel(b)].filter((x): x is HTMLElement => !!x);
    for (const el of zone) {
      el.addEventListener('pointerenter', () => later(() => (closeAll(b), set(b, true)), 150));
      el.addEventListener('pointerleave', () => later(() => set(b, false), 300));
    }
    // кадры ZhkCard menu грузятся во время задержки 150 мс (40 §40.6.5)
    b.addEventListener(
      'pointerenter',
      () =>
        panel(b)
          ?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')
          .forEach((i) => (i.loading = 'eager')),
      { once: true },
    );
  }
  header.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = triggers.find((b) => b.getAttribute('aria-expanded') === 'true');
    if (open) {
      set(open, false);
      open.focus();
    }
  });
  // панель — в <li> за своей кнопкой: Tab с раскрытой кнопки идёт в панель; фокус на другом пункте шапки её закрывает
  header.addEventListener('focusin', (e) => {
    for (const b of triggers) if (b.ariaExpanded === 'true' && !b.parentElement?.contains(e.target as Node)) set(b, false);
  });
  header.addEventListener('focusout', (e) => {
    if (!header.contains(e.relatedTarget as Node | null)) closeAll();
  });
}
