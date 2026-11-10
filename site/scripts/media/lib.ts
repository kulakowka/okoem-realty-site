// Чистые функции импорта медиа (90 §90.9, §90.15; SPEC §7.3 А5, D95): имена мастеров, боксы кропов, ключ рамы
// вида, записи манифеста сайта, проверки --check и правила бюджетов. Ввод-вывод (sharp, fs) — в import-media.mjs.
import { createHash } from 'node:crypto';
import type { Retouch } from './retouch.ts';

export const ZHK = ['vl', 'tz', 'oy', 'sl', 'sg'] as const;
export type Zhk = (typeof ZHK)[number];

/** Не попадают в site/ (90 §90.15.1): сцена, борды, рамы; видео — отдельная запись V1 */
export const SKIP_KINDS = new Set(['scene', 'board', 'frame', 'video']);

/** Суффиксы кропов 90 §90.15.3 → пропорция (og — по таблице: 2560 × 1340 из 16:9) */
export const RATIO = {
  '21x9': 21 / 9,
  '5x3': 5 / 3,
  '16x9': 16 / 9,
  '3x2': 3 / 2,
  '4x3': 4 / 3,
  '1x1': 1,
  '4x5': 4 / 5,
  m115: 1.15,
  og: 1.91,
} as const;
export type BaseSuffix = keyof typeof RATIO;
export type Suffix = BaseSuffix | 'win-21x9' | 'win-3x2' | 'win-4x5';
export const SUFFIXES = [...(Object.keys(RATIO) as BaseSuffix[]), 'win-21x9', 'win-3x2', 'win-4x5'] as const satisfies readonly Suffix[];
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
 * Бокс кропа из мастера W × H (90 §90.15.3): по фокусу; `win-*` — фиксированный по раме вида
 * (21x9 — полоса y 11,6–88,4 %, 3x2 — центр x 0,58, 4x5 — по правому краю); пропорция мастера — весь мастер;
 * `zoom` — доля наибольшего бокса (по умолчанию 1).
 */
export function cropBox(W: number, H: number, suffix: Suffix, [fx, fy]: Focus = [0.5, 0.5], zoom = 1): Box {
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
  if (win && key === '4x5') return { x: W - w, y: 0, w, h };
  return { x: clamp(Math.round(fx * W - w / 2), 0, W - w), y: clamp(Math.round(fy * H - h / 2), 0, H - h), w, h };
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

/**
 * Боксы мест, где кроп показывают `object-fit: cover` с `object-position` по `focus` записи кропа (hero complex,
 * 30 §30.13.1, `hero.css`): `ratio` — самый неудобный бокс места; шире кропа — видна полоса по высоте (кровля должна
 * остаться в ней с полем `roofPad` высоты бокса), уже — полоса по ширине (главный объём — правее плиты: `plate` — доля
 * бокса под плитой слева, 30 §30.1 п. 3 «дом в правых 60 %»). Замеры ревью r1 10.11: m115 — 320 × 232
 * (`clamp(13rem, 50svh − 52px, 87vw)`), 3x2 — 900 × 397 (37.5–64em), 21x9 — 1440 × 792 (плита 64–597)
 */
export const PLACE_BOX: Partial<Record<Suffix, { ratio: number; plate?: number }>> = {
  m115: { ratio: 1.38 },
  '3x2': { ratio: 2.27 },
  '21x9': { ratio: 1.82, plate: 0.415 },
};
export const PLACE_RULE = { roofPad: 0.025, platePad: 0.025 } as const;
/** Плита OG `zhk-*` (30 §30.16.3): x 0–520 из 1200 — главный объём кропа `~og` правее неё с полем (`[crop-plate]`) */
export const OG_PLATE = 520 / 1200;

/**
 * Фокус записи кропа (доли кропа) под боксы `PLACE_BOX`: y — не ниже того, при котором кровля видна с полем;
 * x — в диапазоне, где главный объём правее плиты и целиком в боксе. Ограничение невыполнимо — фокус прежний,
 * `placeIssues` назовёт нарушение. Без объёмов или места — фокус как есть.
 */
export function placeFocus(s: Suffix, W: number, H: number, b: Box, f: Focus, v?: Volumes): Focus {
  const place = PLACE_BOX[s];
  const r = RATIO[s as BaseSuffix];
  if (!place || !r || !v) return f;
  let [fx, fy] = f;
  const lim = placeLimits(s, W, H, b, v);
  if (lim.fy !== undefined && lim.fy >= 0) fy = Math.min(fy, lim.fy);
  if (lim.fx && lim.fx[0] <= lim.fx[1]) fx = clamp(fx, lim.fx[0], lim.fx[1]);
  return [round3(fx), round3(fy)];
}

/** Пределы фокуса кропа в боксе места: fy ≤ …, fx ∈ [lo, hi] (доли кропа) */
function placeLimits(s: Suffix, W: number, H: number, b: Box, v: Volumes): { fy?: number; fx?: [number, number] } {
  const place = PLACE_BOX[s];
  const r = RATIO[s as BaseSuffix];
  if (!place || !r) return {};
  const out: { fy?: number; fx?: [number, number] } = {};
  if (v.top !== undefined && place.ratio > r) {
    const k = r / place.ratio; // доля высоты кропа в боксе
    const topC = (v.top * H - b.y) / b.h;
    out.fy = (topC - PLACE_RULE.roofPad * k) / (1 - k);
  }
  if (v.main && place.plate !== undefined && place.ratio < r) {
    const k = place.ratio / r; // доля ширины кропа в боксе
    const [m0, m1] = [(v.main[0] * W - b.x) / b.w, (v.main[1] * W - b.x) / b.w];
    const lo = (m1 - k + PLACE_RULE.platePad * k) / (1 - k);
    const hi = (m0 - (place.plate + PLACE_RULE.platePad) * k) / (1 - k);
    out.fx = [Math.max(0, lo), Math.min(1, hi)];
  }
  return out;
}

/** Нарушения мест кропа: кровля вне бокса hero при любом фокусе, главный объём под плитой hero или OG */
export function placeIssues(s: Suffix, W: number, H: number, b: Box, v: Volumes, focus: Focus): string[] {
  const out: string[] = [];
  const lim = placeLimits(s, W, H, b, v);
  if (lim.fy !== undefined && (lim.fy < 0 || focus[1] > lim.fy + 1e-3))
    out.push(`[crop-roof] кровля ${v.top} не видна в боксе ${PLACE_BOX[s]?.ratio} : 1 (fy ${focus[1]} > ${lim.fy.toFixed(3)})`);
  if (lim.fx && (lim.fx[0] > lim.fx[1] || focus[0] < lim.fx[0] - 1e-3 || focus[0] > lim.fx[1] + 1e-3))
    out.push(`[crop-plate] главный объём ${v.main?.join('–')} под плитой бокса ${PLACE_BOX[s]?.ratio} : 1 при fx ${focus[0]}`);
  if (s === 'og' && v.main) {
    const m0 = (v.main[0] * W - b.x) / b.w;
    if (m0 < OG_PLATE + PLACE_RULE.platePad - 1e-9)
      out.push(
        `[crop-plate] главный объём с ${m0.toFixed(3)} кропа ~og — под плитой OG (до ${(OG_PLATE + PLACE_RULE.platePad).toFixed(3)})`,
      );
  }
  return out;
}
const AT_EDGE = 0.002;
/** Допуск замера края корпуса по паспорту (±0,003): край кропа ставится не ближе 0,004 мастера к стене соседа */
const EDGE_PAD = 0.004;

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

/**
 * Бокс кропа с учётом объёмов: бокс по фокусу, если правило выполнено; иначе ближайший к нему годный сдвиг (px).
 * Годного нет или бокс во всю ширину мастера — бокс по фокусу (`--check` покажет нарушение). `win-*` не двигаются.
 */
export function fitBox(W: number, H: number, suffix: Suffix, focus: Focus, v?: Volumes, zoom = 1): Box {
  const b = cropBox(W, H, suffix, focus, zoom);
  if (!v || suffix.startsWith('win-') || b.w === W || !volumeIssues(W, b, v).length) return b;
  for (let d = 1; d <= W - b.w; d++)
    for (const x of [b.x - d, b.x + d]) if (x >= 0 && x <= W - b.w && !volumeIssues(W, { ...b, x }, v).length) return { ...b, x };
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

/** Параметры кодирования кропа — часть имени файла: другая версия кодека даёт другой файл в общем кеше */
export const CROP_CODEC = 'jpeg-q85-444-moz-v1';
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
  /** Паспорт: доля наибольшего бокса кропа (0 < z ≤ 1) — кадрирование плотнее, например правее плиты OG */
  cropZoom?: Partial<Record<Suffix, number>>;
  /** Паспорт: ретушь исходника при импорте (заливка областей, небо сверху) — retouch.ts; `retouch` — журнал правок АД */
  importRetouch?: Retouch;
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

/** Фокус и бокс кропа кадра: `cropFocus` паспорта или фокус мастера, затем правило объёмов (`fitBox`) */
export function cropPlan(
  f: Pick<FactFrame, 'focus' | 'volumes' | 'cropFocus' | 'cropZoom'>,
  W: number,
  H: number,
  s: Suffix,
): { box: Box; focus: Focus; shifted: boolean } {
  const master: Focus = [round3(f.focus[0]), round3(f.focus[1])];
  const own = f.cropFocus?.[s];
  const focus: Focus = own ? [round3(own[0]), round3(own[1])] : master;
  const box = fitBox(W, H, s, focus, f.volumes, f.cropZoom?.[s] ?? 1);
  const plain = cropBox(W, H, s, master);
  // фокус записи (доли кропа): фокус бокса, затем места hero — кровля в боксе, дом правее плиты
  const inCrop = placeFocus(s, W, H, box, focusInCrop(focus, W, H, box), f.volumes);
  return { box, focus: inCrop, shifted: box.x !== plain.x || box.y !== plain.y || box.w !== plain.w || box.h !== plain.h };
}

/** Записи кадра и его кропов `{id}~{suffix}`: кроп — свои src, w, h, focus; остальное — от мастера; recipes — рецепты кропов */
export function recordsOf(
  f: Pick<FactFrame, 'id' | 'crops' | 'alt' | 'caption' | 'focus' | 'horizonY' | 'kind' | 'zhk' | 'volumes' | 'cropFocus' | 'cropZoom'>,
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
}

/** Ошибки манифеста сайта; пустой массив — гейт зелёный */
export function checkManifest({ site, shots, spent, ceiling, rejectedVideo = new Set(), volumes = {} }: CheckInput): string[] {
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
      for (const e of volumeIssues(m.w, b, v)) errors.push(`[crop-volume] ${key}: ${e}`);
      for (const e of placeIssues(suffix, m.w, m.h, b, v, r.focus))
        errors.push(`${e.slice(0, e.indexOf(']') + 1)} ${key}:${e.slice(e.indexOf(']') + 1)}`);
    }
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
 * `components/zhk/gallery.ts`, content — `components/content/images.ts`); сверку держит budget-presets.test.ts. `upTo` —
 * наибольшая ширина srcset, за которую ручается правило (ряд `widths` места в 90 §90.15.3): источник шире — другое
 * место, ему нужно своё правило. `lab` — ширина, которую берёт лаборатория (LH mobile 412 @1,75 по `sizes` места), если
 * она больше контрольной. `pending` — места нет в 90 §90.15.3, предел ждёт решения ядра. lab и pending — замер с
 * предупреждением, не ошибкой. `cover` — только кадры с `use ∋ cover`.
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
  pending?: string;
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
  { place: 'вид mob', presets: ['view'], kinds: ['view'], crop: 'win-3x2', width: 1080, upTo: 2560, q: 50, kb: 90 },
  { place: 'вид', presets: ['view'], kinds: ['view'], crop: 'win-21x9', width: 1440, upTo: 2560, q: 50, kb: 90 },
  { place: 'стройка', presets: ['construction'], kinds: ['build'], crop: null, width: 1440, upTo: 1440, q: 50, kb: 60 },
  { place: 'лента · сетка T13 4:5', presets: STRIP, kinds: GALLERY, crop: '4x5', width: 540, upTo: 1080, q: 50, kb: 40, lab: 720 },
  { place: 'лента · сетка T13 3:2', presets: STRIP, kinds: GALLERY, crop: '3x2', width: 540, upTo: 720, q: 50, kb: 40 },
  { place: 'лента вид 4:5', presets: STRIP, kinds: ['view'], crop: 'win-4x5', width: 540, upTo: 1080, q: 50, kb: 40, lab: 720 },
  { place: 'лента вид 3:2', presets: STRIP, kinds: ['view'], crop: 'win-3x2', width: 540, upTo: 720, q: 50, kb: 40 },
  // сетка T13 complex: 3:2-плитки ≥ 37.5em шире ряда 90 (1080w у плитки в колонку, 1440w у плиток на 2–3 колонки);
  // предел — после решения ядра (ратифицировать место или вернуть [360, 540, 720]); до него — B04 и «вид» на 1440w
  {
    place: 'сетка T13 3:2 крупная',
    presets: ['galleryGrid'],
    kinds: GALLERY,
    crop: '3x2',
    width: 1440,
    upTo: 1440,
    q: 50,
    kb: 160,
    pending: 'core',
  },
  {
    place: 'сетка T13 вид 3:2 крупная',
    presets: ['galleryGrid'],
    kinds: ['view'],
    crop: 'win-3x2',
    width: 1440,
    upTo: 1440,
    q: 50,
    kb: 90,
    pending: 'core',
  },
  // мастер [1440, 2560], ширина не больше источника (sharp не увеличивает). q42 — ступень пресета места (90 §90.15.3
  // «превышение → q42»): при q50 7 мастеров из 69 тяжелее 260 (sg-TH 450, sl-YARD 436 …); LIGHTBOX — complex
  { place: 'лайтбокс T13', presets: ['lightbox'], kinds: [...GALLERY, 'view'], crop: null, width: 2560, upTo: 2560, q: 42, kb: 260 },
  { place: 'NewsCard 4:3', presets: ['cover'], kinds: '*', crop: '4x3', width: 540, upTo: 1080, q: 50, kb: 45, lab: 720 },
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
  // кадр в тексте статьи T23a (content `ARTICLE_FRAME`, `~3x2` до 1320w, lazy): в 90 места нет — предел как у обложки
  {
    place: 'кадр в статье T23a',
    presets: ['articleFrame'],
    kinds: '*',
    crop: '3x2',
    width: 1320,
    upTo: 1320,
    q: 50,
    kb: 120,
    pending: 'core',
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
export function budgetPlan(kind: string, crops: ReadonlySet<Suffix>, { cover = false } = {}): BudgetProbe[] {
  const out = new Map<string, BudgetProbe>();
  const put = (p: BudgetProbe) => {
    const key = `${p.suffix ?? ''}@${p.width}q${p.q}`;
    const prev = out.get(key);
    if (!prev || (isSoft(prev) && !isSoft(p)) || (isSoft(prev) === isSoft(p) && p.kb < prev.kb)) out.set(key, p);
  };
  for (const r of BUDGET) {
    if ((r.kinds !== '*' && !r.kinds.includes(kind)) || (r.cover && !cover)) continue;
    if (r.crop && !crops.has(r.crop)) continue;
    const base = { suffix: r.crop, width: r.width, q: r.q, kb: r.kb, place: r.place };
    put(r.pending ? { ...base, pending: r.pending } : base);
    if (r.lab && r.lab > r.width) put({ suffix: r.crop, width: r.lab, q: r.q, kb: r.kb, place: `${r.place} · lab`, lab: true });
  }
  return [...out.values()];
}

/**
 * Ключ замера в кеше `--budget` (ревью r1 perf P2-2): кодирование детерминировано — те же байты мастера, бокс и рецепт
 * кропа, ширина, q и версия sharp дают тот же вес. IPTC — константа в ключе: её смена пересчитывает всё
 */
export function budgetKey(p: {
  master: string;
  suffix: Suffix | null;
  box: Box | null;
  recipe: Recipe;
  width: number;
  q: number;
  codec: string;
}): string {
  const b = p.box ? `${p.box.x},${p.box.y},${p.box.w},${p.box.h}` : 'whole';
  return createHash('sha256')
    .update(`${p.master}|${p.suffix ?? ''}|${b}|${p.recipe}|${p.width}|q${p.q}|${p.codec}|iptc${IPTC_AVIF_BYTES}`)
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
