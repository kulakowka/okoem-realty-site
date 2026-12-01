// Набор и спрайт иконок (30 §30.15, D77, D134 п. 2): 96 = 79 Lucide + 14 своих + 3 бренда. Чистые функции — разбор файла
// иконки и сборка <symbol>; ввод-вывод (копия Lucide, запись спрайта, фавиконы) — в build-icons.mjs.

/** Группы 30 §30.15 — порядок символов в спрайте */
export const ICON_GROUPS = {
  ui: [
    'menu',
    'x',
    'chevron-down',
    'chevron-left',
    'chevron-right',
    'arrow-right',
    'arrow-up-right',
    'search',
    'sliders-horizontal',
    'arrow-up-down',
    'layout-grid',
    'list',
    'map',
    'plus',
    'minus',
    'check',
    'circle-check',
    'lock',
    'maximize-2',
    'zoom-in',
    'zoom-out',
    'play',
    'pause',
    'info',
    'external-link',
    'triangle-alert',
  ],
  actions: [
    'heart',
    'git-compare-arrows',
    'share-2',
    'download',
    'printer',
    'file-text',
    'phone',
    'mail',
    'message-circle',
    'calendar',
    'calendar-check',
    'clock',
    'bell',
  ],
  buy: ['percent', 'calculator', 'wallet', 'landmark', 'shield-check', 'key-round', 'hard-hat'],
  flat: ['ruler-dimension-line', 'layers', 'bed-double', 'bath', 'eye', 'sun', 'sunset', 'moon', 'compass', 'building-2'],
  place: [
    'map-pin',
    'tree-pine',
    'trees',
    'sprout',
    'waves',
    'sailboat',
    'school',
    'baby',
    'dumbbell',
    'bike',
    'dog',
    'shopping-bag',
    'store',
    'train-front',
    'car',
    'square-parking',
    'plug-zap',
    'fence',
    'cctv',
    'door-open',
    'concierge-bell',
    'land-plot',
    'file-check',
  ],
  brand: ['telegram', 'vk', 'max'],
  own: [
    'horizon',
    'plan',
    'floor-plan',
    'facade-select',
    'elevator',
    'ceiling-height',
    'terrace',
    'window-panoramic',
    'storage',
    'finish',
    'stroller',
    'mcd',
    'trade-in',
    'installment',
  ],
} as const;

export type IconGroup = keyof typeof ICON_GROUPS;
export type IconName = (typeof ICON_GROUPS)[IconGroup][number];
export const ICONS: readonly IconName[] = Object.values(ICON_GROUPS).flat();
export const LUCIDE_VERSION = '1.66.0';
/** Откуда файл: Lucide копируется как есть, бренды и свои — файлы media */
export const sourceOf = (name: IconName): 'lucide' | 'brand' | 'own' =>
  (ICON_GROUPS.brand as readonly string[]).includes(name)
    ? 'brand'
    : (ICON_GROUPS.own as readonly string[]).includes(name)
      ? 'own'
      : 'lucide';
/**
 * Символ — копия другого (ревью media r1 P2-5): у MAX нет пресс-кита с лицензией, поэтому не выдуманный знак, а облачко
 * сообщения Lucide; название «MAX» — текстом на кнопке (30 §30.15)
 */
export const ALIAS: Partial<Record<IconName, IconName>> = { max: 'message-circle' };
/**
 * Поле бренда на сетке 24 (ревью media r1 P2-3): знаки Simple Icons занимают весь бокс 0–24, а у Lucide живое поле
 * 2–22 — бренд вписывается в поле viewBox символа; квадрат VK — на 1 ед. меньше (оптика заливки)
 */
export const BRAND_FIELD: Partial<Record<IconName, number>> = { telegram: 20, vk: 19 };
/** Наименьший размер места, px (ревью media r1 P2-2): на 16 эти знаки — пятно; `<Icon>` и витрина берут отсюда */
export const MIN_SIZE: Partial<Record<IconName, 20>> = { 'trade-in': 20, storage: 20 };
/** Инлайн в 1Э (D77) — ☎ ♡ ≡ ✕ ▶; бюджет их символов — 1,5 КБ */
export const INLINE: readonly IconName[] = ['phone', 'heart', 'menu', 'x', 'play'];
export const SPRITE_MAX_BR = 12 * 1024;
export const INLINE_MAX = 1536;

const SHAPES = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);
/** Атрибуты фигур, которые переносим в символ: геометрия и заливка точки (`key-round`), остальное — от символа */
const KEEP = new Set([
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'width',
  'height',
  'x1',
  'x2',
  'y1',
  'y2',
  'points',
  'fill',
  'fill-rule',
  'stroke',
]);

export interface Shape {
  tag: string;
  attrs: [string, string][];
}
export interface IconFile {
  viewBox: string;
  /** Штриховая (Lucide, свои) или заливка (бренды): по `fill` корня файла */
  filled: boolean;
  shapes: Shape[];
}

/**
 * Точка Lucide — нулевой отрезок `M x y h.01` (или `v.01`): при `non-scaling-stroke` она всегда 1,5 px и на 40 px
 * пропадает (ревью media r1 P2-4). Заменяем залитым кругом r 0,9: масштабируется — 1,2 px на 16, 3 px на 40
 */
export const DOT_R = '.9';
function dotOf(tag: string, attrs: [string, string][]): Shape | null {
  const d = tag === 'path' ? attrs.find(([k]) => k === 'd')?.[1] : undefined;
  const m = d && /^M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*[hv]\s*\.01$/.exec(d.trim());
  if (!m) return null;
  return {
    tag: 'circle',
    attrs: [
      ['cx', m[1] as string],
      ['cy', m[2] as string],
      ['r', DOT_R],
      ['fill', 'currentColor'],
      ['stroke', 'none'],
    ],
  };
}

/** Разбор файла иконки: viewBox, тип и фигуры первого уровня; группы и трансформации запрещены — спрайт плоский */
export function parseIcon(svg: string, name = '?'): IconFile {
  const src = svg.replace(/<!--[\s\S]*?-->/g, '');
  const root = /<svg\b([^>]*)>([\s\S]*)<\/svg>/.exec(src);
  if (!root) throw new Error(`[icon-set] ${name}: нет <svg>`);
  const rootAttrs = attrsOf(root[1] ?? '');
  const viewBox = rootAttrs.get('viewBox');
  if (viewBox !== '0 0 24 24') throw new Error(`[icon-set] ${name}: viewBox «${viewBox}» ≠ 0 0 24 24 (сетка 24)`);
  const shapes: Shape[] = [];
  for (const m of (root[2] ?? '').matchAll(/<([a-z]+)\b([^>]*?)\/?>/g)) {
    const tag = m[1] as string;
    if (tag === 'title' || tag === 'desc') continue;
    if (!SHAPES.has(tag)) throw new Error(`[icon-set] ${name}: <${tag}> — в спрайте только фигуры`);
    const attrs = [...attrsOf(m[2] ?? '')].filter(([k]) => KEEP.has(k));
    shapes.push(dotOf(tag, attrs) ?? { tag, attrs });
  }
  if (!shapes.length) throw new Error(`[icon-set] ${name}: пустая иконка`);
  return { viewBox, filled: rootAttrs.get('fill') === 'currentColor', shapes };
}

function attrsOf(s: string): Map<string, string> {
  return new Map([...s.matchAll(/([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g)].map((m) => [m[1] as string, m[2] as string]));
}

/**
 * Штрих 1,5 при любом размере места 16–40 (30 §30.15): vector-effect не наследуется — ставим на каждую фигуру.
 * `round` концов и стыков наследуется от `.icon` (base.css core): без них 5 символов 1Э не влезают в 1,5 КБ (D77).
 */
const STROKE_ATTRS = 'fill="none" stroke="currentColor" stroke-width="1.5"';

/** viewBox символа: поле `field` ед. по центру сетки 24 (бренды), иначе — viewBox файла */
export function viewBoxOf(viewBox: string, field?: number): string {
  if (!field) return viewBox;
  const size = Math.round(((24 * 24) / field) * 1000) / 1000;
  const off = Math.round(((24 - size) / 2) * 1000) / 1000;
  return `${off} ${off} ${size} ${size}`;
}

/** `<symbol id="i-{name}">` — атрибуты фигур в исходном порядке, без пробелов между тегами; `field` — поле бренда */
export function symbolOf(name: string, icon: IconFile, field?: number): string {
  const body = icon.shapes
    .map(({ tag, attrs }) => {
      const a = attrs.map(([k, v]) => ` ${k}="${v}"`).join('');
      const unstroked = icon.filled || attrs.some(([k, v]) => k === 'stroke' && v === 'none');
      return `<${tag}${a}${unstroked ? '' : ' vector-effect="non-scaling-stroke"'}/>`;
    })
    .join('');
  const paint = icon.filled ? 'fill="currentColor" stroke="none"' : STROKE_ATTRS;
  return `<symbol id="i-${name}" viewBox="${viewBoxOf(icon.viewBox, field)}" ${paint}>${body}</symbol>`;
}

/** Файл символа: свой или того, чей псевдоним (`ALIAS`) */
export const fileOf = (name: IconName): IconName => ALIAS[name] ?? name;

/** Спрайт: символы в порядке ICONS; лишние и недостающие файлы — ошибка `[icon-set]` (у псевдонима файла нет) */
export function buildSprite(files: ReadonlyMap<string, string>): string {
  const need = new Set(ICONS.filter((n) => !ALIAS[n]));
  const extra = [...files.keys()].filter((n) => !need.has(n as IconName));
  const missing = [...need].filter((n) => !files.has(n));
  if (extra.length || missing.length)
    throw new Error(
      `[icon-set] ${missing.length ? `нет файлов: ${missing.join(', ')}` : ''}${extra.length ? ` лишние: ${extra.join(', ')}` : ''}`.trim(),
    );
  const symbols = ICONS.map((n) => symbolOf(n, parseIcon(files.get(fileOf(n)) as string, fileOf(n)), BRAND_FIELD[n]));
  return `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>\n`;
}

/** Символы спрайта по имени — для проверок (`[icon-set]`) и бюджета инлайна */
export function symbolsOf(sprite: string): Map<string, string> {
  return new Map([...sprite.matchAll(/<symbol id="i-([a-z0-9-]+)"[\s\S]*?<\/symbol>/g)].map((m) => [m[1] as string, m[0]]));
}
