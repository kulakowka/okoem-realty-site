// Пресеты кадров лота по месту (ревью lot r1 P2-40): мобайл — контейнер, а не 100vw (на 412 @1,75 — 720w вместо 1080w);
// ≥ 64em — колонка 7/12 контейнера (поля 40 · 64, gutter 24, max 1432 — как пресеты complex). Кропы и ширины — core IMG.
import { IMG, type ImgPreset } from '../../lib/images.ts';

const COL7 = '(min-width:100em) 821px, (min-width:80em) calc((100vw - 152px) * 7 / 12), (min-width:64em) calc((100vw - 104px) * 7 / 12)';
const FULL = '(min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)';

/** Вкладка «Вид» T08: бокс панели — 7/12 на десктопе, контейнер на мобайле. ≥ 37.5em — бокс 4 : 3 (30 §30.13.4): кроп по
 *  раме `~win-4x3` media (D142 п. 1; правило --budget «вид лота 4:3» 755w q50 ≤ 50, ряд до 1510w); мобайл — как IMG.view */
export const VIEW: ImgPreset = {
  ...IMG.view,
  sizes: `${COL7}, ${FULL}`,
  sources: [
    ...IMG.view.sources.filter((x) => x.media !== '(width >= 37.5em)'),
    { media: '(width >= 37.5em)', crop: 'win-4x3', widths: [540, 755, 1080, 1510] },
  ],
};
/** B04 «Отделка» T07, T08: кадр 7/12 (6 / -1 сетки), мобайл — контейнер. Мастер 3:2 и на мобайле, без `~4x5` (90 §90.15.3):
 *  портрет 328 × 410 на T08 — 4 % длины на 360 при пределе 11 000 (D131: SPEC выше модуля; ревью lot final spec P1-1) */
export const INTERIOR: ImgPreset = { ...IMG.interior, sizes: `${COL7}, ${FULL}`, sources: [{ widths: [540, 720, 1080, 1440] }] };
