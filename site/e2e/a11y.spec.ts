// axe (SPEC §6.2, 60 §60.15.5): wcag2a/aa, wcag21a/aa, wcag22aa, best-practice — 0 нарушений на всех эталонах при 390
// и 1440 и в состояниях (шторка фильтров, меню, «Написать», заявка с ошибкой, квиз, превью ячейки, вьюер плана,
// шахматка с фильтром, калькулятор, FamilyCheck). Эталон pending со страницей — нарушения предупреждением (D112).
import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { applyFixture, expect, isFixture, test } from './fixtures.ts';
import { TEMPLATES, exists, isOpen, need, only, run, settle, tpl, visit, type Template } from './helpers.ts';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

test.beforeEach(async ({ page }, info) => {
  only(info, 'chromium-412', 'chromium-1440');
  if (info.project.name === 'chromium-412') await page.setViewportSize({ width: 390, height: 844 }); // §6.2: 390
});

/** Нарушения axe строками `id: n узлов (цели)`; область — селектор или вся страница */
async function axe(page: Page, include?: string): Promise<string[]> {
  await settle(page);
  let b = new AxeBuilder({ page }).withTags(TAGS);
  if (include) b = b.include(include);
  const { violations } = await b.analyze();
  return violations.map(
    (v) =>
      `${v.id}: ${v.nodes.length} (${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(', ')})`,
  );
}

/** pending-эталон: предупреждение в отчёте; сданный — ошибка */
function verdict(info: TestInfo, e: Template | null, found: string[]) {
  if (e?.pending) {
    for (const f of found) info.annotations.push({ type: 'warning', description: `${e.key} pending: ${f}` });
    return;
  }
  expect(found).toEqual([]);
}

for (const e of TEMPLATES)
  test(`axe ${e.key} ${e.url}`, async ({ page }, info) => {
    test.skip(!(await exists(page, e.url)), `${e.url} нет в сборке — шаблон не сдан`);
    if (e.fixture && isFixture(e.fixture)) await applyFixture(page, e.fixture);
    await page.goto(e.url);
    verdict(info, e, await axe(page));
  });

interface State {
  name: string;
  key: string;
  /** Привести страницу в состояние; область axe — диалог или блок */
  open(page: Page): Promise<string | undefined>;
}

const dialog = (id: string) => async (page: Page) => {
  await expect.poll(() => isOpen(page, id)).toBe(true);
  return `#${id}`;
};

const STATES: State[] = [
  { name: 'шторка фильтров', key: 'T15', open: async (p) => (await run(p, 'filter-open'), dialog('filters')(p)) },
  {
    name: 'меню',
    key: 'T29e',
    open: async (p) => {
      await (await need(p, '[commandfor="menu"][command="show-modal"]')).click();
      return dialog('menu')(p);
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
  { name: 'квиз, шаг 1', key: 'T15', open: async (p) => (await run(p, 'quiz'), dialog('quiz')(p)) },
  { name: 'превью ячейки', key: 'T09', open: async (p) => (await run(p, 'chess-cell'), '#cell-preview') },
  { name: 'шахматка с фильтром', key: 'T09', open: async (p) => (await run(p, 'chess-filter'), undefined) },
  { name: 'вьюер плана', key: 'T08:free', open: async (p) => (await run(p, 'plan-open'), dialog('plan-viewer')(p)) },
  {
    name: 'калькулятор: семейная',
    key: 'T18:semeynaya-ipoteka',
    open: async (p) => {
      const c = await need(p, 'mortgage-calc');
      await c.locator('label:has([name$="children"][value="2"])').click();
      return '#raschet';
    },
  },
  {
    name: 'калькулятор: рассрочка',
    key: 'T18:rassrochka',
    open: async (p) => {
      const c = await need(p, 'installment-calc');
      await c.locator('input[type="range"]').first().focus();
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
];

for (const s of STATES)
  test(`axe состояние «${s.name}» (${s.key})`, async ({ page }, info) => {
    const e = tpl(s.key);
    await visit(page, e.url);
    const scope = await s.open(page);
    verdict(info, e, await axe(page, scope));
  });
