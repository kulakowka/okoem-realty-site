// L1 boot (D46, 60 §60.8.1): единственная точка входа Astro, только dynamic import(); postbuild встраивает её инлайн
// в конец <body> (≤ 1,2 КБ br). Острова — по data-load (idle, visible, intent, query), frame L2 — на load + idle или
// первый ввод; ранний клик по #lead / #quiz ждёт frame или остров ≤ 1 с, потом — нативно; #menu и строки #napisat —
// из <template>. Повтор клика — новой задачей: вложенный click() внутри клавиатурного (Enter, Space) движок глушит.
import type { IslandTag } from '~/types/contracts';

// Карта островов по тегам (§7.3 Ж; D107 — 14 записей, «карта больше не растёт»): ключ — тег, не путь glob (L1 −83 Б br).
// Равенство с ISLANDS и файлами components/*/islands/*.ts — boot.test.ts
const by: Record<IslandTag, () => Promise<unknown>> = {
  'lot-filter': () => import('../catalog/islands/lot-filter'),
  'fav-list': () => import('../catalog/islands/fav-list'),
  'chess-grid': () => import('../chess/islands/chess-grid'),
  'plan-viewer': () => import('../lot/islands/plan-viewer'),
  'genplan-map': () => import('../lot/islands/genplan-map'),
  'tab-set': () => import('../ui/islands/tab-set'),
  'cookie-banner': () => import('./islands/cookie-banner'),
  'mortgage-calc': () => import('../buy/islands/mortgage-calc'),
  'installment-calc': () => import('../buy/islands/installment-calc'),
  'family-check': () => import('../buy/islands/family-check'),
  'lead-form': () => import('../forms/islands/lead-form'),
  'quiz-flow': () => import('../quiz/islands/quiz-flow'),
  'hero-video': () => import('../zhk/islands/hero-video'),
  'gallery-view': () => import('../zhk/islands/gallery-view'),
};
const on = new Set<string>();
const up = (n: string) => {
  const f = by[n as IslandTag];
  if (f && !on.has(n)) {
    on.add(n);
    void f();
  }
};
const $ = (id: string) => document.getElementById(id);
let fr: Promise<unknown> | undefined;
let ready = 0;
const frame = () => (fr ??= import('./frame/frame').then(() => (ready = 1)));
const wait: Record<string, () => Promise<unknown>> = {
  lead: frame,
  quiz: () => (up('quiz-flow'), customElements.whenDefined('quiz-flow')),
};
const ok = new Set<string>();
const isl = (t: EventTarget | null) => (t as Element | null)?.closest?.<HTMLElement>('[data-load]');
const tpl = (id: string) => $(`tpl-${id}`) as HTMLTemplateElement | null;
// #menu — в конец <body> (D77): клон 143 узлов — до click (pointerdown, keydown на ≡), у click остаётся showModal (INP)
const menu = (t: EventTarget | null) => {
  const m = tpl('menu');
  if (m && !$('menu') && (t as Element | null)?.closest?.('[commandfor=menu]')) document.body.append(m.content.cloneNode(true));
};
// pointerdown покрывает касание; pointerover (D126) — наведение мышью будит остров intent (genplan-map, plan-viewer,
// калькуляторы) до клика
for (const ev of ['pointerdown', 'focusin', 'keydown', 'pointerover'])
  addEventListener(
    ev,
    (e) => {
      void frame();
      if (ev[0] !== 'f') menu(e.target);
      const n = isl(e.target)?.localName;
      if (!n) return;
      up(n);
      // ← → Home End во вкладках до define острова (intent): повтор после него — первая стрелка не теряется (ревью r1
      // perf-a11y п. 5); у прочих островов клавиши не повторяем (ввод в поля уже случился нативно)
      if (ev == 'keydown' && n == 'tab-set' && !customElements.get(n))
        void customElements.whenDefined(n).then(() => e.target?.dispatchEvent(new KeyboardEvent(ev, e)));
    },
    { capture: true, passive: true },
  );
addEventListener(
  'click',
  (e) => {
    const t = e.target as Element;
    const b = t.closest?.<HTMLElement>('[commandfor]');
    const id = b?.getAttribute('commandfor') ?? '';
    menu(t); // клик без pointerdown/keydown (голосовое управление, click() скринридера)
    // строки #napisat — на месте шаблона: диалог уже в DOM
    const n = tpl(id);
    if (id === 'napisat') n?.replaceWith(n.content.cloneNode(true));
    if (b && wait[id] && !ok.has(id)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      void Promise.race([wait[id](), new Promise((r) => setTimeout(r, 1000))]).then(() => {
        ok.add(id);
        setTimeout(() => b.click());
      });
      return;
    }
    // ♡ ⇄ ↗ (data-act — L2 frame/actions.ts) до L2: клик гасится и повторяется после frame (интеграция r1: первый тап
    // по ♡ лота в WebKit на касании пропадал); повтор попадёт в ветку острова, если кнопка в неопределённом острове
    const a = !ready && t.closest?.<HTMLElement>('[data-act]');
    if (a) {
      e.preventDefault();
      e.stopImmediatePropagation();
      void frame().then(() => setTimeout(() => a.click()));
      return;
    }
    const el = isl(t);
    if (!el || customElements.get(el.localName) || t.closest('a[href]')) return;
    // радио, флажок и их label (D126 б): отметка — сразу, нативно, без preventDefault, только up(); остров читает поля
    // при подключении (повтор input/change после define — не в L1: −42 Б br, L1 1 365 > 1 331)
    if (t.closest?.('label,input[type=radio],input[type=checkbox]')) {
      up(el.localName);
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    up(el.localName);
    // клик по <svg>/<use> иконки — повторяем на кнопке: у SVG нет click(); define — своя задача, не вложенный клик
    const c = t.closest<HTMLElement>('button,a,label') ?? (t as HTMLElement);
    void customElements.whenDefined(el.localName).then(() => c.click?.());
  },
  true,
);
// тост событием (D126) слушает L2 (frame/actions.ts): L1 запрашивает frame раньше любого острова (намерение и idle),
// и L2 меньше острова-источника тоста — повтора тоста в L1 нет (−41 Б br; L1 ≤ 1 331, D126)
if (!('command' in HTMLButtonElement.prototype) || !('closedBy' in HTMLDialogElement.prototype)) void import('../ui/dialog-fallback');
document.querySelectorAll('.q [data-load="query"]').forEach((el) => up(el.localName));
// #prog=… (заход с параметрами калькулятора): остров сразу — он не трогает тронутые до загрузки поля, а на экране без
// ввода ждёт первого касания (CLS 0, ревью buy r1 perf P1-1 закрыт buy; e2e на CLS — qa)
if (/^#prog=/.test(location.hash)) up('mortgage-calc');
// глубокая ссылка на <details id> (FAQ /faq/#q16, чипы тем): открыть ответ — по входу и hashchange (ящик content)
const hash = () => {
  const d = $(location.hash.slice(1));
  if (d instanceof HTMLDetailsElement) d.open = true;
};
hash();
addEventListener('hashchange', hash);
// крошки на мобайле — прокрутка к концу (30 §30.7.5) после первого кадра: L1 не читает раскладку синхронно (D126,
// forced reflow 30–40 мс на T18, T07, T08) — во втором кадре она уже посчитана
requestAnimationFrame(() =>
  requestAnimationFrame(() => document.querySelectorAll('.crumbs ol').forEach((o) => (o.scrollLeft = o.scrollWidth))),
);
const start = () =>
  (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200)))(
    () => {
      void frame();
      const io = new IntersectionObserver((es) => es.forEach((x) => x.isIntersecting && (io.unobserve(x.target), up(x.target.localName))), {
        rootMargin: '200px',
      });
      // idle, visible и query (query — как idle: префетч JSON выдачи, 20 §20.8.4; при html.q он уже поднят выше)
      document.querySelectorAll<HTMLElement>('[data-load]:not([data-load=intent])').forEach((el) => {
        if (el.dataset.media && !matchMedia(el.dataset.media).matches) return;
        if (el.dataset.load !== 'visible') up(el.localName);
        else io.observe(el);
      });
    },
    { timeout: 2000 },
  );
addEventListener('load', start, { once: true }); // модуль выполняется до load: инлайн — после разбора документа
