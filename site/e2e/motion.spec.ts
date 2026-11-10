// Движение (SPEC §6.2, D102, 40 §40.3–40.4): при `reduce` после загрузки нет идущих конечных анимаций и переходов,
// `[data-reveal]` виден сразу; при `no-preference` весь `[data-reveal]` раскрывается к концу прокрутки (ничего не
// застревает невидимым). Тест на эталон (ревью qa r2 P1-13); эталон pending со страницей — предупреждения (D112).
import type { Page } from '@playwright/test';
import { test } from './fixtures.ts';
import { eachTemplate, only } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440'));

/** Невидимые `[data-reveal]` (opacity < 1 или visibility: hidden) */
const unrevealed = (page: Page) =>
  page
    .locator('[data-reveal]')
    .evaluateAll((els) =>
      els
        .filter((el) => Number(getComputedStyle(el).opacity) < 0.99 || getComputedStyle(el).visibility === 'hidden')
        .map((el) => `${el.localName}.${[...el.classList].join('.')}[${el.getAttribute('data-reveal')}]`),
    );

eachTemplate('reduce: нет идущих анимаций, [data-reveal] виден сразу', async ({ page, e, bad }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  {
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
    if (running.length) bad.push(`идут при reduce: ${running.slice(0, 4).join(', ')}`);
    const hid = await unrevealed(page);
    if (hid.length) bad.push(`не виден при reduce: ${hid.slice(0, 4).join(', ')}`);
  }
});

eachTemplate(
  'no-preference: к концу прокрутки весь [data-reveal] раскрыт',
  async ({ page, e, bad }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    {
      await page.goto(e.url);
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= h; y += 500) {
        await page.evaluate((v) => scrollTo(0, v), y);
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(1_200); // --dur-6 + stagger
      const hid = await unrevealed(page);
      if (hid.length) bad.push(`застрял невидимым: ${hid.slice(0, 4).join(', ')}`);
    }
  },
  { timeout: 60_000 },
);
