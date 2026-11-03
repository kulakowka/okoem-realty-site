// Пресеты кадров стройки по фактической ширине места (ревью media r1, perf): мобайл — контейнер, а не 100vw
// (1080w → 720w на 412 @1,75); ≥ 64em — 7/12 (T11, B08 одиночный) или 1/2 (B08 × 2). Кропы и ширины — core IMG.
import { IMG, SIZES_2, type ImgPreset } from '~/lib/images';

export const BUILD_WIDE: ImgPreset = {
  ...IMG.construction,
  sizes: '(min-width:100em) 820px, (min-width:64em) 56vw, (min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)',
};
export const BUILD_HALF: ImgPreset = { ...IMG.construction, sizes: SIZES_2 };
