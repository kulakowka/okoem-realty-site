// Шапка, подменю ЖК, мега-меню и ◀ (40 §40.6.4, D88; порт header.ts «Сажени»): скролл passive + rAF, layout не читаем.
//   < 64em без подменю: вниз > 4 px при y ≥ 200 → .is-hidden; вверх, y < 200, фокус в шапке, диалог, поповер — снять.
//   /zhk/** < 64em: y > --header-h → шапка .is-hidden и .subnav.is-on; обратно — y ≤ --header-h. ≥ 64em шапка не прячется.
//   IO на [data-hero-cta]: доля ≥ 0,99 → html.cta-in-view (бар спрятан); ушёл вверх → html.hero-passed (CTA шапки — Primary).
//   Мега-меню — чанк mega.ts по первому намерению в шапке ≥ 64em (наведение, фокус, клик по группе), см. там.
//   «При нехватке» в рантайме (D88 п. 1, WCAG 1.4.12): ряд ≥ 64em шире себя (межбуквенные, крупный шрифт) — ступени
//   .is-fit-1…4 на .site-header (накопительно): хвост CTA → «Написать» → «Акции» и «Стройка» в «О компании ▾» →
//   номер текстом — иконкой ☎ (как < 64em).
import { root, reduce } from './env';
import { bar, syncDock } from './mobilebar';

const megaMod = () => import('./mega');

const mq = (q: string) => matchMedia(q);
const $ = (s: string) => document.querySelector<HTMLElement>(s);
// addEventListener одним словом: доля core в L2 меряется по знакам исходника (D107, budget [frame])
const on = (t: EventTarget, type: string, f: (e: Event) => void, o?: AddEventListenerOptions) => t.addEventListener(type, f, o);

export function initHeader() {
  const header = $('.site-header');
  if (!header) return;
  const hc = header.classList;
  const rc = root.classList;
  const subnav = $('.subnav');
  const H = parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 56;
  const desk = mq('(width >= 64em)');
  let lastY = scrollY;
  let ticking = false;
  const busy = () => header.contains(document.activeElement) || !!$('dialog[open], :popover-open');
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY;
      if (desk.matches) {
        hc.remove('is-hidden');
        subnav?.classList.remove('is-on');
      } else if (subnav) {
        const past = y > H;
        hc.toggle('is-hidden', past);
        subnav.classList.toggle('is-on', past);
      } else if (!reduce.matches) {
        const down = y > lastY + 4;
        const upw = y < lastY - 4;
        if (y < 200 || upw || busy()) hc.remove('is-hidden');
        else if (down) hc.add('is-hidden');
      }
      if (Math.abs(y - lastY) > 4) lastY = y;
    });
  };
  on(window, 'scroll', onScroll, { passive: true });
  on(desk, 'change', onScroll);
  onScroll();
  on(header, 'focusin', () => hc.remove('is-hidden'));

  // ◀ целиком в окне или встроенная форма заявки (B14, #zayavka) в кадре — бар спрятан: его CTA дублирует их и закрывал
  // сводку ошибок формы (ревью r1 mobile P2-1). Формы диалогов (#lead) — не в <main>
  const cta = $('[data-hero-cta]');
  const seen = new Map<Element, boolean>();
  const io = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        seen.set(e.target, e.target === cta ? e.intersectionRatio >= 0.99 : e.isIntersecting);
        if (e.target === cta) rc.toggle('hero-passed', !!e.rootBounds && e.boundingClientRect.bottom <= e.rootBounds.top);
      }
      const was = rc.contains('cta-in-view');
      // бар выехал (◀ ушёл из окна; в т. ч. первый замер L2, когда страницу уже докрутили — SSR держал бар спрятанным):
      // касание в первые 200 мс (короче выезда --dur-3) — тому, что было под пальцем, а не кнопке бара («Звонок» вместо
      // кнопки футера — интеграция r2, dialogs.spec webkit-iphone)
      if (!rc.toggle('cta-in-view', [...seen.values()].includes(true)) && was && bar) {
        const st = bar.style;
        st.pointerEvents = 'none';
        setTimeout(() => (st.pointerEvents = ''), 200);
      }
      syncDock();
    },
    { rootMargin: `-${H}px 0px 0px 0px`, threshold: [0, 0.99] },
  );
  for (const el of [cta, ...document.querySelectorAll('main lead-form')]) if (el) io.observe(el);
  // мега-меню — чанком mega.ts по первому намерению ≥ 64em (наведение, фокус в шапке) или клику по кнопке группы:
  // на старте его нет (интеграция r2, D107 — L2 core ≤ 2,6; transfer [js-start] ≤ 6)
  let mega: Promise<(b: HTMLButtonElement) => void> | undefined;
  const load = () => (mega ??= megaMod().then((m) => m.initMega(header)));
  for (const t of ['pointerover', 'focusin']) on(header, t, () => desk.matches && load());
  on(header, 'click', (e) => {
    const b = (e.target as Element).closest?.<HTMLButtonElement>('button[aria-controls^="mega-"]');
    if (b) void load().then((f) => f(b));
  });
  initFit(hc, header, desk);
}

/** Ступени «при нехватке»: с нуля, пока ряд .hdr шире себя (≤ 4 замеров на изменение размера пункта или окна) */
function initFit(hc: DOMTokenList, header: HTMLElement, desk: MediaQueryList) {
  const row = header.querySelector<HTMLElement>('.hdr');
  if (!row) return;
  const steps = ['is-fit-1', 'is-fit-2', 'is-fit-3', 'is-fit-4'];
  const fit = () => {
    hc.remove(...steps);
    if (desk.matches) for (const c of steps) if (row.scrollWidth > row.clientWidth) hc.add(c);
  };
  // размер самого ряда не меняется от межбуквенных — смотрим и на пункты (конечное состояние то же — без цикла RO)
  const ro = new ResizeObserver(fit);
  for (const el of [row, ...row.children]) ro.observe(el);
}
