// Движение (SPEC §6.2, D102, 40 §40.3–40.4): при `reduce` после загрузки нет идущих конечных анимаций и переходов,
// `[data-reveal]` виден сразу; при `no-preference` весь `[data-reveal]` раскрывается к концу прокрутки (ничего не
// застревает невидимым). Эталон pending со страницей — нарушения предупреждением (D112).
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { only, presentTemplates, type Template } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440'));

function report(info: TestInfo, bad: { e: Template; msg: string }[]) {
  for (const b of bad.filter((x) => x.e.pending)) info.annotations.push({ type: 'warning', description: `${b.e.key} pending: ${b.msg}` });
  expect(bad.filter((x) => !x.e.pending).map((x) => `${x.e.key} ${x.e.url}: ${x.msg}`)).toEqual([]);
}

/** Невидимые `[data-reveal]` (opacity < 1 или visibility: hidden) */
const unrevealed = (page: Page) =>
  page
    .locator('[data-reveal]')
    .evaluateAll((els) =>
      els
        .filter((el) => Number(getComputedStyle(el).opacity) < 0.99 || getComputedStyle(el).visibility === 'hidden')
        .map((el) => `${el.localName}.${[...el.classList].join('.')}[${el.getAttribute('data-reveal')}]`),
    );

test('reduce: нет идущих анимаций, [data-reveal] виден сразу', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const bad: { e: Template; msg: string }[] = [];
  for (const e of await presentTemplates(page, 5_000)) {
    await page.goto(e.url);
    await page.waitForTimeout(800);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
    await page.waitForTimeout(400);
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity)
        .map((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target as Element | null;
          return `${a.constructor.name}:${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? ''} ${t?.localName ?? ''}.${t ? [...t.classList].join('.') : ''}`;
        }),
    );
    if (running.length) bad.push({ e, msg: `идут при reduce: ${running.slice(0, 4).join(', ')}` });
    const hid = await unrevealed(page);
    if (hid.length) bad.push({ e, msg: `не виден при reduce: ${hid.slice(0, 4).join(', ')}` });
  }
  report(info, bad);
});

test('no-preference: к концу прокрутки весь [data-reveal] раскрыт', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const bad: { e: Template; msg: string }[] = [];
  for (const e of await presentTemplates(page, 12_000)) {
    await page.goto(e.url);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= h; y += 500) {
      await page.evaluate((v) => scrollTo(0, v), y);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1_200); // --dur-6 + stagger
    const hid = await unrevealed(page);
    if (hid.length) bad.push({ e, msg: `застрял невидимым: ${hid.slice(0, 4).join(', ')}` });
  }
  report(info, bad);
});
