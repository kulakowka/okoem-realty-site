// Пресеты кадров зоны по фактической ширине места (ревью media r1, complex r1 perf): мобайл — контейнер, а не 100vw
// (1080w → 720w на 412 @1,75); ≥ 64em — колонка 7/12 или 5/12 контейнера (поля 40 · 64, gutter 24, max 1432).
// Кропы и ширины — core IMG; меняем только sizes (и q у LCP — 45, 60 §60.9).
import { IMG, SIZES_2, type ImgPreset } from '~/lib/images';

/** Колонка n/12 контейнера ≥ 64em (gutter между колонками split); n может быть дробным — доля колонки */
const col = (n: number) => {
  const k = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return `(min-width:100em) ${Math.round(((1432 - 24) * n) / 12)}px, (min-width:80em) calc((100vw - 152px) * ${k} / 12), (min-width:64em) calc((100vw - 104px) * ${k} / 12)`;
};
/** < 64em — во всю ширину контейнера */
const FULL = '(min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)';

/** Стройка T11 и B08 (одна колонка): кадр 7/12 контейнера, не 56vw (ревью r1 perf P2-2: 1080w вместо 720w на 1366) */
export const BUILD_WIDE: ImgPreset = { ...IMG.construction, sizes: `${col(7)}, ${FULL}` };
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
 * B04: один кадр — колонка 7/12; пара: 37.5–64em — 3fr + 2fr контейнера, ≥ 64em — первый во всю колонку 7/12 (как
 * «Двор»), второй под ним на 7/12 колонки справа (ревью r1 design P2-24). Второй < 37.5em скрыт и не грузится.
 * `i` — номер кадра в паре
 */
export function textSizes(n: 1 | 2, i: 0 | 1, card = false): string {
  // карточка snap-ряда < 37.5em: min(85 %, 26rem) без полей карточки
  const mob = card ? 'calc(85vw - 44px)' : 'calc(100vw - 32px)';
  if (n === 1) return `${col(7)}, (min-width:37.5em) calc(100vw - 64px), ${mob}`;
  const tab = `(min-width:37.5em) calc((100vw - 84px) * ${i === 0 ? 0.6 : 0.4})`;
  return `${col(i === 0 ? 7 : (7 * 7) / 12)}, ${tab}, ${mob}`;
}
