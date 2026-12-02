// Чистые функции импорта медиа (90 §90.9, §90.15; SPEC §7.3 А5, D95): имена мастеров, боксы кропов, ключ рамы
// вида, записи манифеста сайта, проверки --check и правила бюджетов. Ввод-вывод (sharp, fs) — в import-media.mjs.
import { createHash } from 'node:crypto';
import type { Retouch, Shape } from './retouch.ts';

export const ZHK = ['vl', 'tz', 'oy', 'sl', 'sg'] as const;
export type Zhk = (typeof ZHK)[number];

/** Не попадают в site/ (90 §90.15.1): сцена, борды, рамы; видео — отдельная запись V1 */
export const SKIP_KINDS = new Set(['scene', 'board', 'frame', 'video']);

/**
 * Суффиксы кропов 90 §90.15.3 → пропорция; `og` — окно кадра OG `zhk-*` 680 × 630 правее плиты (D142 п. 3: «кадр — окно
 * 680 × 630 по `focus`», было 1,91 : 1 под плитой — видна правая 57 %)
 */
export const RATIO = {
  '21x9': 21 / 9,
  '5x3': 5 / 3,
  '16x9': 16 / 9,
  '3x2': 3 / 2,
  '4x3': 4 / 3,
  '1x1': 1,
  '4x5': 4 / 5,
  m115: 1.15,
  og: 680 / 630,
} as const;
export type BaseSuffix = keyof typeof RATIO;
/** Кропы вида по раме (90 §90.9): `win-4x3` — вьюер вида на лоте ≥ 37.5em (D142 п. 1) */
export type Suffix = BaseSuffix | 'win-21x9' | 'win-3x2' | 'win-4x3' | 'win-4x5';
export const SUFFIXES = [
  ...(Object.keys(RATIO) as BaseSuffix[]),
  'win-21x9',
  'win-3x2',
  'win-4x3',
  'win-4x5',
] as const satisfies readonly Suffix[];
const isSuffix = (s: string): s is Suffix => (SUFFIXES as readonly string[]).includes(s);

/** Допуск «пропорция кропа = пропорции мастера» — кроп и есть мастер */
const SAME_RATIO = 0.02;
/** Формы мастера, которые адресуются кропом-псевдонимом (`~3x2` у 3:2 — сам мастер; «3:2-форма» галереи, 90 §90.8.1 п. 6) */
const ALIAS: BaseSuffix[] = ['16x9', '3x2', '4x5'];

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Focus = [number, number];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Бокс кропа из мастера W × H (90 §90.15.3): по фокусу; `win-*` — фиксированный по раме вида (21x9 — полоса y 11,6–88,4 %,
 * 3x2 — центр x 0,58, 4x3 и 4x5 — по правому краю: в кадре вертикаль рамы справа, перекладина и подоконник — D142 п. 1
 * «кроп по раме», штора слева не помещается); пропорция мастера — весь мастер;
 * `zoom` — доля наибольшего бокса (по умолчанию 1); `minY` — бокс не выше этой строки мастера.
 */
export function cropBox(W: number, H: number, suffix: Suffix, [fx, fy]: Focus = [0.5, 0.5], zoom = 1, minY = 0): Box {
  const win = suffix.startsWith('win-');
  const key = (win ? suffix.slice(4) : suffix) as BaseSuffix;
  const r = RATIO[key];
  if (!r) throw new Error(`[media] неизвестный кроп ~${suffix}`);
  if (Math.abs(W / H - r) < SAME_RATIO && zoom === 1) return { x: 0, y: 0, w: W, h: H };
  // zoom < 1 — бокс меньше наибольшего (паспорт `cropZoom`, арт-дирекция): та же пропорция, позиция — по фокусу
  const [w0, h0] = W / H > r ? [H * r, H] : [W, W / r];
  const [w, h] = zoom === 1 ? [Math.round(w0), Math.round(h0)] : [Math.round(w0 * zoom), Math.round((w0 * zoom) / r)];
  if (win && key === '21x9') return { x: 0, y: clamp(Math.round(0.116 * H), 0, H - h), w, h };
  if (win && key === '3x2') return { x: clamp(Math.round(0.58 * W - w / 2), 0, W - w), y: 0, w, h };
  if (win && (key === '4x5' || key === '4x3')) return { x: W - w, y: 0, w, h };
  return { x: clamp(Math.round(fx * W - w / 2), 0, W - w), y: clamp(Math.round(fy * H - h / 2), minY, H - h), w, h };
}

/**
 * Верх исходной области мастера, достроенного небом сверху (`importRetouch.skyTop`: s новых строк на строку исходника —
 * доля s / (1 + s)), плюс `SKY_SEAM` строк на ядро ресайза; 0 — неба нет
 */
export const SKY_SEAM = 3;
export const skyTopRow = (H: number, skyTop?: number) => (skyTop ? Math.ceil((H * skyTop) / (1 + skyTop)) + SKY_SEAM : 0);

/**
 * Достроенное небо нужно только местам, где над кадром шапка (hero — кроп мест `PLACES`, мастер) и окну OG: оно во всю
 * высоту картинки 630 рядом с вордмарком и именем — над кровлей воздух, а не обрез (D142 п. 3); прочие кропы режутся из
 * исходной области кадра (ревью r3 P2-1): обложка `~16x9` — исходный кадр, `~4x3`, `~4x5`, `~1x1`, `~5x3` — с тем же
 * передним планом, что до неба
 */
export const needsSky = (s: Suffix) => s === 'og' || PLACES.some((p) => p.crop === s);

/** Масштаб кропа, при котором наибольший бокс пропорции `s` помещается ниже строки `minY` */
export function zoomBelow(W: number, H: number, s: Suffix, minY: number): number {
  const r = RATIO[(s.startsWith('win-') ? s.slice(4) : s) as BaseSuffix];
  const w0 = W / H > r ? H * r : W;
  return Math.min(1, ((H - minY) * r) / w0);
}

/** Фокус мастера → в координатах кропа (90 §90.15.2), доли 0…1 с точностью 0,001 */
export function focusInCrop([fx, fy]: Focus, W: number, H: number, b: Box): Focus {
  return [round3(clamp((fx * W - b.x) / b.w, 0, 1)), round3(clamp((fy * H - b.y) / b.h, 0, 1))];
}

/** Пропорция кадра совпадает с суффиксом — кроп не режется, `src` = мастер */
export const isWhole = (W: number, H: number, b: Box) => b.x === 0 && b.y === 0 && b.w === W && b.h === H;

// ── Объёмы кадра и сдвиг кропа (ревью media r1 P1-1, P2-1) ──

/** Видимая часть корпуса по x, доли мастера: [x0, x1] */
export type Span = readonly [number, number];
/**
 * Объёмы из паспорта кадра (`media/manifest.json` → `volumes`): `main` — главный корпус, в кропе целиком с полем;
 * `near` — ближние корпуса: в кропе целиком, вне кропа или видны не меньше доли его ширины (дальние в дымке не входят)
 */
export interface Volumes {
  main?: Span;
  /** Верх главного объёма (кровля, карниз), доля высоты мастера: кровля видна в боксах hero (ревью r1 10.11 P2-1) */
  top?: number;
  near?: readonly Span[];
}
/**
 * Поле у главного объёма (доля ширины кропа); обрубок у края кропа — не меньше `sliver` ширины кропа. Кулиса — корпус
 * у края мастера: годна и тогда, когда в кропе осталось ≥ `wingKeep` её ширины (симметричная рамка двора 4:3)
 */
export const VOLUME_RULE = { mainPad: 0.025, sliver: 0.15, wingKeep: 0.5 } as const;

// ── Места hero и OG (30 §30.1 п. 2–3, §30.9.4, §30.13.1, §30.16.3; ревью r1 10.11 P2-1, P2-2, ревью r2 P1-1, P2-1) ──

/**
 * Бокс места hero, px CSS: кадр `w × h` под прозрачной шапкой `header` (30 §30.1 п. 2: шапка — над небом); `plate` — доля
 * ширины бокса под плитой слева (T03 ≥ 64em, 30 §30.1 п. 3 «дом в правых 60 %»). Высота — по `hero.css` complex:
 * < 64em `clamp(13rem, 50svh − 52px, 87vw)`, ≥ 64em ЖК — не ниже `100vw · 9/21`, главная — `max(640px, 88svh)`; `svh` —
 * окна браузера с панелями (Safari, Chrome), а не окна Playwright без них
 */
export interface PlaceBox {
  w: number;
  h: number;
  header: number;
  plate?: number;
  /** устройство и окно, откуда бокс */
  at: string;
}
/** Место кадра hero: кроп брейкпоинта (null — сам мастер), кадры места (нет — любой EXT), худшие реальные боксы */
export interface Place {
  place: string;
  crop: Suffix | null;
  frames?: readonly string[];
  boxes: readonly PlaceBox[];
}
/** `--header-h` core: < 64em — 56, ≥ 64em — 72 */
const HEADER = { mob: 56, desk: 72 } as const;
export const PLACES: readonly Place[] = [
  {
    place: 'hero < 37.5em',
    crop: 'm115',
    boxes: [
      { w: 375, h: 222, header: HEADER.mob, at: 'iPhone SE, Safari: svh 548' },
      { w: 375, h: 208, header: HEADER.mob, at: 'пол 13rem: svh ≤ 520 (встроенный браузер)' },
      { w: 320, h: 232, header: HEADER.mob, at: '320 × 568' },
      { w: 390, h: 280, header: HEADER.mob, at: 'iPhone 14, Safari: svh 664' },
      { w: 430, h: 317, header: HEADER.mob, at: 'iPhone Pro Max, Safari: svh 738' },
    ],
  },
  {
    place: 'hero 37.5–64em',
    crop: '3x2',
    boxes: [
      { w: 800, h: 548, header: HEADER.mob, at: 'Galaxy Tab, Chrome: svh 1200 — бокс уже 3 : 2, кадр по высоте целиком' },
      { w: 744, h: 478, header: HEADER.mob, at: 'iPad mini, Safari: svh 1060' },
      { w: 768, h: 398, header: HEADER.mob, at: '768 × 900' },
      { w: 900, h: 397, header: HEADER.mob, at: '900 × 898' },
      { w: 932, h: 208, header: HEADER.mob, at: 'iPhone Pro Max альбомом: пол 13rem' },
    ],
  },
  // T03 ≥ 80em: плита 5/12 контейнера, бокс — не ниже 21 : 9 и не ниже плиты (у каждого ЖК своя высота текста):
  // от 21 : 9 (кроп виден целиком, плита режет его в одном месте) до высокой плиты (видна полоса кропа по фокусу x).
  // 64–80em (плита 6/12, 1024: 0,49 ширины) — не здесь: дом правее плиты там не помещается ни при каком кропе 21 : 9,
  // это раскладка complex (переслано ревью r3)
  {
    place: 'hero T03 ≥ 64em',
    crop: '21x9',
    boxes: [
      { w: 1280, h: 714, header: HEADER.desk, plate: 0.414, at: '1280 × 800: плита 64–530' },
      { w: 1440, h: 792, header: HEADER.desk, plate: 0.415, at: '1440 × 900, высокая плита: 64–597' },
      { w: 1440, h: 676, header: HEADER.desk, plate: 0.415, at: '1440 × 900: плита 64–597' },
      { w: 1536, h: 688, header: HEADER.desk, plate: 0.415, at: '1536 × 864: плита 64–637' },
      { w: 1600, h: 686, header: HEADER.desk, plate: 0.413, at: '1600 × 900: бокс = 21 : 9, плита 80–661' },
      { w: 1920, h: 823, header: HEADER.desk, plate: 0.428, at: '1920 × 1080: бокс = 21 : 9, контейнер 1440 — плита 240–821' },
    ],
  },
  // T01 ≥ 64em — мастер `vl-EXT` (30 §30.9.4, 90 §90.2): фокус записи мастера — фокус кадра, место его только проверяет
  {
    place: 'hero T01 ≥ 64em',
    crop: null,
    frames: ['vl-EXT'],
    boxes: [
      { w: 1024, h: 676, header: HEADER.desk, at: 'iPad альбомом: 88svh' },
      { w: 1536, h: 640, header: HEADER.desk, at: '1536 × 864, Chrome: пол 640px' },
      { w: 1920, h: 827, header: HEADER.desk, at: '1920 × 1080, Chrome: 88svh' },
    ],
  },
];
/**
 * Кровля — ниже шапки и верхних `sky` бокса с полем `roofPad` высоты бокса (30 §30.1 п. 2: шапка над небом, верх 22 %
 * кадра); главный объём — правее плиты с полем `platePad` ширины бокса. `step` — шаг `object-position` в шаблоне (классы
 * complex `*--fy{0…100}`: inline style запрещён) — фокус записи годен и после округления к шагу
 */
export const PLACE_RULE = { sky: 0.22, roofPad: 0.025, platePad: 0.025, step: 0.25 } as const;

/** Места кропа `s` (null — мастер) для кадра `id` (нет — любого) */
export const placesOf = (s: Suffix | null, id?: string) =>
  PLACES.filter((p) => p.crop === s && (!p.frames || !id || p.frames.includes(id)));
/** Доля высоты бокса, выше которой кровли быть не должно */
export const roofLine = (p: PlaceBox) => Math.max(p.header / p.h, PLACE_RULE.sky) + PLACE_RULE.roofPad;
/** Фокус после шага шаблона: complex округляет к ближайшему (`ty` — вниз; ближайший не ниже) */
export const stepOf = (f: number) => Math.round(f / PLACE_RULE.step + 1e-9) * PLACE_RULE.step;

/** Пределы кровли места для бокса кропа: `y` — наибольший b.y мастера, `fy` — наибольший y фокуса */
interface Limits {
  y?: number;
  fy?: number;
}
/**
 * Пределы кровли мест кропа `s` в мастере W × H. Бокс места уже кропа (`k` ≥ 1) — кадр виден по высоте целиком, кровля
 * в кадре — `topC`, фокус её не двигает: `y` — сдвиг бокса кропа вверх. Шире — видна полоса `k` высоты кропа с верхом
 * `fy · (1 − k)`: кровля ниже линии при `fy ≤ (topC − line · k) / (1 − k)`, а при `fy = 0` — если `topC ≥ line · k`
 * (это и есть предел `y`)
 */
function placeLimits(s: Suffix | null, H: number, b: Box, v: Volumes, id?: string): Limits {
  const out: Limits = {};
  if (v.top === undefined) return out;
  const rc = b.w / b.h;
  const topC = (v.top * H - b.y) / b.h;
  const min = (a: number | undefined, x: number) => (a === undefined ? x : Math.min(a, x));
  for (const place of placesOf(s, id))
    for (const p of place.boxes) {
      const line = roofLine(p);
      const k = Math.min(1, rc / (p.w / p.h)); // доля высоты кропа в боксе
      out.y = min(out.y, v.top * H - line * k * b.h);
      if (k < 1) out.fy = min(out.fy, (topC - line * k) / (1 - k));
    }
  return out;
}

const AT_EDGE = 0.002;
/** Допуск замера края корпуса по паспорту (±0,003): край кропа ставится не ближе 0,004 мастера к стене соседа */
const EDGE_PAD = 0.004;

// ── Плита hero T03 (ревью r3 P1-1, P2-5) ──

/** Бокс показывает кроп целиком, если скрыто не больше 1 % его ширины (21 : 9 браузера — 1600 × 686 при кропе 2560 × 1097) */
const WHOLE = 0.99;
/** Боксы мест кропа `s` с плитой: только они проверяют плиту */
const plateBoxes = (s: Suffix | null, id?: string) => placesOf(s, id).flatMap((p) => p.boxes.filter((x) => x.plate !== undefined));

/**
 * Плита бокса `p` при фокусе x записи: видна полоса кропа `[a, a + k]` (доли ширины кропа; `k` = 1 — бокс не уже кропа,
 * виден весь кроп, и фокус ничего не двигает). Главный объём — правее кромки плиты с полем и целиком в полосе; сосед,
 * которого режет кромка, — под плитой целиком или виден не меньше `sliver` ширины бокса (как у края кропа, ревью r2 P2-1) —
 * в боксах не уже кропа: там рез — свойство кропа; в боксах уже него рез двигает высота плиты complex (решение 34)
 */
function plateIssuesAt(p: PlaceBox, W: number, b: Box, v: Volumes, fx: number): string[] {
  if (p.plate === undefined || !v.main) return [];
  const out: string[] = [];
  const k = Math.min(1, p.w / p.h / (b.w / b.h));
  const a = fx * (1 - k);
  const edge = a + p.plate * k;
  const pad = PLACE_RULE.platePad * k;
  const at = `${p.w} × ${p.h} (плита ${p.plate})`;
  const inCrop = (x: number) => (x * W - b.x) / b.w;
  const [m0, m1] = [inCrop(v.main[0]), inCrop(v.main[1])];
  if (m0 < edge + pad - 1e-9) out.push(`главный объём с ${m0.toFixed(3)} кропа под плитой ${at}: кромка ${edge.toFixed(3)} + поле`);
  if (k < 1 && m1 > a + k - pad + 1e-9) out.push(`главный объём до ${m1.toFixed(3)} кропа за правым краем бокса ${at}`);
  if (k >= WHOLE)
    for (const s of v.near ?? []) {
      const [n0, n1, ep] = [inCrop(s[0]), inCrop(s[1]), (EDGE_PAD * W) / b.w];
      if (n0 - ep >= edge) continue; // кромка его не режет
      const seen = Math.min(n1 + ep, 1) - edge;
      if (seen <= 0 || seen >= VOLUME_RULE.sliver) continue;
      // сосед стена к стене с главным (`sl` К2): полоса у кромки не шире двух полей — поле главного, не обрубок
      if (Math.abs(s[1] - v.main[0]) <= EDGE_PAD && seen <= 2 * PLACE_RULE.platePad + ep) continue;
      const raw = Math.max(0, Math.min(n1, 1) - edge);
      out.push(`обрубок ${s.join('–')} у кромки плиты ${at}: ${Math.round(raw * 100)} % ширины < ${VOLUME_RULE.sliver * 100} %`);
    }
  return out;
}
/** Нарушения плиты всех боксов места при фокусе x записи — и после шага шаблона */
const plateAt = (boxes: readonly PlaceBox[], W: number, b: Box, v: Volumes, fx: number) =>
  boxes.flatMap((p) => plateIssuesAt(p, W, b, v, fx));
const plateOk = (boxes: readonly PlaceBox[], W: number, b: Box, v: Volumes, fx: number) =>
  !plateAt(boxes, W, b, v, fx).length && !plateAt(boxes, W, b, v, stepOf(fx)).length;
/** Сетка фокуса x для поиска годного: шаг 0,005 — точнее не нужно (шаг шаблона 25 %) */
const FX_GRID = Array.from({ length: 201 }, (_, i) => i / 200);

/**
 * Фокус записи кропа (доли кропа) под места `PLACES`: y — не ниже предела кровли; x — ближайший, при котором плита
 * годна во всех боксах; и то и другое — и после шага шаблона (`stepOf`): иначе — шаг внутри предела. Невыполнимо —
 * фокус прежний, `placeIssues` назовёт нарушение. Без объёмов или места — фокус как есть; у мастера (T01) фокус кадра
 * не трогаем — только проверка
 */
export function placeFocus(s: Suffix, W: number, H: number, b: Box, f: Focus, v?: Volumes): Focus {
  if (!v || !placesOf(s).length) return f;
  let [fx, fy] = f;
  const { fy: L } = placeLimits(s, H, b, v);
  const { step } = PLACE_RULE;
  if (L !== undefined && L >= 0) {
    fy = Math.min(fy, L);
    if (stepOf(fy) > L + 1e-9) fy = Math.floor(L / step + 1e-9) * step;
  }
  const boxes = plateBoxes(s);
  if (boxes.length && v.main && !plateOk(boxes, W, b, v, fx)) {
    const near = [...FX_GRID].sort((x, y) => Math.abs(x - fx) - Math.abs(y - fx));
    const ok = near.find((x) => plateOk(boxes, W, b, v, x));
    if (ok !== undefined) fx = ok;
  }
  return [round3(fx), round3(fy)];
}

/**
 * Нарушения мест кропа `s` (null — мастер кадра `id`): кровля под шапкой или в верхних 22 % (`[crop-roof]`); главный
 * объём под плитой hero T03, обрубок соседа у кромки плиты (`[crop-plate]`) — «при любом фокусе», если ни один x фокуса не
 * спасает (бокс не уже кропа: виден весь кроп). Окно OG (D142 п. 3) плитой не закрыто — его держит правило объёмов
 */
export function placeIssues(s: Suffix | null, W: number, H: number, b: Box, v: Volumes, focus: Focus, id?: string): string[] {
  const out: string[] = [];
  const name = placesOf(s, id)
    .map((p) => p.place)
    .join(', ');
  const lim = placeLimits(s, H, b, v, id);
  const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
  if (lim.y !== undefined && b.y > lim.y + 0.5)
    out.push(
      `[crop-roof] кровля ${pct((v.top! * H - b.y) / b.h)} кадра — под шапкой или в верхних ${PLACE_RULE.sky * 100} % бокса ${name} при любом фокусе (y кропа ${b.y} > ${Math.floor(lim.y)}: выше кроп или небо importRetouch.skyTop)`,
    );
  else if (lim.fy !== undefined && (focus[1] > lim.fy + 1e-3 || stepOf(focus[1]) > lim.fy + 1e-3))
    out.push(`[crop-roof] кровля под шапкой ${name}: fy ${focus[1]} (шаг ${stepOf(focus[1])}) > ${lim.fy.toFixed(3)}`);
  const boxes = plateBoxes(s, id);
  if (boxes.length && v.main && !plateOk(boxes, W, b, v, focus[0])) {
    const any = FX_GRID.some((x) => plateOk(boxes, W, b, v, x));
    const why = [...new Set([...plateAt(boxes, W, b, v, focus[0]), ...plateAt(boxes, W, b, v, stepOf(focus[0]))])].join('; ');
    out.push(
      any
        ? `[crop-plate] ${name} при fx ${focus[0]} (шаг ${stepOf(focus[0])}): ${why}`
        : `[crop-plate] ${name} при любом фокусе (cropZoom или сдвиг кропа): ${why}`,
    );
  }
  return out;
}

/** Нарушения правила объёмов для бокса кропа; пусто — кроп годен */
export function volumeIssues(W: number, b: Box, v: Volumes): string[] {
  const [l, r, cw] = [b.x / W, (b.x + b.w) / W, b.w / W];
  const share = (x: number) => `${Math.round((x / cw) * 100)} %`;
  const out: string[] = [];
  if (v.main) {
    const pad = VOLUME_RULE.mainPad * cw;
    if (v.main[0] - l < pad - 1e-9 || r - v.main[1] < pad - 1e-9)
      out.push(`главный объём ${v.main.join('–')} не целиком в ${l.toFixed(3)}–${r.toFixed(3)}`);
  }
  for (const s of v.near ?? []) {
    const seen = Math.min(s[1] + EDGE_PAD, r) - Math.max(s[0] - EDGE_PAD, l);
    if (seen <= 0 || (s[0] >= l - 1e-9 && s[1] <= r + 1e-9) || seen >= VOLUME_RULE.sliver * cw) continue;
    const wing = s[0] <= AT_EDGE || s[1] >= 1 - AT_EDGE;
    if (wing && seen >= VOLUME_RULE.wingKeep * (s[1] - s[0])) continue;
    const raw = Math.max(0, Math.min(s[1], r) - Math.max(s[0], l));
    out.push(`обрубок ${s.join('–')}: ${share(raw)} ширины < ${VOLUME_RULE.sliver * 100} %`);
  }
  return out;
}

/** Полоса по x, которую закрывает фигура (доли мастера) */
const spanOf = (sh: Shape): Span =>
  'poly' in sh
    ? [Math.min(...sh.poly.map((p) => p[0])), Math.max(...sh.poly.map((p) => p[0]))]
    : 'circle' in sh
      ? [sh.circle[0] - sh.r, sh.circle[0] + sh.r]
      : [Math.min(...sh.line.map((p) => p[0])) - sh.width / 2, Math.max(...sh.line.map((p) => p[0])) + sh.width / 2];

/**
 * Объёмы для `~og` после заливки `ogRetouch`: у ближних корпусов залитые полосы по x вычтены (корпус короче или
 * распался на части); главный объём не трогается — его заливать нельзя. Окно OG выбирает правило объёмов по ним
 */
export function ogVolumes(v: Volumes | undefined, r?: Pick<Retouch, 'fill'>): Volumes | undefined {
  if (!v?.near || !r?.fill?.length) return v;
  let near: Span[] = [...v.near];
  for (const [c, d] of r.fill.map(spanOf))
    near = near.flatMap(([a, b]): Span[] => {
      if (d <= a || c >= b) return [[a, b]];
      return (
        [
          [a, Math.min(b, c)],
          [Math.max(a, d), b],
        ] as Span[]
      ).filter(([x, y]) => y - x > 1e-9);
    });
  return { ...v, near };
}

/**
 * Нарушения бокса кропа, которые чинит сдвиг по x: правило объёмов, у кропа места с плитой (T03) — плита, которую не
 * спасает ни один фокус x
 */
function boxIssues(s: Suffix, W: number, b: Box, v: Volumes): string[] {
  const out = volumeIssues(W, b, v);
  const boxes = plateBoxes(s);
  if (boxes.length && v.main && !FX_GRID.some((x) => plateOk(boxes, W, b, v, x))) out.push('плита при любом фокусе');
  return out;
}

/**
 * Бокс кропа с учётом объёмов и мест: бокс по фокусу, если правило объёмов (у T03 — и плита) выполнено; иначе
 * ближайший к нему годный сдвиг по x (px); затем — вверх, если кровля иначе под шапкой места (`placeLimits` y).
 * Годного нет или бокс во всю ширину — по фокусу (`--check` покажет нарушение). `win-*` не двигаются. `minY` — верх
 * исходной области кадра (небо `skyTop` — только местам, которым оно нужно)
 */
export function fitBox(W: number, H: number, suffix: Suffix, focus: Focus, v?: Volumes, zoom = 1, minY = 0): Box {
  let b = cropBox(W, H, suffix, focus, zoom, minY);
  if (!v || suffix.startsWith('win-')) return b;
  if (b.w < W && boxIssues(suffix, W, b, v).length) {
    search: for (let d = 1; d <= W - b.w; d++)
      for (const x of [b.x - d, b.x + d])
        if (x >= 0 && x <= W - b.w && !boxIssues(suffix, W, { ...b, x }, v).length) {
          b = { ...b, x };
          break search;
        }
  }
  const y = placeLimits(suffix, H, b, v).y;
  if (y !== undefined && b.y > y) b = { ...b, y: Math.max(0, Math.floor(y)) };
  return b;
}

/** Сдвиг бокса против бокса по фокусу мастера — в имени кропа (`.x{X}y{Y}`): `--crops` режет по одной записи */
export function originOf(src: string): { x: number; y: number } | null {
  const m = /\.x(\d+)y(\d+)\.[0-9a-f]{8}\.jpg$/.exec(src);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

// ── Имена мастеров (90 §90.15.1) ──

const SLUG: Record<string, string> = {
  EXT: 'fasad',
  AER: 'aerosemka',
  YARD: 'dvor',
  LOBBY: 'holl',
  POOL: 'basseyn',
  INT1: 'kuhnya-gostinaya',
  INT2: 'spalnya',
  'FIN-pre': 'otdelka-predchistovaya',
  'FIN-final': 'otdelka-chistovaya',
  'FIN-shell': 'bez-otdelki',
  DET: 'detal-fasada',
  TH: 'taunhausy',
  ROOF: 'terrasa-doma-na-kryshe',
  PIER: 'pirs',
  OFFICE: 'ofis-prodazh',
  MAKET: 'maket',
  PARK: 'parking',
  STOR: 'kladovye',
  COM: 'kommercheskoe-pomeshchenie',
  KEYS: 'klyuchi',
};
const VIEW_SIDE: Record<string, string> = {
  valley: 'na-dolinu',
  meadow: 'na-lug',
  yard: 'vo-dvor',
  water: 'na-vodu',
  forest: 'na-les',
  street: 'na-ulicu',
  ravine: 'na-ovrag',
  park: 'na-park',
};
const VIEW_BAND: Record<string, string> = {
  low: 'nizhnie-etazhi',
  mid: 'srednie-etazhi',
  high: 'verhnie-etazhi',
  roof: 'iz-doma-na-kryshe',
};

/** `tz-VIEW-water-low` → `vid-na-vodu-nizhnie-etazhi`; `G-OFFICE` → `ofis-prodazh`; неизвестный id — ошибка */
export function slugOf(id: string): string {
  const rest = id.replace(/^(?:vl|tz|oy|sl|sg|G)-/, '');
  const view = /^VIEW-([a-z]+)-([a-z]+)$/.exec(rest);
  if (view) {
    const [side, band] = [VIEW_SIDE[view[1] ?? ''], VIEW_BAND[view[2] ?? '']];
    if (side && band) return `vid-${side}-${band}`;
  }
  const build = /^BUILD-([1-4])$/.exec(rest);
  if (build) return `hod-stroitelstva-${build[1]}`;
  const s = SLUG[rest];
  if (!s) throw new Error(`[media] нет slug для «${id}» (90 §90.15.1)`);
  return s;
}

/** Путь мастера от site/: `src/assets/media/{zhkSlug}/{zhkSlug}-{slug}.jpg`, общие — `obshchee/okoem-{slug}.jpg` */
export function masterSrc(id: string, zhk: Zhk | null, slugs: Record<Zhk, string>): string {
  if (!zhk) return `src/assets/media/obshchee/okoem-${slugOf(id)}.jpg`;
  const z = slugs[zhk];
  if (!z) throw new Error(`[media] нет slug ЖК «${zhk}» в projects.yaml`);
  return `src/assets/media/${z}/${z}-${slugOf(id)}.jpg`;
}

/**
 * Шумоподавление до бюджета (90 §90.15.3: «grain 0 или median 3»). Мастер вида — ступени плиты до композита
 * (крупный `~win-21x9` и есть почти весь мастер); прочие мастера не трогаем — рецепт получает только кроп,
 * не влезший в своё место (на 540w разницы не видно, мастер в B04 остаётся резким).
 */
export const DENOISE = {
  d0: {},
  m3: { median: 3 },
  m3s: { median: 3, blur: 0.5 },
  m3b8: { median: 3, blur: 0.8 },
  m5: { median: 5 },
  m5s: { median: 5, blur: 0.6 },
} as const satisfies Record<string, { median?: number; blur?: number }>;
export type Recipe = keyof typeof DENOISE;
/**
 * Ступень мастера: рецепт шумоподавления или длинная сторона меньше 2560 (90 §90.14: «≤ 2560»). Фото (не вид) сначала
 * уменьшаем, потом шумим: лайтбокс T13 смотрят 1 : 1 — median 3 и blur 0,6 стирают кирпич и листву (ревью r1 perf
 * P1-1, сравнение `sg-TH` 100 % в docs/zones/media.md), а мастер 2304 при 2560-px экране тянется лишь ×1,1
 */
export const LONG = { s2432: 2432, s2304: 2304 } as const;
export type Level = Recipe | keyof typeof LONG;
export const MASTER_LADDER: Readonly<Record<'view' | 'photo', readonly Level[]>> = {
  view: ['d0', 'm3', 'm3s', 'm5', 'm5s'],
  photo: ['d0', 's2432', 's2304', 'm3', 'm5'],
};
export const longOf = (level: string): number => LONG[level as keyof typeof LONG] ?? 2560;
export const CROP_LADDER: readonly Recipe[] = ['m3', 'm3b8', 'm5'];
const isRecipe = (s: string): s is Recipe => s in DENOISE;

/** JPEG мастера и кропа (90 §90.14): q85 4:4:4 mozjpeg — общий для импорта, `--crops` и замеров `--budget` */
export const CROP_JPEG = { quality: 85, chromaSubsampling: '4:4:4', mozjpeg: true } as const;
/** Параметры кодирования кропа — часть имени файла: другая версия кодека даёт другой файл в общем кеше */
export const CROP_CODEC = `jpeg-q${CROP_JPEG.quality}-${CROP_JPEG.chromaSubsampling.replaceAll(':', '')}-moz-v1`;
const sha8 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);

/**
 * Кроп в общем кеше worktree (60 §60.6 п. 5: имя от содержимого, плоская папка — glob `lib/images`):
 * `.cache/media-crops/{имя мастера}-{suffix}[.{рецепт}][.x{X}y{Y}].{h8}.jpg`, h8 — от sha256 мастера, бокса, рецепта
 * и кодека; `.x…y…` — только у бокса, сдвинутого с фокуса мастера (`fitBox`, `cropFocus`). Имя — единственный
 * носитель рецепта и сдвига: `--crops` воспроизводит файл по одной записи манифеста.
 */
export function cropSrc(master: string, suffix: Suffix, sha256: string, b: Box, recipe?: Recipe, shifted = false): string {
  const name =
    master
      .split('/')
      .pop()
      ?.replace(/(?:\.[0-9a-f]{8})?\.jpg$/, '') ?? ''; // у плейсхолдера — без его хеша
  const r = recipe && recipe !== 'd0' ? recipe : '';
  const h8 = sha8(`${sha256}|${suffix}|${b.x},${b.y},${b.w},${b.h}|${r}|${CROP_CODEC}`);
  return `.cache/media-crops/${name}-${suffix}${r ? `.${r}` : ''}${shifted ? `.x${b.x}y${b.y}` : ''}.${h8}.jpg`;
}

/** Рецепт кропа из его `src` (нет — d0) */
export function recipeOf(src: string): Recipe {
  const r = /\.([a-z][a-z0-9]*)(?:\.x\d+y\d+)?\.[0-9a-f]{8}\.jpg$/.exec(src)?.[1];
  return r && isRecipe(r) ? r : 'd0';
}

/**
 * Двойники кропов в `.cache/media-crops/`: файл не из манифеста с тем же h8, что у кропа манифеста, — те же байты под
 * прежним именем (мастер переехал: `G-COM` из `obshchee/` в `tihiy-zaton/`, ревью сайта r1). Rollup склеивает одинаковые
 * ассеты под первым именем, и в dist уходит имя вне манифеста (`[iptc-manifest]`); `--crops` их удаляет
 */
export function cropTwins(files: readonly string[], used: readonly string[]): string[] {
  const h8 = (f: string) => /\.([0-9a-f]{8})\.jpg$/.exec(f)?.[1];
  const names = new Set(used.map((u) => u.split('/').pop()));
  const hashes = new Set(used.map(h8).filter(Boolean));
  return files.filter((f) => !names.has(f) && hashes.has(h8(f)));
}

/** Бокс кропа `{id}~{suffix}` по записям манифеста: сдвиг из имени или бокс по фокусу мастера */
export function boxOfRecord(master: Pick<SiteRecord, 'w' | 'h' | 'focus'>, suffix: Suffix, crop: Pick<SiteRecord, 'w' | 'h' | 'src'>): Box {
  const o = originOf(crop.src);
  return o ? { ...o, w: crop.w, h: crop.h } : cropBox(master.w, master.h, suffix, master.focus);
}

// ── Рама вида (90 §90.9) ──

/** Рама по ЖК: premium — `vl`, `sl`; business — прочие */
export const frameOf = (zhk: Zhk) => (zhk === 'vl' || zhk === 'sl' ? 'G-FRAME-premium' : 'G-FRAME-business');

const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Ключ стекла: k = smoothstep(40, 100, G − max(R, B)) */
export const keyAlpha = (r: number, g: number, b: number) => smoothstep(40, 100, g - Math.max(r, b));

/** Маска ключа рамы (0…255) по RGB(A) буферу; растушёвку 1,5 px делает sharp */
export function keyMask(frame: Uint8Array, w: number, h: number, ch: number): Uint8Array {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = Math.round(255 * keyAlpha(frame[i * ch] ?? 0, frame[i * ch + 1] ?? 0, frame[i * ch + 2] ?? 0));
  return m;
}

/** out = plate × k + frame′ × (1 − k); despill G′ = min(G, max(R, B)) там, где k > 0 (RGB, 3 канала) */
export function blend(plate: Uint8Array, frame: Uint8Array, mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const k = (mask[i] ?? 0) / 255;
    const [r, g, b] = [frame[i * 3] ?? 0, frame[i * 3 + 1] ?? 0, frame[i * 3 + 2] ?? 0];
    const gf = k > 0 ? Math.min(g, Math.max(r, b)) : g;
    out[i * 3] = Math.round((plate[i * 3] ?? 0) * k + r * (1 - k));
    out[i * 3 + 1] = Math.round((plate[i * 3 + 1] ?? 0) * k + gf * (1 - k));
    out[i * 3 + 2] = Math.round((plate[i * 3 + 2] ?? 0) * k + b * (1 - k));
  }
  return out;
}

// ── Манифест сайта (§7.3 А5) ──

/** Запись кадра или кропа: ровно поля канона, ключи по алфавиту */
export interface SiteRecord {
  ai: boolean;
  alt: string;
  caption: string | null;
  dominant: string;
  focus: Focus;
  h: number;
  horizonY: number | null;
  kind: string;
  placeholder: boolean;
  sha256: string | null;
  src: string;
  w: number;
  zhk: Zhk | null;
}
export type SiteManifest = Record<string, SiteRecord>;

/** Кадр факта `media/manifest.json` (поля, которые читает импорт) */
export interface FactFrame {
  id: string;
  zhk: Zhk | null;
  kind: string;
  tier: 'A' | 'B' | 'C';
  status: string;
  file: string | null;
  w: number | null;
  h: number | null;
  sha256?: string;
  alt: string;
  caption: string | null;
  focus: Focus;
  horizonY: number | null;
  crops: string[];
  use?: string[];
  /** Паспорт: объёмы для правила кропов (ревью media r1 P1-1) */
  volumes?: Volumes;
  /** Паспорт: фокус кропа поверх фокуса мастера (арт-дирекция; правило объёмов всё равно действует) */
  cropFocus?: Partial<Record<Suffix, Focus>>;
  /** Паспорт: доля наибольшего бокса кропа (0 < z ≤ 1) — кадрирование плотнее (арт-дирекция места) */
  cropZoom?: Partial<Record<Suffix, number>>;
  /** Паспорт: ретушь исходника при импорте (заливка областей, небо сверху) — retouch.ts; `retouch` — журнал правок АД */
  importRetouch?: Retouch;
  /**
   * Паспорт: заливка только в OG (make-og, фигуры — доли мастера): полоса соседа у края окна, которую не спрятать
   * кадрированием (ревью r2 P2-1); правило объёмов окна считает залитое по x закрытым (`ogVolumes`)
   */
  ogRetouch?: Pick<Retouch, 'fill'>;
  /** Паспорт: тот же вид, что у другого кадра (виды с соседних высот) — лента и T13 показывают одну плиту на пару */
  sameAs?: string;
}

/** Мастер после экспорта: размеры, sha256 файла (у плейсхолдера — null), доминанта */
export interface Master {
  src: string;
  w: number;
  h: number;
  sha256: string | null;
  dominant: string;
  placeholder?: boolean;
}

/** XMP мастера и кропа (90 §90.14): IPTC DigitalSourceType + метка импорта в dc:source; без дат — файл детерминирован */
export const IPTC_AI = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
export function xmpPacket(mark: string): string {
  const esc = mark.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return (
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:dc="http://purl.org/dc/elements/1.1/"' +
    ` Iptc4xmpExt:DigitalSourceType="${IPTC_AI}"><dc:source>${esc}</dc:source></rdf:Description></rdf:RDF></x:xmpmeta>`
  );
}

/** Суффиксы кропов кадра: из шот-листа + псевдоним формы мастера (без дублей, в порядке SUFFIXES) */
export function cropsOf(f: Pick<FactFrame, 'id' | 'crops'>, W: number, H: number): Suffix[] {
  const set = new Set<Suffix>();
  for (const c of f.crops) {
    if (!isSuffix(c)) throw new Error(`[media] ${f.id}: кроп ~${c} вне 90 §90.15.3`);
    set.add(c);
  }
  for (const a of ALIAS) if (Math.abs(W / H - RATIO[a]) < SAME_RATIO) set.add(a);
  return SUFFIXES.filter((s) => set.has(s));
}

/**
 * Фокус и бокс кропа кадра: `cropFocus` паспорта или фокус мастера, затем правило объёмов (`fitBox`); у мастера
 * с небом сверху кроп места без шапки — из исходной области (`needsSky`): ниже неба, масштаб — чтобы поместился
 */
export function cropPlan(
  f: Pick<FactFrame, 'focus' | 'volumes' | 'cropFocus' | 'cropZoom' | 'ogRetouch' | 'importRetouch'>,
  W: number,
  H: number,
  s: Suffix,
): { box: Box; focus: Focus; shifted: boolean } {
  const master: Focus = [round3(f.focus[0]), round3(f.focus[1])];
  const own = f.cropFocus?.[s];
  const focus: Focus = own ? [round3(own[0]), round3(own[1])] : master;
  const v = s === 'og' ? ogVolumes(f.volumes, f.ogRetouch) : f.volumes;
  const minY = s.startsWith('win-') || needsSky(s) ? 0 : skyTopRow(H, f.importRetouch?.skyTop);
  const zoom = Math.min(f.cropZoom?.[s] ?? 1, minY ? zoomBelow(W, H, s, minY) : 1);
  const box = fitBox(W, H, s, focus, v, zoom, minY);
  const plain = cropBox(W, H, s, master);
  // фокус записи (доли кропа): фокус бокса, затем места hero — кровля в боксе, дом правее плиты
  const inCrop = placeFocus(s, W, H, box, focusInCrop(focus, W, H, box), v);
  return { box, focus: inCrop, shifted: box.x !== plain.x || box.y !== plain.y || box.w !== plain.w || box.h !== plain.h };
}

/** Записи кадра и его кропов `{id}~{suffix}`: кроп — свои src, w, h, focus; остальное — от мастера; recipes — рецепты кропов */
export function recordsOf(
  f: Pick<
    FactFrame,
    | 'id'
    | 'crops'
    | 'alt'
    | 'caption'
    | 'focus'
    | 'horizonY'
    | 'kind'
    | 'zhk'
    | 'volumes'
    | 'cropFocus'
    | 'cropZoom'
    | 'ogRetouch'
    | 'importRetouch'
  >,
  m: Master,
  recipes: Partial<Record<Suffix, Recipe>> = {},
): [string, SiteRecord][] {
  const base: SiteRecord = {
    ai: true,
    alt: f.alt,
    caption: f.caption ?? null,
    dominant: m.dominant,
    focus: [round3(f.focus[0]), round3(f.focus[1])],
    h: m.h,
    horizonY: f.horizonY ?? null,
    kind: f.kind,
    placeholder: !!m.placeholder,
    sha256: m.sha256,
    src: m.src,
    w: m.w,
    zhk: f.zhk,
  };
  const out: [string, SiteRecord][] = [[f.id, base]];
  for (const s of cropsOf(f, m.w, m.h)) {
    const { box: b, focus, shifted } = cropPlan(f, m.w, m.h, s);
    const src = isWhole(m.w, m.h, b) ? m.src : cropSrc(m.src, s, m.sha256 ?? m.src, b, recipes[s], shifted);
    out.push([`${f.id}~${s}`, { ...base, focus, h: b.h, src, w: b.w }]);
  }
  return out;
}

/** Ключи верхнего уровня по алфавиту (кодовые точки — без локали), поля записи — тоже */
export function sortManifest(m: SiteManifest): SiteManifest {
  const keys = Object.keys(m).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(
    keys.map((k) => [k, Object.fromEntries(Object.entries(m[k] as SiteRecord).sort(([a], [b]) => (a < b ? -1 : 1)))]),
  ) as SiteManifest;
}

/** Мастер кропа: `tz-EXT~m115` → `tz-EXT` */
export const masterId = (key: string) => key.split('~')[0] ?? key;
export const suffixOf = (key: string): Suffix | null => {
  const s = key.split('~')[1];
  return s && isSuffix(s) ? s : null;
};

// ── --check (90 §90.15.2 п. 3, §90.15.4, D80) ──

/** Префикс `alt` по виду кадра (D80, `[ai-alt]`) */
export function altPrefix(kind: string): string {
  if (kind === 'view') return 'ИИ-иллюстрация вида ';
  if (kind === 'build') return 'ИИ-изображение: ход строительства ЖК «';
  return 'ИИ-визуализация: ';
}

export interface ShotItem {
  id: string;
  zhk: Zhk | null;
  kind: string;
  tier: 'A' | 'B' | 'C';
  ratio: string;
  alt: string;
  caption: string | null;
  focus: Focus | null;
  horizonY: number | null;
  crops: string[];
  use: string[];
}

export interface CheckInput {
  site: SiteManifest;
  shots: ShotItem[];
  spent: number;
  ceiling: number;
  /** Видео, отклонённые после ретрая, с фолбэком 90 §90.11 п. 7 («hero без видео»): записи нет — гейт зелёный */
  rejectedVideo?: ReadonlySet<string>;
  /** Объёмы кадров из паспорта — правило кропов `[crop-volume]` */
  volumes?: Readonly<Record<string, Volumes | undefined>>;
  /** Заливки только в OG из паспорта — правило объёмов окна `~og` (`ogVolumes`) */
  ogRetouch?: Readonly<Record<string, Pick<Retouch, 'fill'> | undefined>>;
}

/** `[тег] текст` → `[тег] ключ: текст` */
const tagged = (e: string, key: string) => `${e.slice(0, e.indexOf(']') + 1)} ${key}:${e.slice(e.indexOf(']') + 1)}`;

/** Ошибки манифеста сайта; пустой массив — гейт зелёный */
export function checkManifest({
  site,
  shots,
  spent,
  ceiling,
  rejectedVideo = new Set(),
  volumes = {},
  ogRetouch = {},
}: CheckInput): string[] {
  const errors: string[] = [];
  const shot = new Map(shots.map((s) => [s.id, s]));
  for (const s of shots) {
    if (s.tier !== 'A') continue;
    if (s.kind === 'video' ? !site[s.id] && !rejectedVideo.has(s.id) : !SKIP_KINDS.has(s.kind) && !site[s.id])
      errors.push(`[tier-a] ${s.id}: позиция tier A не принята — в манифесте сайта нет записи`);
  }
  if (spent > ceiling) errors.push(`[credits] факт ${spent} кр. > потолка ${ceiling} (D49)`);
  for (const [key, r] of Object.entries(site)) {
    const id = masterId(key);
    const s = shot.get(id);
    if (!s) {
      errors.push(`[id] ${key}: нет позиции в шот-листе`);
      continue;
    }
    if (r.placeholder) errors.push(`[placeholder] ${key}: плейсхолдер (в main перед ревью — 0, §6.8)`);
    // <video> — aria-hidden, текст несёт постер (90 §90.15.4): alt у записи видео нет
    if (r.kind === 'video') continue;
    if (!r.alt) errors.push(`[alt] ${key}: пустой alt`);
    else if (!r.alt.startsWith(altPrefix(r.kind))) errors.push(`[ai-alt] ${key}: alt без префикса «${altPrefix(r.kind).trim()}» (D80)`);
    if (r.alt.length > 125) errors.push(`[alt] ${key}: alt ${r.alt.length} > 125 знаков`);
    const suffix = suffixOf(key);
    if (key.includes('~') && !suffix) errors.push(`[crop] ${key}: суффикс вне 90 §90.15.3`);
    const v = volumes[id];
    const m = site[id];
    if (v && suffix && m && !suffix.startsWith('win-')) {
      const b = boxOfRecord(m, suffix, r);
      const pv = suffix === 'og' ? (ogVolumes(v, ogRetouch[id]) ?? v) : v;
      for (const e of volumeIssues(m.w, b, pv)) errors.push(`[crop-volume] ${key}: ${e}`);
      for (const e of placeIssues(suffix, m.w, m.h, b, pv, r.focus, id)) errors.push(tagged(e, key));
    }
    // мастер в месте hero (T01 ≥ 64em): фокус записи — фокус кадра, место его только проверяет
    if (v && !suffix && !key.includes('~'))
      for (const e of placeIssues(null, r.w, r.h, { x: 0, y: 0, w: r.w, h: r.h }, v, r.focus, id)) errors.push(tagged(e, key));
  }
  for (const s of shots) {
    if (!site[s.id] || !s.use.includes('cover')) continue;
    // 16:9-форма — псевдоним у мастера 16:9 или кроп (мастер мог сменить пропорцию ретушью, importRetouch.skyTop)
    const need: Suffix[] = ['4x3', '1x1', '16x9'];
    for (const n of need) if (!site[`${s.id}~${n}`]) errors.push(`[cover] ${s.id}: use ∋ cover, нет ~${n} (D95 п. 3)`);
  }
  return errors;
}

// ── Бюджеты картинок (90 §90.15.3, §90.17 п. 6) ──

/**
 * Правило места: каждый кандидат пресета (кроп; null — мастер) на контрольной ширине места — самый тяжёлый вариант
 * должен влезть в предел. `presets` — имена пресетов места (`ImgPreset.name`): `IMG` core и пресеты зон (complex —
 * `components/zhk/{gallery,presets}.ts`, content — `components/content/images.ts`, convert — `components/forms/office-img.ts`);
 * сверку держит budget-presets.test.ts. `upTo` — наибольшая ширина srcset, за которую ручается правило (ряд `widths`
 * места в 90 §90.15.3): источник шире — другое место, ему нужно своё правило. `lab` — ширина, которую берёт лаборатория
 * (LH mobile 412 @1,75 по `sizes` места), если она больше контрольной. `pending` — места нет в 90 §90.15.3, предел ждёт
 * решения ядра (после D142 таких нет). lab и pending — замер с предупреждением, не ошибкой. `cover` — только кадры с
 * `use ∋ cover`, `article` — только кадры статей (`:::frame {id}` в `src/content/**`), `frames` — только эти кадры.
 * `awaits` — кроп места ещё не взял пресет зоны (просьба media): предел меряется уже сейчас, обратная сверка «кроп
 * правила берёт образец» его не ищет, пока модуль зоны его не возьмёт.
 */
export interface BudgetRule {
  place: string;
  presets: readonly string[];
  kinds: readonly string[] | '*';
  crop: Suffix | null;
  width: number;
  upTo: number;
  q: number;
  kb: number;
  lab?: number;
  cover?: true;
  article?: true;
  frames?: readonly string[];
  pending?: string;
  awaits?: string;
}
const B04 = ['aer', 'yard', 'lobby', 'amen', 'int', 'fin', 'th', 'roof', 'det', 'gen'];
const GALLERY = ['ext', 'aer', 'yard', 'lobby', 'amen', 'th', 'roof', 'det', 'int', 'fin'];
const HERO = ['heroHome', 'heroZhk'];
/** Лента GalleryStrip T03: `gallery` — пресет IMG core и `stripPreset` complex (то же имя); сетка T13 — `galleryGrid` */
const STRIP = ['gallery', 'galleryGrid'];
export const BUDGET: readonly BudgetRule[] = [
  { place: 'hero mob', presets: HERO, kinds: ['ext'], crop: 'm115', width: 768, upTo: 1080, q: 45, kb: 42 },
  { place: 'hero tab', presets: HERO, kinds: ['ext'], crop: '3x2', width: 768, upTo: 1440, q: 45, kb: 42 },
  { place: 'hero T01 desk', presets: ['heroHome'], kinds: ['ext'], crop: null, width: 1920, upTo: 2560, q: 45, kb: 150 },
  { place: 'hero T03 desk', presets: ['heroZhk'], kinds: ['ext'], crop: '21x9', width: 1920, upTo: 2560, q: 45, kb: 150 },
  { place: 'ZhkCard feature mob', presets: ['zhkFeature'], kinds: ['ext'], crop: '4x5', width: 1080, upTo: 2560, q: 50, kb: 90 },
  { place: 'ZhkCard feature tab', presets: ['zhkFeature'], kinds: ['ext'], crop: null, width: 1080, upTo: 2560, q: 50, kb: 90 },
  { place: 'ZhkCard feature desk', presets: ['zhkFeature'], kinds: ['ext'], crop: '5x3', width: 1080, upTo: 2560, q: 50, kb: 90 },
  { place: 'ZhkCard grid mob', presets: ['zhkGrid'], kinds: ['ext'], crop: '3x2', width: 540, upTo: 1440, q: 50, kb: 40, lab: 720 },
  { place: 'ZhkCard grid', presets: ['zhkGrid'], kinds: ['ext'], crop: '4x5', width: 540, upTo: 1440, q: 50, kb: 40 },
  {
    place: 'ZhkCard list · compact',
    presets: ['zhkList', 'zhkCompact'],
    kinds: ['ext'],
    crop: '3x2',
    width: 540,
    upTo: 1440,
    q: 50,
    kb: 40,
    lab: 720,
  },
  { place: 'ZhkCard menu', presets: ['zhkMenu'], kinds: ['ext'], crop: '4x3', width: 320, upTo: 640, q: 50, kb: 12 },
  { place: 'B04 / G mob', presets: ['interior'], kinds: B04, crop: '4x5', width: 1080, upTo: 1440, q: 50, kb: 160 },
  { place: 'B04 / G', presets: ['interior'], kinds: B04, crop: null, width: 1440, upTo: 1440, q: 50, kb: 160 },
  // B04 complex `textPreset` ≥ 37.5em и карточка snap-ряда < 37.5em — 3:2-форма (`~3x2`: у 3:2-мастера — он сам), то же
  // место «мастер 3:2» 90 §90.15.3 (1440w ≤ 160)
  { place: 'B04 / G 3:2', presets: ['interior'], kinds: B04, crop: '3x2', width: 1440, upTo: 1440, q: 50, kb: 160 },
  { place: 'вид mob', presets: ['view'], kinds: ['view'], crop: 'win-3x2', width: 1080, upTo: 2560, q: 50, kb: 90 },
  // вьюер вида на лоте T07/T08 ≥ 37.5em — бокс 4 : 3 (30 §30.13.4): кроп по раме `~win-4x3` [540, 755, 1080, 1510] вместо
  // `~win-21x9` под cover (×1,57 без рамы) — D142 п. 1; пресет `VIEW` lot (`components/lot/presets.ts`, имя `view`)
  {
    place: 'вид лота 4:3',
    presets: ['view'],
    kinds: ['view'],
    crop: 'win-4x3',
    width: 755,
    upTo: 1510,
    q: 50,
    kb: 50,
    awaits: 'lot',
  },
  // панорама вида в сетке T13 (`desk: 3`, complex `gridPreset`) — тот же `~win-21x9` 1440w, что у вида T12
  { place: 'вид', presets: ['view', 'galleryGrid'], kinds: ['view'], crop: 'win-21x9', width: 1440, upTo: 2560, q: 50, kb: 90 },
  // стройка B08 / T11 (90 §90.15.3: 1440w q50 ≤ 60): мастер и `~16x9` месяца-дубля (`cropZoom` 0,7, просьба complex —
  // на месте он тяжелее мастера: крупнее план). LCP T11 — complex `BUILD_LCP` q45: LH mobile по 7/12 и 100vw − 32 → 720w
  // (§6.1: ≤ 42); desktop (≤ 150, 1080w) держит правило q50 1440w ≤ 60 — вес растёт с шириной и q
  { place: 'стройка', presets: ['construction'], kinds: ['build'], crop: null, width: 1440, upTo: 1440, q: 50, kb: 60 },
  {
    place: 'стройка',
    presets: ['construction'],
    kinds: ['build'],
    crop: '16x9',
    width: 1440,
    upTo: 1440,
    q: 50,
    kb: 60,
    awaits: 'complex',
  },
  { place: 'стройка LCP', presets: ['construction'], kinds: ['build'], crop: null, width: 720, upTo: 1440, q: 45, kb: 42 },
  {
    place: 'стройка LCP',
    presets: ['construction'],
    kinds: ['build'],
    crop: '16x9',
    width: 720,
    upTo: 1440,
    q: 45,
    kb: 42,
    awaits: 'complex',
  },
  { place: 'лента · сетка T13 4:5', presets: STRIP, kinds: GALLERY, crop: '4x5', width: 540, upTo: 1080, q: 50, kb: 40, lab: 720 },
  { place: 'лента · сетка T13 3:2', presets: STRIP, kinds: GALLERY, crop: '3x2', width: 540, upTo: 720, q: 50, kb: 40 },
  { place: 'лента вид 4:5', presets: STRIP, kinds: ['view'], crop: 'win-4x5', width: 540, upTo: 1080, q: 50, kb: 40, lab: 720 },
  { place: 'лента вид 3:2', presets: STRIP, kinds: ['view'], crop: 'win-3x2', width: 540, upTo: 720, q: 50, kb: 40 },
  // B09 «Фото готового ЖК» и T24 «Сданы» (complex `photoPreset`, `builtCardPreset`, имя `photo`): snap-ряд 3:2 < 64em
  // (85 %, с 37.5em — 45 %) и 3 в ряд — место ленты T03 (90 §90.15.3, 540w ≤ 40), ряд до 1080w; LH mobile берёт 720w
  {
    place: 'фото ЖК B09 · T24',
    presets: ['photo'],
    kinds: ['ext', 'yard', 'amen', 'th'],
    crop: '3x2',
    width: 540,
    upTo: 1080,
    q: 50,
    kb: 40,
    lab: 720,
  },
  // крупные плитки сетки T13 ≥ 37.5em (2 × 2, на 2–3 колонки; complex `gridPreset` [720, 1080, 1440]) — D142 п. 2:
  // 3:2-форма (у вида — `~win-3x2`) и панорама `~21x9` 1440w ≤ 160; панорама вида `~win-21x9` — правило «вид» (≤ 90)
  { place: 'сетка T13 3:2 крупная', presets: ['galleryGrid'], kinds: GALLERY, crop: '3x2', width: 1440, upTo: 1440, q: 50, kb: 160 },
  {
    place: 'сетка T13 панорама 21:9',
    presets: ['galleryGrid'],
    kinds: GALLERY,
    crop: '21x9',
    width: 1440,
    upTo: 1440,
    q: 50,
    kb: 160,
  },
  {
    place: 'сетка T13 вид 3:2 крупная',
    presets: ['galleryGrid'],
    kinds: ['view'],
    crop: 'win-3x2',
    width: 1440,
    upTo: 1440,
    q: 50,
    kb: 160,
  },
  // мастер [1440, 2560], ширина не больше источника (sharp не увеличивает). q42 — ступень пресета места (90 §90.15.3
  // «превышение → q42»): при q50 7 мастеров из 69 тяжелее 260 (sg-TH 450, sl-YARD 436 …); LIGHTBOX — complex
  { place: 'лайтбокс T13', presets: ['lightbox'], kinds: [...GALLERY, 'view'], crop: null, width: 2560, upTo: 2560, q: 42, kb: 260 },
  { place: 'NewsCard 4:3', presets: ['cover'], kinds: '*', crop: '4x3', width: 540, upTo: 1080, q: 50, kb: 45, lab: 720 },
  // кадр офиса продаж G-OFFICE (convert `OFFICE_IMG`): полоса 21 : 9 во всю ширину контейнера ≥ 64em (до 2528w, lazy)
  // и 3:2 — полоса < 64em и карточка B14 (D142 п. 2: 1920w q50 ≤ 150, 540w ≤ 45)
  {
    place: 'офис полоса 21:9',
    presets: ['officeBand'],
    kinds: ['gen'],
    frames: ['G-OFFICE'],
    crop: '21x9',
    width: 1920,
    upTo: 2528,
    q: 50,
    kb: 150,
  },
  {
    place: 'офис 3:2',
    presets: ['officeBand', 'officeCard'],
    kinds: ['gen'],
    frames: ['G-OFFICE'],
    crop: '3x2',
    width: 540,
    upTo: 1080,
    q: 50,
    kb: 45,
    lab: 720,
  },
  // плитка ленты T21 и B16 (30 §30.9.3, content `NEWS_TILE`): < 37.5em — строка 96 × 72 (правило ниже), шире — SIZES_3
  { place: 'плитка ленты', presets: ['newsTile'], kinds: '*', crop: '4x3', width: 540, upTo: 1080, q: 50, kb: 45 },
  { place: 'OfferCard 3:2-форма', presets: [], kinds: '*', crop: '3x2', width: 540, upTo: 1080, q: 50, kb: 45 },
  { place: 'строка 96 × 72', presets: ['coverRow', 'newsTile'], kinds: '*', crop: '4x3', width: 240, upTo: 360, q: 50, kb: 12 },
  // обложка T22/T23 (content `articleCover`, q45 — LCP): 768w — контрольная LH mobile (ревью r2 perf), 1440w ≤ 120
  {
    place: 'обложка T22/T23',
    presets: ['articleCover'],
    kinds: '*',
    cover: true,
    crop: '16x9',
    width: 1440,
    upTo: 1440,
    q: 45,
    kb: 120,
  },
  {
    place: 'обложка T22/T23 LCP',
    presets: ['articleCover'],
    kinds: '*',
    cover: true,
    crop: '16x9',
    width: 768,
    upTo: 1440,
    q: 45,
    kb: 42,
  },
  // первая карточка ленты T21/T23 — LCP (content `NEWS_LEAD`, q45): LH mobile 412 @1,75 по calc(100vw − 32px) — 720w
  {
    place: 'первая карточка ленты LCP',
    presets: ['newsLead'],
    kinds: '*',
    cover: true,
    crop: '4x3',
    width: 720,
    upTo: 1440,
    q: 45,
    kb: 42,
  },
  // desktop (ревью r2 perf P2-3): LH 1350 @1 по 66vw берёт 1080w, ≥ 100em при DPR ≥ 1,5 — 1440w; меряем наибольшую —
  // предел LCP desktop §6.1 держит обе (вес растёт с шириной), как hero 1920w и обложка 1440w
  {
    place: 'первая карточка ленты LCP desk',
    presets: ['newsLead'],
    kinds: '*',
    cover: true,
    crop: '4x3',
    width: 1440,
    upTo: 1440,
    q: 45,
    kb: 150,
  },
  // раскладка `block` (T21 при n % 3 = 0, T23; content `NEWS_LEAD_BLOCK`, ревью content r3 perf P2-1): ≥ 64em бокс кадра
  // почти квадратный — кроп `~1x1` [720, 1080, 1440], предел и ширина замера — как у 4:3 того же места
  {
    place: 'первая карточка ленты LCP desk',
    presets: ['newsLead'],
    kinds: '*',
    cover: true,
    crop: '1x1',
    width: 1440,
    upTo: 1440,
    q: 45,
    kb: 150,
  },
  // кадр в тексте статьи T23a (content `ARTICLE_FRAME`, `~3x2` [360, 800, 1080, 1320], lazy) — D142 п. 2: 1320w ≤ 120.
  // Только кадры статей (`:::frame`): место не у каждого кадра с `~3x2`, как обложка — не у каждого с `~16x9`
  {
    place: 'кадр в статье T23a',
    presets: ['articleFrame'],
    kinds: '*',
    article: true,
    crop: '3x2',
    width: 1320,
    upTo: 1320,
    q: 50,
    kb: 120,
  },
];

/** AVIF с IPTC в dist (iptc-dist.sh, 90 §90.15.3 «бюджеты — после IPTC»): +517 Б на файл, замер ревью r1 */
export const IPTC_AVIF_BYTES = 517;

/** Замер: кроп (null — мастер), ширина, q, предел; lab и pending — предупреждение, не ошибка */
export interface BudgetProbe {
  suffix: Suffix | null;
  width: number;
  q: number;
  kb: number;
  place: string;
  lab?: true;
  pending?: string;
}
/** Замер-предупреждение: ширина лаборатории или место, чей предел ждёт ядро */
export const isSoft = (p: Pick<BudgetProbe, 'lab' | 'pending'>) => !!(p.lab || p.pending);

/**
 * Замеры кадра вида `kind` с кропами `crops` (правило без своего кропа у кадра — не применяется): одинаковые
 * (кроп, ширина, q) — один раз, предел — строжайший; мягкий замер (lab, pending) не дублирует обычный той же ширины
 */
export function budgetPlan(kind: string, crops: ReadonlySet<Suffix>, { cover = false, article = false, id = '' } = {}): BudgetProbe[] {
  const out = new Map<string, BudgetProbe>();
  const put = (p: BudgetProbe) => {
    const key = `${p.suffix ?? ''}@${p.width}q${p.q}`;
    const prev = out.get(key);
    if (!prev || (isSoft(prev) && !isSoft(p)) || (isSoft(prev) === isSoft(p) && p.kb < prev.kb)) out.set(key, p);
  };
  for (const r of BUDGET) {
    if (r.kinds !== '*' && !r.kinds.includes(kind)) continue;
    if ((r.cover && !cover) || (r.article && !article) || (r.frames && !r.frames.includes(id))) continue;
    if (r.crop && !crops.has(r.crop)) continue;
    const base = { suffix: r.crop, width: r.width, q: r.q, kb: r.kb, place: r.place };
    put(r.pending ? { ...base, pending: r.pending } : base);
    if (r.lab && r.lab > r.width) put({ suffix: r.crop, width: r.lab, q: r.q, kb: r.kb, place: `${r.place} · lab`, lab: true });
  }
  return [...out.values()];
}

/**
 * Замер AVIF как у `astro:assets` (sharp): ядро ресайза и effort — явно, чтобы смена любого из них меняла ключ кеша;
 * `MEASURE_V` — версия самого замера (порядок шагов, IPTC-поправка)
 */
export const MEASURE = { kernel: 'lanczos3', avif: { effort: 4 }, v: 'm2' } as const;
/** Конвейер кропа и замера: всё, от чего зависит вес, кроме байтов мастера, бокса, ширины и q */
export interface Pipeline {
  jpeg: typeof CROP_JPEG | Record<string, unknown>;
  denoise: Readonly<Record<string, { median?: number; blur?: number }>>;
  measure: typeof MEASURE | Record<string, unknown>;
}
export const PIPELINE: Pipeline = { jpeg: CROP_JPEG, denoise: DENOISE, measure: MEASURE };

/**
 * Ключ замера в кеше `--budget` (ревью r1 perf P2-2, r2 P2-2): кодирование детерминировано — те же байты мастера, бокс,
 * рецепт кропа, ширина, q, версия sharp и конвейер (JPEG промежуточного кропа, значения рецепта шумоподавления, ядро и
 * опции AVIF, версия замера) дают тот же вес. IPTC — константа в ключе: её смена пересчитывает всё
 */
export function budgetKey(
  p: { master: string; suffix: Suffix | null; box: Box | null; recipe: Recipe; width: number; q: number; codec: string },
  pipe: Pipeline = PIPELINE,
): string {
  const b = p.box ? `${p.box.x},${p.box.y},${p.box.w},${p.box.h}` : 'whole';
  // мастер целиком не режется: JPEG кропа и рецепт в его вес не входят
  const cut = p.box ? { jpeg: pipe.jpeg, denoise: pipe.denoise[p.recipe] ?? {} } : null;
  const conv = JSON.stringify({ cut, measure: pipe.measure });
  return createHash('sha256')
    .update(`${p.master}|${p.suffix ?? ''}|${b}|${p.recipe}|${p.width}|q${p.q}|${p.codec}|iptc${IPTC_AVIF_BYTES}|${conv}`)
    .digest('hex')
    .slice(0, 16);
}

// ── Весовые плейсхолдеры (90 §90.15.5, D95 п. 5) ──

/** Плановый размер мастера по пропорции шот-листа (90 §90.15.3) */
export const PH_SIZE: Record<string, [number, number]> = {
  '16:9': [2560, 1429],
  '3:2': [2528, 1696],
  '4:5': [1856, 2304],
  '1:1': [2048, 2048],
};
/** Фасады 90 §90.2; интерьер и вид — 90 §90.15.5; общие кадры G — интерьер */
const FACADE: Record<Zhk, string> = { vl: '#d9d0c1', tz: '#c9b28e', oy: '#d8c3a5', sl: '#ede6da', sg: '#a5583a' };
const INTERIOR = new Set(['int', 'fin', 'lobby', 'amen', 'gen']);
export const phColor = (kind: string, zhk: Zhk | null) =>
  kind === 'view' ? '#9fb3b8' : INTERIOR.has(kind) || !zhk ? '#d9cfc0' : FACADE[zhk];
export const PH_SKY = '#dce3e6';
/** Ячейка шума: чуть крупнее пикселя контрольной ширины, чтобы уменьшение не усреднило шум */
export const phCell = (w: number, controlWidth: number) => Math.ceil((1.25 * w) / controlWidth);

/** Контрольная ширина, качество и бюджет AVIF плейсхолдера: hero 768w ≈ 42, вид 1440w ≈ 90, прочее 540w ≈ 40 */
export const phControl = (kind: string) =>
  kind === 'ext' ? { width: 768, q: 45, kb: 42 } : kind === 'view' ? { width: 1440, q: 50, kb: 90 } : { width: 540, q: 50, kb: 40 };

/** mulberry32 от строки: детерминированный шум (seed = id) */
export function rng(seed: string): () => number {
  let a = [...seed].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0, 1779033703);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];

/**
 * RGB плейсхолдера: вертикальный градиент «небо → доминанта» + гауссов шум σ (Бокс — Мюллер). Шум — ячейками
 * `cell` px (≈ ширина мастера / контрольная ширина): иначе уменьшение до контрольной ширины его усредняет и AVIF
 * весит 1–3 КБ вместо бюджета (D118)
 */
export function phPixels(w: number, h: number, color: string, sigma: number, seed: string, cell = 1): Uint8Array {
  const [top, bottom] = [rgb(PH_SKY), rgb(color)];
  const r = rng(seed);
  const [cw, chh] = [Math.ceil(w / cell), Math.ceil(h / cell)];
  // шум по каналам независимо: яркостный AVIF q50 гасит, и вес упирается в ≈ 30 КБ на 540w
  const noise = new Float32Array(cw * chh * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()) * sigma;
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const t = h > 1 ? y / (h - 1) : 0;
    const row = [0, 1, 2].map((c) => (top[c] ?? 0) + ((bottom[c] ?? 0) - (top[c] ?? 0)) * t);
    const ny = Math.floor(y / cell) * cw;
    for (let x = 0; x < w; x++) {
      const j = (ny + Math.floor(x / cell)) * 3;
      const i = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) out[i + c] = clamp(Math.round((row[c] ?? 0) + (noise[j + c] ?? 0)), 0, 255);
    }
  }
  return out;
}

/**
 * Бисекция σ ∈ [lo, hi] (≤ steps шагов), пока вес не попадёт в бюджет ±tol; вес растёт с σ. Верх — 48, не 24
 * (90 §90.15.5): на 540w AVIF q50 гасит шум, и 40 КБ достигаются при σ ≈ 30 (замер зоны, docs/zones/media.md)
 */
export async function bisectSigma(
  weigh: (sigma: number) => Promise<number>,
  target: number,
  { lo = 2, hi = 48, steps = 6, tol = 0.1 } = {},
): Promise<{ sigma: number; kb: number }> {
  let best = { sigma: lo, kb: Number.POSITIVE_INFINITY };
  for (let i = 0; i < steps; i++) {
    const sigma = Math.round(((lo + hi) / 2) * 100) / 100;
    const kb = await weigh(sigma);
    if (Math.abs(kb - target) < Math.abs(best.kb - target)) best = { sigma, kb };
    if (Math.abs(kb - target) <= target * tol) break;
    if (kb > target) hi = sigma;
    else lo = sigma;
  }
  return best;
}

/** Версия генератора плейсхолдеров — в имени файла: новый алгоритм не берёт старый кеш */
export const PH_V = 'ph3';
/** Путь плейсхолдера в общем кеше: имя от содержимого (id, размер, цвет, бюджет, версия) */
export function phSrc(id: string, w: number, h: number, color: string, kb: number): string {
  return `.cache/media-ph/${id}.${sha8(`${id}|${w}x${h}|${color}|${kb}|${PH_V}`)}.jpg`;
}

/** Записи плейсхолдера позиции шот-листа (`--init`): плановые w, h, focus, alt, placeholder: true + кропы */
export function placeholderRecords(s: ShotItem): [string, SiteRecord][] {
  const size = PH_SIZE[s.ratio];
  if (!size) throw new Error(`[media] ${s.id}: нет планового размера для ${s.ratio}`);
  const [w, h] = size;
  const dominant = phColor(s.kind, s.zhk);
  const f = { ...s, focus: s.focus ?? ([0.5, 0.5] as Focus) };
  return recordsOf(f, { src: phSrc(s.id, w, h, dominant, phControl(s.kind).kb), w, h, sha256: null, dominant, placeholder: true });
}
