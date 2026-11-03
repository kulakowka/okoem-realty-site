// Без JS (SPEC §6.7, D91 п. 1, 80 §80.2.4, 40 §40.3): посадочные — SSR-выдача ссылками, фильтр и «Ещё» скрыты;
// шахматка — ячейки-ссылки на лоты; `tel:` виден на каждом эталоне; формы — `disabled` + `<noscript>` с номером;
// `#lead` открывается нативно с номером; `[data-reveal]` виден. Chromium: Invoker Commands нативные.
import { expect, test } from './fixtures.ts';
import { LOT_LINK, exists, need, only, presentTemplates, visit } from './helpers.ts';

test.use({ javaScriptEnabled: false });
test.beforeEach(({}, info) => only(info, 'chromium-360', 'chromium-1440'));

for (const key of ['T05', 'T16'])
  test(`${key}: SSR-выдача ссылками, фильтр и «Ещё» скрыты (D91 п. 1)`, async ({ page }) => {
    await visit(page, key);
    const links = page.locator(`main ${LOT_LINK.split(', ').join(', main ')}`);
    expect(await links.count()).toBeGreaterThan(0);
    await expect(page.locator('main button:has-text("Показать ещё")')).toBeHidden();
    await expect(page.locator('main form:has([name^="rooms"])')).toHaveCount(0);
    const href = await links.first().getAttribute('href');
    if (href && (await exists(page, href))) {
      await page.goto(href);
      await expect(page.locator('h1')).toBeVisible();
    }
  });

test('T09: шахматка без JS — ячейки свободных квартир ведут на лоты', async ({ page }) => {
  await visit(page, 'T09');
  const cell = await need(page, 'main td.c--free a');
  await expect(cell).toHaveAttribute('href', /\/(kvartira|taunhaus)\//);
});

test('tel: виден в шапке или баре на каждом сданном эталоне', async ({ page }) => {
  const miss: string[] = [];
  for (const e of await presentTemplates(page, 4_000, { pending: false })) {
    await page.goto(e.url);
    // в шапке (≥ 64em — номером, D88) или в фиксированном баре (< 64em)
    const seen = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>('a[href^="tel:+7"]')].some((a) => {
        const r = a.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(a).visibility === 'hidden') return false;
        for (let el: Element | null = a; el; el = el.parentElement)
          if (el.localName === 'header' || getComputedStyle(el).position === 'fixed') return true;
        return false;
      }),
    );
    if (!seen) miss.push(`${e.key} ${e.url}`);
  }
  expect(miss, 'номер текстом-ссылкой без JS (D88)').toEqual([]);
});

test('форма показа без JS: кнопка disabled, <noscript> с номером', async ({ page }) => {
  await visit(page, 'T27:zapis-na-prosmotr');
  const form = await need(page, 'main form:has([name="lead"][value^="viewing"])', 'нет inline-формы — convert не сдан');
  await expect(form.locator('button[type="submit"][data-nojs-off]')).toBeDisabled();
  await expect(page.getByText(/Форма работает с JavaScript/).first()).toBeVisible();
  await expect(page.locator('main a[href^="tel:+7"]').first()).toBeVisible();
});

test('#lead без JS: нативно, «Перезвоним вам» с номером', async ({ page }) => {
  await visit(page, '/');
  await (await need(page, '[commandfor="lead"][command="show-modal"]')).click();
  await expect(page.locator('#lead')).toHaveJSProperty('open', true);
  await expect(page.locator('#lead a[href^="tel:+7"]').first()).toBeVisible();
});

test('[data-reveal] виден без JS (40 §40.3)', async ({ page }) => {
  const hidden: string[] = [];
  for (const e of await presentTemplates(page, 4_000, { pending: false })) {
    await page.goto(e.url);
    const n = await page
      .locator('[data-reveal]')
      .evaluateAll(
        (els) => els.filter((el) => getComputedStyle(el).opacity !== '1' || getComputedStyle(el).visibility === 'hidden').length,
      );
    if (n) hidden.push(`${e.key}: ${n}`);
  }
  expect(hidden).toEqual([]);
});
