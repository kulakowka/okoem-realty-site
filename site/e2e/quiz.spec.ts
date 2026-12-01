// Квиз «Подбор квартиры» (SPEC §6.7, 80 §80.10, §80.17 п. 6, D52, D91 п. 3): до результата (≥ 3 карточек с Dz),
// VIP — блок ВЛ и приватный показ, `quiz.v1` без `under7`, «Продолжить с шага», ошибка JSON → «Не получилось подобрать».
import { expect, test } from './fixtures.ts';
import { atEpoch, CATALOG_JSON, LOT_LINK, isOpen, need, only, readLocal } from './helpers.ts';
import { openQuiz, stepNo, walk, WIDE } from './quiz-walk.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

test('до результата: ≥ 3 карточек с Dz, «Шаг N из M», quiz.v1 без under7', async ({ page }) => {
  const q = await openQuiz(page);
  await expect(q.getByText(/Шаг\s1\sиз\s\d/)).toBeVisible();
  await expect(q.locator('progress')).toBeAttached();
  await walk(page, q, { ...WIDE, 'Как планируете': /Семейная\sипотека/, 'младше 7': /Да/ });
  await expect(q.getByText(/Подобрали\s\d+\sквартир/)).toBeVisible();
  expect(await q.locator(LOT_LINK).count()).toBeGreaterThanOrEqual(3);
  await expect(q.locator('[data-disclaimer]').first()).toBeAttached();
  const st = await readLocal<{ v: number; done: boolean; answers: Record<string, unknown> }>(page, 'quiz.v1');
  expect(st).toMatchObject({ v: 1, done: true });
  expect(JSON.stringify(st), 'under7 только в памяти (D52)').not.toContain('under7');
});

test('с клавиатуры (80 §80.17 п. 6): Space на варианте, Enter на «Далее» — до подборки', async ({ page }) => {
  const q = await openQuiz(page);
  await walk(page, q, WIDE, 'keyboard');
  await expect(q.getByText(/Подобрали\s\d+\sквартир/)).toBeVisible();
  expect(await q.locator(LOT_LINK).count()).toBeGreaterThanOrEqual(3);
});

test('VIP (пентхаус): приватный показ и блок «Высокий луг»', async ({ page }) => {
  // блок «Скоро: Высокий луг» — до старта продаж ВЛ (80 §80.10.4, D83): часы на эпоху легенды (интеграция r1)
  await atEpoch(page);
  const q = await openQuiz(page);
  await walk(page, q, { ...WIDE, спален: /Пентхаус,\sдом\sна\sкрыше\sили\sтаунхаус/ });
  await expect(q.getByText(/Приватный\sпоказ/)).toBeVisible();
  await expect(q.getByText(/Высокий\sлуг/).first()).toBeVisible();
});

test('закрыть на шаге 3 → «Продолжить с шага 3»', async ({ page }) => {
  const q = await openQuiz(page);
  for (const n of [1, 2]) {
    await expect.poll(() => stepNo(q)).toMatch(new RegExp(`^Шаг ${n} из`));
    await q.locator('fieldset:visible label').first().click();
  }
  await expect.poll(() => stepNo(q)).toMatch(/^Шаг 3 из/);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page, 'quiz')).toBe(false);
  // закрытие возвращает историю (history.back шага диалога) — reload сразу оборвал бы этот переход
  await page.waitForTimeout(300);
  await page.goto(new URL(page.url()).pathname);
  await (await need(page, '[commandfor="quiz"]')).click();
  await expect(page.locator('#quiz').getByText(/Продолжить\sс\sшага\s3/)).toBeVisible();
});

test.describe('ошибка JSON', () => {
  test.use({ allowErrors: [CATALOG_JSON] });
  test('route.abort → «Не получилось подобрать» + «Открыть каталог», ответы сохранены', async ({ page }) => {
    await page.route(CATALOG_JSON, (r) => r.abort('failed'));
    const q = await openQuiz(page, 'T01');
    await walk(page, q);
    await expect(q.getByText('Не получилось подобрать')).toBeVisible({ timeout: 12_000 });
    await expect(q.getByRole('link', { name: 'Открыть каталог' })).toHaveAttribute('href', '/kvartiry/');
    expect(await readLocal(page, 'quiz.v1')).toMatchObject({ v: 1 });
  });
});
