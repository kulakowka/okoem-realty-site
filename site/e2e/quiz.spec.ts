// Квиз «Подбор квартиры» (SPEC §6.7, 80 §80.10, §80.17 п. 6, D52, D91 п. 3): до результата (≥ 3 карточек с Dz),
// VIP — блок ВЛ и приватный показ, `quiz.v1` без `under7`, «Продолжить с шага», ошибка JSON → «Не получилось подобрать».
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { CATALOG_JSON, LOT_LINK, exists, isOpen, need, only, readLocal, urlOf, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

/** Эталоны с `<Quiz>` (§7.3 Ж, 80 §80.10.1): первый сданный из T15, T16, T01 */
const QUIZ_ON = ['T15', 'T16', 'T01'];

async function openQuiz(page: Page, key?: string): Promise<Locator> {
  let at = key;
  for (const k of QUIZ_ON) if (!at && (await exists(page, urlOf(k)))) at = k;
  await visit(page, at ?? QUIZ_ON[0]);
  await (await need(page, '[commandfor="quiz"]')).click();
  await expect.poll(() => isOpen(page, 'quiz')).toBe(true);
  const q = page.locator('#quiz');
  await q
    .locator('input[type="radio"], input[type="checkbox"]')
    .first()
    .waitFor({ state: 'attached', timeout: 5_000 })
    .catch(() => test.skip(true, '#quiz без шагов — convert не сдан'));
  return q;
}

const RESULT = /Подобрали|Подходящих квартир сейчас нет|Точных совпадений нет|Не получилось подобрать/;
/** Видимый экран результата (скрытые статусы с тем же текстом — не в счёт) */
const result = (q: Locator) => q.getByText(RESULT).filter({ visible: true }).first();

/** «Шаг N из M» или '' (результат) */
const stepNo = async (q: Locator) => (await q.innerText()).match(/Шаг \d+ из \d+/)?.[0] ?? '';

/**
 * Пройти шаги до результата. Шаг — одна или несколько групп радио (`<fieldset>` с `<legend>`, у семейной — вложенная
 * «младше 7», 80 §80.10.2): в каждой — вариант по подписи (`prefer`: подстрока вопроса → подпись), иначе первый.
 * Одна группа — автопереход 250 мс (3.2.2), несколько — «Далее». Результат приходит асинхронно (подбор по JSON).
 */
async function walk(page: Page, q: Locator, prefer: Record<string, RegExp> = {}, how: 'pointer' | 'keyboard' = 'pointer') {
  let prev = '';
  for (let i = 0; i < 12; i++) {
    await expect.poll(async () => (await result(q).isVisible()) || (await stepNo(q)) !== prev, { timeout: 12_000 }).toBe(true);
    if (await result(q).isVisible()) return;
    prev = await stepNo(q);
    // группы шага: вопрос и варианты — только свои, без вложенной группы
    const groups = await q.evaluate((root) =>
      [...root.querySelectorAll('fieldset')]
        .filter((fs) => fs.checkVisibility())
        .map((fs) => ({
          q: fs.querySelector(':scope > legend')?.textContent?.trim() ?? '',
          opts: [...fs.querySelectorAll('label')]
            .filter((l) => l.closest('fieldset') === fs)
            .map((l) => {
              const inp = l.querySelector('input');
              return { text: l.textContent?.trim() ?? '', name: inp?.name ?? '', value: inp?.value ?? '' };
            })
            .filter((o) => o.name),
        }))
        .filter((g) => g.opts.length),
    );
    for (const g of groups) {
      const want = Object.entries(prefer).find(([k]) => g.q.includes(k))?.[1];
      const o = (want && g.opts.find((x) => want.test(x.text))) || g.opts[0];
      const input = q.locator(`input[name="${o.name}"][value="${o.value}"]`);
      if (how === 'keyboard') {
        await input.focus();
        await page.keyboard.press('Space');
      } else await q.locator('label').filter({ has: input }).click();
    }
    await page.waitForTimeout(350);
    const next = q.getByRole('button', { name: /^(Далее|Показать|Подобрать)/ }).first();
    // с клавиатуры автоперехода нет — «Далее» Enter (convert: автопереход только от указателя, 3.2.2)
    if ((await stepNo(q)) === prev && (await next.isVisible()) && (await next.isEnabled()))
      if (how === 'keyboard') {
        await next.focus();
        await page.keyboard.press('Enter');
      } else await next.click();
  }
  await expect(result(q)).toBeVisible({ timeout: 10_000 });
}

/** Ответы с запасом (≥ 6 лотов в подборе): спальни и срок — «не важно», бюджет 25–50 млн */
const WIDE = { спален: /Пока не знаю/, бюджет: /^25\D+50\D/, въезжать: /Не важно/, детей: /^2$/ };

test('до результата: ≥ 3 карточек с Dz, «Шаг N из M», quiz.v1 без under7', async ({ page }) => {
  const q = await openQuiz(page);
  await expect(q.getByText(/Шаг 1 из \d/)).toBeVisible();
  await expect(q.locator('progress')).toBeAttached();
  await walk(page, q, { ...WIDE, 'Как планируете': /Семейная ипотека/, 'младше 7': /Да/ });
  await expect(q.getByText(/Подобрали \d+ квартир/)).toBeVisible();
  expect(await q.locator(LOT_LINK).count()).toBeGreaterThanOrEqual(3);
  await expect(q.locator('[data-disclaimer]').first()).toBeAttached();
  const st = await readLocal<{ v: number; done: boolean; answers: Record<string, unknown> }>(page, 'quiz.v1');
  expect(st).toMatchObject({ v: 1, done: true });
  expect(JSON.stringify(st), 'under7 только в памяти (D52)').not.toContain('under7');
});

test('с клавиатуры (80 §80.17 п. 6): Space на варианте, Enter на «Далее» — до подборки', async ({ page }) => {
  const q = await openQuiz(page);
  await walk(page, q, WIDE, 'keyboard');
  await expect(q.getByText(/Подобрали \d+ квартир/)).toBeVisible();
  expect(await q.locator(LOT_LINK).count()).toBeGreaterThanOrEqual(3);
});

test('VIP (пентхаус): приватный показ и блок «Высокий луг»', async ({ page }) => {
  const q = await openQuiz(page);
  await walk(page, q, { ...WIDE, спален: /Пентхаус, дом на крыше или таунхаус/ });
  await expect(q.getByText(/Приватный показ/)).toBeVisible();
  await expect(q.getByText(/Высокий луг/).first()).toBeVisible();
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
  await expect(page.locator('#quiz').getByText(/Продолжить с шага 3/)).toBeVisible();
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
