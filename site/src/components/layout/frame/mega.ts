// Мега-меню (40 §40.6.5, D130) — чанком L2 по первому намерению в шапке ≥ 64em: наведение, фокус или клик по кнопке
// группы (header.ts). Старт страницы его не тянет — < 64em мега-меню нет вовсе, ≥ 64em без ввода оно не нужно
// (интеграция r2: `[frame]` L2 core 2,62 > 2,6, `transfer [js-start]` T02, T11, T24, T27, T29 — рост L2 r1).
// Чанк без импортов (шлюз import() в header.ts, без __vitePreload — no-preload-helper).
// Disclosure aria-expanded, панель — в <li> за кнопкой; hover-intent 150/300 мс при (hover: hover); Esc, уход фокуса из
// шапки, фокус на другом пункте, касание вне шапки и прокрутка дальше ½ окна закрывают.
type Pair = [button: HTMLButtonElement, panel?: HTMLElement | null];

/** Панели из <template id="tpl-mega-{группа}"> и слушатели; возвращает переключатель группы по клику (его зовёт header.ts) */
export function initMega(header: HTMLElement): (b: HTMLButtonElement) => void {
  const on = (t: EventTarget, type: string, f: (e: Event) => void, o?: AddEventListenerOptions) => t.addEventListener(type, f, o);
  const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Открытая панель и прокрутка в момент открытия */
  let cur: Pair | undefined;
  let y0 = 0;
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
  const set = (x: Pair, open: boolean) => {
    if (!x[1]) return;
    x[0].ariaExpanded = String(open);
    x[1].hidden = !open;
    if (open) {
      cur = x;
      y0 = scrollY;
    } else if (cur === x) cur = undefined;
  };
  const closeAll = (except?: Pair) => pairs.forEach((x) => x !== except && set(x, false));
  // кадры ZhkCard menu грузятся уже во время задержки 150 мс (40 §40.6.5)
  const enter = (x: Pair) => {
    x[1]?.querySelectorAll('img').forEach((i) => (i.loading = 'eager'));
    later(() => (closeAll(x), set(x, true)), 150);
  };
  // D130: панели — <template> в <li> за кнопкой (−154 узла и −1,1 КБ DOM каждой страницы); без JS кнопок нет — ссылки
  // на обзорные
  const pairs: Pair[] = [...header.querySelectorAll<HTMLButtonElement>('button[aria-controls^="mega-"]')].map((b) => {
    const id = b.getAttribute('aria-controls')!;
    const t = document.getElementById(`tpl-${id}`) as HTMLTemplateElement | null;
    t?.replaceWith(t.content.cloneNode(true));
    return [b, document.getElementById(id)];
  });
  if (hover)
    for (const x of pairs) {
      for (const el of x)
        if (el) {
          on(el, 'pointerenter', () => enter(x));
          on(el, 'pointerleave', () => later(() => set(x, false), 300));
        }
      // указатель уже на кнопке, пока чанк шёл: pointerenter был до слушателя
      if (x[0].matches(':hover')) enter(x);
    }
  on(header, 'keydown', (e) => {
    const x = cur;
    if ((e as KeyboardEvent).key === 'Escape' && x) {
      set(x, false);
      x[0].focus();
    }
  });
  // панель — в <li> за своей кнопкой: Tab с раскрытой кнопки идёт в панель; фокус на другом пункте шапки её закрывает
  on(header, 'focusin', (e) => {
    if (cur && !cur[0].parentElement?.contains(e.target as Node)) set(cur, false);
  });
  on(header, 'focusout', (e) => {
    if (!header.contains((e as FocusEvent).relatedTarget as Node | null)) closeAll();
  });
  // касание вне шапки и прокрутка дальше ½ окна закрывают панель: на iPad (WebKit) тап не фокусирует <button> —
  // focusout не приходит, hover-intent нет, а панель ехала за sticky-шапкой (ревью core r3 п. 9)
  const opt = { capture: true, passive: true };
  on(document, 'pointerdown', (e) => cur && !header.contains(e.target as Node) && closeAll(), opt);
  on(window, 'scroll', () => cur && Math.abs(scrollY - y0) > innerHeight / 2 && closeAll(), opt);
  return (b) => {
    const x = pairs.find((p) => p[0] === b);
    if (!x) return;
    const open = cur !== x;
    closeAll(x);
    set(x, open);
  };
}
