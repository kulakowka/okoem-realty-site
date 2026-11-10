// Данные фикстур хранилища (60 §60.15.3 `fixture`): без Playwright — их читают e2e/fixtures.ts и qa/lh.mjs (CDP).
/** Снимок хранилища: ключ localStorage → значение (JSON) */
export interface StoreFixture {
  local: Record<string, unknown>;
}

// Свободные лоты ТЗ К4 разных планировок (каталог детерминирован, D7): эталон T08 free и сосед по корпусу;
// цены — снимок `p` при добавлении (80 §80.12), сверяются с каталогом в scripts/qa/fixture-data.test.ts
const LOT_A = 'tz-k4-118';
const LOT_B = 'tz-k4-9';
const PRICE = { [LOT_A]: 23_158_520, [LOT_B]: 20_154_640 };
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
  /** T29 `/izbrannoe/`: те же два лота в `fav.v1` — `{id, t, p, l}`: цена и подпись при добавлении (для проданных) */
  'fav-2': {
    local: {
      'fav.v1': {
        v: 1,
        items: [
          { id: LOT_A, t: T0 + 1000, p: PRICE[LOT_A], l: 'Кв. 118, корп. 4 · Тихий затон' },
          { id: LOT_B, t: T0, p: PRICE[LOT_B], l: 'Кв. 9, корп. 4 · Тихий затон' },
        ],
      },
    },
  },
} as const satisfies Record<string, StoreFixture>;
export type FixtureId = keyof typeof FIXTURES;
export const FIXTURE_LOTS = [LOT_A, LOT_B] as const;

export const isFixture = (id: string): id is FixtureId => Object.hasOwn(FIXTURES, id);
