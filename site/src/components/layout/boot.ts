// L1 boot (D46, 60 §60.8.1): единственная точка входа Astro, только dynamic import(); postbuild встраивает её инлайн
// в конец <body> (≤ 1,2 КБ br). Острова — по data-load (idle, visible, intent, query), frame L2 — на load + idle или
// первый ввод; ранний клик по #lead / #quiz ждёт frame или остров ≤ 1 с, потом — нативно; #menu и строки #napisat —
// из <template>. Повтор клика — новой задачей: вложенный click() внутри клавиатурного (Enter, Space) движок глушит.
const mods = import.meta.glob('./**/islands/*.ts', { base: '/src/components/' });
const by: Record<string, () => Promise<unknown>> = {};
for (const p in mods) by[p.slice(p.lastIndexOf('/') + 1, -3)] = mods[p] as () => Promise<unknown>;
const on = new Set<string>();
const up = (n: string) => {
  if (!on.has(n) && by[n]) {
    on.add(n);
    void by[n]();
  }
};
const $ = (id: string) => document.getElementById(id);
let fr: Promise<unknown> | undefined;
const frame = () => (fr ??= import('./frame/frame'));
const wait: Record<string, () => Promise<unknown>> = {
  lead: frame,
  quiz: () => (up('quiz-flow'), customElements.whenDefined('quiz-flow')),
};
const ok = new Set<string>();
const isl = (t: EventTarget | null) => (t as Element | null)?.closest?.<HTMLElement>('[data-load]');
for (const ev of ['pointerdown', 'focusin', 'keydown'])
  // pointerdown покрывает касание
  addEventListener(
    ev,
    (e) => {
      void frame();
      const el = isl(e.target);
      if (el) up(el.localName);
    },
    { capture: true, passive: true },
  );
addEventListener(
  'click',
  (e) => {
    const t = e.target as Element;
    const b = t.closest?.<HTMLElement>('[commandfor]');
    const id = b?.getAttribute('commandfor') ?? '';
    // #menu — в конец <body> (D77); строки #napisat — на месте шаблона: диалог уже в DOM
    const tpl = $(`tpl-${id}`) as HTMLTemplateElement | null;
    if (id === 'menu' && !$('menu') && tpl) document.body.append(tpl.content.cloneNode(true));
    if (id === 'napisat') tpl?.replaceWith(tpl.content.cloneNode(true));
    if (b && wait[id] && !ok.has(id)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      void Promise.race([wait[id](), new Promise((r) => setTimeout(r, 1000))]).then(() => {
        ok.add(id);
        setTimeout(() => b.click());
      });
      return;
    }
    const el = isl(t);
    if (!el || customElements.get(el.localName) || t.closest('a[href]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    up(el.localName);
    // клик по <svg>/<use> иконки — повторяем на кнопке: у SVG нет click(); define — своя задача, не вложенный клик
    const c = t.closest<HTMLElement>('button,a,label') ?? (t as HTMLElement);
    void customElements.whenDefined(el.localName).then(() => c.click?.());
  },
  true,
);
if (!('command' in HTMLButtonElement.prototype) || !('closedBy' in HTMLDialogElement.prototype)) void import('../ui/dialog-fallback');
document.querySelectorAll('.q [data-load="query"]').forEach((el) => up(el.localName));
// #prog=… (заход с параметрами калькулятора): остров сразу — он не трогает тронутые до загрузки поля, а на экране без
// ввода ждёт первого касания (CLS 0, ревью buy r1 perf P1-1 закрыт buy; e2e на CLS — qa)
if (/^#prog=/.test(location.hash)) up('mortgage-calc');
// крошки на мобайле — прокрутка к концу (30 §30.7.5): текущая страница в поле зрения с первой отрисовки
document.querySelectorAll('.crumbs ol').forEach((o) => (o.scrollLeft = o.scrollWidth));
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
