// axe (SPEC §6.2, 60 §60.15.5): wcag2a/aa, wcag21a/aa, wcag22aa, best-practice — 0 нарушений на всех эталонах при 390
// и 1440 и в 19 состояниях §6.2: шторка фильтров, мега-меню, мобильное меню, поповер подменю ЖК, превью ячейки, вьюер
// плана, шахматка с фильтром, калькулятор (семейная, комбо, рассрочка), FamilyCheck, квиз (шаги 1, 4, результат),
// форма с ошибкой, бронь, «Написать», ошибка загрузки JSON; cookie — e2e/cookie.spec.ts по сборке dist-ym (verify шаг 8).
// Плюс `states` эталонов templates.json. Эталон pending со страницей — нарушения предупреждением (D112).
import type { Page } from '@playwright/test';
import { axe, verdict } from './axe.ts';
import { applyFixture, expect, isFixture, test } from './fixtures.ts';
import { CATALOG_JSON, TEMPLATES, isOpen, need, only, requireConvert, requirePage, run, tpl, visit } from './helpers.ts';
import { openQuiz, result, walk, WIDE } from './quiz-walk.ts';

test.beforeEach(async ({ page }, info) => {
  only(info, 'chromium-412', 'chromium-1440');
  if (info.project.name === 'chromium-412') await page.setViewportSize({ width: 390, height: 844 }); // §6.2: 390
});

for (const e of TEMPLATES)
  test(`axe ${e.key} ${e.url}`, async ({ page }, info) => {
    await requirePage(page, e.url);
    if (e.fixture && isFixture(e.fixture)) await applyFixture(page, e.fixture);
    await page.goto(e.url);
    verdict(info, e, await axe(page));
  });

interface State {
  name: string;
  key: string;
  /** Проекты состояния (по умолчанию оба: 390 и 1440) */
  projects?: readonly ('chromium-412' | 'chromium-1440')[];
  /** Хеш захода (состояние калькулятора) */
  hash?: string;
  /** Ошибки страницы, разрешённые состоянию (ошибка JSON — route.abort) */
  allowErrors?: RegExp[];
  /** До загрузки страницы (route.abort) */
  before?(page: Page): Promise<void>;
  /** Привести страницу в состояние; область axe — диалог или блок */
  open(page: Page): Promise<string | undefined>;
}

const dialog = (id: string) => async (page: Page) => {
  await expect.poll(() => isOpen(page, id)).toBe(true);
  return `#${id}`;
};
/** Остров калькулятора по намерению: фокус на поле будит его (иначе hash и ввод — по SSR) */
const wakeCalc = async (page: Page, tag: string) => {
  await (await need(page, `${tag} input`)).focus();
  await page.waitForFunction((t) => !!customElements.get(t), tag, { timeout: 5_000 });
};

const STATES: State[] = [
  { name: 'шторка фильтров', key: 'T15', open: async (p) => (await run(p, 'filter-open'), dialog('filters')(p)) },
  {
    // ≥ 100em шапка показывает CTA целиком: хвост «на показ» без пробела давал label-content-name-mismatch (ревью core r2 design)
    name: 'каркас на 1600 (≥ 100em)',
    key: 'T29e',
    projects: ['chromium-1440'],
    before: (p) => p.setViewportSize({ width: 1600, height: 900 }),
    open: async () => 'body',
  },
  {
    name: 'мега-меню',
    key: 'T29e',
    projects: ['chromium-1440'],
    open: async (p) => {
      const b = await need(p, '.site-header button[aria-controls^="mega-"]');
      const id = (await b.getAttribute('aria-controls'))!;
      await b.click();
      await expect(b).toHaveAttribute('aria-expanded', 'true');
      await expect(p.locator(`#${id}`)).toBeVisible();
      return `#${id}`;
    },
  },
  {
    name: 'мобильное меню',
    key: 'T29e',
    projects: ['chromium-412'], // ≥ 64em бургера нет — десктопная шапка
    open: async (p) => {
      await (await need(p, '[commandfor="menu"][command="show-modal"]')).click();
      return dialog('menu')(p);
    },
  },
  {
    name: 'поповер «{Раздел} ▾» подменю ЖК',
    key: 'T03:tz',
    projects: ['chromium-412'],
    open: async (p) => {
      // < 64em подменю выезжает после прокрутки за шапку (frame/header.ts)
      await p.evaluate(() => scrollBy(0, 900));
      await expect(p.locator('.subnav.is-on')).toBeAttached({ timeout: 5_000 });
      await (await need(p, '.subnav__toggle[popovertarget]')).click();
      return dialog('subnav-list')(p);
    },
  },
  {
    name: '«Написать»',
    key: 'T29e',
    open: async (p) => {
      await (await need(p, '[commandfor="napisat"][command="show-modal"]')).click();
      return dialog('napisat')(p);
    },
  },
  {
    name: 'заявка с ошибкой',
    key: 'T27:zapis-na-prosmotr',
    open: async (p) => {
      const form = await need(p, 'main form:has([name="lead"][value^="viewing"])');
      await form.locator('button[type="submit"]').click();
      await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
      return undefined;
    },
  },
  {
    name: 'бронь',
    key: 'T08:free',
    open: async (p) => {
      await requireConvert(p); // форма брони — lead-form convert
      await (await need(p, '[commandfor="lead"][data-intent="book"]')).click();
      await dialog('lead')(p);
      await expect(p.locator('#lead[open] form').first()).toBeVisible({ timeout: 5_000 });
      return '#lead';
    },
  },
  {
    name: 'квиз, шаг 1',
    key: 'T15',
    open: async (p) => {
      await openQuiz(p, 'T15');
      return '#quiz';
    },
  },
  {
    name: 'квиз, шаг 4',
    key: 'T15',
    open: async (p) => {
      await walk(p, await openQuiz(p, 'T15'), WIDE, 'pointer', 4);
      return '#quiz';
    },
  },
  {
    name: 'квиз: результат',
    key: 'T15',
    open: async (p) => {
      const q = await openQuiz(p, 'T15');
      await walk(p, q, WIDE);
      await expect(result(q)).toBeVisible();
      return '#quiz';
    },
  },
  { name: 'превью ячейки', key: 'T09k', projects: ['chromium-412'], open: async (p) => (await run(p, 'chess-cell'), '#cell-preview') },
  { name: 'шахматка с фильтром', key: 'T09', open: async (p) => (await run(p, 'chess-filter'), undefined) },
  { name: 'вьюер плана', key: 'T08:free', open: async (p) => (await run(p, 'plan-open'), dialog('plan-viewer')(p)) },
  {
    name: 'калькулятор: семейная',
    key: 'T18:semeynaya-ipoteka',
    open: async (p) => {
      const c = await need(p, 'mortgage-calc');
      // «3», а не SSR-значение (по умолчанию 2 ребёнка — buy 02.12, business P2-19): состояние после ввода
      await c.locator('label:has([name$="children"][value="3"])').click();
      return '#raschet';
    },
  },
  {
    name: 'калькулятор: комбо',
    key: 'T18:semeynaya-ipoteka',
    hash: '#prog=combo',
    open: async (p) => {
      await wakeCalc(p, 'mortgage-calc');
      const c = p.locator('mortgage-calc');
      // кредит выше лимита семейной — два договора, ПСК у каждого (D85)
      await c.locator('input[name$="price"]').fill('20000000');
      await c.locator('input[name$="price"]').press('Tab');
      await expect(c.locator('[data-slot="k1"]')).toBeVisible();
      return 'mortgage-calc';
    },
  },
  {
    name: 'калькулятор: рассрочка',
    key: 'T18:rassrochka',
    open: async (p) => {
      await wakeCalc(p, 'installment-calc');
      await p.locator('installment-calc input[type="range"]').first().focus();
      await p.keyboard.press('ArrowRight');
      return 'installment-calc'; // #rassrochka — только у <Raschet> лота
    },
  },
  {
    name: 'FamilyCheck: результат',
    key: 'T18:semeynaya-ipoteka',
    open: async (p) => {
      const fc = await need(p, 'family-check');
      await fc
        .locator('fieldset label', { hasText: /^\s*Нет/ })
        .first()
        .click();
      await expect(fc.locator('[data-slot="res"]')).toBeVisible();
      return 'family-check';
    },
  },
  {
    name: 'ошибка загрузки JSON',
    key: 'T15',
    allowErrors: [CATALOG_JSON],
    before: async (p) => {
      await p.route(CATALOG_JSON, (r) => r.abort('failed'));
    },
    open: async (p) => {
      await run(p, 'filter-open'); // первый ввод будит движок → JSON
      await expect(p.getByRole('button', { name: /Повторить/ }).first()).toBeVisible({ timeout: 10_000 });
      return undefined;
    },
  },
];

/**
 * Вкладка медиа лота (`tab-set`, 30 §30.14): клик по вкладке «Этаж» или «Генплан» — axe по всему `.lot-media` (ревью plans r2
 * design: на «Этаже» подписи ячеек ≥ 480 px расходятся с aria-label — `label-content-name-mismatch`)
 */
function tabState(panel: 'floor' | 'genplan') {
  return async (p: Page) => {
    const tab = await need(p, `tab-set [role="tab"][aria-controls$="${panel}-panel"]`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    return (await p.locator('.lot-media').count()) ? '.lot-media' : 'tab-set';
  };
}

/** Состояния эталонов из templates.json `states` (STATE_IDS) */
const TEMPLATE_STATES: Record<string, (page: Page) => Promise<string | undefined>> = {
  'filters-open': async (p) => (await run(p, 'filter-open'), dialog('filters')(p)),
  'tab-floor': tabState('floor'),
  'tab-genplan': tabState('genplan'),
};

for (const s of STATES)
  test.describe(`axe состояние «${s.name}» (${s.key})`, () => {
    if (s.allowErrors) test.use({ allowErrors: s.allowErrors });
    test('0 нарушений', async ({ page }, info) => {
      if (s.projects) only(info, ...s.projects);
      const e = tpl(s.key);
      await s.before?.(page);
      await visit(page, e.url, { hash: s.hash });
      const scope = await s.open(page);
      verdict(info, e, await axe(page, scope));
    });
  });

for (const e of TEMPLATES)
  for (const st of e.states ?? [])
    test(`axe ${e.key} · состояние ${st}`, async ({ page }, info) => {
      await requirePage(page, e.url);
      if (e.fixture && isFixture(e.fixture)) await applyFixture(page, e.fixture);
      await page.goto(e.url);
      const open = TEMPLATE_STATES[st];
      if (!open) throw new Error(`a11y: состояние «${st}» без сценария (STATE_IDS)`);
      verdict(info, e, await axe(page, await open(page)));
    });
