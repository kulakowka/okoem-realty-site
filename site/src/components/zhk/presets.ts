// Пресеты кадров зоны по фактической ширине места (ревью media r1, complex r1 perf): мобайл — контейнер, а не 100vw
// (1080w → 720w на 412 @1,75); ≥ 64em — колонка 7/12 или 5/12 контейнера (поля 40 · 64, gutter 24, max 1432).
// Кропы и ширины — core IMG; меняем только sizes (и q у LCP — 45, 60 §60.9).
import { IMG, SIZES_2, type ImgPreset } from '~/lib/images';

/** Колонка n/12 контейнера ≥ 64em (gutter между колонками split) */
const col = (n: number) =>
  `(min-width:100em) ${Math.round(((1432 - 24) * n) / 12)}px, (min-width:80em) calc((100vw - 152px) * ${n} / 12), (min-width:64em) calc((100vw - 104px) * ${n} / 12)`;
/** < 64em — во всю ширину контейнера */
const FULL = '(min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)';

export const BUILD_WIDE: ImgPreset = {
  ...IMG.construction,
  sizes: '(min-width:100em) 820px, (min-width:64em) 56vw, (min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)',
};
/** LCP T11 (кадр блока 1): AVIF q45 */
export const BUILD_LCP: ImgPreset = { ...BUILD_WIDE, q: 45 };
export const BUILD_HALF: ImgPreset = { ...IMG.construction, sizes: SIZES_2 };

/** B02: кадр вида 7/12 (T01 на dark, T03 на tint) */
export const VIEW: ImgPreset = { ...IMG.view, sizes: `${col(7)}, ${FULL}` };

/** T02 ZhkCard list: кадр 5/12, 37.5–64em — 1/2 */
export const ZHK_LIST: ImgPreset = {
  ...IMG.zhkList,
  sizes: `${col(5)}, (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)`,
};

/**
 * B04: один кадр — колонка 7/12; два — 3fr + 2fr той же колонки (второй < 37.5em скрыт и не грузится).
 * `i` — номер кадра в паре
 */
export function textSizes(n: 1 | 2, i: 0 | 1): string {
  if (n === 1) return `${col(7)}, ${FULL}`;
  const share = i === 0 ? 3 / 5 : 2 / 5;
  const k = (7 * share).toFixed(2);
  return `(min-width:100em) ${Math.round(((1432 - 24) * 7 * share) / 12)}px, (min-width:80em) calc((100vw - 152px) * ${k} / 12), (min-width:64em) calc((100vw - 104px) * ${k} / 12), (min-width:37.5em) calc((100vw - 84px) * ${share}), calc(100vw - 32px)`;
}
