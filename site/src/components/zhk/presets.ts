// Пресеты кадров зоны по фактической ширине места (ревью media r1, complex r1/r2 perf): мобайл — контейнер, а не 100vw
// (1080w → 720w на 412 @1,75); 37.5–48em — контейнер, 48–64em — половина (две колонки T03), ≥ 64em — колонка 7/12 или
// 5/12 контейнера (поля 40 · 64, gutter 24, max 1432). Ленты snap — плитка min(85 %, 26rem), с 37.5em — min(45 %, 26rem).
// Кропы и ширины — core IMG и 90 §90.15.3; меняем sizes и ряд B04 (540w). Все пресеты мест зоны — здесь: их сверяет с
// правилами --budget scripts/media/budget-presets.test.ts (ревью media r3 perf P2-1). `min()` в sizes нет — потолок
// плитки задан media-условием (его разбирает и тест media).
import { IMG, SIZES_2, type ImgPreset } from '~/lib/images';
import { cropFor, SNAP_TILE, type Manifest } from './gallery';

/** Колонка n/12 контейнера ≥ 64em (gutter между колонками split); n может быть дробным — доля колонки */
const col = (n: number) => {
  const k = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return `(min-width:100em) ${Math.round(((1432 - 24) * n) / 12)}px, (min-width:80em) calc((100vw - 152px) * ${k} / 12), (min-width:64em) calc((100vw - 104px) * ${k} / 12)`;
};
/** < 64em — во всю ширину контейнера */
const FULL = '(min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)';
/** 48–64em — колонка 1/2 контейнера (поля 32, gutter 20): T03 «текст | кадр» (ревью r2 design P2-7) */
const HALF = '(min-width:48em) calc((100vw - 84px) / 2)';

/**
 * Hero T03 ≥ 64em: кроп `~21x9` (30 §30.17) в боксе, который на 64–100em тянет плита — 1,32–2,08 : 1, а не 21 : 9;
 * `object-fit: cover` рисует кадр по высоте бокса шириной 1 420–1 860 px при окне 1 024–1 600 (замер 5 ЖК, ВЛ — шире
 * всех). `sizes` = эта ширина, а не 100vw: при 100vw браузер брал 1280w и растягивал его в 1,15–1,45 раза (мыло и
 * артефакты AVIF, ревью r3 perf P2-1). С 100em бокс — 21 : 9 (кадр = окно). Кропы, ширины и q — IMG.heroZhk core.
 */
export const HERO_ZHK: ImgPreset = { ...IMG.heroZhk, sizes: '(min-width:100em) 100vw, (min-width:64em) 1860px, 100vw' };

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
 * ZhkCard compact в сетке 4 колонки ≥ 64em (T15 catalog: 1 · 2 × 2 · 4 в ряд): ¼ контейнера, не ⅓ — на 1440 плитка 310 px
 * брала 540w вместо 360w (просьба catalog, ревью catalog r1 perf P2-2). Кроп и ряд — IMG.zhkCompact
 */
export const ZHK_COMPACT4: ImgPreset = {
  ...IMG.zhkCompact,
  name: 'zhkCompact',
  sizes:
    '(min-width:100em) 338px, (min-width:80em) calc((100vw - 200px) / 4), (min-width:64em) calc((100vw - 152px) / 4), (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)',
};

/**
 * B04: один кадр — колонка 7/12 (48–64em — 1/2); пара: 37.5–48em — 3fr + 2fr контейнера, ≥ 48em — первый во всю колонку
 * (как «Двор»), второй под ним на 7/12 колонки справа (ревью r1 design P2-24). Второй < 37.5em скрыт и не грузится.
 * `i` — номер кадра в паре
 */
export function textSizes(n: 1 | 2, i: 0 | 1, card = false): string {
  // карточка snap-ряда < 37.5em: min(85 %, 26rem) без полей карточки
  const mob = card ? 'calc(85vw - 44px)' : 'calc(100vw - 32px)';
  if (n === 1) return `${col(7)}, ${HALF}, (min-width:37.5em) calc(100vw - 64px), ${mob}`;
  if (i === 0) return `${col(7)}, ${HALF}, (min-width:37.5em) calc((100vw - 84px) * 0.6), ${mob}`;
  return `${col((7 * 7) / 12)}, (min-width:48em) calc((100vw - 84px) * 7 / 24), (min-width:37.5em) calc((100vw - 84px) * 0.4), ${mob}`;
}

/**
 * Пресет кадра B04 (30 §30.9.4, 90 §90.15.3): < 37.5em ~4x5 — интерьер и двор (карточка snap-ряда — 3:2, короче на 160 px);
 * аэросъёмка «Концепции» (`aer`, мастер 16:9) — ~3x2: 4:5 у панорамы оставлял узкий вырез, а 30 §30.9.4 держит 4:5 за
 * интерьером и двором (интеграция r2, длина на 360 D131: −191 px на каждой T03). Шире — мастер 3:2 или ~3x2; ряд
 * ≥ 37.5em с 540w у одного кадра и у пары (ревью r1/r2 perf: кадр 270–537 css брал 720w)
 */
export function textPreset(m: Manifest, id: string, n: 1 | 2, i: 0 | 1, card = false): ImgPreset {
  return {
    ...IMG.interior,
    sizes: textSizes(n, i, card),
    sources: [
      card
        ? { media: '(width < 37.5em)', crop: cropFor(m, id, '3x2'), widths: [360, 540, 720] }
        : { media: '(width < 37.5em)', crop: cropFor(m, id, m[id]?.kind === 'aer' ? '3x2' : '4x5'), widths: [540, 720, 1080] },
      { media: '(min-width: 37.5em)', crop: cropFor(m, id, '3x2'), widths: [540, 720, 1080, 1440] },
    ],
  };
}

/** ≥ 64em-часть SIZES_3 core: треть контейнера с потолком 459 px с 100em (поля 40 · 64, gutter 24, max 1432) */
const THIRD = '(min-width:100em) 459px, (min-width:80em) calc((100vw - 176px) / 3), (min-width:64em) calc((100vw - 128px) / 3)';
/** B09 «Фото готового ЖК»: 3 кадра 3:2 в ряд ≥ 64em (потолок 459 px — на 1920 540w, а не 720w: ревью r3 perf P2-2), ниже —
 *  snap-лента (с 37.5em плитка 45 %, ревью r2 perf P2-1) */
export const photoPreset = (m: Manifest, id: string): ImgPreset => ({
  name: 'photo',
  sizes: `${THIRD}, ${SNAP_TILE}`,
  sources: [{ crop: cropFor(m, id, '3x2'), widths: [360, 540, 720, 1080] }],
});

/** T24 «Сданы»: кадр {z}-EXT 3:2 шапкой карточки (2 колонки с 37.5em; ревью r2 design P2-8 — ссылка обещала фото) */
export const builtCardPreset = (m: Manifest, id: string): ImgPreset => ({ ...photoPreset(m, id), sizes: SIZES_2 });
