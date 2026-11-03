// Тексты ячейки шахматки и превью (20 §20.11, 30 §30.14.4, D43, D91 п. 6): одна функция для SSR и острова <chess-grid>.
// Модуль без данных и импортов — его тянет клиентский бандл острова (≤ 3 КБ br).

/** «В ячейке» (query `cell`, 20 §20.11): цена · площадь; `ppm`, `num` — P1 */
export type CellMode = 'price' | 'area';
export const CELL_MODES: readonly CellMode[] = ['price', 'area'];

/** Ячейка в продаже или брони: свободна · забронирована */
export type CellStatus = 'free' | 'reserved';

/**
 * Данные ссылки ячейки (`data-json`): № · этаж · тип («2к», «ст») · площадь «64,2» · млн «18,4» · цена «18 412 000 ₽» ·
 * файл плана `{zhk}-{slug}{-m}` · иконка и строка HorizonMeter line. Превью и режим «В ячейке» читают только их.
 */
export type CellData = [
  number: number,
  floor: number,
  type: string,
  area: string,
  mln: string,
  price: string,
  plan: string,
  icon: string,
  view: string,
];

const NBSP = ' ';
const NBHY = '‑';
const STATUS: Readonly<Record<CellStatus, string>> = { free: 'свободна', reserved: 'забронирована' };

/** Тип в ячейке по roomsLegal (D21): студия — «ст», иначе «{n}к» */
export const cellType = (roomsLegal: number | null) => (roomsLegal ? `${roomsLegal}к` : 'ст');
/** «2к» → «2-комн.», «ст» → «Студия» */
export const typeLong = (t: string) => (t === 'ст' ? 'Студия' : `${t.slice(0, -1)}${NBHY}комн.`);

/** Видимый текст ячейки: две строки (`white-space: pre-line`, первая — 600 через ::first-line) */
export const cellText = (d: CellData, mode: CellMode) => `${d[2]}\n${mode === 'area' ? d[3] : d[4]}`;

/** `.vh` ячейки: единицы видимого числа, номер, второе число и статус (2.5.3 — имя начинается с видимого текста) */
export const cellVh = (d: CellData, mode: CellMode, status: CellStatus) =>
  mode === 'area'
    ? `${NBSP}м², кв.${NBSP}${d[0]}, ${d[4]}${NBSP}млн${NBSP}₽, ${STATUS[status]}`
    : `${NBSP}млн${NBSP}₽, кв.${NBSP}${d[0]}, ${d[3]}${NBSP}м², ${STATUS[status]}`;

/** Заголовок превью: «№ 118 · 2-комн. · 64,2 м² · эт. 7» (D91 п. 6); «·» не начинает строку */
export const previewTitle = (d: CellData) => `№${NBSP}${d[0]}${NBSP}· ${typeLong(d[2])}${NBSP}· ${d[3]}${NBSP}м²${NBSP}· эт.${NBSP}${d[1]}`;

/** Значение query `cell`: неизвестное — цена */
export const modeOf = (search: string): CellMode => (new URLSearchParams(search).get('cell') === 'area' ? 'area' : 'price');
