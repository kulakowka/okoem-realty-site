// Первый экран (SPEC §6.7, D98 п. 4, 20 §20.25 п. 5, 40 §40 [motion-1e]): замер в странице и вердикт — чистые функции.
// probe() выполняется в браузере (page.evaluate) и не ссылается на внешнюю область; judge() — в Node, тестируется
// на синтетических замерах; coordsDiag() — диагностика координат 20 §20.5–20.15 (отклонение > 24 px — строка verify.md).

/** Ширины [bar-fit] (D98 п. 4), [header-fit] и телефона в шапке (D88 п. 1), окна диалога показа (80 §80.6) */
export const BAR_FIT_WIDTHS = [320, 360, 390, 412];
export const HEADER_FIT_WIDTHS = [1024, 1280];
export const PHONE_WIDTHS = [1280, 1440];
export const DIALOG_VIEWPORTS = /** @type {const} */ ([
  [360, 640],
  [375, 553],
]);
/** Отступ primary от низа окна (03 §4: bottom ≤ innerHeight − 16) и допуск координат 20 (D98 п. 4) */
export const CTA_GAP = 16;
export const COORD_TOL = 24;
/**
 * [page-length] 20 §20.25 п. 11 (§20.5, §20.7, §20.10.2; D131, D145): длина документа с футером на 360 — главная и ЖК
 * ≤ 18 000 px (D145: с боевыми блоками соседей), лот ≤ 11 000 (с боевым <Raschet>). Окно — М 360 × 640 (20, вступление);
 * мера — после прокрутки до конца
 */
export const PAGE_LENGTH = /** @type {Readonly<Record<string, number>>} */ ({ T01: 18_000, T03: 18_000, T08: 11_000, T08t: 11_000 });
export const LENGTH_VIEWPORT = /** @type {const} */ ([360, 640]);
/** Лот: цена в 1Э или в баре (D98 п. 4); Dz «сразу после цены» (D89 п. 7) */
export const LOT = new Set(['T07', 'T08', 'T08t']);
const PRICE_IN_1E = new Set(['T08', 'T08t']);

/**
 * @typedef {{ top: number, bottom: number, left: number, right: number }} Box
 * @typedef {{
 *   vw: number, vh: number, scrollW: number, docH: number,
 *   h1: (Box & { text: string }) | null, h1Count: number,
 *   heroCta: (Box & { visible: boolean }) | null,
 *   headerCta: (Box & { visible: boolean }) | null,
 *   bar: { shown: boolean, top: number, cta: (Box & { visible: boolean }) | null, price: boolean, fit: string[] } | null,
 *   price: Box | null,
 *   lcp: { node: string, matches: boolean | null, box: Box | null } | null,
 *   dz: { exists: boolean, nearH1: boolean, afterPrice: boolean | null },
 *   anims: string[], revealInView: number,
 *   header: { height: number, expect: number, overflow: number, overlaps: string[], wrapped: string[], phone: { visible: boolean, text: string } | null } | null,
 * }} Probe
 */

/**
 * Init-скрипт [motion-1e] (до скриптов страницы): каждый старт анимации с начала навигации — CSS-анимации
 * (`animationstart`, кроме scroll-driven), переходы (`transitionstart`) и `Element.animate` (WAAPI, кроме таймлайна
 * прокрутки) — в `window.__motion` с целью и подписью. Замер через 1 с после load иначе не видел бы вход короче 1 с
 * (ревью qa r1 P1-18: H1 600 мс на load). Без внешних ссылок — сериализуется Playwright.
 */
export function recordMotion() {
  const w = /** @type {any} */ (window);
  if (w.__motion) return;
  /** @type {{ el: Element, label: string }[]} */
  const list = (w.__motion = []);
  const push = (/** @type {EventTarget | null} */ el, /** @type {string} */ label) => {
    if (el instanceof Element) list.push({ el, label });
  };
  const docTimeline = (/** @type {AnimationTimeline | null | undefined} */ t) => !t || t instanceof DocumentTimeline;
  addEventListener(
    'animationstart',
    (e) => {
      const el = /** @type {Element} */ (e.target);
      const a = el.getAnimations?.().find((x) => /** @type {any} */ (x).animationName === e.animationName);
      if (a && !docTimeline(a.timeline)) return; // scroll-driven — не вход
      push(el, `@keyframes ${e.animationName}`);
    },
    true,
  );
  addEventListener('transitionstart', (e) => push(e.target, `transition ${e.propertyName}`), true);
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (keyframes, options) {
    const a = animate.call(this, keyframes, options);
    const timeline = typeof options === 'object' ? options?.timeline : undefined;
    if (docTimeline(timeline)) {
      const props = Array.isArray(keyframes)
        ? [...new Set(keyframes.flatMap((k) => Object.keys(k)))]
        : Object.keys(/** @type {object} */ (keyframes ?? {}));
      const shown = props.filter((p) => !['offset', 'easing', 'composite'].includes(p));
      push(this, `animate(${shown.join(', ') || 'keyframes'})`);
    }
    return a;
  };
}

/**
 * Замер в странице. Только DOM и стили, без внешних ссылок (сериализуется Playwright).
 * @param {{ lcpSel: string | null, waitLcp: number }} o
 * @returns {Promise<Probe>}
 */
export async function probe(o) {
  const vw = document.documentElement.clientWidth;
  const vh = innerHeight;
  const box = (/** @type {Element} */ el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) };
  };
  const shown = (/** @type {Element} */ el) => {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
  };
  const inView = (/** @type {Box} */ b) => b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw;
  const name = (/** @type {Element | null} */ el) => {
    if (!el) return '—';
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls.length ? `.${cls.join('.')}` : ''}`;
  };

  const h1s = [...document.querySelectorAll('h1')];
  const h1El = h1s.find(shown) ?? null;
  const heroEl = document.querySelector('[data-hero-cta]');
  const hdrCta = document.querySelector('.site-header .hdr__cta');
  const barEl = document.querySelector('.mobile-bar');
  const priceEl = [...document.querySelectorAll('main [data-price]')].find(shown) ?? null;

  // бар: в слое внизу и видим (не спрятан cta-in-view, диалогом или cookie); [bar-fit] меряем и у спрятанного
  let bar = null;
  if (barEl && getComputedStyle(barEl).display !== 'none') {
    const b = box(barEl);
    const cta = barEl.querySelector('.bar__cta');
    const fit = [];
    for (const el of barEl.querySelectorAll('.bar__row > *, .bar__row *')) {
      if (!el.getClientRects().length || !(el.textContent ?? '').trim()) continue;
      const cs = getComputedStyle(el);
      const over = el.scrollWidth > el.clientWidth + 1 && cs.display !== 'inline';
      const dots = cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth;
      if (over || dots || /…/.test(el.textContent ?? ''))
        fit.push(
          `${name(el)} «${(el.textContent ?? '').trim().slice(0, 24)}» ${el.scrollWidth} > ${el.clientWidth}${dots ? ' (многоточие)' : ''}`,
        );
    }
    bar = {
      shown: shown(barEl) && b.top < vh && b.bottom > 0,
      top: b.top,
      cta: cta ? { ...box(cta), visible: shown(cta) } : null,
      price: !!barEl.querySelector('[data-price]') && shown(barEl),
      fit: [...new Set(fit)],
    };
  }

  // LCP-узел (буфер PerformanceObserver; ввода не было — запись последняя)
  /** @type {LargestContentfulPaint[]} */
  const entries = await new Promise((done) => {
    const list = [];
    try {
      new PerformanceObserver((l) => list.push(...l.getEntries())).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
    setTimeout(() => done(list), o.waitLcp);
  });
  const last = entries.at(-1);
  const lcpEl = last?.element ?? null;
  const lcp = last
    ? {
        node: lcpEl ? name(lcpEl) : `(узел удалён) ${last.url || ''}`,
        matches: lcpEl && o.lcpSel ? !!lcpEl.closest(o.lcpSel) : null,
        box: lcpEl ? box(lcpEl) : null,
      }
    : null;

  // Dz (D89 п. 7): в блоке H1 и после H1; на лоте — после цены
  const dzEl = document.querySelector('main [data-disclaimer="zhk"]');
  const blockOf = (/** @type {Element} */ el) => el.closest('section, [data-slot="hero"]') ?? el.closest('main');
  const after = (/** @type {Element} */ a, /** @type {Element} */ b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const dz = {
    exists: !!dzEl,
    nearH1: !!(dzEl && h1El && blockOf(dzEl) === blockOf(h1El) && after(h1El, dzEl)),
    afterPrice: dzEl && priceEl ? blockOf(dzEl) === blockOf(priceEl) && after(priceEl, dzEl) : null,
  };

  // [motion-1e]: анимации на целях в окне — идущие сейчас и стартовавшие с начала навигации (recordMotion), .reveal-on
  const anims = new Set();
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running' || !(a.timeline instanceof DocumentTimeline)) continue;
    const target = /** @type {KeyframeEffect | null} */ (a.effect)?.target;
    if (!target || !inView(box(target))) continue;
    const label = /** @type {any} */ (a).animationName ?? /** @type {any} */ (a).transitionProperty ?? (a.id || 'анимация');
    anims.add(`${name(target)} ${label}`);
  }
  for (const m of /** @type {{ el: Element, label: string }[]} */ (/** @type {any} */ (window).__motion ?? []))
    if (m.el.isConnected && inView(box(m.el))) anims.add(`${name(m.el)} ${m.label}`);
  const revealInView = [...document.querySelectorAll('.reveal-on')].filter((el) => inView(box(el))).length;

  // [header-fit]: ряд шапки без переполнения, перекрытий и переносов; номер текстом
  let header = null;
  const row = document.querySelector('.site-header .hdr');
  if (row && shown(row)) {
    const items = [...row.querySelectorAll(':scope > *, .hdr__menu > li')].filter(
      (el) => shown(el) && !el.matches('.hdr__nav') && el.getBoundingClientRect().width > 0,
    );
    const rects = items.map((el) => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
    const overlaps = [];
    for (let i = 1; i < rects.length; i++) {
      const p = rects[i - 1];
      const c = rects[i];
      if (c.r.left < p.r.right - 0.5 && !p.el.contains(c.el) && !c.el.contains(p.el))
        overlaps.push(`${name(p.el)} ↔ ${name(c.el)} (${Math.round(p.r.right - c.r.left)} px)`);
    }
    // строки текста: прямоугольники текстовых узлов (без .vh и SVG), перекрытые по вертикали — одна строка
    const wrapped = [];
    const range = document.createRange();
    for (const el of row.querySelectorAll('.hdr__item, .hdr__phone, .hdr__cta, .hdr__write')) {
      if (!shown(el)) continue;
      const rs = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const n = walker.currentNode;
        if (!n.textContent?.trim() || n.parentElement?.closest('.vh, svg')) continue;
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) rs.push(r);
      }
      const lines = [];
      for (const r of rs.sort((x, y) => x.top - y.top)) {
        const l = lines.at(-1);
        if (l && r.top < l.bottom - 2) l.bottom = Math.max(l.bottom, r.bottom);
        else lines.push({ top: r.top, bottom: r.bottom });
      }
      if (lines.length > 1) wrapped.push(`${name(el)} «${(el.textContent ?? '').trim()}» — ${lines.length} строки`);
    }
    const ph = row.querySelector('.hdr__phone');
    const hdr = /** @type {Element} */ (row.closest('.site-header'));
    const hcs = getComputedStyle(hdr);
    const borders = parseFloat(hcs.borderTopWidth) + parseFloat(hcs.borderBottomWidth);
    header = {
      height: Math.round(hdr.getBoundingClientRect().height - borders),
      expect: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0,
      overflow: Math.max(0, row.scrollWidth - row.clientWidth),
      overlaps,
      wrapped,
      phone: ph ? { visible: shown(ph) && inView(box(ph)), text: (ph.textContent ?? '').trim() } : null,
    };
  }

  return {
    vw,
    vh,
    scrollW: document.documentElement.scrollWidth,
    docH: document.documentElement.scrollHeight,
    h1: h1El ? { ...box(h1El), text: (h1El.textContent ?? '').trim().slice(0, 60) } : null,
    h1Count: h1s.length,
    heroCta: heroEl ? { ...box(heroEl), visible: shown(heroEl) } : null,
    headerCta: hdrCta ? { ...box(hdrCta), visible: shown(hdrCta) } : null,
    bar,
    price: priceEl ? box(priceEl) : null,
    lcp,
    dz,
    anims: [...anims],
    revealInView,
    header,
  };
}

/**
 * Вердикт инвариантов по замеру
 * @param {Probe} m
 * @param {{ t: string | null, zhkPage: boolean, video: number }} ctx — zhkPage: путь /zhk/{zhk}/…; video — запросов к /video/
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function judge(m, { t, zhkPage, video }) {
  const errors = [];
  const warnings = [];
  const { vw, vh } = m;
  const full = (/** @type {Box & { visible: boolean }} */ b) =>
    b.visible && b.top >= 0 && b.bottom <= vh - CTA_GAP && b.left >= 0 && b.right <= vw;
  const barCta = !!(m.bar?.shown && m.bar.cta && m.bar.cta.visible && m.bar.cta.top >= 0 && m.bar.cta.bottom <= vh);

  // primary целиком в окне или бар с ней; без ◀ — бар (мобайл) или CTA шапки (десктоп)
  if (m.heroCta) {
    if (!full(m.heroCta) && !barCta)
      errors.push(`[cta] ◀ [data-hero-cta] ${m.heroCta.top}–${m.heroCta.bottom} вне окна (низ ≤ ${vh - CTA_GAP}) и бара с ней нет`);
  } else if (!barCta && !(m.headerCta && full(m.headerCta))) errors.push('[cta] нет ◀ [data-hero-cta], бара с CTA и CTA шапки в окне');

  if (!m.h1) errors.push(m.h1Count ? '[h1] H1 не отрисован' : '[h1] нет H1');
  else if (m.h1.top >= vh / 2) errors.push(`[h1] верх H1 ${m.h1.top} ниже середины окна ${Math.round(vh / 2)}`);
  if (m.h1Count > 1) errors.push(`[h1] H1 на странице: ${m.h1Count}`);

  if (t && PRICE_IN_1E.has(t)) {
    const inWin = m.price && m.price.top >= 0 && m.price.bottom <= vh;
    if (!inWin && !m.bar?.price)
      errors.push(`[price] цены [data-price] нет в 1Э${m.price ? ` (${m.price.top}–${m.price.bottom})` : ''} и в баре`);
  }

  if (!m.lcp) warnings.push('[lcp] нет записи largest-contentful-paint');
  else if (!m.lcp.box) warnings.push(`[lcp] LCP-узел удалён из DOM: ${m.lcp.node}`);
  else {
    const b = m.lcp.box;
    if (!(b.bottom > 0 && b.top < vh)) errors.push(`[lcp] LCP-узел ${m.lcp.node} вне 1Э (${b.top}–${b.bottom})`);
    if (m.lcp.matches === false) warnings.push(`[lcp] LCP-узел ${m.lcp.node} не по templates.json.lcp`);
  }

  if (zhkPage) {
    if (!m.dz.exists) errors.push('[dz] на /zhk/** нет Dz [data-disclaimer="zhk"] в main');
    else if (t && LOT.has(t) && m.dz.afterPrice !== null) {
      if (!m.dz.afterPrice) errors.push('[dz] Dz не сразу после цены (D89 п. 7: тот же блок, после [data-price])');
    } else if (!m.dz.nearH1) errors.push('[dz] Dz не под H1 в первом блоке (D89 п. 7)');
  }

  for (const a of m.anims) errors.push(`[motion-1e] анимация в 1Э с начала загрузки: ${a}`);
  if (m.revealInView) errors.push(`[motion-1e] .reveal-on в 1Э: ${m.revealInView}`);
  if (video) errors.push(`[motion-1e] запросов к /video/ без клика: ${video}`);
  if (m.scrollW > vw) errors.push(`[overflow] scrollWidth ${m.scrollW} > ${vw}`);
  return { errors, warnings };
}

/**
 * [page-length] (20 §20.25 п. 11): длина документа шаблона сверх нормы. Ключ ошибки — без замера (храповик known.json
 * не плывёт от пикселей), замер — предупреждением
 * @param {Probe} m
 * @param {string | null} t — шаблон
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function judgeLength(m, t) {
  const max = t ? PAGE_LENGTH[t] : undefined;
  if (!max || m.docH <= max) return { errors: [], warnings: [] };
  const n = (/** @type {number} */ v) => v.toLocaleString('ru-RU').replace(/\s/g, ' ');
  return {
    errors: [`[page-length] ${t} на ${m.vw}: длина больше ${n(max)} px`],
    warnings: [`[page-length] ${t} на ${m.vw}: ${n(m.docH)} px (+${Math.round(((m.docH - max) / max) * 100)} %, норма ${n(max)})`],
  };
}

/** Допуск храповика [page-length]: известная длина может вырасти не больше чем на 2 % (ревью qa r3 P2-3) */
export const LENGTH_SLACK = 0.02;

/**
 * Храповик [page-length] с величиной (ревью qa r3 P2-3): запись known.json `{ zone, n, max }` глушит ошибку, только пока
 * длина ≤ max + 2 %; рост сверх — новая ошибка с другим ключом; запись без `max` — ошибка (храповик без величины прятал
 * любой рост)
 * @param {string[]} errors — ошибки [page-length] страницы с подписью « · окно эталон url»
 * @param {number} docH
 * @param {Record<string, unknown>} knownLayout — known.json["layout"]
 * @param {(e: string) => string} keyOf
 * @returns {string[]} дополнительные ошибки
 */
export function lengthGrowth(errors, docH, knownLayout, keyOf) {
  const n = (/** @type {number} */ v) => v.toLocaleString('ru-RU').replace(/\s/g, ' ');
  return errors.flatMap((e) => {
    const v = /** @type {{ max?: number } | string | undefined} */ (knownLayout[keyOf(e)]);
    if (v === undefined) return [];
    const max = typeof v === 'object' ? v.max : undefined;
    const [head, tag] = e.split(' · ');
    if (typeof max !== 'number') return [`[page-length] запись known.json без max — храповик без величины · ${tag}`];
    return docH > max * (1 + LENGTH_SLACK)
      ? [`${head.replace(/длина больше [\d ]+ px/, `длина ${n(docH)} px > записанных ${n(max)} + 2 %`)} · ${tag}`]
      : [];
  });
}

/**
 * Страницы [page-length] сверх эталонов (ревью qa r3 P2-2): T03 — каждый ЖК легенды; T08 и T08t — самые длинные лоты
 * каждого ЖК. Длину на 360 задают текст и блоки <main> — отбор по сборке (знаки текста + 600 на секцию, top на ЖК × тип),
 * мерит браузер
 * @param {string[]} slugs — ЖК (projects.yaml)
 * @param {(dir: string) => { url: string, html: string }[]} pagesIn — страницы каталога сборки (/zhk/{slug}/kvartira/)
 * @param {{ top?: number }} [o]
 * @returns {string[]} URL
 */
export function lengthTargets(slugs, pagesIn, { top = 2 } = {}) {
  const weight = (/** @type {string} */ html) => {
    const main = /<main\b[\s\S]*?<\/main>/.exec(html)?.[0] ?? html;
    const text = main
      .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ').length;
    return text + 600 * (main.match(/<section\b/g)?.length ?? 0);
  };
  return slugs.flatMap((slug) => [
    `/zhk/${slug}/`,
    ...['kvartira', 'taunhaus'].flatMap((kind) =>
      pagesIn(`/zhk/${slug}/${kind}/`)
        .map((p) => ({ url: p.url, w: weight(p.html) }))
        .sort((a, b) => b.w - a.w || a.url.localeCompare(b.url))
        .slice(0, top)
        .map((p) => p.url),
    ),
  ]);
}

/**
 * @typedef {{ opened: 'no-trigger' | 'closed' | 'open', link?: boolean, inPage?: boolean, btn?: { top: number, bottom: number, vh: number } | null }} DialogProbe
 */
/**
 * [dialog] (80 §80.6, D98 п. 4): кнопка формы показа видна в #lead без прокрутки. Пока convert не сдан, #lead — заглушка
 * каркаса: «не открылся» и «нет кнопки» — предупреждения; после сдачи — ошибки (ревью qa r2 P2-5). Без ◇ viewing —
 * ссылка /zapis-na-prosmotr/ (80 §80.1), проверять нечего; форма показа на самой странице (`inPage`: T27
 * /zapis-na-prosmotr/ — форма в `<main>`, ни ◇, ни ссылки на себя; интеграция r1) — тоже
 * @param {DialogProbe} d
 * @param {{ convert: boolean }} o — convert сдан
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function dialogVerdict(d, { convert }) {
  const soft = (/** @type {string} */ msg) =>
    convert ? { errors: [msg], warnings: [] } : { errors: [], warnings: [`${msg} (convert ещё не сдан)`] };
  if (d.opened === 'no-trigger')
    return d.link || d.inPage
      ? { errors: [], warnings: [] }
      : soft('[dialog] нет ни кнопки [commandfor="lead"][value="viewing"], ни ссылки /zapis-na-prosmotr/');
  if (d.opened === 'closed') return soft('[dialog] #lead не открылся по команде');
  if (!d.btn) return soft('[dialog] в #lead нет кнопки отправки формы viewing');
  const { top, bottom, vh } = d.btn;
  if (top < 0 || bottom > vh) return { errors: [`[dialog] кнопка формы показа ${top}–${bottom} вне окна ${vh}`], warnings: [] };
  return { errors: [], warnings: [] };
}

/**
 * [bar-fit] (D98 п. 4): у детей бара scrollWidth ≤ clientWidth, без многоточия
 * @param {Probe} m
 */
export function judgeBar(m) {
  if (!m.bar) return [];
  return m.bar.fit.map((f) => `[bar-fit] ${f}`);
}

/**
 * [header-fit] (D88 п. 1, D116): шапка в одну строку без перекрытий; номер текстом виден на 1280 и 1440
 * @param {Probe} m
 * @param {{ fit: boolean, phone: boolean }} need
 */
export function judgeHeader(m, { fit, phone }) {
  const errors = [];
  if (!m.header) return ['[header-fit] нет видимой шапки .site-header .hdr'];
  if (fit) {
    if (m.header.overflow > 0) errors.push(`[header-fit] ряд шапки шире на ${m.header.overflow} px`);
    if (m.header.expect && m.header.height > m.header.expect + 0.5)
      errors.push(`[header-fit] высота шапки ${m.header.height} > --header-h ${m.header.expect}`);
    for (const o of m.header.overlaps) errors.push(`[header-fit] перекрытие ${o}`);
    for (const w of m.header.wrapped) errors.push(`[header-fit] перенос ${w}`);
  }
  if (phone && !m.header.phone?.visible)
    errors.push(`[header-fit] номер текстом не виден в шапке${m.header.phone ? '' : ' (нет .hdr__phone)'}`);
  return errors;
}

/**
 * Диагностика координат 20 §20.5–20.15 (Y от верха документа, DemoBar включена): отклонение > 24 px
 * @param {Probe} m
 * @param {Record<string, number> | undefined} expect — {h1, cta, price}
 * @param {number} scrollY
 * @returns {string[]}
 */
export function coordsDiag(m, expect, scrollY = 0) {
  if (!expect) return [];
  const got = { h1: m.h1?.top, cta: m.heroCta?.top, price: m.price?.top };
  const out = [];
  for (const [k, y] of Object.entries(expect)) {
    const v = got[/** @type {'h1' | 'cta' | 'price'} */ (k)];
    if (v == null) out.push(`${k}: нет узла (ожидалось Y ${y})`);
    else if (Math.abs(v + scrollY - y) > COORD_TOL)
      out.push(`${k}: Y ${v + scrollY} вместо ${y} (${v + scrollY - y > 0 ? '+' : ''}${v + scrollY - y})`);
  }
  return out;
}
