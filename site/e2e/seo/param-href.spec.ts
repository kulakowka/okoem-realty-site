// [param-href] после клиентского рендера (80 §80.17, 50 §50.2 п. 1, ревью convert r1): link-graph видит только SSR —
// здесь результат квиза (#quiz, подбор по JSON), диалоги #lead и #napisat после открытия: внутренних <a href> с «?» нет
// (query фильтра собирается по клику, 80 §80.10.4); внешние с ?text= — можно. Проекты chromium-412 и chromium-1440.
// Страница и кнопка — общими хелперами qa (integration r1): эталон с квизом (QUIZ_ON) или T01, первый видимый открыватель
// (need: нет — skip, пока convert не сдан). Клик — командой кнопки (el.click()): у бара кнопка бывает за краем окна
// (уходящий бар D143), а проверяем содержимое диалога, а не досягаемость кнопки. Шаги квиза — без текста «Шаг N из M»
// (NBSP типографа): группы, первый вариант, «Далее» или автопереход.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures.ts';
import { exists, isOpen, need, urlOf, visit } from '../helpers.ts';
import { onlyIn } from '../legal/legal-ctx.ts';
import { QUIZ_ON, RESULT } from '../quiz-walk.ts';

/** Внутренние ссылки с query под узлом (и в его открытых теневых шаблонах нет — только живой DOM) */
const paramHrefs = (root: Locator) =>
  root.evaluate((el) =>
    [...el.querySelectorAll('a[href]')]
      .filter((a) => !a.closest('template'))
      .map((a) => new URL((a as HTMLAnchorElement).href, location.href))
      .filter((u) => u.origin === location.origin && u.search)
      .map((u) => `${u.pathname}${u.search}`),
  );
/** Открывающая кнопка диалога (не close/request-close) */
const opener = (id: string) => `[commandfor="${id}"]:not([command="close"], [command="request-close"])`;

/** Первый видимый открыватель → команда кнопки → диалог открыт (≤ 7 с: остров формы грузится по намерению) */
async function openBy(page: Page, id: string): Promise<Locator> {
  const btn = await need(page, opener(id), { why: `нет видимой кнопки #${id}`, owner: 'convert' });
  await btn.evaluate((b) => (b as HTMLButtonElement).click());
  await expect.poll(() => isOpen(page, id), { message: `#${id} открыт (${page.url()})` }).toBe(true);
  return page.locator(`#${id}`);
}

/**
 * Пройти квиз первым вариантом каждой группы без ответа до экрана результата (≤ 16 проходов). Вложенная группа
 * («младше 7» у семейной, 80 §80.10.2) появляется после ответа — «Далее» до неё неактивна: следующий проход её отвечает
 */
async function walkQuiz(page: Page, q: Locator) {
  const result = q.getByText(RESULT).filter({ visible: true }).first();
  for (let i = 0; i < 16 && !(await result.isVisible()); i++) {
    const groups = q.locator('fieldset').filter({ visible: true });
    const n = await groups.count();
    if (!n) {
      await page.waitForTimeout(250); // экран результата приходит асинхронно (подбор по JSON)
      continue;
    }
    for (let g = 0; g < n; g++) {
      const own = groups.nth(g).locator('input[type="radio"], input[type="checkbox"]');
      if (!(await own.count()) || (await groups.nth(g).locator('input:checked').count())) continue;
      await own.first().check({ force: true });
    }
    const next = q.getByRole('button', { name: /^(?:Далее|Показать|Подобрать)/ }).filter({ visible: true });
    // «Далее» могла смениться кнопкой следующего шага (автопереход одной группы 250 мс, 80 §80.10.2) и снова стать
    // неактивной между проверкой и кликом: клик с коротким ожиданием, промах — следующий проход
    if ((await next.count()) && (await next.first().isEnabled()))
      await next
        .first()
        .click({ timeout: 2_000 })
        .catch(() => {});
    else await page.waitForTimeout(400); // одна группа — автопереход; вложенная группа — следующий проход
  }
  await expect(result, 'экран результата квиза').toBeVisible({ timeout: 12_000 });
}

test.describe('[param-href] клиентский рендер без «?» во внутренних ссылках', () => {
  test.beforeEach(({}, info) => onlyIn(info, 'chromium-412', 'chromium-1440'));

  test('результат квиза', async ({ page }) => {
    // эталон с <Quiz> (T15, T16, T01 — как openQuiz qa): на 404 и прочих квиз только в меню и баре — на 1440 не виден
    let at = QUIZ_ON[0]!;
    for (const k of QUIZ_ON)
      if (await exists(page, urlOf(k))) {
        at = k;
        break;
      }
    await visit(page, at);
    const q = await openBy(page, 'quiz');
    const steps = await q.locator('input[type="radio"], input[type="checkbox"]').count();
    test.skip(!steps, '#quiz без шагов — заглушка convert (D125)');
    await walkQuiz(page, q);
    expect(await paramHrefs(q), `${urlOf(at)}: ссылки результата квиза с «?» (80 §80.10.4: query — по клику)`).toEqual([]);
  });

  for (const id of ['lead', 'napisat'] as const)
    test(`диалог #${id}`, async ({ page }) => {
      await visit(page, 'T01');
      const dlg = await openBy(page, id);
      expect(await paramHrefs(dlg), `${urlOf('T01')} #${id}: внутренние ссылки с «?»`).toEqual([]);
    });
});
