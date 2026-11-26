// Движение (SPEC §6.2, D102, 40 §40.3–40.4, §40.12 п. 4, 7): при `reduce` после загрузки нет идущих конечных анимаций и
// переходов, `[data-reveal]` виден сразу; при `no-preference` весь `[data-reveal]` раскрывается к концу прокрутки (ничего не
// застревает невидимым). Тест на эталон (ревью qa r2 P1-13); эталон pending со страницей — предупреждения (D112).
// [motion-reduce] (ревью qa r3 P1-1): при `reduce` действия — прокрутка до футера, шторка фильтров, меню, тап по ячейке,
// ♡ — без кадров и переходов transform/translate/scale/rotate (журнал `transitionrun`/`animationstart`/`Element.animate`
// с начала навигации), без `.reveal-on`; кнопка видео `hidden`, 0 запросов /video/; T01 → T03 — `pagereveal.viewTransition
// === null`. [vt] — 1440, `no-preference`: клик по ZhkCard T01 → T03 — viewTransition ≠ null, без ошибок консоли.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { eachTemplate, need, only, requirePage, run, visit } from './helpers.ts';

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

/**
 * Журнал движения с начала навигации (addInitScript): переходы и CSS-анимации со сдвигом, масштабом, поворотом и
 * Element.animate с такими кадрами; спиннер (`spin`, `*-spin`) — исключение 40 §40.12 п. 1. Плюс `pagereveal`: VT или null
 */
function motionLog() {
  const w = window as unknown as { __moves: string[]; __vt?: string };
  w.__moves = [];
  const MOVE = /^(?:transform|translate|scale|rotate)$/;
  const who = (t: EventTarget | null) => {
    const el = t as Element | null;
    return el && 'localName' in el ? `${el.localName}${el.classList?.length ? `.${[...el.classList].join('.')}` : ''}` : '?';
  };
  const moves = (kf: Keyframe[] | PropertyIndexedKeyframes | null | undefined) =>
    !!kf && (Array.isArray(kf) ? kf : [kf]).some((k) => Object.keys(k).some((p) => MOVE.test(p)));
  addEventListener(
    'transitionrun',
    (e) =>
      MOVE.test((e as TransitionEvent).propertyName) &&
      w.__moves.push(`transition ${(e as TransitionEvent).propertyName} ${who(e.target)}`),
    true,
  );
  addEventListener(
    'animationstart',
    (e) => {
      const name = (e as AnimationEvent).animationName;
      if (/(?:^|-)spin$/.test(name)) return;
      const a = (e.target as Element).getAnimations().find((x) => (x as CSSAnimation).animationName === name);
      if (moves((a?.effect as KeyframeEffect | null)?.getKeyframes())) w.__moves.push(`animation ${name} ${who(e.target)}`);
    },
    true,
  );
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, kf, o) {
    if (moves(kf as Keyframe[])) w.__moves.push(`animate() ${who(this)}`);
    return animate.call(this, kf, o);
  };
  addEventListener('pagereveal', (e) => {
    w.__vt = (e as Event & { viewTransition?: unknown }).viewTransition ? 'vt' : 'null';
  });
}
/** Журнал и сброс: что сдвигалось с прошлого вызова (+ идущие сейчас анимации с такими кадрами) */
const takeMoves = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __moves: string[] };
    const MOVE = /^(?:transform|translate|scale|rotate)$/;
    const running = document
      .getAnimations()
      .filter((a) => a.playState === 'running' && !/(?:^|-)spin$/.test((a as CSSAnimation).animationName ?? ''))
      .filter((a) =>
        a instanceof CSSTransition
          ? MOVE.test(a.transitionProperty)
          : ((a.effect as KeyframeEffect | null)?.getKeyframes() ?? []).some((k) => Object.keys(k).some((p) => MOVE.test(p))),
      )
      .map((a) => `идёт ${a.constructor.name} ${((a.effect as KeyframeEffect | null)?.target as Element | null)?.localName ?? ''}`);
    const out = [...new Set([...w.__moves, ...running])];
    w.__moves = [];
    return out;
  });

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

// [motion-reduce] 40 §40.12 п. 4: прокрутка до футера — на каждом эталоне (reveal, шкалы, слои шапки и бара)
eachTemplate(
  '[motion-reduce] прокрутка до футера: нет сдвига, масштаба, поворота; нет .reveal-on; видео — нет',
  async ({ page, e, bad }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(motionLog);
    let video = 0;
    page.on('request', (r) => /\/video\//.test(new URL(r.url()).pathname) && video++);
    await page.goto(e.url);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= h; y += 400) {
      await page.evaluate((v) => scrollTo(0, v), y);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(400);
    const moved = await takeMoves(page);
    if (moved.length) bad.push(`движение при reduce: ${moved.slice(0, 4).join(', ')}`);
    const on = await page.locator('.reveal-on').count();
    if (on) bad.push(`.reveal-on × ${on} при reduce (motion.ts не грузится — 40 §40.3)`);
    const btn = await page.locator('hero-video button').evaluateAll((b) => b.filter((x) => !(x as HTMLButtonElement).hidden).length);
    if (btn) bad.push('кнопка видео показана при reduce');
    if (video) bad.push(`запросов /video/ при reduce: ${video}`);
  },
  { timeout: 90_000 },
);

/** Действие при reduce: журнал после него — без движения */
async function reduceAction(page: Page, url: string, act: () => Promise<unknown>) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(motionLog);
  await visit(page, url);
  await page.waitForTimeout(300);
  await takeMoves(page); // загрузка — отдельный тест
  await act();
  await page.waitForTimeout(500); // > --dur-sheet
  return takeMoves(page);
}

test.describe('[motion-reduce] действия (40 §40.12 п. 4)', () => {
  test('шторка фильтров T04', async ({ page }) => {
    expect(await reduceAction(page, 'T04:tz', () => run(page, 'filter-open'))).toEqual([]);
  });
  test('меню (каркас)', async ({ page }) => {
    // < 64em — #menu; ≥ 64em — мега-панель «Проекты»
    const moved = await reduceAction(page, 'T29e', async () => {
      if ((page.viewportSize()?.width ?? 0) < 1024) await run(page, 'menu');
      else await (await need(page, '.site-header button[aria-controls^="mega-"]', { owner: 'core' })).click();
    });
    expect(moved).toEqual([]);
  });
  test('тап по ячейке шахматки T09', async ({ page }, info) => {
    // превью ячейки — только касание (20 §20.11, scenarios.ts chess-cell): мышью на 1440 клик ведёт на лот, ждать
    // #cell-preview там ложно (интеграция r1) — только touch-проект
    only(info, 'chromium-412');
    expect(await reduceAction(page, 'T09', () => run(page, 'chess-cell'))).toEqual([]);
  });
  // просьба buy r2 design: шаг FamilyCheck ехал 8 → 0 px при reduce (translate вне no-preference)
  test('шаг FamilyCheck T18 («Да») — без сдвига', async ({ page }) => {
    const moved = await reduceAction(page, 'T18:semeynaya-ipoteka', async () => {
      const fc = await need(page, 'family-check', { owner: 'buy' });
      await fc
        .locator('fieldset label', { hasText: /^\s*Да/ })
        .first()
        .click();
    });
    expect(moved).toEqual([]);
  });
  test('♡ на лоте T08 — без pop', async ({ page }) => {
    const moved = await reduceAction(page, 'T08:free', async () => (await need(page, 'main [data-act="fav"]')).click());
    expect(moved).toEqual([]);
  });
  test('T01 → T03: pagereveal.viewTransition === null (VT — только no-preference)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(motionLog);
    await visit(page, 'T01');
    const card = await need(page, 'main a[href^="/zhk/"][href$="/"]:not([href="/zhk/"])', 'нет карточки ЖК на главной');
    await requirePage(page, (await card.getAttribute('href'))!); // T03 цели нет в сборке — по сдаче (заглушка «/» в main)
    await Promise.all([page.waitForURL(/\/zhk\/[a-z-]+\/$/), card.click()]);
    await page.waitForFunction(() => !!(window as unknown as { __vt?: string }).__vt, null, { timeout: 5_000 });
    expect(await page.evaluate(() => (window as unknown as { __vt?: string }).__vt)).toBe('null');
  });
});

test.describe('[vt] cross-document VT (40 §40.12 п. 7)', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-1440'));
  test('no-preference: ZhkCard T01 → T03 — pagereveal.viewTransition ≠ null, без ошибок консоли', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(motionLog);
    await visit(page, 'T01');
    const card = await need(page, 'main a[href^="/zhk/"][href$="/"]:not([href="/zhk/"])', 'нет карточки ЖК на главной');
    await requirePage(page, (await card.getAttribute('href'))!); // T03 цели нет в сборке — по сдаче (заглушка «/» в main)
    await Promise.all([page.waitForURL(/\/zhk\/[a-z-]+\/$/), card.click()]);
    await page.waitForFunction(() => !!(window as unknown as { __vt?: string }).__vt, null, { timeout: 5_000 });
    expect(await page.evaluate(() => (window as unknown as { __vt?: string }).__vt)).toBe('vt');
    // ошибки консоли — фикстура noConsole (fixtures.ts) после теста
  });
});
