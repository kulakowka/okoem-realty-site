// Кадры и пресеты (60 §60.9, 30 §30.9.4, 90 §90.15.3; порт lib/images «Сажени» 🔧). Id кадра — из манифеста
// media (§7.3 А5): `placeholder: true` → .cache/media-ph/{id}.jpg, кроп `{id}~{suffix}` → .cache/media-crops/,
// иначе мастер src/assets/media/**. AVIF q50 (LCP q45) на брейкпоинт + JPEG q75 одним кандидатом ≈ 1440w, без WebP.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import fixture from './media.fixture.json';

export interface MediaFrame {
  src: string; // путь мастера, кропа или плейсхолдера от site/
  w: number;
  h: number;
  focus?: string;
  horizonY?: number;
  alt: string;
  caption?: string;
  ai: boolean;
  dominant?: string;
  zhk?: string | null; // общие кадры G-* — null
  kind?: string;
  placeholder?: boolean;
  sha256?: string;
}
type Manifest = Record<string, MediaFrame>;

const MANIFEST = Object.values(import.meta.glob<Manifest>('/src/data/media-manifest.json', { eager: true, import: 'default' }))[0];
// TODO(media): до src/data/media-manifest.json — фикстура с весовыми плейсхолдерами (scripts/ph-stub.mjs)
export const manifest: Manifest = MANIFEST ?? (fixture as Manifest);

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
  zhkMenu: { name: 'zhkMenu', sizes: '(min-width:100em) 269px, 18vw', sources: [{ crop: '4x3', widths: [320, 640] }] },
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
  gallery: {
    name: 'gallery',
    sizes: '(min-width:100em) 336px, (min-width:64em) calc((100vw - 152px) / 4), 85vw',
    sources: [
      { media: '(width < 64em)', crop: '4x5', widths: [360, 540, 720, 1080] },
      { media: DESK, crop: '3x2', widths: [360, 540, 720] },
    ],
  },
  cover: { name: 'cover', sizes: SIZES_3, sources: [{ crop: '4x3', widths: [360, 540, 720, 1080] }] },
  coverRow: { name: 'coverRow', sizes: '96px', sources: [{ crop: '4x3', widths: [240, 360] }] },
} as const satisfies Record<string, ImgPreset>;

export interface Preload {
  imagesrcset: string;
  imagesizes: string;
  media?: string;
}

export interface Rendered {
  frame: MediaFrame;
  sources: { media?: string; srcset: string; width: number; height: number }[];
  img: { src: string; width: number; height: number };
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

/** Кодирование кадра по пресету: AVIF на брейкпоинт, JPEG ≈ 1440w для <img> */
export async function render(id: string, preset: ImgPreset): Promise<Rendered> {
  const q = preset.q ?? 50;
  const sources: Rendered['sources'] = [];
  let jpegFrom: { meta: ImageMetadata; frame: MediaFrame } | undefined;
  let main: MediaFrame | undefined;
  for (const s of preset.sources) {
    const f = frameOf(id, s.crop);
    main ??= frameOf(id.split('~')[0] ?? id);
    const meta = await file(f.src);
    if (!meta) throw new Error(`[img-crop] нет файла «${f.src}» для «${id}»`);
    const widths = s.widths.filter((w) => w <= meta.width);
    if (!widths.length) widths.push(meta.width);
    const out = await Promise.all(widths.map((w) => getImage({ src: meta, width: w, format: 'avif', quality: q })));
    sources.push({ media: s.media, srcset: out.map((o, i) => `${o.src} ${widths[i]}w`).join(', '), width: f.w, height: f.h });
    jpegFrom = { meta, frame: f }; // последний брейкпоинт — самый широкий
  }
  if (!jpegFrom || !main) throw new Error(`[img] пустой пресет ${preset.name}`);
  const jw = Math.min(1440, jpegFrom.meta.width);
  const jpeg = await getImage({ src: jpegFrom.meta, width: jw, format: 'jpg', quality: 75 });
  return {
    frame: main,
    sources,
    img: { src: jpeg.src, width: jpegFrom.frame.w, height: jpegFrom.frame.h },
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
