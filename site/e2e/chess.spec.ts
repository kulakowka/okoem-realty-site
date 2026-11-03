// Шахматка T09 (SPEC §6.7, D91 п. 6–7, 20 §20.11): ячейка → немодальное превью `#cell-preview` (фокус на заголовок,
// Esc — на ячейку) → повторный тап по той же ячейке — лот; фильтр `lot-filter[mode="chess"]` — `c--match`/`c--miss`;
// дубль-список `#spisok` (§6.2). Без JS — e2e/nojs.
import { expect, test } from './fixtures.ts';
import { LOT_LINK, exists, isOpen, need, needAttached, only, run, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

const FREE = 'main td.c--free a';

test('ячейка → превью: фокус на заголовок, Esc — обратно на ячейку', async ({ page }) => {
  await visit(page, 'T09');
  const cell = await need(page, FREE);
  await cell.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => isOpen(page, 'cell-preview')).toBe(true);
  const pv = page.locator('#cell-preview');
  await expect(pv).toHaveAttribute('popover', 'manual');
  await expect
    .poll(() =>
      page.evaluate(() => !!document.activeElement?.closest('#cell-preview') && /^h[2-4]$/.test(document.activeElement.localName)),
    )
    .toBe(true);
  await expect(pv.getByText(/№\s*\d+/).first()).toBeVisible();
  await expect(pv.locator('[data-price]').first()).toBeVisible();
  await expect(pv.getByRole('link', { name: /Открыть квартиру/ })).toHaveAttribute('href', /\/(kvartira|taunhaus)\//);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page, 'cell-preview')).toBe(false);
  await expect.poll(() => cell.evaluate((c) => c === document.activeElement), { message: 'фокус вернулся на ячейку' }).toBe(true);
});

test('превью немодальное: страница прокручивается, бар скрыт, ✕ закрывает', async ({ page }) => {
  await visit(page, 'T09');
  await run(page, 'chess-cell');
  const y = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y);
  expect(await isOpen(page, 'cell-preview'), 'превью остаётся открытым при прокрутке').toBe(true);
  await page.locator('#cell-preview button[aria-label*="Закрыть"], #cell-preview button[popovertarget="cell-preview"]').first().click();
  await expect.poll(() => isOpen(page, 'cell-preview')).toBe(false);
});

test('повторный тап по той же ячейке → страница лота', async ({ page }) => {
  await visit(page, 'T09');
  const cell = await need(page, FREE);
  const href = (await cell.getAttribute('href'))!;
  test.skip(!(await exists(page, href)), `${href}: T08 не сдан`);
  await cell.click();
  await expect.poll(() => isOpen(page, 'cell-preview')).toBe(true);
  await cell.click();
  await expect(page).toHaveURL(new RegExp(`${href.replace(/[/.]/g, '\\$&')}$`));
});

test('фильтр шахматки «2-комн.»: совпавшие и прочие ячейки, статус не только цветом', async ({ page }) => {
  await visit(page, 'T09');
  await run(page, 'chess-filter');
  expect(await page.locator('main td.c--match').count()).toBeGreaterThan(0);
  expect(await page.locator('main td.c--miss').count()).toBeGreaterThan(0);
  // §6.2: статус лота — не только цветом, ячейки без opacity
  const bad = await page
    .locator('main td[class*="c--"]')
    .evaluateAll((tds) => tds.filter((td) => Number(getComputedStyle(td).opacity) < 1).map((td) => td.className));
  expect(bad, 'ячейки без opacity (§6.2)').toEqual([]);
});

test('дубль-список #spisok: ссылки на лоты', async ({ page }) => {
  await visit(page, 'T09');
  const list = await needAttached(page, '#spisok', 'нет дубль-списка — T09 не сдан'); // может быть свёрнут
  expect(await list.locator(LOT_LINK).count()).toBeGreaterThan(0);
});
