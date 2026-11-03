// Калькуляторы (SPEC §6.7, 10 §10.18, 80 §80.11, §4.1 «калькулятор — hash»): семейная с 2 детьми → «Покажу квартиры
// до X» → каталог с ценой (data-carry); комбо — два договора; рассрочка — ползунок меняет результат;
// FamilyCheck fit → `#prog=family&children=N` в калькулятор, not_fit → рыночная. Числа — эталоны vitest buy.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { exists, need, only, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

/** Текст результата калькулятора (платёж, сумма, договоры) — для сравнения «до/после» */
const resultText = (page: Page, sel: string) =>
  page.locator(sel).evaluate((el) => [...el.querySelectorAll('[data-slot]')].map((x) => x.textContent?.trim()).join('|'));

test('семейная, 2 детей → hash и «Покажу квартиры до X» → каталог с ценой', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka');
  const calc = await need(page, 'mortgage-calc');
  await calc.locator('label:has([name$="children"][value="2"])').click();
  await expect(page).toHaveURL(/#prog=family&children=2\b/, { timeout: 5_000 });
  const budget = calc.locator('[data-slot="budget"]');
  await expect(budget).toBeVisible();
  await expect(budget).toHaveText(/Покажу квартиры до\s+[\d,]+\s*млн/);
  const carry = JSON.parse((await budget.getAttribute('data-carry')) ?? '{}') as { price?: string };
  expect(carry.price, 'data-carry {price: "-X"}').toMatch(/^-\d+/);
  test.skip(!(await exists(page, '/kvartiry/')), '/kvartiry/ нет в сборке — T15 не сдан');
  await budget.click();
  await expect(page).toHaveURL(/\/kvartiry\/\?(?:.*&)?price=/, { timeout: 10_000 });
});

test('hash состояния: заход с #prog=family&children=3 — SSR-значения заменены', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka', { hash: '#prog=family&children=3' });
  const calc = await need(page, 'mortgage-calc');
  await calc.hover(); // intent: остров по первому вводу
  await calc.locator('input[type="range"]').first().focus();
  await expect(calc.locator('[name$="children"][value="3"]')).toBeChecked();
});

test('комбо: семейная при цене выше лимита — два договора, ПСК у каждого', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka', { hash: '#prog=combo' }); // combo — вкладка «Семейная», комбо включается само
  const calc = await need(page, 'mortgage-calc');
  const price = calc.locator('input[name$="price"]');
  test.skip(!(await price.count()), 'поля цены нет — калькулятор лота');
  await price.fill('20000000'); // кредит 16 млн: семейная до лимита + рыночная на остаток (D85)
  await price.press('Tab');
  await expect(calc.locator('[data-slot="k1"]')).toBeVisible();
  await expect(calc.locator('.ad-psk-calc:visible')).toHaveCount(2);
  await expect(calc.locator('[data-slot="sum"]')).not.toBeEmpty();
});

test('рассрочка: ползунок меняет результат, hash пишется', async ({ page }) => {
  await visit(page, 'T18:rassrochka');
  const calc = await need(page, 'installment-calc');
  const range = calc.locator('input[type="range"]').first();
  await range.focus();
  const before = await resultText(page, 'installment-calc');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => resultText(page, 'installment-calc')).not.toBe(before);
});

/** Ответ на вопрос FamilyCheck по подписи варианта (автопереход по указателю, иначе «Далее») */
async function answer(page: Page, text: RegExp) {
  const fc = page.locator('family-check');
  const q = fc.locator('fieldset.is-on, fieldset:not([hidden]):visible').first();
  await q.locator('label', { hasText: text }).first().click();
  const next = fc.locator('[data-slot="next"]');
  await page.waitForTimeout(350); // автопереход 250 мс (40 §40.7.6)
  if ((await q.isVisible()) && (await next.isVisible()) && (await next.isEnabled())) await next.click();
}

test('FamilyCheck: fit → «Рассчитать платёж» → #prog=family&children=2 в калькуляторе', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka');
  await need(page, 'family-check');
  await answer(page, /^\s*Да/);
  await answer(page, /^\s*2\s*$/);
  await answer(page, /^\s*Нет/);
  await answer(page, /^\s*Да/);
  const res = page.locator('family-check [data-slot="res"]');
  await expect(res).toBeVisible();
  await res.locator('[data-slot="calc"]').click();
  await expect(page).toHaveURL(/#prog=family&children=2\b/);
  await expect(page.locator('mortgage-calc [name$="children"][value="2"]')).toBeChecked();
});

test('FamilyCheck: not_fit (нет ребёнка до 7) → рыночная программа', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka');
  await need(page, 'family-check');
  await answer(page, /^\s*Нет/);
  const res = page.locator('family-check [data-slot="res"]');
  for (let i = 0; i < 3 && !(await res.isVisible()); i++) await answer(page, /^\s*(Нет|1|Да)\s*$/);
  await expect(res).toBeVisible();
  await expect(res.locator('[data-slot="calc"]')).toHaveAttribute('href', /#prog=market\b/);
});
