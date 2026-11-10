// Кадры новостей и статей (30 §30.9.3–30.9.4, 90 §90.15.3, §90.15.7): пресеты мест зоны content и JPEG обложки для
// Article.image. Значения — из таблиц модулей без изменений; IMG core (lib/images.ts) их пока не содержит.
// TODO(core): NEWS_TILE, NEWS_LEAD и articleCover() — в IMG (в ветке core уже есть, кроме NEWS_LEAD и 768w обложки —
// просьба в .builds/inbox/core.md), после синхронизации здесь — реэкспорт.
import { SIZES_3, frameOf, manifest, render, type ImgPreset } from '~/lib/images';
import type { LeadLayout } from './articles';

/**
 * Карточка ленты T21 и B16 (30 §30.9.3): < 37.5em — строка 96 × 72 (первая карточка ленты — `IMG.cover`), шире —
 * плитка 4:3 по SIZES_3. Один источник `~4x3`: ширину выбирает `sizes`.
 */
export const NEWS_TILE = {
  name: 'newsTile',
  sizes: SIZES_3.replace(/calc\(100vw - 32px\)$/, '96px'),
  sources: [{ crop: '4x3', widths: [240, 360, 540, 720, 1080] }],
} as const satisfies ImgPreset;

/**
 * Первая карточка первой страницы ленты T21 и журнала T23 — LCP (20 §20.17 «первая на 2 колонки»): < 37.5em — во всю
 * колонку, 37.5–64em — строка во всю ширину, кадр 3/5 (critical/feed.css: строго крупнее кадров соседей — LCP-узел
 * не решает порядок отрисовки, ревью perf r2), ≥ 64em — 2 из 3 колонок (как `ZhkCard feature`, 30 §30.9.4). q45 — LCP.
 */
export const NEWS_LEAD = {
  name: 'newsLead',
  sizes: '(min-width:100em) 950px, (min-width:64em) 66vw, (min-width:37.5em) calc((100vw - 84px) * 0.6), calc(100vw - 32px)',
  q: 45,
  sources: [{ crop: '4x3', widths: [360, 540, 720, 1080, 1440] }],
} as const satisfies ImgPreset;

/**
 * Первая карточка в раскладке `block` (2 × 2, `leadLayout()`): ≥ 64em кадр тянется на высоту двух соседних карточек —
 * бокс почти квадратный (621 × 656 на 1024, 867 × 851 на 1440, 949 × 907 на 1920). Кадр 4:3 под `object-fit: cover`
 * рисовался шире бокса в 1,29–1,41 раза: недобор ×1,12–1,58 и 24–29 % скачанных пикселей за краем (ревью perf r3 P2-1).
 * Там — кроп `~1x1` (cover-кадры его имеют, D95 п. 3): рисованная ширина = max(ширина, высота) бокса ≤ `sizes` 66vw;
 * уже 64em — как NEWS_LEAD. Имя то же — место то же (правило `--budget` кропа `~1x1` — просьба к media).
 */
export const NEWS_LEAD_BLOCK = {
  ...NEWS_LEAD,
  sources: [
    { media: '(width < 64em)', crop: '4x3', widths: NEWS_LEAD.sources[0].widths },
    { media: '(width >= 64em)', crop: '1x1', widths: [720, 1080, 1440] },
  ],
} as const satisfies ImgPreset;

/** Пресет первой карточки ленты по её раскладке ≥ 64em */
export const newsLead = (layout: LeadLayout | undefined): ImgPreset => (layout === 'block' ? NEWS_LEAD_BLOCK : NEWS_LEAD);

/**
 * Кадр в тексте статьи T23a (`:::frame`, 20 §20.17): `~3x2` по ширине колонки текста — замер (ревью perf r1 P2-2):
 * ≥ 80em — 790 px (66ch кеглем 18), 64–80em — 8/12 контейнера (621 на 1024, ≤ 760), 37.5–64em — контейнер (≤ 756),
 * мобайл — во всю колонку. Ряд — 4 ширины (каждая — строка srcset в HTML T23a, D76): 800w — колонка 760–790 css на 1x
 * без лишних байт (1080w на 790 — LH image-delivery 0,5), 1080w и 1320w — 2x и 3x. Не LCP — lazy, q50.
 */
export const ARTICLE_FRAME = {
  name: 'articleFrame',
  sizes: '(min-width:80em) 790px, (min-width:64em) calc(66.67vw - 61px), (min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)',
  sources: [{ crop: '3x2', widths: [360, 800, 1080, 1320] }],
} as const satisfies ImgPreset;

/**
 * Кроп обложки 16:9 (90 §90.15.3 «мастер или `~16x9`»): у мастера 3:2 — `~16x9`, у мастера 16:9 — сам мастер (в
 * манифесте media `~16x9` есть и у него, в фикстуре плейсхолдеров — нет). Ни того ни другого — ошибка сборки.
 */
export function coverCrop(id: string, m: Readonly<Record<string, { w: number; h: number }>> = manifest): '16x9' | undefined {
  if (m[`${id}~16x9`]) return '16x9';
  const f = m[id];
  if (f && Math.abs(f.w / f.h - 16 / 9) < 0.02) return undefined;
  throw new Error(`[img-crop] у обложки «${id}» нет 16:9 — ни мастера, ни ~16x9`);
}

/**
 * Обложка T22, T23a — LCP (90 §90.15.3): 16:9-форма, [540, 720, 768, 1080, 1440] — 768w обязательна (60 §60.9: LH
 * mobile рисует 721 px, без неё берётся 1080w); < 37.5em — во всю ширину экрана, шире — во всю ширину контейнера
 */
export const articleCover = (id: string): ImgPreset => ({
  name: 'articleCover',
  sizes:
    '(min-width:96em) 1440px, (min-width:80em) calc(100vw - 128px), (min-width:64em) calc(100vw - 80px), (min-width:37.5em) calc(100vw - 64px), 100vw',
  q: 45,
  sources: [{ crop: coverCrop(id), widths: [540, 720, 768, 1080, 1440] }],
});

/** JPEG для Article.image (90 §90.15.7): [16:9, ~4x3, ~1x1] — тот же getImage, что `src` у <Img> */
export async function coverJpegs(id: string): Promise<string[]> {
  const one = (crop: string, w: number) => render(id, { name: `jpeg-${crop}`, sizes: '100vw', sources: [{ crop, widths: [w] }] });
  const out = await Promise.all([render(id, articleCover(id)), one('4x3', 1440), one('1x1', 1200)]);
  return out.map((r) => r.img.src);
}

/**
 * Метка ИИ кадра (70 §70.15.3, [ai-badge]): стройка (`kind: build` манифеста) — «ИИ-изображение, не реальная съёмка»
 * (`photo`), прочие — «Визуализация · ИИ». По кадру, а не по рубрике: обложка стройки бывает и у новости продаж.
 */
export const aiLabelOf = (id: string): 'photo' | 'render' => (frameOf(id).kind === 'build' ? 'photo' : 'render');
