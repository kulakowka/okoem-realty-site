// Кадры новостей и статей (30 §30.9.3–30.9.4, 90 §90.15.3, §90.15.7): пресеты мест ленты и статьи — в lib/images.ts
// core (значения зоны), здесь реэкспорт для компонентов зоны и сверки media (budget-presets.test читает этот модуль);
// свои — раскладка `block` первой карточки, JPEG обложки для Article.image и метка ИИ по кадру.
import { ARTICLE_FRAME, NEWS_LEAD, NEWS_TILE, articleCover, frameOf, render, type ImgPreset } from '~/lib/images';
import type { LeadLayout } from './articles';

export { ARTICLE_FRAME, NEWS_LEAD, NEWS_TILE, articleCover };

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

/**
 * Кадр первого экрана /o-kompanii/ (ревью сайта r1 desktop P2-24: у витрины `.page--show` — кадр в 1Э), LCP (q45):
 * < 48em — во всю ширину контейнера под H1, 48–64em — 6/12 справа, ≥ 64em — 5/12 справа (critical/company.css).
 * Слоты: ≥ 100em 581 (контейнер 1440, гаттер 32), 80–100em 5/12 от 100vw − 128, 64–80em — от 100vw − 80, 48–64em —
 * половина 100vw − 64 без полугаттера. Кроп `~3x2` (мастер G-MAKET — 1662 × 1108); LH mobile 412 @1,75 → 720w.
 */
export const ABOUT_HERO = {
  name: 'aboutHero',
  q: 45,
  sizes:
    '(min-width:100em) 581px, (min-width:80em) calc(41.67vw - 67px), (min-width:64em) calc(41.67vw - 47px), (min-width:48em) calc(50vw - 42px), (min-width:37.5em) calc(100vw - 64px), calc(100vw - 40px)',
  sources: [{ crop: '3x2', widths: [540, 720, 1080] }],
} as const satisfies ImgPreset;

/** Пресет первой карточки ленты по её раскладке ≥ 64em */
export const newsLead = (layout: LeadLayout | undefined): ImgPreset => (layout === 'block' ? NEWS_LEAD_BLOCK : NEWS_LEAD);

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
