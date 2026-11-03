// Cookie и Метрика (70 §70.11, D42; verify шаг 8 — сборка audit-ym, PUBLIC_YM_ID=test): до выбора и после отказа — нет
// window.ym, cookie _ym*, запросов к mc.yandex.*, yastatic.net; после «Принять» — ym.a[0] = [ID, 'init', {webvisor: false}],
// запросов по-прежнему 0 (тестовый ID без tag.js); «Отклонить» после согласия — _ym* удалены. Без ID баннера нет.
// Проекты chromium-360 (короткий текст) и chromium-1440 (длинный).
import { expect, test, type Page } from '@playwright/test';
import { distPages } from './legal-ctx.ts';

const index = distPages().find((p) => p.path === '/');
const withBanner = !!index && /<cookie-banner\b/.test(index.html);
const YM = /mc\.yandex\.|yastatic\.net/;

async function track(page: Page) {
  const hits: string[] = [];
  page.on('request', (r) => YM.test(r.url()) && hits.push(r.url()));
  return hits;
}
const ymState = (page: Page) =>
  page.evaluate(() => ({
    ym: typeof (window as unknown as { ym?: unknown }).ym,
    a: ((window as unknown as { ym?: { a?: unknown[] } }).ym?.a ?? []) as unknown[],
    cookies: document.cookie.split(';').filter((c) => /^\s*_ym/.test(c)).length,
  }));

test.describe('[consent] cookie и Метрика', () => {
  test.beforeEach(({}, info) => test.skip(!['chromium-360', 'chromium-1440'].includes(info.project.name), 'chromium-360 и chromium-1440'));
  test.skip(!index, 'в сборке нет главной');

  test('без PUBLIC_YM_ID — нет баннера, Метрики и запросов', async ({ page }) => {
    test.skip(withBanner, 'сборка audit-ym: баннер есть');
    const hits = await track(page);
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForTimeout(3500); // tag.js грузится через 3 с после load — ждём дольше
    expect(await page.locator('cookie-banner').count()).toBe(0);
    expect(await ymState(page)).toEqual({ ym: 'undefined', a: [], cookies: 0 });
    expect(hits).toEqual([]);
  });

  test('до выбора и после «Отклонить» — Метрики нет; после «Принять» — init без webvisor', async ({ page }) => {
    test.skip(!withBanner, 'нужна сборка audit-ym (PUBLIC_YM_ID=test, verify шаг 8)');
    const hits = await track(page);
    await page.goto('/', { waitUntil: 'load' });
    const banner = page.locator('cookie-banner');
    await expect(banner).toBeVisible();
    await page.waitForTimeout(3500);
    expect((await ymState(page)).ym, 'до выбора').toBe('undefined');
    await banner.locator('button').nth(1).click(); // «Отклонить» / «Только обязательные»
    await expect(banner).toBeHidden();
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(3500);
    expect(await ymState(page), 'после отказа').toEqual({ ym: 'undefined', a: [], cookies: 0 });
    await page.evaluate(() => localStorage.removeItem('consent.v1'));
    await page.reload({ waitUntil: 'load' });
    await page.locator('cookie-banner button').first().click(); // «Принять»
    await expect.poll(async () => (await ymState(page)).a.length, { timeout: 8000 }).toBeGreaterThan(0);
    const [first] = (await ymState(page)).a as unknown[][];
    expect(first?.[1], 'ym init').toBe('init');
    expect((first?.[2] as { webvisor?: boolean })?.webvisor, 'webvisor: false').toBe(false);
    const consent = await page.evaluate(() => JSON.parse(localStorage.getItem('consent.v1') ?? 'null'));
    expect(String(consent?.v ?? ''), 'consent.v1.v = cookies@{version}').toMatch(/^cookies@\d+$/);
    expect(hits, 'тестовый ID — без запросов к Метрике').toEqual([]);
  });
});
