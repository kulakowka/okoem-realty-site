// Кадры и пресеты (60 §60.9, 30 §30.9.4, 90 §90.15.3; порт lib/images «Сажени» 🔧). Id кадра — из манифеста
// media (§7.3 А5, src/data/media-manifest.json): `placeholder: true` → .cache/media-ph/{id}.jpg, кроп `{id}~{suffix}` →
// .cache/media-crops/, иначе мастер src/assets/media/**. AVIF q50 (LCP q45) на брейкпоинт + JPEG q75 одним кандидатом
// (≤ 1440w и не шире самого широкого источника пресета), без WebP. srcset не шире источника: ширина больше мастера
// прижимается к мастеру (90 §90.15.3), а не выбрасывается.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import manifestJson from '../data/media-manifest.json';

/** Запись манифеста media (§7.3 А5): все 13 полей обязательны; focus — доли кадра (у кропа — в его координатах) */
export interface MediaFrame {
  src: string; // путь мастера, кропа или плейсхолдера от site/
  w: number;
  h: number;
  focus: [number, number];
  horizonY: number | null;
  alt: string;
  caption: string | null;
  ai: boolean;
  dominant: string;
  zhk: string | null; // общие кадры G-* — null
  kind: string;
  placeholder: boolean;
  sha256: string | null; // у плейсхолдера — null
}
type Manifest = Record<string, MediaFrame>;
export const manifest = manifestJson as unknown as Manifest;

// Лениво: в сборку попадают только кадры, которые страница действительно кодирует (оригиналы прочих не копируются)
const FILES = import.meta.glob<ImageMetadata>(['/src/assets/media/**/*.jpg', '/.cache/media-crops/*.jpg', '/.cache/media-ph/*.jpg'], {
  exhaustive: true, // .cache — скрытая папка
  import: 'default',
});
const file = (src: string) => FILES[`/${src.replace(/^\/+/, '')}`]?.();

/** Источник брейкпоинта: медиа (не пересекаются), суффикс кропа, ширины */
export interface ImgSource {
  media?: string;
  crop?: string;
  widths: readonly number[];
}
export interface ImgPreset {
  name: string;
  sources: readonly ImgSource[];
  sizes: string;
  /** AVIF-качество: 50, у LCP — 45 */
  q?: number;
  /** Метка ИИ (§7.3 Г, 70 §70.15.3 «кадр < 160 px — «ИИ»»): `true` — место всегда < 160; `'auto'` — переходит
   *  через 160 по ширинам окна (метку выбирает CSS по ширине кадра); без флага — по px-слотам `sizes` */
  small?: boolean | 'auto';
}

const MOB = '(width < 37.5em)';
const TAB = '(width >= 37.5em) and (width < 64em)'; // не диапазон: budget [preload] разбирает только and
const DESK = '(width >= 64em)';
export const SIZES_3 =
  '(min-width:100em) 459px, (min-width:80em) calc((100vw - 176px) / 3), (min-width:64em) calc((100vw - 128px) / 3), (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)';
export const SIZES_2 =
  '(min-width:100em) 704px, (min-width:80em) calc((100vw - 152px) / 2), (min-width:64em) calc((100vw - 104px) / 2), (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)';

/** Пресеты мест (значения — 30 §30.9.4 и 90 §90.15.3 без изменений) */
export const IMG = {
  heroHome: {
    name: 'heroHome',
    sizes: '100vw',
    q: 45,
    sources: [
      { media: MOB, crop: 'm115', widths: [640, 768, 1080] },
      { media: TAB, crop: '3x2', widths: [768, 1080, 1440] },
      { media: DESK, widths: [1280, 1600, 1920, 2560] },
    ],
  },
  heroZhk: {
    name: 'heroZhk',
    sizes: '100vw',
    q: 45,
    sources: [
      { media: MOB, crop: 'm115', widths: [640, 768, 1080] },
      { media: TAB, crop: '3x2', widths: [768, 1080, 1440] },
      { media: DESK, crop: '21x9', widths: [1280, 1600, 1920, 2560] },
    ],
  },
  zhkFeature: {
    name: 'zhkFeature',
    sizes: '(min-width:100em) 950px, (min-width:64em) 66vw, calc(100vw - 32px)',
    sources: [
      { media: MOB, crop: '4x5', widths: [540, 720, 1080] },
      { media: TAB, widths: [720, 1080, 1440] },
      { media: DESK, crop: '5x3', widths: [1080, 1440, 1920, 2560] },
    ],
  },
  zhkGrid: {
    name: 'zhkGrid',
    sizes: SIZES_3,
    sources: [
      { media: MOB, crop: '3x2', widths: [360, 540, 720, 1080] },
      { media: '(width >= 37.5em)', crop: '4x5', widths: [360, 540, 720, 1080, 1440] },
    ],
  },
  zhkList: {
    name: 'zhkList',
    sizes: '(min-width:64em) 40vw, (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)',
    sources: [{ crop: '3x2', widths: [360, 540, 720, 1080, 1440] }],
  },
  zhkCompact: { name: 'zhkCompact', sizes: SIZES_3, sources: [{ crop: '3x2', widths: [360, 540, 720] }] },
  // карточка мега-меню: 64–79.99em — сетка 3 × 2 (≈ 299 px на 1024), ≥ 80em — 5 в ряд (211–269): метка ИИ полная
  zhkMenu: {
    name: 'zhkMenu',
    sizes: '(min-width:100em) 269px, (min-width:80em) 18vw, calc((100vw - 128px) / 3)',
    sources: [{ crop: '4x3', widths: [320, 640] }],
  },
  interior: {
    name: 'interior',
    sizes: '(min-width:64em) 58vw, 100vw',
    sources: [
      { media: MOB, crop: '4x5', widths: [540, 720, 1080] },
      { media: '(width >= 37.5em)', widths: [720, 1080, 1440] },
    ],
  },
  view: {
    name: 'view',
    sizes: '(min-width:64em) 58vw, 100vw',
    sources: [
      { media: MOB, crop: 'win-3x2', widths: [540, 720, 1080] },
      { media: '(width >= 37.5em)', crop: 'win-21x9', widths: [720, 1080, 1440, 1920, 2560] },
    ],
  },
  construction: { name: 'construction', sizes: '(min-width:64em) 50vw, 100vw', sources: [{ widths: [540, 720, 1080, 1440] }] },
  // лента и сетка T13: плитка сетки < 37.5em — 158 px (2 колонки на 360), метка «ИИ» по ширине места (§7.3 Г, ревью media r1)
  gallery: {
    name: 'gallery',
    sizes: '(min-width:100em) 336px, (min-width:64em) calc((100vw - 152px) / 4), 85vw',
    small: 'auto',
    sources: [
      { media: '(width < 64em)', crop: '4x5', widths: [360, 540, 720, 1080] },
      { media: DESK, crop: '3x2', widths: [360, 540, 720] },
    ],
  },
  cover: { name: 'cover', sizes: SIZES_3, sources: [{ crop: '4x3', widths: [360, 540, 720, 1080] }] },
  coverRow: { name: 'coverRow', sizes: '96px', small: true, sources: [{ crop: '4x3', widths: [240, 360] }] },
} as const satisfies Record<string, ImgPreset>;

/**
 * Кроп обложки 16:9 (90 §90.15.3 «мастер или `~16x9`»): у мастера 3:2 — `~16x9`, у мастера 16:9 — сам мастер;
 * ни того ни другого — `[img-crop]`
 */
export function coverCrop(id: string, m: Readonly<Record<string, Pick<MediaFrame, 'w' | 'h'>>> = manifest): '16x9' | undefined {
  if (m[`${id}~16x9`]) return '16x9';
  const f = m[id];
  if (f && Math.abs(f.w / f.h - 16 / 9) < 0.02) return undefined;
  throw new Error(`[img-crop] у обложки «${id}» нет 16:9 — ни мастера, ни ~16x9`);
}

/**
 * Обложка T22, T23a — LCP (90 §90.15.3, content): 16:9; 768w обязательна (60 §60.9: LH mobile рисует 721 px, без неё
 * берётся 1080w — −13 КБ LCP-ресурса T23a); < 37.5em — во всю ширину экрана, шире — во всю ширину контейнера
 */
export const articleCover = (id: string): ImgPreset => ({
  name: 'articleCover',
  sizes:
    '(min-width:96em) 1440px, (min-width:80em) calc(100vw - 128px), (min-width:64em) calc(100vw - 80px), (min-width:37.5em) calc(100vw - 64px), 100vw',
  q: 45,
  sources: [{ crop: coverCrop(id), widths: [540, 720, 768, 1080, 1440] }],
});

// Места ленты и статьи content (30 §30.9.3–30.9.4, 20 §20.17) — значения зоны без изменений. Вне IMG, пока у media нет
// правил --budget для них (scripts/media/budget-presets.test.ts: пресет IMG без правила — красный); content — реэкспорт.

/** Карточка ленты T21 и B16: < 37.5em — строка 96 × 72, шире — плитка 4:3 по SIZES_3; метка ИИ — `auto` по `sizes` */
export const NEWS_TILE = {
  name: 'newsTile',
  sizes: SIZES_3.replace(/calc\(100vw - 32px\)$/, '96px'),
  sources: [{ crop: '4x3', widths: [240, 360, 540, 720, 1080] }],
} as const satisfies ImgPreset;

/**
 * Первая карточка ленты T21 и журнала T23 — LCP: 37.5–64em — строка во всю ширину, кадр 3/5 (крупнее соседей: LCP-узел
 * не решает порядок отрисовки, ревью content perf r2), ≥ 64em — 2 из 3 колонок (как `ZhkCard feature`), q45 (60 §60.9)
 */
export const NEWS_LEAD = {
  name: 'newsLead',
  sizes: '(min-width:100em) 950px, (min-width:64em) 66vw, (min-width:37.5em) calc((100vw - 84px) * 0.6), calc(100vw - 32px)',
  q: 45,
  sources: [{ crop: '4x3', widths: [360, 540, 720, 1080, 1440] }],
} as const satisfies ImgPreset;

/**
 * Кадр в тексте статьи T23a (`:::frame`): `~3x2` по колонке текста (замер content, ревью perf r1 P2-2: ≥ 80em — 790 px,
 * 64–80em — 8/12 контейнера, 37.5–64em — контейнер); 800w — колонка 760–790 css на 1x, 1080w и 1320w — 2x и 3x. Не LCP — lazy
 */
export const ARTICLE_FRAME = {
  name: 'articleFrame',
  sizes: '(min-width:80em) 790px, (min-width:64em) calc(66.67vw - 61px), (min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)',
  sources: [{ crop: '3x2', widths: [360, 800, 1080, 1320] }],
} as const satisfies ImgPreset;

export interface Preload {
  imagesrcset: string;
  imagesizes: string;
  media?: string;
}

export interface Rendered {
  frame: MediaFrame;
  sources: { media?: string; srcset: string; width: number; height: number }[];
  img: { src: string; width: number; height: number };
  /** Фокус кадра самого широкого источника (его координаты): там бокс cover чаще всего уже пропорции кадра */
  focus: readonly [number, number];
  preloads: Preload[];
  placeholder: boolean;
}

/** Запись манифеста: id кадра + суффикс; нет — `[img-crop]` (ошибка сборки) */
export function frameOf(id: string, crop?: string): MediaFrame {
  const key = crop && !id.includes('~') ? `${id}~${crop}` : id;
  const f = manifest[key] ?? (crop ? undefined : manifest[id]);
  if (!f) throw new Error(`[img-crop] нет кадра «${key}» в манифесте`);
  return f;
}

/** Порог короткой метки ИИ, px (70 §70.15.3) — тот же в CSS (`@container` у `.img--ai-auto`, base.css) */
export const AI_SMALL = 160;

/**
 * Размер метки ИИ по месту вывода (§7.3 Г): `s` — «ИИ» на всех ширинах (место всегда < 160 px), `m` — полная,
 * `auto` — полная в разметке, «ИИ» по `@container` кадра < 160 px (плитка ленты 96 px на мобайле и шире на планшете,
 * карточка мега-меню). Без флага пресета — по слотам `sizes`: все в px и < 160 — `s`, часть — `auto`
 */
export function aiBadgeSize(preset: Pick<ImgPreset, 'sizes' | 'small'>): 's' | 'm' | 'auto' {
  if (preset.small === true) return 's';
  if (preset.small === 'auto') return 'auto';
  const slots = preset.sizes.split(',').map((x) => /(?:^|\s)(\d+(?:\.\d+)?)px\s*$/.exec(x.trim())?.[1]);
  const tiny = slots.filter((px) => px !== undefined && Number(px) < AI_SMALL).length;
  return tiny === 0 ? 'm' : tiny === slots.length ? 's' : 'auto';
}

/**
 * Фокус кадра для `object-fit: cover` (30 §30.9.4, ревью media r2 design): `.img--fx-*` (префикс fx не наш) и `.fy-*`
 * по `focus` манифеста шагом
 * 25 % (CSS — base.css, `object-position: var(--fx) var(--fy)`); центр (50) класса не даёт
 */
export function focusClass([x, y]: readonly [number, number]): string[] {
  const q = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 4) * 25;
  return [q(x) !== 50 && `img--fx-${q(x)}`, q(y) !== 50 && `fy-${q(y)}`].filter((c): c is string => !!c);
}

/** Ширины srcset: ≤ ширины источника — больше прижимаются к ней (без повторов), порядок сохраняется */
export const clampWidths = (widths: readonly number[], max: number): number[] => [...new Set(widths.map((w) => Math.min(w, max)))];

/** Кодирование кадра по пресету: AVIF на брейкпоинт, JPEG ≤ 1440w для <img> */
export async function render(id: string, preset: ImgPreset): Promise<Rendered> {
  const q = preset.q ?? 50;
  const sources: Rendered['sources'] = [];
  let jpegFrom: { meta: ImageMetadata; frame: MediaFrame; max: number } | undefined;
  let main: MediaFrame | undefined;
  for (const s of preset.sources) {
    const f = frameOf(id, s.crop);
    main ??= frameOf(id.split('~')[0] ?? id);
    const meta = await file(f.src);
    if (!meta) throw new Error(`[img-crop] нет файла «${f.src}» для «${id}»`);
    const widths = clampWidths(s.widths, meta.width);
    const out = await Promise.all(widths.map((w) => getImage({ src: meta, width: w, format: 'avif', quality: q })));
    sources.push({ media: s.media, srcset: out.map((o, i) => `${o.src} ${widths[i]}w`).join(', '), width: f.w, height: f.h });
    jpegFrom = { meta, frame: f, max: Math.max(...widths) }; // последний брейкпоинт — самый широкий
  }
  if (!jpegFrom || !main) throw new Error(`[img] пустой пресет ${preset.name}`);
  // JPEG — только браузерам без AVIF: не шире самого широкого источника (zhkMenu — 640, а не 1440)
  const jw = Math.min(1440, jpegFrom.max, jpegFrom.meta.width);
  const jpeg = await getImage({ src: jpegFrom.meta, width: jw, format: 'jpg', quality: 75 });
  return {
    frame: main,
    sources,
    img: { src: jpeg.src, width: jpegFrom.frame.w, height: jpegFrom.frame.h },
    focus: jpegFrom.frame.focus,
    preloads: sources.map((s) => ({ imagesrcset: s.srcset, imagesizes: preset.sizes, media: s.media })),
    placeholder: !!main.placeholder,
  };
}

/** JPEG ≈ 1440w кадра (без кропа) — для JSON-LD, sitemap и фидов: тот же getImage q75, что `src` у <Img> (90 §90.15.7) */
export async function jpeg(id: string, width = 1440): Promise<string> {
  const f = frameOf(id);
  const meta = await file(f.src);
  if (!meta) throw new Error(`[img] нет файла «${f.src}» для «${id}»`);
  const out = await getImage({ src: meta, width: Math.min(width, meta.width), format: 'jpg', quality: 75 });
  return out.src;
}
