// Поля, сегменты и рамки контролов (ревью r1 mobile P2-11: гейты не поймали P1-2, P1-3, P1-6) — замер в странице.
// fitProbe() выполняется в браузере (page.evaluate) и не ссылается на внешнюю область; пороги — аргументом (константы ниже).
// Вызывают qa/overflow.mjs (страница и открытые шторки, Chromium и WebKit) — строки идут в problems: ошибки гейтов
// overflow-360 и layout.
//   · [field-font] телефон: поле ввода (текстовые input, select, textarea) с кеглем < 16 px — iOS Safari увеличивает
//     страницу при фокусе и не возвращает масштаб (P1-6: сортировка T04, T05, T15, T16, «Цена в ячейке» T09). Меряется
//     вычисленный кегль и у невидимых на этой ширине полей (шторка, ветка ≥ 48em: iPad тоже сенсорный); honeypot
//     (inert, aria-hidden) — мимо;
//   · [seg-fill] сегмент `.seg`: подпись (label) ниже min(44, высота рамки) — нижняя часть сегмента не нажимается
//     (P1-2: fieldset с display: grid в Chromium — подписи 20 px в рамке 48; D102 п. 2: чипы и сегменты ≥ 44);
//   · [control-fit] текст в рамке контрола (.chip, .btn, button, .seg > label, [role=tab]) с видимой рамкой или фоном
//     ближе 4 px к её краю или за ней (P1-3: WebKit не учёл иконку ✓ чипа в ширине — текст упёрся в правый край).
//     Текст, залезший в паддинг, но не ближе 4 px к краю, — норма (кнопка с паддингом 24 визуально цела).

/** iOS Safari: фокус в поле мельче 16 px увеличивает страницу */
export const FIELD_FONT_MIN = 16;
/** D102 п. 2: чипы и сегменты ≥ 44 */
export const SEG_MIN = 44;
/** Текст в рамке — не ближе 4 px к краю (или паддинга, если он меньше) */
export const FRAME_GAP = 4;
/** Строк одного вида на страницу (остальные — «+N») */
export const FIT_MAX = 6;

/**
 * Замер в странице: [field-font], [seg-fill], [control-fit]. Без внешних ссылок (сериализуется Playwright).
 * @param {{ phone: boolean, scope?: string | null, fieldFont?: number, segMin?: number, gap?: number, max?: number }} o
 *   phone — окно телефона ([field-font]); scope — селектор открытой шторки (только внутри неё)
 * @returns {{ field: string[], seg: string[], frame: string[] }}
 */
export function fitProbe(o) {
  const fieldFont = o.fieldFont ?? 16;
  const segMin = o.segMin ?? 44;
  const gap = o.gap ?? 4;
  const max = o.max ?? 6;
  const root = o.scope ? document.querySelector(o.scope) : document.body;
  if (!root) return { field: [], seg: [], frame: [] };
  const all = (/** @type {string} */ sel) => [...root.querySelectorAll(sel)];
  const name = (/** @type {Element} */ el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    return `${el.tagName.toLowerCase()}${cls.length ? `.${cls.join('.')}` : ''}`;
  };
  const text = (/** @type {Element} */ el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  const px = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  // закрытые шторки и поповеры, шаблоны, скрытое — не рисуются (кроме кегля полей: он вычисляется и без отрисовки)
  const OFF = 'dialog:not([open]), [popover]:not(:popover-open), [hidden], template, .vh';
  const drawn = (/** @type {Element} */ el) =>
    !!el.getClientRects().length && !el.closest(OFF) && getComputedStyle(el).visibility !== 'hidden';
  /**
   * Одинаковые нарушения (12 чипов ленты) — одной строкой: первая с ×N; вид — строка без подписи «…» (ключ храповика и
   * счёт не зависят от текста чипа)
   */
  const group = (/** @type {string[]} */ list) => {
    /** @type {Map<string, { first: string, n: number }>} */
    const m = new Map();
    for (const s of list) {
      const k = s.replace(/ «(?:[^«»]|«[^»]*»)*»/, '');
      const g = m.get(k);
      if (g) g.n++;
      else m.set(k, { first: s, n: 1 });
    }
    const out = [...m.values()].map((g) => (g.n > 1 ? `${g.first} ×${g.n}` : g.first));
    return out.length > max ? [...out.slice(0, max), `(+${out.length - max})`] : out;
  };

  // [field-font]
  const field = [];
  if (o.phone) {
    const TEXTUAL = /^(?:text|search|email|tel|url|password|number|date|datetime-local|month|time|week)$/;
    for (const f of all('input, select, textarea')) {
      if (f instanceof HTMLInputElement && !TEXTUAL.test(f.type)) continue;
      if (f.closest('[inert], [aria-hidden="true"]') || /** @type {HTMLInputElement} */ (f).disabled) continue;
      const fs = parseFloat(getComputedStyle(f).fontSize);
      if (fs < fieldFont - 0.01) {
        const id = f.getAttribute('name') ?? f.id;
        field.push(`${name(f)}${id ? ` «${id}»` : ''} ${px(fs)} px < ${fieldFont}`);
      }
    }
  }

  // [seg-fill]
  const seg = [];
  for (const s of all('.seg')) {
    if (!drawn(s)) continue;
    const cs = getComputedStyle(s);
    const inner = s.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const need = Math.min(segMin, inner);
    const short = [...s.querySelectorAll(':scope > label')].filter((l) => drawn(l) && l.getBoundingClientRect().height < need - 1);
    if (short.length) {
      const h = Math.min(...short.map((l) => l.getBoundingClientRect().height));
      seg.push(`${name(s)} «${text(short[0])}»: подпись ${px(h)} px из ${px(inner)} — ниже ${px(need)} не нажимается`);
    }
  }

  // [control-fit]
  const frame = [];
  const range = document.createRange();
  const visibleColor = (/** @type {string} */ c) => !/^(?:transparent|rgba\([^)]*,\s*0\))$/.test(c.replace(/\s+/g, ' ').trim());
  for (const c of all('.chip, .btn, button, .seg > label, [role="tab"]')) {
    if (!drawn(c)) continue;
    const cs = getComputedStyle(c);
    if (/^(?:inline|contents|none)$/.test(cs.display)) continue;
    const bL = parseFloat(cs.borderLeftWidth);
    const bR = parseFloat(cs.borderRightWidth);
    const framed =
      c.matches('.chip, .seg > label') ||
      (bL > 0 && visibleColor(cs.borderLeftColor)) ||
      (bR > 0 && visibleColor(cs.borderRightColor)) ||
      visibleColor(cs.backgroundColor) ||
      cs.backgroundImage !== 'none';
    if (!framed) continue;
    let tl = Infinity;
    let tr = -Infinity;
    const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent?.trim()) continue;
      // текст вне потока контрола (счётчик-бейдж absolute), скрытый и в SVG — не содержимое рамки
      let skip = false;
      for (let p = n.parentElement; p && p !== c; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (/absolute|fixed/.test(ps.position) || ps.display === 'none' || ps.visibility === 'hidden' || p.matches('.vh, svg')) {
          skip = true;
          break;
        }
      }
      if (skip) continue;
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) {
        if (q.width < 1) continue;
        tl = Math.min(tl, q.left);
        tr = Math.max(tr, q.right);
      }
    }
    if (tr === -Infinity) continue;
    const r = c.getBoundingClientRect();
    const gapL = tl - (r.left + bL);
    const gapR = r.right - bR - tr;
    const needL = Math.min(gap, parseFloat(cs.paddingLeft));
    const needR = Math.min(gap, parseFloat(cs.paddingRight));
    const side = gapR < needR - 0.5 ? ['справа', gapR] : gapL < needL - 0.5 ? ['слева', gapL] : null;
    if (!side) continue;
    const [where, g] = /** @type {[string, number]} */ (side);
    frame.push(
      `${name(c)} «${text(c)}»: текст ${g < 0 ? `за рамкой на ${Math.round(-g)} px` : `в ${Math.round(g)} px от рамки`} ${where} (нужно ≥ ${px(where === 'справа' ? needR : needL)})`,
    );
  }
  return { field: group(field), seg: group(seg), frame: group(frame) };
}
