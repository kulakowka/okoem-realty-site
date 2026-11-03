// [forms-consent] в браузере и stub (70 §70.10, D86, D84, D59): каждая форма заявки — с полями ПДн (tel, email, name,
// phone, inn), кроме поиска — на странице и в диалоге #lead (callback, lot, quiz, waitlist, partner, viewing … — по
// кнопкам [commandfor="lead"][value]). Согласия не отмечены, ПДн обязательно, без ПДн форма не уходит; с ПДн — событие
// `lead:stub` и 0 сетевых запросов; payload.consent: pd, pdDoc = <html data-pd-ver>, adDoc = data-ad-ver только при
// ad, ts — ISO с +03:00. Статическая часть (две галочки, ссылки вне <label>, Политика, демо-строка) — lint-ads.
// Проекты chromium-360 и chromium-1440.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { distPages } from './legal-ctx.ts';

/** Форма заявки по HTML: <form> с полем ПДн, не поиск (те же признаки, что isLeadForm в lint-ads) */
const PD = /<input\b[^>]*(?:type="(?:tel|email)"|name="(?:name|phone|tel|email|inn)")/;
function hasLeadForm(html: string) {
  const live = html.replace(/<template\b[\s\S]*?<\/template>/g, '');
  return [...live.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].some(
    ([, attrs, body]) => !/role="search"/.test(attrs ?? '') && PD.test(body ?? ''),
  );
}
const inline = distPages()
  .filter((p) => hasLeadForm(p.html))
  .map((p) => p.path)
  .slice(0, 6);
/** Диалог #lead: первая страница с кнопкой формы и её шаблоном tpl-lead-{form} (convert); без шаблона — заглушка D125 */
const dialogs = new Map<string, string>();
for (const p of distPages())
  for (const m of p.html.matchAll(/<button\b[^>]*commandfor="lead"[^>]*command="show-modal"[^>]*value="([a-z]+)"/g)) {
    const id = m[1]!;
    const tpl = new RegExp(`<template id="tpl-lead-${id}"[\\s\\S]*?</template>`).exec(p.html)?.[0] ?? '';
    if (!dialogs.has(id) && /name="consent_pd"/.test(tpl)) dialogs.set(id, p.path);
  }

/** ИНН юрлица (10 цифр) с контрольной цифрой — тестовое значение формы partner */
function innOf(nine: string) {
  const w = [2, 4, 10, 3, 5, 9, 4, 6, 8];
  const sum = [...nine].reduce((acc, d, i) => acc + Number(d) * (w[i] ?? 0), 0);
  return `${nine}${(sum % 11) % 10}`;
}
/** Заполнить обязательные поля формы: tel, email, ИНН, текст; select — первым значением */
async function fillRequired(form: Locator) {
  for (const el of await form.locator('input[required], textarea[required], input[name="name"], input[type="tel"]').all()) {
    const type = (await el.getAttribute('type')) ?? 'text';
    const name = (await el.getAttribute('name')) ?? '';
    if (['checkbox', 'radio', 'hidden'].includes(type) || name === 'website' || !(await el.isVisible())) continue;
    const v = type === 'tel' ? '9000000000' : type === 'email' ? 'test@example.ru' : name === 'inn' ? innOf('770000000') : 'Тест';
    await el.fill(v);
  }
  for (const sel of await form.locator('select[required]').all())
    if (await sel.isVisible()) await sel.selectOption({ index: 1 }).catch(() => sel.selectOption({ index: 0 }));
}

type Stub = { payload?: { consent?: Record<string, unknown>; partner?: Record<string, unknown> } };

/** Проверка формы: согласия, обязательность, stub без сети, payload согласий */
async function checkForm(page: Page, form: Locator, at: string) {
  const pd = form.locator('input[name="consent_pd"]');
  const ad = form.locator('input[name="consent_ad"]');
  await expect(pd, `${at}: consent_pd есть`).toHaveCount(1);
  await expect(ad, `${at}: consent_ad есть`).toHaveCount(1);
  await expect(pd, `${at}: consent_pd не отмечен`).not.toBeChecked();
  await expect(ad, `${at}: consent_ad не отмечен`).not.toBeChecked();
  await expect(pd, `${at}: consent_pd обязателен`).toHaveAttribute('required', '');
  const lead = await form
    .locator('input[name="lead"]')
    .first()
    .getAttribute('value')
    .catch(() => null);
  const id = (lead ?? '').split(' ')[0];
  if (id === 'subscribe' || id === 'waitlist') await expect(ad, `${at}: ${id}: consent_ad обязателен`).toHaveAttribute('required', '');
  else expect(await ad.getAttribute('required'), `${at}: ${id}: consent_ad необязателен`).toBeNull();
  // обязательные поля — тестовыми значениями по типу (ИНН — с верной контрольной цифрой); ловушка website — пустой
  expect(await form.locator('input[type="tel"], input[name="phone"]').count(), `${at}: поле телефона`).toBeGreaterThan(0);
  await fillRequired(form);
  await page.evaluate(() => {
    (window as unknown as { __stub: unknown[] }).__stub = [];
    document.addEventListener('lead:stub', (e) => (window as unknown as { __stub: unknown[] }).__stub.push((e as CustomEvent).detail));
  });
  const submit = form.locator('button[type="submit"]').first();
  await expect(submit, `${at}: кнопка отправки`).toHaveCount(1);
  await submit.click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { __stub: unknown[] }).__stub.length), `${at}: без consent_pd заявка ушла`).toBe(
    0,
  );
  // с согласием ПДн и рекламы — успех без сети
  await pd.check({ force: true });
  await ad.check({ force: true });
  if (id === 'partner') await form.locator('input[name="clientConsent"]').check({ force: true });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await submit.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __stub: unknown[] }).__stub.length), { timeout: 5000 }).toBe(1);
  expect(requests, `${at}: stub — 0 сетевых запросов (D84)`).toEqual([]);
  const stub = await page.evaluate(() => (window as unknown as { __stub: Stub[] }).__stub[0]);
  const ver = await page.evaluate(() => ({ pd: document.documentElement.dataset.pdVer, ad: document.documentElement.dataset.adVer }));
  const c = stub?.payload?.consent ?? {};
  expect.soft(c.pd, `${at}: consent.pd`).toBe(true);
  expect.soft(c.ad, `${at}: consent.ad`).toBe(true);
  expect.soft(String(c.pdDoc ?? ''), `${at}: pdDoc = <html data-pd-ver> «${ver.pd}»`).toBe(ver.pd);
  expect.soft(String(c.adDoc ?? ''), `${at}: adDoc = <html data-ad-ver> «${ver.ad}» при ad`).toBe(ver.ad);
  expect
    .soft(String(c.ts ?? ''), `${at}: ts — ISO с +03:00 (70 §70.10.4)`)
    .toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\+03:00$/);
  if (id === 'partner') expect.soft(stub?.payload?.partner?.clientConsent, `${at}: partner.clientConsent`).toBe(true);
}

test.describe('[forms-consent] формы в stub', () => {
  test.beforeEach(({}, info) => test.skip(!['chromium-360', 'chromium-1440'].includes(info.project.name), 'chromium-360 и chromium-1440'));
  test.skip(!inline.length && !dialogs.size, 'в сборке нет форм заявки (LeadForm convert — заглушка D125)');

  for (const url of inline)
    test(`форма на странице ${url}`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'load' });
      const forms = page
        .locator('main form:not([role="search"])')
        .filter({ has: page.locator('input[type="tel"], input[name="phone"], input[type="email"]') });
      expect(await forms.count(), `${url}: форма заявки`).toBeGreaterThan(0);
      const form = forms.first();
      await form.scrollIntoViewIfNeeded();
      await checkForm(page, form, url);
    });

  for (const [id, url] of dialogs)
    test(`диалог #lead «${id}» (${url})`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'load' });
      const btn = page.locator(`button[commandfor="lead"][command="show-modal"][value="${id}"]`).first();
      expect(await btn.count(), `${url}: кнопка формы ${id}`).toBe(1);
      await btn.evaluate((b) => (b as HTMLButtonElement).click()); // кнопка может быть в баре или меню — команда та же
      const dlg = page.locator('dialog#lead');
      await expect(dlg, `${url}: диалог #lead открыт`).toBeVisible();
      await checkForm(
        page,
        dlg
          .locator('form')
          .filter({ has: page.locator('input[name="consent_pd"]') })
          .first(),
        `${url} #lead ${id}`,
      );
    });
});
