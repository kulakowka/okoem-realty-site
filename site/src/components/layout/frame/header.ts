// Шапка, подменю ЖК, мега-меню и ◀ (40 §40.6.4, D88; порт header.ts «Сажени»): скролл passive + rAF, layout не читаем.
//   < 64em без подменю: вниз > 4 px при y ≥ 200 → .is-hidden; вверх, y < 200, фокус в шапке, диалог, поповер — снять.
//   /zhk/** < 64em: y > --header-h → шапка .is-hidden и .subnav.is-on; обратно — y ≤ --header-h. ≥ 64em шапка не прячется.
//   IO на [data-hero-cta]: доля ≥ 0,99 → html.cta-in-view (бар спрятан); ушёл вверх → html.hero-passed (CTA шапки — Primary).
//   Мега-меню: disclosure aria-expanded, панель — в <li> за кнопкой; hover-intent 150/300 мс при (hover: hover);
//   Esc, уход фокуса из шапки, фокус на другом пункте, касание вне шапки и прокрутка дальше ½ окна закрывают.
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
  let lastY = scrollY;
  let ticking = false;
  const busy = () => header.contains(document.activeElement) || !!document.querySelector('dialog[open], :popover-open');
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY;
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

type Pair = [button: HTMLButtonElement, panel: HTMLElement | null];

function initMega(header: HTMLElement) {
  const hover = mq('(hover: hover) and (pointer: fine)').matches;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Открытая панель и прокрутка в момент открытия */
  let cur: Pair | undefined;
  let y0 = 0;
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
  // кадры ZhkCard menu грузятся уже во время задержки 150 мс (40 §40.6.5)
  const eager = (p: HTMLElement | null) =>
    p?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((i) => (i.loading = 'eager'));
  const pairs: Pair[] = [...header.querySelectorAll<HTMLButtonElement>('button[aria-controls^="mega-"]')].map((b) => [b, null]);
  // D130: панели — <template id="tpl-mega-{группа}"> в <li> за кнопкой (−154 узла и −1,1 КБ DOM каждой страницы); клон
  // всех — по первому наведению или фокусу в шапке и по клику на кнопку группы. Без JS кнопок нет — ссылки на обзорные
  const build = () => {
    for (const x of pairs) {
      if (x[1]) continue;
      const id = x[0].getAttribute('aria-controls') ?? '';
      const t = document.getElementById(`tpl-${id}`);
      if (t instanceof HTMLTemplateElement) t.replaceWith(t.content.cloneNode(true));
      const p = (x[1] = document.getElementById(id));
      if (p && hover) {
        p.addEventListener('pointerenter', () => later(() => (closeAll(x), set(x, true)), 150));
        p.addEventListener('pointerleave', () => later(() => set(x, false), 300));
      }
    }
  };
  const set = (x: Pair, open: boolean) => {
    const p = x[1];
    if (!p) return;
    x[0].ariaExpanded = String(open);
    p.hidden = !open;
    if (open) {
      eager(p);
      cur = x;
      y0 = scrollY;
    } else if (cur === x) cur = undefined;
  };
  const closeAll = (except?: Pair) => pairs.forEach((x) => x !== except && set(x, false));
  for (const ev of ['pointerenter', 'focusin']) header.addEventListener(ev, build, { once: true });
  if (header.contains(document.activeElement)) build();
  for (const x of pairs) {
    x[0].addEventListener('click', () => {
      build();
      const open = cur !== x;
      closeAll(x);
      set(x, open);
    });
    if (hover) {
      x[0].addEventListener('pointerenter', () => {
        build();
        eager(x[1]);
        later(() => (closeAll(x), set(x, true)), 150);
      });
      x[0].addEventListener('pointerleave', () => later(() => set(x, false), 300));
    }
  }
  header.addEventListener('keydown', (e) => {
    const x = cur;
    if (e.key === 'Escape' && x) {
      set(x, false);
      x[0].focus();
    }
  });
  // панель — в <li> за своей кнопкой: Tab с раскрытой кнопки идёт в панель; фокус на другом пункте шапки её закрывает
  header.addEventListener('focusin', (e) => {
    if (cur && !cur[0].parentElement?.contains(e.target as Node)) set(cur, false);
  });
  header.addEventListener('focusout', (e) => {
    if (!header.contains(e.relatedTarget as Node | null)) closeAll();
  });
  // касание вне шапки и прокрутка дальше ½ окна закрывают панель: на iPad (WebKit) тап не фокусирует <button> —
  // focusout не приходит, hover-intent нет, а панель ехала за sticky-шапкой (ревью core r3 п. 9)
  const opt = { capture: true, passive: true };
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (cur && !header.contains(e.target as Node)) closeAll();
    },
    opt,
  );
  addEventListener(
    'scroll',
    () => {
      if (cur && Math.abs(scrollY - y0) > innerHeight / 2) closeAll();
    },
    opt,
  );
}
