// Подбор квартиры (SPEC §6.7, D91, 20 §20.8): фильтр → URL → reload; заход с `?`; любое закрытие шторки = «Показать»;
// ошибка JSON (route.abort) — строка статуса, SSR остаётся, «Повторить»; «Ещё 24» → лот → назад (позиция и число карточек).
// ≥ 64em: кнопка группы полосы — поповер `#filters` в окне без прыжка страницы, Esc — фокус на кнопку (ревью catalog r1).
import { expect, test } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { CATALOG_JSON, isOpen, listingReady, need, only, requirePage, run, settle, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

const ROOMS_2 = /[?&]rooms=2(?:&|$)/;
/** Строка «Найдено {n} …» над выдачей (20 §20.8.1) */
const found = (page: Page) => page.locator('main h2', { hasText: 'Найдено' }).first();
/** Карточки выдачи — по ссылке-растяжке заголовка (слот `href` lotSlots(), §7.3 Е) */
const cards = (page: Page) => page.locator('lot-filter a[data-slot="href"]');

test('фильтр → URL → reload: состояние из query', async ({ page }) => {
  await visit(page, 'T15');
  await run(page, 'show-n'); // шторка → «2-комн.» → «Показать»
  await expect(page).toHaveURL(ROOMS_2);
  await expect.poll(() => isOpen(page, 'filters')).toBe(false);
  const text = (await found(page).textContent())?.replace(/\s+/g, ' ').trim();
  expect(text).toMatch(/Найдено \d/);
  await page.reload();
  await listingReady(page);
  await expect(page).toHaveURL(ROOMS_2);
  await expect(found(page)).toHaveText(text!, { useInnerText: true });
  await run(page, 'filter-open');
  await expect(page.locator('#filters [name^="rooms"][value="2"]')).toBeChecked();
});

test('заход с ? (T15q): выдача по query, html.q снят', async ({ page }) => {
  await visit(page, 'T15q');
  await listingReady(page);
  await expect(page.locator('html')).not.toHaveClass(/(?:^|\s)q(?:\s|$)/);
  const hrefs = await cards(page).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).pathname));
  expect(hrefs.length, 'карточки выдачи').toBeGreaterThan(0);
  for (const h of hrefs) expect(h, 'zhk=tz').toMatch(/^\/zhk\/tihiy-zaton\//);
});

for (const how of ['Esc', '✕', 'назад'] as const)
  test(`закрытие шторки (${how}) = «Показать» (D91 п. 2)`, async ({ page }) => {
    await visit(page, 'T15');
    await run(page, 'chip-2k');
    if (how === 'Esc') await page.keyboard.press('Escape');
    else if (how === '✕') await (await need(page, '#filters button[command="close"][aria-label]')).click();
    else await page.goBack();
    await expect.poll(() => isOpen(page, 'filters')).toBe(false);
    await expect(page).toHaveURL(ROOMS_2);
    await expect(page).toHaveURL(/\/kvartiry\//);
  });

test.describe('ошибка JSON', () => {
  test.use({ allowErrors: [CATALOG_JSON] });
  test('route.abort: строка статуса и «Повторить», SSR-выдача остаётся (D91 п. 3)', async ({ page }) => {
    await page.route(CATALOG_JSON, (r) => r.abort('failed'));
    await visit(page, 'T15');
    const ssr = await cards(page).count();
    expect(ssr, 'SSR-карточки').toBeGreaterThan(0);
    await run(page, 'filter-open'); // первый ввод будит движок → JSON
    const warn = page.getByText('Не получилось обновить список');
    await expect(warn).toBeVisible({ timeout: 12_000 });
    await expect(page.getByText(/Показаны квартиры на/)).toBeVisible();
    if (await isOpen(page, 'filters')) await page.keyboard.press('Escape');
    expect(await cards(page).count()).toBe(ssr);
    await page.unroute(CATALOG_JSON);
    await page.getByRole('button', { name: 'Повторить' }).first().click();
    await expect(warn).toBeHidden({ timeout: 12_000 });
    await listingReady(page);
  });
});

test('«Ещё 24» → лот → назад: число карточек и позиция', async ({ page }) => {
  await visit(page, 'T15');
  const before = await cards(page).count();
  await (await need(page, 'main button:has-text("Показать ещё")')).click();
  await expect.poll(() => cards(page).count()).toBeGreaterThan(before);
  const after = await cards(page).count();
  const link = cards(page).nth(Math.min(before + 2, after - 1));
  const href = (await link.getAttribute('href'))!;
  await requirePage(page, href);
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href.replace(/[/.]/g, '\\$&')}$`));
  await page.goBack();
  await expect(page).toHaveURL(/\/kvartiry\/$/);
  await expect.poll(() => cards(page).count(), { message: 'восстановлено «Показано k из n» (history.state)' }).toBe(after);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y - 200);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(y + 200);
});

test('≥ 64em: кнопка группы полосы — поповер в окне, страница не прыгает, Esc — фокус на кнопку', async ({ page }, info) => {
  // ревью catalog r1 design (повтор 10.11): клик при scrollY 0 уводил страницу на 876–934 px, поповер — над окном
  only(info, 'chromium-1440');
  await visit(page, 'T15');
  const btn = await need(page, 'main [commandfor="filters"][value]', 'нет кнопки группы полосы фильтров');
  await page.evaluate(() => scrollTo(0, 0));
  await btn.click();
  await expect.poll(() => isOpen(page, 'filters')).toBe(true);
  await settle(page);
  const st = await page.evaluate(() => {
    const r = document.getElementById('filters')!.getBoundingClientRect();
    return { y: scrollY, top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight };
  });
  expect(st.y, 'страница не прокрутилась при открытии').toBeLessThanOrEqual(2);
  expect(st.top >= 0 && st.top < st.h && st.bottom > 0, `поповер в окне: top ${st.top}, bottom ${st.bottom}, окно ${st.h}`).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page, 'filters')).toBe(false);
  await expect.poll(() => btn.evaluate((b) => b === document.activeElement), { message: 'Esc — фокус на кнопку группы' }).toBe(true);
});
