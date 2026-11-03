// Кольцо фокуса (SPEC §6.2, 2.4.7, 2.4.13, D102): толщина ≥ 3 px и контраст ≥ 3:1 к соседнему фону — чистые функции.
// Замер в странице — e2e/keyboard.spec.ts (стили в фокусе и без него, фон ближайшего непрозрачного предка); здесь —
// полосы кольца (outline и внешние тени без размытия), их видимая толщина и контраст поверх фона.

/** @typedef {[number, number, number, number]} Rgba — 0–255, альфа 0–1 */
/** @typedef {{ inset: boolean, x: number, y: number, blur: number, spread: number, color: Rgba }} Shadow */
/** @typedef {{ outlineStyle: string, outlineWidth: number, outlineOffset: number, outlineColor: Rgba, shadow: string, shadows: Shadow[] }} RingStyle */

export const RING_MIN = 3;
export const RING_CONTRAST = 3;

/** Относительная яркость sRGB (WCAG 2.2) */
export function luminance(/** @type {Rgba} */ [r, g, b]) {
  const ch = (/** @type {number} */ v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** Цвет с альфой поверх непрозрачного фона */
export const over = (/** @type {Rgba} */ c, /** @type {Rgba} */ bg) =>
  /** @type {Rgba} */ ([0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3])).concat(1));

/** Контраст двух цветов (верхний — поверх нижнего) */
export function contrast(/** @type {Rgba} */ top, /** @type {Rgba} */ bg) {
  const a = luminance(over(top, bg));
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Полосы кольца в фокусе: outline (если сменился) и внешние тени без размытия, видимая толщина каждой
 * @param {RingStyle} f — в фокусе
 * @param {RingStyle} p — без фокуса
 * @returns {{ kind: 'outline' | 'shadow', px: number, color: Rgba }[]}
 */
export function ringBands(f, p) {
  const bands = [];
  const outline = f.outlineStyle !== 'none' && f.outlineWidth > 0;
  const outlineNew =
    outline && (p.outlineStyle === 'none' || p.outlineWidth !== f.outlineWidth || p.outlineColor.join() !== f.outlineColor.join());
  if (outlineNew) bands.push({ kind: /** @type {const} */ ('outline'), px: f.outlineWidth, color: f.outlineColor });
  if (f.shadow !== p.shadow)
    for (const s of f.shadows) {
      if (s.inset || s.spread <= 0 || s.blur > 0.5) continue; // размытая тень — не кольцо
      // outline рисуется поверх тени: видна часть тени до outline (зазор offset) и снаружи него
      const o = outline ? Math.max(0, f.outlineOffset) : 0;
      const w = outline ? f.outlineWidth : 0;
      const px = outline ? Math.max(Math.min(s.spread, o), s.spread - o - w) : s.spread;
      if (px > 0) bands.push({ kind: /** @type {const} */ ('shadow'), px, color: s.color });
    }
  return bands;
}

/**
 * Вердикт кольца: null — годится; иначе причина. bg — фон под элементом (null — картинка: контраст не меряем).
 * Годится полоса ≥ 3 px с ≥ 3:1 к фону или двухцветное кольцо 30 §30.6 (`outline 2px chalk` + тень 5 px ink): полосы
 * вместе ≥ 3 px, между собой ≥ 3:1 и хоть одна ≥ 3:1 к фону — так оно читается и на светлом, и на тёмном фоне
 * @param {RingStyle} f
 * @param {RingStyle} p
 * @param {Rgba | null} bg
 */
export function ringVerdict(f, p, bg) {
  const bands = ringBands(f, p);
  if (!bands.length) return 'нет кольца фокуса: outline и тень в фокусе те же, что без него';
  const vsBg = (/** @type {{ color: Rgba }} */ b) => !bg || contrast(b.color, bg) >= RING_CONTRAST;
  if (bands.some((b) => b.px >= RING_MIN && vsBg(b))) return null;
  const total = bands.reduce((s, b) => s + b.px, 0);
  const split = bands.some((a, i) =>
    bands.some((b, j) => j > i && contrast(a.color, over(b.color, bg ?? [255, 255, 255, 1])) >= RING_CONTRAST),
  );
  if (bands.length > 1 && total >= RING_MIN && split && bands.some(vsBg)) return null;
  const desc = bands.map((b) => `${b.kind} ${+b.px.toFixed(1)} px${bg ? ` ${contrast(b.color, bg).toFixed(2)}:1` : ''}`).join(', ');
  return `кольцо фокуса < ${RING_MIN} px или контраст < ${RING_CONTRAST}:1 к фону (${desc})`;
}
