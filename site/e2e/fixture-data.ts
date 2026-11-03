// Данные фикстур хранилища (60 §60.15.3 `fixture`): без Playwright — их читают e2e/fixtures.ts и qa/lh.mjs (CDP).
/** Снимок хранилища: ключ localStorage → значение (JSON) */
export interface StoreFixture {
  local: Record<string, unknown>;
}

// Свободные лоты ТЗ К4 разных планировок (каталог детерминирован, D7): эталон T08 free и сосед по корпусу
const LOT_A = 'tz-k4-118';
const LOT_B = 'tz-k4-9';
const T0 = Date.UTC(2026, 10, 1, 9); // «добавлено» — эпоха легенды, порядок: новые первыми (80 §80.12)

export const FIXTURES = {
  /** T29 `/sravnenie/` (§6.1): два лота в `cmp.v1` */
  'cmp-2': {
    local: {
      'cmp.v1': {
        v: 1,
        items: [
          { id: LOT_A, t: T0 + 1000 },
          { id: LOT_B, t: T0 },
        ],
      },
    },
  },
  /** T29 `/izbrannoe/`: те же два лота в `fav.v1` (снимок `l` — для проданных) */
  'fav-2': {
    local: {
      'fav.v1': {
        v: 1,
        items: [
          { id: LOT_A, t: T0 + 1000, l: 'Кв. 118, корп. 4 · Тихий затон' },
          { id: LOT_B, t: T0, l: 'Кв. 9, корп. 4 · Тихий затон' },
        ],
      },
    },
  },
} as const satisfies Record<string, StoreFixture>;
export type FixtureId = keyof typeof FIXTURES;
export const FIXTURE_LOTS = [LOT_A, LOT_B] as const;

export const isFixture = (id: string): id is FixtureId => Object.hasOwn(FIXTURES, id);
