// Пресеты кадров лота по месту (ревью lot r1 P2-40): мобайл — контейнер, а не 100vw (на 412 @1,75 — 720w вместо 1080w);
// ≥ 64em — колонка 7/12 контейнера (поля 40 · 64, gutter 24, max 1432 — как пресеты complex). Кропы и ширины — core IMG.
import { IMG, type ImgPreset } from '../../lib/images.ts';

const COL7 = '(min-width:100em) 821px, (min-width:80em) calc((100vw - 152px) * 7 / 12), (min-width:64em) calc((100vw - 104px) * 7 / 12)';
const FULL = '(min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)';

/** Вкладка «Вид» T08: бокс панели — 7/12 на десктопе, контейнер на мобайле */
export const VIEW: ImgPreset = { ...IMG.view, sizes: `${COL7}, ${FULL}` };
/** B04 «Отделка» T07, T08: кадр 7/12 (6 / -1 сетки), мобайл — контейнер */
export const INTERIOR: ImgPreset = { ...IMG.interior, sizes: `${COL7}, ${FULL}` };
