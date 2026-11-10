// [param-href] после клиентского рендера (80 §80.17, 50 §50.2 п. 1, ревью convert r1): link-graph видит только SSR —
// здесь результат квиза (#quiz, подбор по JSON), диалоги #lead и #napisat после открытия: внутренних <a href> с «?» нет
// (query фильтра собирается по клику, 80 §80.10.4); внешние с ?text= — можно. Нет квиза или диалога в сборке — skip с
// причиной (convert не сдан). Проекты chromium-412 и chromium-1440.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures.ts';
import { distPages } from '../legal/legal-ctx.ts';

/** Внутренние ссылки с query под узлом (и в его открытых теневых шаблонах нет — только живой DOM) */
const paramHrefs = (root: Locator) =>
  root.evaluate((el) =>
    [...el.querySelectorAll('a[href]')]
      .filter((a) => !a.closest('template'))
      .map((a) => new URL((a as HTMLAnchorElement).href, location.href))
      .filter((u) => u.origin === location.origin && u.search)
      .map((u) => `${u.pathname}${u.search}`),
  );
const firstPage = (re: RegExp) => distPages().find((p) => re.test(p.html))?.path ?? null;
const QUIZ = firstPage(/commandfor="quiz"/);
const LEAD = firstPage(/commandfor="lead"[^>]*command="show-modal"/);
const NAPISAT = firstPage(/commandfor="napisat"/);
const RESULT = /Подобрали|Подходящих квартир сейчас нет|Точных совпадений нет|Не получилось подобрать/;

/** Пройти квиз первым вариантом каждой группы до экрана результата (≤ 12 шагов) */
async function walkQuiz(page: Page, q: Locator) {
  const result = q.getByText(RESULT).filter({ visible: true }).first();
  for (let i = 0; i < 12 && !(await result.isVisible()); i++) {
    const groups = q.locator('fieldset').filter({ visible: true });
    const n = await groups.count();
    if (!n) {
      await page.waitForTimeout(250); // экран результата приходит асинхронно (подбор по JSON)
      continue;
    }
    for (let g = 0; g < n; g++) {
      const opt = groups.nth(g).locator('input[type="radio"], input[type="checkbox"]').first();
      if (await opt.count()) await opt.check({ force: true });
    }
    const next = q.getByRole('button', { name: /^(?:Далее|Показать|Подобрать)/ }).filter({ visible: true });
    if (await next.count()) await next.first().click();
    else await page.waitForTimeout(400); // одна группа — автопереход 250 мс (80 §80.10.2)
  }
  await expect(result, 'экран результата квиза').toBeVisible({ timeout: 12_000 });
}

test.describe('[param-href] клиентский рендер без «?» во внутренних ссылках', () => {
  test.beforeEach(({}, info) => test.skip(!['chromium-412', 'chromium-1440'].includes(info.project.name), 'chromium-412 и chromium-1440'));

  test('результат квиза', async ({ page }) => {
    test.skip(!QUIZ, 'в сборке нет кнопки квиза (convert не сдан)');
    await page.goto(QUIZ!, { waitUntil: 'load' });
    await page.locator('[commandfor="quiz"]').filter({ visible: true }).first().click();
    const q = page.locator('#quiz');
    await expect(q, '#quiz открыт').toBeVisible();
    const steps = await q.locator('input[type="radio"], input[type="checkbox"]').count();
    test.skip(!steps, '#quiz без шагов — заглушка convert (D125)');
    await walkQuiz(page, q);
    expect(await paramHrefs(q), `${QUIZ}: ссылки результата квиза с «?» (80 §80.10.4: query — по клику)`).toEqual([]);
  });

  for (const [id, url] of [
    ['lead', LEAD],
    ['napisat', NAPISAT],
  ] as const)
    test(`диалог #${id}`, async ({ page }) => {
      test.skip(!url, `в сборке нет кнопки #${id} (convert не сдан)`);
      await page.goto(url!, { waitUntil: 'load' });
      const btn = page.locator(`[commandfor="${id}"]`).first();
      await btn.evaluate((b) => (b as HTMLButtonElement).click()); // кнопка может быть в баре или меню — команда та же
      const dlg = page.locator(`dialog#${id}`);
      await expect(dlg, `#${id} открыт`).toBeVisible();
      expect(await paramHrefs(dlg), `${url} #${id}: внутренние ссылки с «?»`).toEqual([]);
    });
});
