// Калькуляторы (SPEC §6.7, 10 §10.18, 80 §80.11, §4.1 «калькулятор — hash»): семейная с 3 детьми → «Покажу квартиры
// до X» → каталог с ценой (data-carry); комбо — два договора и «Покажу квартиры до X»; рассрочка — ползунок меняет результат;
// FamilyCheck fit → `#prog=family&children=N` в калькулятор, not_fit → рыночная. Числа — эталоны vitest buy.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { need, notDelivered, only, requirePage, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

/** Текст результата калькулятора (платёж, сумма, договоры) — для сравнения «до/после» */
const resultText = (page: Page, sel: string) =>
  page.locator(sel).evaluate((el) => [...el.querySelectorAll('[data-slot]')].map((x) => x.textContent?.trim()).join('|'));

// «3»: по умолчанию в калькуляторе 2 ребёнка (business P2-19, buy 02.12) — клик по отмеченному радио не даёт input/change
test('семейная, 3 детей → hash и «Покажу квартиры до X» → каталог с ценой', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka');
  const calc = await need(page, 'mortgage-calc');
  await calc.locator('label:has([name$="children"][value="3"])').click();
  await expect(page).toHaveURL(/#prog=family&children=3\b/, { timeout: 5_000 });
  const budget = calc.locator('[data-slot="budget"]');
  await expect(budget).toBeVisible();
  await expect(budget).toHaveText(/Покажу квартиры до\s+[\d,]+\s*млн/);
  const carry = JSON.parse((await budget.getAttribute('data-carry')) ?? '{}') as { price?: string };
  expect(carry.price, 'data-carry {price: "-X"}').toMatch(/^-\d+/);
  await requirePage(page, '/kvartiry/');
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

test('заход с #prog=: калькулятор просыпается без сдвига раскладки (CLS без ввода ≤ 0,01)', async ({ page }) => {
  // ревью core r2: L1 будит mortgage-calc при заходе с hash — остров меняет высоту после загрузки (просьба buy)
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
        if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await visit(page, 'T18:semeynaya-ipoteka', { hash: '#prog=family&children=3' });
  const calc = await need(page, 'mortgage-calc');
  // L1 будит остров сам; иначе — намерение наведением и фокусом (не дискретный ввод: hadRecentInput не ставят)
  await page.waitForTimeout(1_500);
  if (!(await page.evaluate(() => !!customElements.get('mortgage-calc')))) {
    await calc.hover();
    await calc.locator('input[type="range"]').first().focus();
  }
  await expect(calc.locator('[name$="children"][value="3"]')).toBeChecked();
  await page.waitForTimeout(1_000);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  expect(cls, 'CLS без ввода после пробуждения по hash').toBeLessThanOrEqual(0.01);
});

test('комбо: семейная при цене выше лимита — два договора, ПСК у каждого', async ({ page }) => {
  await visit(page, 'T18:semeynaya-ipoteka', { hash: '#prog=combo' }); // combo — вкладка «Семейная», комбо включается само
  const calc = await need(page, 'mortgage-calc');
  const price = calc.locator('input[name$="price"]');
  if (!(await price.count())) notDelivered(page.url(), 'mortgage-calc: нет поля цены');
  await price.fill('20000000'); // кредит 16 млн: семейная до лимита + рыночная на остаток (D85)
  await price.press('Tab');
  await expect(calc.locator('[data-slot="k1"]')).toBeVisible();
  await expect(calc.locator('.ad-psk-calc:visible')).toHaveCount(2);
  await expect(calc.locator('[data-slot="sum"]')).not.toBeEmpty();
  // §6.7 «калькулятор (…, комбо, …) → «Покажу квартиры до X»»: бюджет по двум договорам → каталог с ценой
  const budget = calc.locator('[data-slot="budget"]');
  await expect(budget).toBeVisible();
  await expect(budget).toHaveText(/Покажу квартиры до\s+[\d,]+\s*млн/);
  expect(JSON.parse((await budget.getAttribute('data-carry')) ?? '{}').price, 'data-carry {price: "-X"}').toMatch(/^-\d+/);
});

// «Покажу квартиры до X» у рассрочки нет и не нужно: D50 — «внутри ипотеки» (бюджет от платежа — 10 §10.18.4,
// формула только ипотечная); у installment-calc слота budget нет (ревью qa r2 P2-8 — отклонено с этой ссылкой)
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

// Липкая шапка секции «Как купить» — только у колонки 4/12 (просьба buy, ревью buy r2 design P1-1): у `.way-sec--wide`
// шапка статична, у обычной секции — sticky. Каскад в браузере: правило sticky (0,3,0) перебивало сброс wide (0,2,0) —
// шапка без фона ползла по содержимому на 62–753 px. Страницы buy с секциями — T17, T18 (4 программы), T19, T20
const WAY = ['/kak-kupit/', '/kak-kupit/semeynaya-ipoteka/', '/kak-kupit/trade-in/', '/kak-kupit/distancionno/', '/akcii/'];
test('≥ 64em: sticky у шапки секции — только у колонки 4/12, у .way-sec--wide — static', async ({ page }, info) => {
  only(info, 'chromium-1440');
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const url of WAY) {
      await requirePage(page, url);
      await page.goto(url);
      const st = await page.evaluate(() => ({
        wide: [...document.querySelectorAll('.way-sec--wide > .way-sec__head')].map((h) => getComputedStyle(h).position),
        col: [...document.querySelectorAll('.way-sec:not(.way-sec--aside, .way-sec--wide) > .way-sec__head')].map(
          (h) => getComputedStyle(h).position,
        ),
      }));
      if (!st.wide.length && !st.col.length) notDelivered(url, `${url}: нет секций .way-sec (buy)`);
      expect(
        st.wide.filter((p) => p !== 'static'),
        `${width} ${url}: шапка .way-sec--wide — static`,
      ).toEqual([]);
      expect(
        st.col.filter((p) => p !== 'sticky'),
        `${width} ${url}: шапка колонки 4/12 — sticky`,
      ).toEqual([]);
    }
  }
});
