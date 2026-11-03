// Сценарии намерения (60 §60.15.3, §60.14, §60.16): общие для qa/inp.mjs (INP, LoAF), qa/transfer.mjs (JS «по намерению»)
// и e2e. Селекторы — только контракт §7.3 (id диалогов, атрибуты, острова) и классы 30 (ячейки шахматки); нет элемента —
// ScenarioSkip (шаблон ещё не сдан), а не провал.
// act() — только действие; возвращает ready() — ожидание ответа UI. INP меряет окно act → +1 с и лишь потом зовёт ready():
// ожидания Playwright опрашивают страницу в rAF и под CPU × 4 удлинили бы кадр самого взаимодействия.
import type { Locator, Page } from 'playwright';

export const SCENARIO_IDS = [
  'filter-open',
  'chip-2k',
  'show-n',
  'more-24',
  'chess-cell',
  'chess-filter',
  'calc-slider',
  'calc',
  'plan-open',
  'plan-zoom',
  'form',
  'menu',
  'write',
  'quiz',
  'gallery',
] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

/** Элемента сценария на странице нет — шаблон зоны ещё не сдан */
export class ScenarioSkip extends Error {}

/** Ожидание ответа UI после действия */
export type Ready = () => Promise<void>;

export interface Scenario {
  id: ScenarioId;
  /** Эталоны templates.json (ключ или t), где сценарий меряют: JS «по намерению» (§60.14) */
  on: readonly string[];
  /** Эталон INP-замера (§6.1, 60 §60.16): один на сценарий */
  inp?: string;
  /** Сценарии-предусловия (не меряются): шторка до чипа */
  pre?: readonly ScenarioId[];
  act(page: Page): Promise<Ready>;
}

const TIMEOUT = 5_000;

/** Первый видимый элемент по селектору; нет — ScenarioSkip */
async function need(page: Page, selector: string): Promise<Locator> {
  const all = page.locator(selector);
  const n = await all.count();
  for (let i = 0; i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i);
  throw new ScenarioSkip(`нет видимого ${selector}`);
}
const waitFor =
  (page: Page, selector: string, state: 'visible' | 'attached' = 'attached') =>
  () =>
    page.locator(selector).first().waitFor({ state, timeout: TIMEOUT });
const opened = (page: Page, id: string) => waitFor(page, `#${id}:is([open], :popover-open)`);
/** Кнопка команды диалога → диалог открыт */
const openDialog =
  (id: string) =>
  async (page: Page): Promise<Ready> => {
    await (await need(page, `[commandfor="${id}"]`)).click();
    return opened(page, id);
  };
/** Ползунок: фокус и шаг стрелкой */
const slide = (selector: string) => async (page: Page) => {
  await (await need(page, selector)).focus();
  await page.keyboard.press('ArrowRight');
  return async () => {};
};

const CATALOG = ['T04', 'T05', 'T15', 'T16'] as const;
const LOTS = ['T07', 'T08', 'T08t'] as const;

export const SCENARIOS: readonly Scenario[] = [
  { id: 'filter-open', on: CATALOG, inp: 'T15', act: openDialog('filters') },
  {
    id: 'chip-2k',
    on: CATALOG,
    inp: 'T15',
    pre: ['filter-open'],
    async act(page) {
      await (await need(page, '#filters label:has([name^="rooms"][value="2"])')).click();
      return waitFor(page, '#filters [name^="rooms"][value="2"]:checked');
    },
  },
  {
    id: 'show-n',
    on: CATALOG,
    inp: 'T15',
    pre: ['filter-open', 'chip-2k'],
    async act(page) {
      // «Показать {n}» — команда закрытия без aria-label (✕ — с подписью «Закрыть»); D91 п. 2
      await (await need(page, '#filters button[command="close"]:not([aria-label]), #filters button[type="submit"]:not(.vh)')).click();
      return waitFor(page, '#filters:not([open])');
    },
  },
  {
    id: 'more-24',
    on: CATALOG,
    inp: 'T15',
    async act(page) {
      const before = await page.locator('main [data-lot]').count();
      await (await need(page, 'main button:has-text("Показать ещё")')).click();
      return waitFor(page, `main [data-lot] >> nth=${before}`);
    },
  },
  {
    id: 'chess-cell',
    on: ['T09', 'T09k'],
    inp: 'T09',
    async act(page) {
      await (await need(page, 'main td.c--free a')).click();
      return opened(page, 'cell-preview');
    },
  },
  {
    id: 'chess-filter',
    on: ['T09', 'T09k'],
    async act(page) {
      await (await need(page, 'lot-filter[mode="chess"] label:has([name^="rooms"][value="2"])')).click();
      return waitFor(page, 'main td.c--match');
    },
  },
  {
    id: 'calc-slider',
    on: ['T18'],
    inp: 'T18:semeynaya-ipoteka',
    act: slide('mortgage-calc input[type="range"], installment-calc input[type="range"]'),
  },
  { id: 'calc', on: LOTS, act: slide('#raschet input[type="range"]') },
  { id: 'plan-open', on: LOTS, inp: 'T08:free', act: openDialog('plan-viewer') },
  {
    id: 'plan-zoom',
    on: LOTS,
    pre: ['plan-open'],
    async act(page) {
      await (await need(page, '#plan-viewer button:is([value="in"], [aria-label^="Увеличить"])')).click();
      return async () => {};
    },
  },
  {
    id: 'form',
    on: ['T01', 'T03', ...LOTS, 'T18'],
    async act(page) {
      await (await need(page, '[commandfor="lead"][value="viewing"]')).click();
      return async () => {
        await opened(page, 'lead')();
        // диалог-заглушка каркаса без формы — convert ещё не сдан
        await waitFor(page, '#lead[open] form')().catch(() => {
          throw new ScenarioSkip('в #lead нет формы');
        });
      };
    },
  },
  { id: 'menu', on: [], act: openDialog('menu') },
  { id: 'write', on: [], act: openDialog('napisat') },
  { id: 'quiz', on: ['T01', 'T15', 'T16'], act: openDialog('quiz') },
  {
    id: 'gallery',
    on: ['T03', 'T13'],
    async act(page) {
      // кадр T13 — `<button>` (30 §30.13.3), на T03 острова нет (ссылки на T13)
      await (await need(page, 'gallery-view :is(button, a)')).click();
      return waitFor(page, 'gallery-view dialog[open]');
    },
  },
];

export const scenario = (id: ScenarioId): Scenario => {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`scenarios: нет сценария «${id}»`);
  return s;
};

/** Сценарии эталона по ключу (`T08:free`) или шаблону (`T08`) */
export const scenariosFor = (key: string, t: string | null): Scenario[] =>
  SCENARIOS.filter((s) => s.on.includes(key) || (t !== null && s.on.includes(t)));

/** Предусловия сценария (без замера): каждое — действие и ожидание ответа */
export async function prepare(page: Page, s: Scenario): Promise<void> {
  for (const id of s.pre ?? []) await (await scenario(id).act(page))();
}

/** Сценарий целиком: действие и ответ UI (e2e, transfer) */
export async function play(page: Page, s: Scenario): Promise<void> {
  await (
    await s.act(page)
  )();
}
