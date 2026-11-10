// Кадры галереи (90 §90.15.6, 30 §30.13.3, 20 §20.14): порядок T13 по kind, рубрики чипов, ряд GalleryStrip T03
// (6 без {z}-EXT — он в hero, кадры блоков страницы — в конце), формы 4:5 и 3:2 по манифесту: кроп `~4x5`/`~win-4x5`, `~3x2`/`~win-3x2` или
// мастер нужной пропорции. Чистые функции над манифестом (lib/images, §7.3 А5) — тестам не нужен astro:assets.
import type { ImgPreset, MediaFrame } from '~/lib/images';
import { GALLERY_KINDS } from '../layout/chrome-data';
import { FORMS, plural } from '~/lib/plural';
import type { ProjectId, ZhkView } from '~/types/catalog';

export type Manifest = Readonly<Record<string, MediaFrame>>;
export type GalleryKind = (typeof GALLERY_KINDS)[number];

/** Рубрики T13 (чипы, :has()): дома и двор · холлы и сервис · квартиры · вид из окон */
export const RUBRICS = [
  { id: 'dom', label: 'Дома и двор', kinds: ['ext', 'aer', 'yard', 'th', 'det'] },
  { id: 'servis', label: 'Холлы и сервис', kinds: ['lobby', 'amen', 'roof'] },
  { id: 'kvartiry', label: 'Квартиры', kinds: ['int', 'fin'] },
  { id: 'vid', label: 'Вид из окон', kinds: ['view'] },
] as const satisfies readonly { id: string; label: string; kinds: readonly GalleryKind[] }[];
export type RubricId = (typeof RUBRICS)[number]['id'];
const rubricOf = (kind: GalleryKind): RubricId => RUBRICS.find((r) => (r.kinds as readonly string[]).includes(kind))!.id;

/** Порядок видов из окна внутри рубрики: сторона по паспорту, полоса снизу вверх */
const BAND_RANK: Record<string, number> = { low: 0, mid: 1, high: 2, roof: 3 };
const viewKey = (id: string) => {
  const m = /-VIEW-([a-z]+)-([a-z]+)$/.exec(id);
  return m ? `${m[1]}-${BAND_RANK[m[2] ?? ''] ?? 9}` : id;
};

export interface GalleryFrame {
  id: string;
  kind: GalleryKind;
  rubric: RubricId;
  alt: string;
  caption?: string;
  ai: boolean;
}

/** Кадры T13 ЖК: мастера (без `~`) с видом галереи, порядок kind 90 §90.15.6, внутри — по id (виды — сторона, полоса) */
export function galleryFrames(m: Manifest, zhk: ProjectId): GalleryFrame[] {
  const rank = (k: string) => (GALLERY_KINDS as readonly string[]).indexOf(k);
  return Object.entries(m)
    .filter(([id, f]) => !id.includes('~') && f.zhk === zhk && rank(f.kind ?? '') >= 0)
    .map(([id, f]) => ({
      id,
      kind: f.kind as GalleryKind,
      rubric: rubricOf(f.kind as GalleryKind),
      alt: f.alt,
      caption: f.caption,
      ai: f.ai,
    }))
    .toSorted(
      (a, b) => rank(a.kind) - rank(b.kind) || (a.kind === 'view' ? viewKey(a.id).localeCompare(viewKey(b.id)) : a.id.localeCompare(b.id)),
    );
}

/** Рубрики, в которых есть кадры, с числом кадров */
export const rubricsOf = (frames: readonly GalleryFrame[]) =>
  RUBRICS.flatMap((r) => {
    const n = frames.filter((f) => f.rubric === r.id).length;
    return n ? [{ id: r.id, label: r.label, count: n }] : [];
  });

/**
 * GalleryStrip T03 (D89 п. 2): 6 по порядку T13 без {z}-EXT; кадры, уже стоящие в блоках страницы (`used`: B04, B02), —
 * в конец ряда (ревью media r1 design: у ВЛ 3 из 4 кадров ленты повторяли «Концепцию», «Двор», «Сервис»)
 */
export function stripFrames(frames: readonly GalleryFrame[], zhk: ProjectId, used: ReadonlySet<string> = new Set(), n = 6): GalleryFrame[] {
  const rest = frames.filter((f) => f.id !== `${zhk}-EXT`);
  return [...rest.filter((f) => !used.has(f.id)), ...rest.filter((f) => used.has(f.id))].slice(0, n);
}

// ── Формы кадра ──

const near = (w: number, h: number, ratio: number) => Math.abs(w / h - ratio) / ratio <= 0.02;
/** Кроп 21:9 (`~21x9`, у видов `~win-21x9`) — панорама T13; нет — null (берём 3:2) */
export const wideCrop = (m: Manifest, id: string): string | null => ['21x9', 'win-21x9'].find((c) => m[`${id}~${c}`]) ?? null;

/**
 * Кроп формы для кадра: `~{ratio}`, у видов — `~win-{ratio}`, иначе мастер той же пропорции (`undefined`);
 * нет ни того, ни другого — ошибка сборки `[img-crop]` (как у <Img>).
 */
export function cropFor(m: Manifest, id: string, ratio: '4x5' | '3x2'): string | undefined {
  for (const c of [ratio, `win-${ratio}`]) if (m[`${id}~${c}`]) return c;
  const f = m[id];
  const [a, b] = ratio === '4x5' ? [4, 5] : [3, 2];
  if (f && near(f.w, f.h, a / b)) return undefined;
  throw new Error(`[img-crop] у кадра «${id}» нет формы ${ratio}`);
}

// «>=» в атрибуте ломает разбор тегов postbuild (fixHyphens режет по «>», просьба core) — нижние границы через min-width
const DESK = '(min-width: 64em)';
const MOB = '(width < 37.5em)';
/** Ряд GalleryStrip (30 §30.9.4): ~4x5 до 64em, 3:2 шире — 540w ≤ 40 КБ */
export const stripPreset = (m: Manifest, id: string): ImgPreset => ({
  name: 'gallery',
  sizes: '(min-width:100em) 336px, (min-width:64em) calc((100vw - 152px) / 4), 85vw',
  sources: [
    { media: '(width < 64em)', crop: cropFor(m, id, '4x5'), widths: [360, 540, 720, 1080] },
    { media: DESK, crop: cropFor(m, id, '3x2'), widths: [360, 540, 720] },
  ],
});
/** Ширина плитки сетки T13 в колонках: ≥ 64em (3 колонки) и 37.5–64em (2 колонки) */
export interface GridSpan {
  desk: 1 | 2 | 3;
  tab: 1 | 2;
}
const DESK_SIZES = {
  1: '(min-width:100em) 448px, (min-width:64em) calc((100vw - 144px) / 3)',
  2: '(min-width:100em) 920px, (min-width:64em) calc((100vw - 144px) * 2 / 3)',
  3: '(min-width:100em) 1392px, (min-width:64em) calc(100vw - 128px)',
} as const;
const TAB_SIZES = { 1: '(min-width:37.5em) calc((100vw - 84px) / 2)', 2: '(min-width:37.5em) calc(100vw - 64px)' } as const;
/**
 * Сетка T13 (20 §20.14, 30 §30.13.3): М × 2 — 4:5; 37.5–64em × 2 и ≥ 64em × 3 — 3:2; первый кадр (LCP) — крупный.
 * Панорама 3 : 1 (`desk: 3`) ≥ 64em — кроп 21:9 (у видов `~win-21x9`: рама окна целиком, ревью r1 design P2-10), а не
 * 3:2 с половиной пикселей под `object-fit` (ревью r1 perf P2-4: −35…−40 % байт)
 */
export function gridPreset(m: Manifest, id: string, q?: number, span: GridSpan = { desk: 1, tab: 1 }): ImgPreset {
  const wide = span.desk > 1 ? [720, 1080, 1440] : [360, 540, 720, 1080];
  const pano = span.desk === 3 ? wideCrop(m, id) : null;
  return {
    name: 'galleryGrid',
    sizes: `${DESK_SIZES[span.desk]}, ${TAB_SIZES[span.tab]}, calc(50vw - 24px)`,
    q,
    sources: [
      { media: MOB, crop: cropFor(m, id, '4x5'), widths: [180, 360, 540] },
      ...(pano === null
        ? [{ media: '(min-width: 37.5em)', crop: cropFor(m, id, '3x2'), widths: wide }]
        : [
            { media: '(min-width: 37.5em) and (width < 64em)', crop: cropFor(m, id, '3x2'), widths: [360, 540, 720, 1080] },
            { media: DESK, crop: pano, widths: wide },
          ]),
    ],
  };
}
/**
 * Колонки кадра i из n в сетке T13 — без дыры в последнем ряду. ≥ 64em: первый — 2 × 2 (4 ячейки); при n ≡ 1 (mod 3)
 * последний один в ряду — на всю строку панорамой 3 : 1, при n ≡ 2 — на 2 колонки. 37.5–64em: первый — на 2 колонки,
 * при чётном n последний тоже
 */
export function gridSpan(i: number, n: number): GridSpan {
  if (i === 0) return { desk: 2, tab: 2 };
  if (i < n - 1) return { desk: 1, tab: 1 };
  return { desk: n % 3 === 1 ? 3 : n % 3 === 2 ? 2 : 1, tab: n % 2 === 0 ? 2 : 1 };
}

/** Лайтбокс (90 §90.15.3): мастер [1440, 2560], по клику; q42 — 2560w ≤ 260 КБ у всех мастеров (просьба media r1) */
export const LIGHTBOX: ImgPreset = { name: 'lightbox', sizes: '100vw', q: 42, sources: [{ widths: [1440, 2560] }] };

/**
 * Текст T13 (50 §50.13: ≥ 80 слов шаблоном из данных): лид hero — число и рубрики (одна фраза: LCP — первый кадр, не
 * абзац); тело под сеткой — раскрытие ИИ, вид из окон, как смотреть
 */
export function galleryText(
  z: Pick<ZhkView, 'name'>,
  frames: readonly GalleryFrame[],
): { count: string; rest: string; lead: string; body: string; hint: string } {
  const parts = rubricsOf(frames).map((r) => r.label.toLowerCase());
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} и ${parts.at(-1)}` : (parts[0] ?? '');
  // лид: < 37.5em виден только count («16 изображений» — кадры выше в 1Э, рубрики и так в чипах), rest — шире
  const count = plural(frames.length, FORMS.image).replace(/^./, (c) => c.toUpperCase());
  const rest = ` ЖК «${z.name}»: ${list}.`;
  return {
    count,
    rest,
    lead: `${count}${rest}`,
    body: [
      'Это визуализации проекта, их создала нейросеть по архитектурному проекту: облик фасадов, материалы и благоустройство в построенном доме могут отличаться.',
      'Вид из окон показан по сторонам дома и высоте этажей — у каждой квартиры свой, дальность горизонта указана в её паспорте вида.',
    ].join(' '),
    // только с JS (html.js): без острова кнопки кадров ничего не делают (20 §20.23)
    hint: 'Нажмите на изображение, чтобы открыть его крупно, и листайте стрелками, клавишами ← → или свайпом.',
  };
}
