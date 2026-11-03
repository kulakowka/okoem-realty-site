// [forms-consent] в браузере и stub (70 §70.10, D86, D84): согласия не отмечены, ПДн обязательно, без ПДн форма не
// уходит; с ПДн — событие `lead:stub`, и 0 сетевых запросов от нажатия «Отправить» до успеха. Статическая часть
// (две галочки, ссылки вне <label>, Политика, демо-строка) — lint-ads. Проекты chromium-360 и chromium-1440.
import { expect, test } from '@playwright/test';
import { pagesWith } from './legal-ctx.ts';

/** Страницы с настоящей формой (остров convert), не заглушкой */
const pages = pagesWith((h) => {
  const live = h.replace(/<template\b[\s\S]*?<\/template>/g, ''); // формы диалога #lead — в шаблонах, их проверяет lint-ads
  return /<lead-form\b/.test(live) && /name="consent_pd"/.test(live);
}, 4);

test.describe('[forms-consent] формы в stub', () => {
  test.beforeEach(({}, info) => test.skip(!['chromium-360', 'chromium-1440'].includes(info.project.name), 'chromium-360 и chromium-1440'));
  test.skip(!pages.length, 'в сборке нет форм convert (LeadForm — заглушка D125)');

  for (const url of pages)
    test(`${url}`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'load' });
      const form = page
        .locator('lead-form form')
        .filter({ has: page.locator('input[name="consent_pd"]') })
        .first();
      await form.scrollIntoViewIfNeeded();
      const pd = form.locator('input[name="consent_pd"]');
      const ad = form.locator('input[name="consent_ad"]');
      await expect(pd, 'consent_pd не отмечен').not.toBeChecked();
      await expect(ad, 'consent_ad не отмечен').not.toBeChecked();
      await expect(pd, 'consent_pd обязателен').toHaveAttribute('required', '');
      const lead = await form.locator('input[name="lead"]').getAttribute('value');
      const id = (lead ?? '').split(' ')[0];
      if (id === 'subscribe' || id === 'waitlist') await expect(ad, `${id}: consent_ad обязателен`).toHaveAttribute('required', '');
      else expect(await ad.getAttribute('required'), `${id}: consent_ad необязателен`).toBeNull();
      // поля: имя и телефон; без согласия — не уходит
      await form
        .locator('input[name="name"]')
        .fill('Тест')
        .catch(() => {});
      await form.locator('input[name="phone"], input[type="tel"]').first().fill('9000000000');
      await page.evaluate(() => {
        (window as unknown as { __stub: unknown[] }).__stub = [];
        document.addEventListener('lead:stub', (e) => (window as unknown as { __stub: unknown[] }).__stub.push((e as CustomEvent).detail));
      });
      const submit = form.locator('button[type="submit"]').first();
      await submit.click();
      await page.waitForTimeout(600);
      expect(await page.evaluate(() => (window as unknown as { __stub: unknown[] }).__stub.length), 'без consent_pd заявка ушла').toBe(0);
      // с согласием — успех без сети
      await pd.check({ force: true });
      if (id === 'subscribe' || id === 'waitlist') await ad.check({ force: true });
      if (id === 'partner') await form.locator('input[name="clientConsent"]').check({ force: true });
      const requests: string[] = [];
      page.on('request', (r) => requests.push(r.url()));
      await submit.click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __stub: unknown[] }).__stub.length), { timeout: 5000 }).toBe(1);
      expect(requests, 'stub: 0 сетевых запросов (D84)').toEqual([]);
      const payload = await page.evaluate(
        () => (window as unknown as { __stub: { payload?: { consent?: Record<string, unknown> } }[] }).__stub[0]?.payload,
      );
      expect(payload?.consent?.pd, 'payload.consent.pd').toBe(true);
      expect(String(payload?.consent?.pdDoc ?? ''), 'pdDoc = soglasie-pd@{v}').toMatch(/^soglasie-pd@\d+$/);
    });
});
