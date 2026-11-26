// Проход квиза «Подбор квартиры» (80 §80.10, §80.17 п. 6): общий для e2e/quiz.spec.ts и состояний axe (a11y.spec.ts:
// шаг 4 и результат, §6.2). Хуки convert: `[commandfor="quiz"]`, `#quiz` с группами `fieldset`/`legend`, «Далее».
import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures.ts';
import { awaitZone, exists, isOpen, need, urlOf, visit } from './helpers.ts';

/** Эталоны с `<Quiz>` (§7.3 Ж, 80 §80.10.1): первый сданный из T15, T16, T01 */
export const QUIZ_ON = ['T15', 'T16', 'T01'];

/** Открыть квиз на эталоне (или первом из QUIZ_ON, что есть в сборке); без шагов — convert не сдан */
export async function openQuiz(page: Page, key?: string): Promise<Locator> {
  let at = key;
  for (const k of QUIZ_ON) if (!at && (await exists(page, urlOf(k)))) at = k;
  await visit(page, at ?? QUIZ_ON[0]);
  // кнопку и диалог квиза ставит <Quiz> convert: на сданной странице другой зоны её нет, пока convert не сдан
  if (!(await page.locator('[commandfor="quiz"]').count())) awaitZone('convert', `нет [commandfor="quiz"] на ${page.url()}`);
  await (await need(page, '[commandfor="quiz"]')).click();
  await expect.poll(() => isOpen(page, 'quiz')).toBe(true);
  const q = page.locator('#quiz');
  await q
    .locator('input[type="radio"], input[type="checkbox"]')
    .first()
    .waitFor({ state: 'attached', timeout: 5_000 })
    .catch(() => awaitZone('convert', '#quiz без шагов'));
  return q;
}

export const RESULT = /Подобрали|Подходящих\sквартир\sсейчас\sнет|Точных\sсовпадений\sнет|Не\sполучилось\sподобрать/;
/** Видимый экран результата (скрытые статусы с тем же текстом — не в счёт) */
export const result = (q: Locator) => q.getByText(RESULT).filter({ visible: true }).first();

/**
 * «Шаг N из M» или '' (результат). Типограф ставит NBSP («из\u00a06», интеграция r1) — в регулярках `\s`, итог
 * нормализован к обычным пробелам: сравнения `startsWith('Шаг 3 из')` от него не зависят
 */
export const stepNo = async (q: Locator) => (await q.innerText()).match(/Шаг\s\d+\sиз\s\d+/)?.[0].replace(/\s/g, ' ') ?? '';

/**
 * Экран шага: номер и вопросы видимых групп. Шаг 3а (`pay=family` → дети и «младше 7», 80 §80.10.2) идёт под тем же
 * «Шаг 3 из 6» — смену экрана видно только по вопросам (интеграция r1: проход стоял 12 с на 3а)
 */
const screenOf = async (q: Locator) =>
  `${await stepNo(q)}|${(
    await q.evaluate((root) =>
      [...root.querySelectorAll('fieldset')]
        .filter((fs) => fs.checkVisibility())
        .map((fs) => fs.querySelector(':scope > legend')?.textContent?.trim() ?? '')
        .join('·'),
    )
  ).replace(/\s+/g, ' ')}`;

/** Ответы с запасом (≥ 6 лотов в подборе): спальни и срок — «не важно», бюджет 25–50 млн */
export const WIDE = { спален: /Пока\sне\sзнаю/, бюджет: /^25\D+50\D/, въезжать: /Не\sважно/, детей: /^2$/ };

/**
 * Пройти шаги до результата (или до шага `until`). Шаг — одна или несколько групп радио (`<fieldset>` с `<legend>`,
 * у семейной — вложенная «младше 7», 80 §80.10.2): в каждой — вариант по подписи (`prefer`: подстрока вопроса →
 * подпись), иначе первый. Одна группа — автопереход 250 мс (3.2.2), несколько — «Далее». Результат асинхронный (JSON).
 */
export async function walk(
  page: Page,
  q: Locator,
  prefer: Record<string, RegExp> = {},
  how: 'pointer' | 'keyboard' = 'pointer',
  until?: number,
): Promise<void> {
  let prev = '';
  for (let i = 0; i < 12; i++) {
    await expect.poll(async () => (await result(q).isVisible()) || (await screenOf(q)) !== prev, { timeout: 12_000 }).toBe(true);
    if (await result(q).isVisible()) {
      if (until) throw new Error(`квиз: результат раньше шага ${until}`);
      return;
    }
    prev = await screenOf(q);
    if (until && prev.startsWith(`Шаг ${until} из`)) return;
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
      // вопрос — с NBSP типографа: ключ `prefer` сверяем по нормализованным пробелам
      const legend = g.q.replace(/\s+/g, ' ');
      const want = Object.entries(prefer).find(([k]) => legend.includes(k))?.[1];
      const o = (want && g.opts.find((x) => want.test(x.text))) || g.opts[0];
      const sel = `input[name="${o.name}"][value="${o.value}"]`;
      if (how === 'keyboard') {
        await q.locator(sel).focus();
        await page.keyboard.press('Space');
        // `has:` — локатор относительно label: `q.locator(sel)` (от #quiz) внутри label не находился, клик ждал до таймаута
      } else await q.locator(`label:has(${sel})`).first().click();
    }
    await page.waitForTimeout(350);
    const next = q.getByRole('button', { name: /^(Далее|Показать|Подобрать)/ }).first();
    // с клавиатуры автоперехода нет — «Далее» Enter (convert: автопереход только от указателя, 3.2.2)
    if ((await screenOf(q)) === prev && (await next.isVisible()) && (await next.isEnabled()))
      if (how === 'keyboard') {
        await next.focus();
        await page.keyboard.press('Enter');
      } else await next.click();
  }
  if (until) throw new Error(`квиз: шаг ${until} не открылся`);
  await expect(result(q)).toBeVisible({ timeout: 10_000 });
}
