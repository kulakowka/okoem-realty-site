// OG-картинки (D62, 30 §30.16.3, 90 §90.15.8): раскладка текста, перенос строк, bbox и безопасная зона, SVG-слой
// для resvg. Чистые функции; шрифты (fontkit), кадр (sharp), растр (resvg) и запись — в make-og.mjs.

export const OG_W = 1200;
export const OG_H = 630;
/** Безопасная зона 30 §30.16.3: всё важное — внутри (мессенджеры режут края по-разному) */
export const SAFE = { x0: 60, x1: 1140, y0: 45, y1: 585 } as const;
export const OG_MAX_BYTES = 120 * 1024;
/** Кадр окна (30 §30.16.3): `zhk-*` — `{zhk}-EXT`, default — `vl-EXT`; кроп `~og` манифеста (бокс и сдвиг — его) */
export const OG_FRAME = { default: 'vl-EXT', zhk: (zhk: string) => `${zhk}-EXT` } as const;
/** Плита `zhk-*` и default: x 0–520 (30 §30.16.3) — край раскладки */
export const PLATE_W = 520;
/**
 * Окно кадра правее плиты: 680 × 630, кроп `~og` по `focus` (D142 п. 3) — кадр виден целиком, плита его не закрывает
 * (было: бокс 1,91 : 1 под плитой, видна правая 57 %, у `sl` фасад уходил под плиту)
 */
export const OG_WINDOW = { x: PLATE_W, y: 0, w: 1200 - PLATE_W, h: 630 } as const;
/** Низ слогана — y 400 (D142 п. 3): блок «имя → локация → слоган» стоит на линии горизонта y 430 */
export const OG_BLOCK_BOTTOM = 400;
export const OG_RULE_Y = 430;
export const OG_QUALITY = [82, 78, 74] as const;

/** Шрифт для раскладки: ширина строки в px при размере `size` и проверка глифов подмножества */
export interface Metrics {
  family: string;
  weight: number;
  /** доли кегля: верх прописной, нижний вынос */
  ascent: number;
  descent: number;
  advance(text: string, size: number): number;
  missing(text: string): string[];
}

export interface TextLine {
  text: string;
  x: number;
  /** базовая линия */
  y: number;
  size: number;
  family: string;
  weight: number;
  fill: string;
  width: number;
  ascent: number;
  descent: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Rule {
  x0: number;
  x1: number;
  y: number;
  stroke: string;
  width: number;
}
export interface Ring {
  cx: number;
  cy: number;
  r: number;
  stroke: string;
  width: number;
  opacity: number;
}
export interface OgLayout {
  name: string;
  bg: string | null;
  /** плита под текстом zhk (x 0–520); у razdel фон — весь кадр */
  plate: Box & { fill: string };
  wordmark: Box & { fill: string };
  lines: TextLine[];
  rules: Rule[];
  rings: Ring[];
}

/** Невидимые символы типографа, которых нет в подмножествах TTF (U+2060 «не разрывать» и мягкий перенос) */
export const clean = (s: string) => s.replace(/[⁠­]/g, '');

/**
 * Перенос по пробелам (U+00A0 и U+2011 типографа не рвутся): жадно, не шире `max`; строк больше `maxLines` —
 * ошибка (OG не обрезаем). Слово шире строки — тоже ошибка.
 */
export function wrap(text: string, max: number, measure: (s: string) => number, maxLines: number): string[] {
  const words = clean(text).split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (measure(next) <= max) cur = next;
    else {
      if (!cur) throw new Error(`[og] слово «${w}» шире ${max} px`);
      lines.push(cur);
      cur = w;
      if (measure(cur) > max) throw new Error(`[og] слово «${w}» шире ${max} px`);
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) throw new Error(`[og] «${text}»: ${lines.length} строк > ${maxLines}`);
  return lines;
}

interface Style {
  font: Metrics;
  size: number;
  lead: number;
  fill: string;
}
function lineOf(text: string, x: number, y: number, s: Style): TextLine {
  const missing = s.font.missing(text);
  if (missing.length)
    throw new Error(
      `[og] нет глифов ${missing.map((c) => `U+${c.codePointAt(0)?.toString(16).toUpperCase()}`).join(' ')} в ${s.font.family} ${s.font.weight}: «${text}»`,
    );
  return {
    text,
    x,
    y,
    size: s.size,
    family: s.font.family,
    weight: s.font.weight,
    fill: s.fill,
    width: round(s.font.advance(text, s.size)),
    ascent: s.font.ascent,
    descent: s.font.descent,
  };
}
/** Абзац: строки от базовой линии `y` вниз с шагом интерлиньяжа */
function block(text: string, x: number, y: number, max: number, maxLines: number, s: Style): TextLine[] {
  return wrap(text, max, (t) => s.font.advance(t, s.size), maxLines).map((t, i) => lineOf(t, x, y + i * s.lead, s));
}
const round = (n: number) => Math.round(n * 100) / 100;

export interface Fonts {
  serif: Metrics;
  sans: Metrics;
}
export interface Palette {
  paper: string;
  ink: string;
  brand: string;
  muted: string;
  rule: string;
  night: string;
  nightText: string;
  nightMuted: string;
  nightRule: string;
}
/**
 * Ширина и высота viewBox: после svgo числа идут без разделителя перед минусом («0-174 836.5 210.5») — регуляркой, не
 * split по пробелам (split давал NaN ширины вордмарка, и resvg уводил его с плиты на кадр — интеграция r1)
 */
export function viewBoxSize(vb: string): [number, number] {
  const n = (vb.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
  return [n[2] ?? Number.NaN, n[3] ?? Number.NaN];
}

/** Вордмарк 40 px по высоте бокса viewBox, центр — y 69 (30 §30.16.1, §30.16.3) */
export const WORDMARK_H = 40;
export const wordmarkBox = (aspect: number): Box => ({ x: SAFE.x0, y: 69 - WORDMARK_H / 2, w: round(WORDMARK_H * aspect), h: WORDMARK_H });

/**
 * Линии в масштабе 1200 (ревью r1 P2-6): превью мессенджера ≈ 480 px режет всё в 2,5 раза — 1,5 px таяли до 0,6.
 * Горизонт 2 px и кольцо 3 px при 70 % дают в превью 0,8–1,2 px — как штрих вордмарка (30 §30.16.3 писал 1,5)
 */
export const OG_LINE = { rule: 2, ring: 3, ringOpacity: 0.7 } as const;

const TEXT_X = SAFE.x0;
const PLATE_TEXT_MAX = 480 - TEXT_X;
/** Строки под линией горизонта — 20/26 (D142 п. 3: 18 px в превью мессенджера 480 px — 7 px, 20 — 8) */
export const OG_NOTE = { size: 20, lead: 26 } as const;
/** Нижний блок оговорок: последняя базовая линия так, чтобы вынос кончался на y 585 */
const notesBlock = (notes: string[], s: Style): TextLine[] => {
  const last = SAFE.y1 - Math.ceil(s.font.descent * s.size);
  return notes.map((t, i) => lineOf(clean(t), TEXT_X, last - (notes.length - 1 - i) * s.lead, s));
};

export interface ZhkOg {
  name: string;
  /** имя ЖК или заголовок default */
  title: string;
  /** «Дмитровское шоссе · 26 км»; у default — нет */
  where?: string;
  /** слоган (первая «фишка» ЖК) или подзаголовок default */
  slogan: string;
  accent: string;
  /** Dz og + строка ИИ (+ D82 у vl) — снизу вверх до y 585 */
  notes: string[];
}

/** Строки абзаца без позиции: перенос до раскладки — блок ставится снизу вверх */
const wrapped = (text: string, maxLines: number, s: Style) => wrap(text, PLATE_TEXT_MAX, (t) => s.font.advance(t, s.size), maxLines);

/**
 * zhk-{slug}, default: плита chalk-50 x 0–520 и окно кадра 680 × 630 правее (30 §30.16.3, D142 п. 3). Блок «имя → локация
 * → слоган» — снизу вверх от линии: низ слогана (вынос последней строки) на y 400, шаги прежние — слоган и локация 32,
 * от имени до локации 52, имя 68; под линией y 430 — оговорки 20/26 до y 585
 */
export function layoutZhk(o: ZhkOg, fonts: Fonts, c: Palette, wordmarkAspect: number): OgLayout {
  const serif: Style = { font: fonts.serif, size: 64, lead: 68, fill: c.ink };
  const sans24: Style = { font: fonts.sans, size: 24, lead: 32, fill: c.muted };
  const slogan = wrapped(o.slogan, 2, sans24);
  const where = o.where ? wrapped(o.where, 1, sans24) : [];
  const title = wrapped(o.title, 2, serif);
  const lastSlogan = OG_BLOCK_BOTTOM - Math.ceil(sans24.font.descent * sans24.size);
  const firstSlogan = lastSlogan - (slogan.length - 1) * sans24.lead;
  // от имени до следующей строки — 52 (локация, у default — слоган), локация → слоган — 32
  const whereY = firstSlogan - sans24.lead;
  const lastTitle = (where.length ? whereY : firstSlogan) - 52;
  const firstTitle = lastTitle - (title.length - 1) * serif.lead;
  const lines = [
    ...title.map((t, i) => lineOf(t, TEXT_X, firstTitle + i * serif.lead, serif)),
    ...where.map((t) => lineOf(t, TEXT_X, whereY, sans24)),
    ...slogan.map((t, i) => lineOf(t, TEXT_X, firstSlogan + i * sans24.lead, { ...sans24, fill: o.accent })),
  ];
  lines.push(...notesBlock(o.notes, { font: fonts.sans, size: OG_NOTE.size, lead: OG_NOTE.lead, fill: c.muted }));
  return {
    name: o.name,
    bg: null,
    plate: { x: 0, y: 0, w: PLATE_W, h: OG_H, fill: c.paper },
    wordmark: { ...wordmarkBox(wordmarkAspect), fill: c.brand },
    lines,
    rules: [{ x0: TEXT_X, x1: 480, y: OG_RULE_Y, stroke: c.rule, width: OG_LINE.rule }],
    rings: [],
  };
}

/** razdel-*: pine-950 во весь кадр, горизонт pine-300 во всю ширину на y 430 и знак «О» кольцом справа */
export function layoutRazdel(name: string, title: string, note: string, fonts: Fonts, c: Palette, wordmarkAspect: number): OgLayout {
  const serif: Style = { font: fonts.serif, size: 64, lead: 68, fill: c.nightText };
  const ring = { r: 150, cx: 950 };
  // знак 30 §30.16.1: линия на 4/11 радиуса ниже центра кольца
  const cy = round(430 - (ring.r * 4) / 11);
  const lines = block(title, TEXT_X, 200, ring.cx - ring.r - 60 - TEXT_X, 3, serif);
  lines.push(...notesBlock([note], { font: fonts.sans, size: 18, lead: 24, fill: c.nightMuted }));
  return {
    name,
    bg: c.night,
    plate: { x: 0, y: 0, w: OG_W, h: OG_H, fill: c.night },
    wordmark: { ...wordmarkBox(wordmarkAspect), fill: c.nightText },
    lines,
    rules: [{ x0: 0, x1: OG_W, y: 430, stroke: c.nightRule, width: OG_LINE.rule }],
    rings: [{ cx: ring.cx, cy, r: ring.r, stroke: c.nightRule, width: OG_LINE.ring, opacity: OG_LINE.ringOpacity }],
  };
}

/** bbox строки по метрикам шрифта: от верха выносных до низа нижних */
export const bboxOf = (l: TextLine): Box => ({
  x: l.x,
  y: round(l.y - l.ascent * l.size),
  w: l.width,
  h: round((l.ascent + l.descent) * l.size),
});

/** Текст и вордмарк — внутри безопасной зоны; строки не налезают друг на друга и на линию горизонта */
export function checkLayout(l: OgLayout): string[] {
  const errors: string[] = [];
  const boxes: [string, Box][] = [['вордмарк', l.wordmark], ...l.lines.map((t) => [`«${t.text}»`, bboxOf(t)] as [string, Box])];
  for (const [what, b] of boxes) {
    if (b.x < SAFE.x0 || b.y < SAFE.y0 || b.x + b.w > SAFE.x1 || b.y + b.h > SAFE.y1)
      errors.push(`[og] ${l.name}: ${what} вне безопасной зоны (${b.x}, ${b.y}, ${b.w} × ${b.h})`);
    if (l.plate.w < OG_W && b.x + b.w > l.plate.w - 40) errors.push(`[og] ${l.name}: ${what} шире плиты`);
  }
  for (const r of l.rules)
    for (const [what, b] of boxes)
      if (b.y < r.y && b.y + b.h > r.y && b.x < r.x1 && b.x + b.w > r.x0) errors.push(`[og] ${l.name}: ${what} пересекает линию y ${r.y}`);
  return errors;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** SVG-слой 1200 × 630: плита, вордмарк (кривые core), строки `<text>`, линии; фон под плитой zhk прозрачен */
export function overlaySvg(l: OgLayout, wordmark: { viewBox: string; body: string }): string {
  const parts = [`<rect x="${l.plate.x}" y="${l.plate.y}" width="${l.plate.w}" height="${l.plate.h}" fill="${l.plate.fill}"/>`];
  for (const r of l.rings)
    parts.push(
      `<circle cx="${r.cx}" cy="${r.cy}" r="${r.r}" fill="none" stroke="${r.stroke}" stroke-width="${r.width}" opacity="${r.opacity}"/>`,
    );
  for (const r of l.rules) parts.push(`<path d="M${r.x0} ${r.y}H${r.x1}" stroke="${r.stroke}" stroke-width="${r.width}"/>`);
  const w = l.wordmark;
  parts.push(
    `<svg x="${w.x}" y="${w.y}" width="${w.w}" height="${w.h}" viewBox="${wordmark.viewBox}" fill="${w.fill}">${wordmark.body}</svg>`,
  );
  for (const t of l.lines)
    parts.push(
      `<text x="${t.x}" y="${t.y}" font-family="${t.family}" font-weight="${t.weight}" font-size="${t.size}" fill="${t.fill}">${esc(t.text)}</text>`,
    );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_W}" height="${OG_H}" viewBox="0 0 ${OG_W} ${OG_H}">${parts.join('')}</svg>`;
}

/** Строки OG без цен, платежей, «%», ставок и счётчиков (30 §30.16.3; `lint-ads` — вторым рубежом) */
export function adsProblems(text: string): string[] {
  const out: string[] = [];
  if (/[₽%$€]/.test(text)) out.push('знак валюты или %');
  // «руб» — словом («Рублёво-Успенское» — не цена); основы — с начала слова
  const money = /(?<![\p{L}\d])(руб(?:\.|ль|ля|лей)?(?![\p{L}\d])|млн|млрд|тыс\.|ставк|платёж|платеж|скидк|в\s+продаже|осталось)/iu;
  if (money.test(text)) out.push('цены, платежи или счётчики');
  return out;
}
