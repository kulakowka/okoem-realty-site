// Сценарии намерения (60 §60.15.3, §60.14, §60.16): общие для qa/inp.mjs (INP, LoAF), qa/transfer.mjs (JS «по намерению»)
// и e2e. Селекторы — только контракт §7.3 (id диалогов, атрибуты, острова) и классы 30 (ячейки шахматки); нет элемента —
// ScenarioSkip: вызывающий решает по эталону — pending (шаблон не сдан) — пропуск, сдан — ошибка «хук не найден».
// act() — только действие; возвращает ready() — ожидание ответа UI. INP меряет окно act → +1 с и лишь потом зовёт ready():
// ожидания Playwright опрашивают страницу в rAF и под CPU × 4 удлинили бы кадр самого взаимодействия.
// warm() — прогрев острова `intent` до действия (фокус → import() → customElements.define): INP меряет ответ острова,
// а не нативного контрола; transfer считает прогрев частью намерения (JS острова — в его сумме).
import type { Locator, Page } from 'playwright';
import { firstReachable } from '../scripts/qa/reach.mjs';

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
  /** Зона-владелец хука (остров §7.3 Ж): нет хука, пока она не сдана, — пропуск и на сданной странице чужой зоны */
  owner: string;
  /**
   * Сценарий к странице не относится по спецификации (не «хук не найден»): есть `selector` — пропуск с причиной `why`;
   * `max` — предел карточек `main [data-lot]`, сверх него разметка «не относится» сама ошибка (страница не та)
   */
  notOn?: { selector: string; why: string; max?: number };
  /** Прогрев острова до действия: INP и e2e — вне замера, transfer — в намерении */
  warm?(page: Page): Promise<void>;
  act(page: Page): Promise<Ready>;
}

const TIMEOUT = 5_000;

/** Первый видимый элемент по селектору, с ожиданием до TIMEOUT (форму шторки вставляют после открытия — ревью catalog r1
 *  perf); нет — ScenarioSkip */
async function need(page: Page, selector: string): Promise<Locator> {
  const all = page.locator(selector).filter({ visible: true });
  const first = all.first();
  try {
    await first.waitFor({ state: 'visible', timeout: TIMEOUT });
  } catch {
    throw new ScenarioSkip(`нет видимого ${selector}`);
  }
  // не кнопка уходящего или ушедшего за окно бара (D143; T08 при странице шире окна — бар ниже видимого): клик ждал 30 с
  return (await firstReachable(all)) ?? first;
}
/**
 * Ввод замера INP (qa/inp.mjs): касание по координатам, а не `locator.click()`. Проверки и bbox Playwright (задачи CDP)
 * попадали в кадр взаимодействия и прибавляли 5–15 мс к LoAF (`filter-open` T15 50 > 50 — ревью catalog final perf,
 * интеграция r1): координаты — до паузы в кадр, затем `touchscreen.tap` (412 — touch-контекст, как у человека)
 */
let tapInput = false;
export const setTapInput = (on: boolean): void => {
  tapInput = on;
};
/**
 * Нажать цель сценария: в замере INP — касанием (см. setTapInput), иначе клик Playwright. Рамка — после покоя раскладки:
 * прокрутка будит `content-visibility: auto` соседних блоков, и якорь прокрутки сдвигает цель уже после scrollIntoView
 * (интеграция r2: «Показать ещё» T15 уезжала на 64 px, касание по старой рамке шло мимо — more-24 ✗ по таймауту 5 с).
 * Касание мимо цели (сверху другой узел) — ошибка с именем узла, а не таймаут ответа
 */
async function press(page: Page, el: Locator): Promise<void> {
  const touch = tapInput && (await page.evaluate(() => navigator.maxTouchPoints > 0));
  if (!touch) return el.click();
  await el.scrollIntoViewIfNeeded();
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))));
  let b = await el.boundingBox();
  for (let i = 0; i < 20; i++) {
    await frame();
    const nb = await el.boundingBox();
    const still = !!b && !!nb && Math.abs(nb.x - b.x) < 0.5 && Math.abs(nb.y - b.y) < 0.5;
    b = nb;
    if (still) break;
  }
  if (!b) return el.click();
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  const over = await el.evaluate(
    (t, [px, py]) => {
      const e = document.elementFromPoint(px, py);
      return !e || t.contains(e)
        ? ''
        : `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.split(' ')[0]}` : ''}`;
    },
    [x, y],
  );
  if (over) throw new Error(`касание ${Math.round(x)},${Math.round(y)} — сверху ${over}, не цель сценария`);
  await frame(); // проверки CDP — до паузы, не в кадре взаимодействия
  await page.touchscreen.tap(x, y);
}
const waitFor =
  (page: Page, selector: string, state: 'visible' | 'attached' = 'attached') =>
  () =>
    page.locator(selector).first().waitFor({ state, timeout: TIMEOUT });
const opened = (page: Page, id: string) => waitFor(page, `#${id}:is([open], :popover-open)`);
/**
 * Кнопка команды диалога → диалог открыт. Кнопка — открывающая (не close/request-close); `whole` — только без `value`
 * или с пустым: у `#filters` на ≥ 64em полоса держит кнопки групп (`value="zhk"` — поповер одной группы, D91 п. 4),
 * а вся шторка — «Фильтры» бара или «Ещё» полосы (ревью qa r2 P1-1)
 */
const openDialog =
  (id: string, { whole = false } = {}) =>
  async (page: Page): Promise<Ready> => {
    const open = `[commandfor="${id}"]:not([command="close"], [command="request-close"])`;
    await press(page, await need(page, whole ? `${open}:is(:not([value]), [value=""])` : open));
    return opened(page, id);
  };
/** Остров определён (`customElements.define` после import() по намерению) */
const defined = (page: Page, tags: readonly string[]) =>
  page.waitForFunction((t) => t.some((x) => !!customElements.get(x)), tags, { timeout: TIMEOUT });
/** Прогрев острова `intent`: фокус на поле внутри (focusin → import()) и ожидание define; фокус снимается */
const warmIsland = (selector: string, tags: readonly string[]) => async (page: Page) => {
  await (await need(page, selector)).focus();
  await defined(page, tags);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
};
/** Ползунок: фокус и шаг стрелкой (остров уже определён — warm) */
const slide = (selector: string) => async (page: Page) => {
  await (await need(page, selector)).focus();
  await page.keyboard.press('ArrowRight');
  return async () => {};
};
const CALC = ['mortgage-calc', 'installment-calc'] as const;

const CATALOG = ['T04', 'T05', 'T15', 'T16'] as const;
/**
 * Малый остаток T04/T05 (`lotsInSale` ≤ 24: `sg`, `sl`; 20 §20.8.5, D139 п. 7): все лоты в SSR без шторки, JSON и «Ещё»,
 * бар `zhk` — сценариев выборщика нет (интеграция r1: T04:sl × 4 «хук не найден»)
 */
const SMALL = { selector: 'main .cat-small', why: 'малый остаток — без #filters и «Ещё» (20 §20.8.5, D139 п. 7)', max: 24 };
const LOTS = ['T07', 'T08', 'T08t'] as const;

export const SCENARIOS: readonly Scenario[] = [
  { id: 'filter-open', on: CATALOG, inp: 'T15', owner: 'catalog', notOn: SMALL, act: openDialog('filters', { whole: true }) },
  {
    id: 'chip-2k',
    on: CATALOG,
    inp: 'T15',
    owner: 'catalog',
    notOn: SMALL,
    pre: ['filter-open'],
    async act(page) {
      // чипы шторки рисует движок после JSON (первый ввод): ждём их, иначе предусловие show-n кликало бы в пустоту
      await waitFor(page, '#filters label:has([name^="rooms"])', 'visible')().catch(() => {
        throw new ScenarioSkip('нет чипов #filters [name^="rooms"]');
      });
      // «2-комн.», а на посадочной, где «2» — пресет (T05), первый неотмеченный чип: клик по пресету снял бы его
      const chip = (await page.locator('#filters label:has([name^="rooms"][value="2"]:not(:checked))').count())
        ? await need(page, '#filters label:has([name^="rooms"][value="2"]:not(:checked))')
        : await need(page, '#filters label:has([name^="rooms"]:not(:checked))');
      const value = await chip.locator('[name^="rooms"]').getAttribute('value');
      await press(page, chip);
      return waitFor(page, `#filters [name^="rooms"][value="${value}"]:checked`);
    },
  },
  {
    id: 'show-n',
    on: CATALOG,
    inp: 'T15',
    owner: 'catalog',
    notOn: SMALL,
    pre: ['filter-open', 'chip-2k'],
    async act(page) {
      // «Показать {n}» — команда закрытия без aria-label (✕ — с подписью «Закрыть»); D91 п. 2
      await press(page, await need(page, '#filters button[command="close"]:not([aria-label]), #filters button[type="submit"]:not(.vh)'));
      return waitFor(page, '#filters:not([open])');
    },
  },
  {
    id: 'more-24',
    on: CATALOG,
    inp: 'T15',
    owner: 'catalog',
    notOn: SMALL,
    async act(page) {
      const before = await page.locator('main [data-lot]').count();
      await press(page, await need(page, 'main button:has-text("Показать ещё")'));
      return waitFor(page, `main [data-lot] >> nth=${before}`);
    },
  },
  {
    // 20 §20.11: превью — только касание ((pointer: coarse)); мышь и клавиатура — сразу на лот (e2e/chess.spec.ts).
    // Меряется на телефоне 412 (touch) и самой тяжёлой шахматке ТЗ К4 (146 ячеек, спайк c). L1 отдаёт ранний клик по
    // a[href] браузеру — без прогрева холодный тап ушёл бы на лот (просьба lot к core)
    id: 'chess-cell',
    on: ['T09', 'T09k'],
    inp: 'T09k',
    owner: 'lot',
    warm: warmIsland('chess-grid select[name="cell"], chess-grid button, chess-grid a', ['chess-grid']),
    async act(page) {
      // §6.1 «тап»: в touch-контексте — касание (pointerType touch), иначе клик (e2e 1440 — сразу на лот)
      const cell = await need(page, 'main td.c--free a');
      if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await cell.tap();
      else await cell.click();
      return opened(page, 'cell-preview');
    },
  },
  {
    id: 'chess-filter',
    on: ['T09', 'T09k'],
    owner: 'catalog', // lot-filter[mode="chess"] — остров catalog
    async act(page) {
      // панель фильтра шахматки закрыта: кнопка тулбара [Фильтры · {n}] → #filters (20 §20.11 п. 3, 30 §30.14.4;
      // просьба lot, интеграция r1 — «нет видимого чипа» × 5 e2e, transfer T09, T09k); в 1Э М/Д кнопки нет
      const flt = page.locator('chess-grid .chess-tools__flt[aria-expanded="false"]').filter({ visible: true });
      if (await flt.count()) await flt.first().click();
      await (await need(page, 'lot-filter[mode="chess"] label:has([name^="rooms"][value="2"])')).click();
      return waitFor(page, 'main td.c--match');
    },
  },
  {
    id: 'calc-slider',
    on: ['T18'],
    inp: 'T18:semeynaya-ipoteka',
    owner: 'buy',
    warm: warmIsland('mortgage-calc input[type="range"], installment-calc input[type="range"]', CALC),
    act: slide('mortgage-calc input[type="range"], installment-calc input[type="range"]'),
  },
  {
    id: 'calc',
    on: LOTS,
    owner: 'buy',
    warm: warmIsland('#raschet input[type="range"]', CALC),
    act: slide('#raschet input[type="range"]'),
  },
  { id: 'plan-open', on: LOTS, inp: 'T08:free', owner: 'lot', act: openDialog('plan-viewer') },
  {
    id: 'plan-zoom',
    on: LOTS,
    owner: 'lot',
    pre: ['plan-open'],
    async act(page) {
      await (await need(page, '#plan-viewer button:is([value="in"], [aria-label^="Увеличить"])')).click();
      return async () => {};
    },
  },
  {
    // намерение «форма» = открыть и начать ввод: чанк сборки заявки (payload) остров грузит на первом вводе (ревью
    // convert r1 perf) — без ввода transfer его не видит; INP-эталона у сценария нет. Страница с inline-формой в main
    // (T27: запись на показ, контакты, партнёрам — 60 §60.14 «прочие ≤ 6: form») — ввод в неё, а не в #lead (ревью qa
    // r1 P2-6): кнопка ◇ шапки есть и там, но форма страницы — своя
    id: 'form',
    on: ['T01', 'T03', ...LOTS, 'T18', 'T27:zapis-na-prosmotr', 'T27:kontakty', 'T27:partneram'],
    owner: 'convert',
    async act(page) {
      const inline = page.locator('main lead-form input[type="tel"]').filter({ visible: true }).first();
      // ввод — после customElements.define('lead-form'): остров грузится по focusin, а «91» до define он не видит —
      // form_start не уходит, вторая ступень (send) не грузится, transfer занижал намерение 7,5 → 3,9 КБ (ревью convert
      // r2 perf)
      const ready = () =>
        defined(page, ['lead-form']).catch(() => {
          throw new ScenarioSkip('lead-form не определился после фокуса');
        });
      if (await inline.count()) {
        await inline.scrollIntoViewIfNeeded();
        await inline.click();
        await ready();
        await page.keyboard.type('91');
        return async () => {};
      }
      await (await need(page, '[commandfor="lead"][value="viewing"]')).click();
      await opened(page, 'lead')();
      // диалог-заглушка каркаса без формы — convert ещё не сдан
      await waitFor(page, '#lead[open] form')().catch(() => {
        throw new ScenarioSkip('в #lead нет формы');
      });
      const tel = page.locator('#lead[open] input[type="tel"]').first();
      await tel.waitFor({ state: 'visible', timeout: TIMEOUT }).catch(() => {
        throw new ScenarioSkip('в форме #lead нет поля телефона');
      });
      await tel.click();
      await ready();
      await page.keyboard.type('91');
      return async () => {};
    },
  },
  { id: 'menu', on: [], owner: 'core', act: openDialog('menu') },
  { id: 'write', on: [], owner: 'convert', act: openDialog('napisat') },
  { id: 'quiz', on: ['T01', 'T15', 'T16'], owner: 'convert', act: openDialog('quiz') },
  {
    id: 'gallery',
    // только T13: на T03 острова <gallery-view> нет, кадры — ссылки на T13 (просьба complex r1 10.11)
    on: ['T13'],
    owner: 'complex',
    async act(page) {
      // кадр T13 — `<button>` (30 §30.13.3)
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

/** Предусловия сценария (без замера): каждое — прогрев, действие и ожидание ответа */
export async function prepare(page: Page, s: Scenario): Promise<void> {
  for (const id of s.pre ?? []) {
    const p = scenario(id);
    await warmUp(page, p);
    await (
      await p.act(page)
    )();
  }
}

/** Прогрев острова сценария (если есть) */
export async function warmUp(page: Page, s: Scenario): Promise<void> {
  await s.warm?.(page);
}

/**
 * Сценарий к странице не относится (`notOn`): причина пропуска или null; разметка «не относится» при карточках сверх
 * `max` — ошибка (бросает Error: не прячем выборщик, пропавший на большой выдаче)
 */
export async function notApplicable(page: Page, s: Scenario): Promise<string | null> {
  if (!s.notOn || !(await page.locator(s.notOn.selector).count())) return null;
  const n = await page.locator('main [data-lot]').count();
  if (s.notOn.max !== undefined && n > s.notOn.max)
    throw new Error(`${s.notOn.selector} при ${n} карточках > ${s.notOn.max} — «${s.notOn.why}» не про эту страницу`);
  return s.notOn.why;
}

/** Сценарий целиком: действие и ответ UI (e2e, transfer) */
export async function play(page: Page, s: Scenario): Promise<void> {
  await (
    await s.act(page)
  )();
}
