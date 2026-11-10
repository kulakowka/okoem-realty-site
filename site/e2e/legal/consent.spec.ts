// Cookie и Метрика (70 §70.11, D42; verify шаг 8 — сборка audit-ym, PUBLIC_YM_ID=test): до выбора и после отказа — нет
// window.ym, cookie _ym*, запросов к mc.yandex.*, yastatic.net; после «Принять» — ym.a[0] = [ID, 'init', {webvisor: false}],
// заявка viewing — ['reachGoal', 'lead_viewing', …], запросов по-прежнему 0 (тестовый ID без tag.js); «Настройки cookie»
// → «Отклонить» после согласия — _ym* удалены, Метрики после перезагрузки нет. Без ID баннера нет.
// Проекты chromium-360 (короткий текст) и chromium-1440 (длинный).
import { expect, test } from '../fixtures.ts';
import type { Page } from '@playwright/test';
import { distPages } from './legal-ctx.ts';

const index = distPages().find((p) => p.path === '/');
const withBanner = !!index && /<cookie-banner\b/.test(index.html);
/** Страница с кнопкой формы показа (viewing) — для цели lead_viewing */
const viewing = distPages().find((p) => /commandfor="lead"[^>]*command="show-modal"[^>]*value="viewing"/.test(p.html))?.path ?? null;
const YM = /mc\.yandex\.|yastatic\.net/;
/** Кнопка «Настройки cookie» (футер, при PUBLIC_YM_ID): роль и подпись, а не класс */
const cookieSettings = (page: Page) => page.getByRole('button', { name: /^Настройки cookie$/i });
/**
 * Кнопки баннера — по роли и подписи (70 §70.11: мобайл [Принять] · [Отклонить], десктоп [Принять все] · [Только
 * обязательные]), не по порядку: перестановка кнопок не поменяет смысл проверки (ревью r1·10.11)
 */
const accept = (page: Page) => page.locator('cookie-banner').getByRole('button', { name: /^Принять(?: все)?$/ });
const reject = (page: Page) => page.locator('cookie-banner').getByRole('button', { name: /^(?:Отклонить|Только обязательные)$/ });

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

  test('без PUBLIC_YM_ID — нет баннера, Метрики, «Настроек cookie» и запросов', async ({ page }) => {
    test.skip(withBanner, 'сборка audit-ym: баннер есть');
    const hits = await track(page);
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForTimeout(3500); // tag.js грузится через 3 с после load — ждём дольше
    expect(await page.locator('cookie-banner').count()).toBe(0);
    // по роли и тексту (20 §20.2.8 «[Настройки cookie]»), не по классу вёрстки — переименование не сделает проверку пустой
    expect(await cookieSettings(page).count(), '«Настройки cookie» без ID').toBe(0);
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
    await reject(page).click();
    await expect(banner).toBeHidden();
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(3500);
    expect(await ymState(page), 'после отказа').toEqual({ ym: 'undefined', a: [], cookies: 0 });
    await page.evaluate(() => localStorage.removeItem('consent.v1'));
    await page.reload({ waitUntil: 'load' });
    await accept(page).click();
    await expect.poll(async () => (await ymState(page)).a.length, { timeout: 8000 }).toBeGreaterThan(0);
    const [first] = (await ymState(page)).a as unknown[][];
    expect(first?.[1], 'ym init').toBe('init');
    expect((first?.[2] as { webvisor?: boolean })?.webvisor, 'webvisor: false').toBe(false);
    const consent = await page.evaluate(() => JSON.parse(localStorage.getItem('consent.v1') ?? 'null'));
    expect(String(consent?.v ?? ''), 'consent.v1.v = cookies@{version}').toMatch(/^cookies@\d+$/);
    expect(hits, 'тестовый ID — без запросов к Метрике').toEqual([]);
  });

  test('«Настройки cookie» → «Отклонить» после согласия — _ym* удалены, Метрики после перезагрузки нет', async ({ page }) => {
    test.skip(!withBanner, 'нужна сборка audit-ym (PUBLIC_YM_ID=test, verify шаг 8)');
    await page.goto('/', { waitUntil: 'load' });
    await accept(page).click();
    await expect.poll(async () => (await ymState(page)).a.length, { timeout: 8000 }).toBeGreaterThan(0);
    // tag.js у тестового ID не грузится — cookie Метрики ставим сами: их и должен удалить отказ (70 §70.11)
    await page.evaluate(() => {
      document.cookie = '_ym_uid=1; path=/';
      document.cookie = '_ym_d=1; path=/';
    });
    expect((await ymState(page)).cookies, 'cookie _ym* поставлены').toBe(2);
    const settings = cookieSettings(page);
    await expect(settings, '«Настройки cookie» в футере').toHaveCount(1);
    await settings.scrollIntoViewIfNeeded();
    await settings.click();
    const banner = page.locator('cookie-banner');
    await expect(banner, 'выбор открыт снова').toBeVisible();
    await Promise.all([page.waitForEvent('load').catch(() => {}), reject(page).click()]);
    await page.waitForTimeout(500);
    expect((await ymState(page)).cookies, '_ym* удалены').toBe(0);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(3500);
    expect(await ymState(page), 'после отказа — без Метрики').toEqual({ ym: 'undefined', a: [], cookies: 0 });
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('consent.v1') ?? 'null')))?.analytics, 'consent.v1.analytics').toBe(
      false,
    );
  });

  test('после «Принять» заявка viewing — цель lead_viewing в очереди ym', async ({ page }) => {
    test.skip(!withBanner, 'нужна сборка audit-ym (PUBLIC_YM_ID=test, verify шаг 8)');
    test.skip(!viewing, 'в сборке нет кнопки формы показа (convert)');
    const hits = await track(page);
    await page.goto(viewing!, { waitUntil: 'load' });
    await accept(page).click();
    await expect.poll(async () => (await ymState(page)).a.length, { timeout: 8000 }).toBeGreaterThan(0);
    await page.locator('button[commandfor="lead"][command="show-modal"][value="viewing"]').filter({ visible: true }).first().click();
    const form = page
      .locator('dialog#lead form')
      .filter({ has: page.locator('input[name="consent_pd"]') })
      .first();
    await expect(form, 'форма viewing в диалоге').toBeVisible();
    const name = form.locator('input[name="name"]');
    if (await name.count()) await name.first().fill('Тест');
    await form.locator('input[name="phone"], input[type="tel"]').first().fill('9000000000');
    await form.locator('input[name="consent_pd"]').check({ force: true });
    await form.locator('button[type="submit"]').first().click();
    await expect
      .poll(async () => ((await ymState(page)).a as unknown[][]).some((x) => x[1] === 'reachGoal' && x[2] === 'lead_viewing'), {
        timeout: 8000,
      })
      .toBe(true);
    expect(hits, 'тестовый ID — без запросов к Метрике').toEqual([]);
  });
});
