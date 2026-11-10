// bfcache выдачи (SPEC §6.7 «Ещё 24 → лот → назад (bfcache, позиция)», 60 §60.8): Playwright запускает Chromium с
// --disable-back-forward-cache — спек снимает флаг (файл целиком: launchOptions — опция воркера) и проверяет, что «назад»
// возвращает ту же страницу из bfcache (pageshow.persisted, JS-состояние живо), с «Показано k из n» и позицией. Причины
// отказа Chrome (notRestoredReasons) — в сообщении. Восстановление из history.state без bfcache — e2e/catalog.spec.ts.
// «Назад» — goBack до commit: при восстановлении из bfcache события load нет, goBack() по умолчанию ждал бы его до
// тайм-аута (ревью qa r1 P1-2); восстановление ловим по pageshow.persisted.
import { expect, test } from './fixtures.ts';
import { exists, isPending, need, only, requirePage, visit } from './helpers.ts';

/**
 * Шум эмуляции, а не сайта: при восстановлении из bfcache Playwright заново применяет эмуляцию устройства (isMobile 412) —
 * окно «меняет размер», и Chrome обрывает кросс-документный VT (`@view-transition`, src/styles/base.css; JS переходов на
 * сайте нет) с «Transition was aborted … Viewport size changed». На устройстве размер окна при «назад» тот же.
 */
const VT_EMULATION = /Transition was aborted[\s\S]*Viewport size changed/;
test.use({
  launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] },
  // только у эмуляции телефона: на 1440 размер окна не переприменяется — там эта ошибка уже сайта (ревью qa r2 P2-18)
  allowErrors: async ({}, use, info) => use(info.project.name === 'chromium-412' ? [VT_EMULATION] : []),
});
test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440'));

/** Ссылки карточек выдачи (как e2e/catalog.spec.ts) */
const cards = (page: import('@playwright/test').Page) => page.locator('lot-filter a[data-slot="href"]');

test('«Ещё 24» → лот → назад: страница из bfcache, карточки и позиция те же', async ({ page }) => {
  await page.addInitScript(() => {
    addEventListener('pageshow', (e) => ((window as unknown as { __persisted?: boolean }).__persisted = e.persisted));
  });
  const persisted = () => page.evaluate(() => (window as unknown as { __persisted?: boolean }).__persisted === true).catch(() => false);
  await visit(page, 'T15');
  const before = await cards(page).count();
  await (await need(page, 'main button:has-text("Показать ещё")')).click();
  await expect.poll(() => cards(page).count()).toBeGreaterThan(before);
  const after = await cards(page).count();
  const link = cards(page).nth(Math.min(before + 2, after - 1));
  const href = (await link.getAttribute('href'))!;
  // лота нет в сборке (T08 не сдан) — уходим на главную: bfcache выдачи от цели перехода не зависит
  const lot = await exists(page, href);
  if (!lot && !isPending(href)) await requirePage(page, href); // сданный лот без страницы — провал
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => {
    (window as unknown as { __alive?: number }).__alive = 1; // переживёт «назад» только в bfcache
    return scrollY;
  });
  if (lot) {
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href.replace(/[/.]/g, '\\$&')}$`));
  } else await page.goto('/');
  await page.goBack({ waitUntil: 'commit' });
  await expect(page).toHaveURL(/\/kvartiry\/$/);
  // pageshow приходит после commit: ждём persisted, иначе (обычная загрузка) — дождаться load и прочитать причины отказа
  await expect
    .poll(persisted, { timeout: 5_000 })
    .toBe(true)
    .catch(() => page.waitForLoadState('load'));
  const st = await page.evaluate(() => {
    const w = window as unknown as { __persisted?: boolean; __alive?: number };
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming & {
      notRestoredReasons?: { reasons?: { reason: string }[] | null } | null;
    };
    return {
      persisted: w.__persisted === true,
      alive: w.__alive === 1,
      why: (nav.notRestoredReasons?.reasons ?? []).map((r) => r.reason).join(', '),
    };
  });
  expect(st.persisted && st.alive, `«назад» — из bfcache (pageshow.persisted); причины отказа: ${st.why || '—'}`).toBe(true);
  expect(await cards(page).count(), 'те же «Показано k из n»').toBe(after);
  const y2 = await page.evaluate(() => scrollY);
  expect(Math.abs(y2 - y), `позиция ${y2} ≈ ${y}`).toBeLessThan(200);
});
