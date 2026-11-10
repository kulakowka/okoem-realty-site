// [forms-consent] в браузере и stub (70 §70.10, D86, D84, D59): каждая форма заявки — с полями ПДн (tel, email, name,
// phone, inn), кроме поиска — на странице и в диалоге #lead (callback, lot, quiz, waitlist, partner, viewing … — по
// кнопкам [commandfor="lead"][value]). Согласия не отмечены, ПДн обязательно, без ПДн форма не уходит; с ПДн — событие
// `lead:stub` и 0 сетевых запросов; payload.consent: pd, pdDoc = <html data-pd-ver>, adDoc = data-ad-ver только при
// ad (при ad: false adDoc нет), ts — ISO с +03:00; ПДн в URL после отправки нет (80 §80.17, 70 §70.10.5). Формы —
// все на странице, включая футер (подписка), на эталонах convert (kontakty, zapis-na-prosmotr, partneram — сданный без
// формы ✗) и прочих страницах с формой до 4. Статическая часть (две галочки, подписи D86, ссылки вне <label>,
// Политика, демо-строка, method=post) — lint-ads. Проекты chromium-360 и chromium-1440.
import { expect, test } from '../fixtures.ts';
import type { Locator, Page } from '@playwright/test';
import { distPages, etalons, pagesFor, requireEtalon } from './legal-ctx.ts';

/**
 * Форма заявки по HTML — те же признаки, что isLeadForm в lint-ads: поле tel или email (type, inputmode) — всегда, и в
 * поиске; иначе (не поиск) — поле ПДн по частям name, aria-label или placeholder
 */
const CONTACT = /<input\b[^>]*(?:type="(?:tel|email)"|inputmode="(?:tel|email)")/i;
/** Части name поля ПДн (как PD_PART lint-ads): user_phone, clientName, contact-email */
const PD_PART = new Set(['name', 'firstname', 'lastname', 'surname', 'fio', 'fullname', 'phone', 'phonenumber', 'tel', 'telephone', 'mobile', 'contact', 'contacts', 'email', 'mail', 'inn']); // prettier-ignore
const pdName = (n: string) =>
  n
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .some((x) => PD_PART.has(x.replace(/\d+$/, '')));
const PD_SAID = /(?:aria-label|placeholder)="[^"]*(?:имя|телефон|почт|e-?mail|контакт|инн|номер для связи|как к вам обращаться)/iu;
function hasLeadForm(html: string, { templates = false } = {}) {
  const live = templates ? html : html.replace(/<template\b[\s\S]*?<\/template>/g, '');
  return [...live.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].some(([, attrs, body = '']) => {
    if (CONTACT.test(body)) return true;
    if (/role="search"/.test(attrs ?? '') || /<input\b[^>]*type="search"/i.test(body)) return false;
    const inputs = [...body.matchAll(/<input\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((x) => !/type="(?:hidden|checkbox|radio|submit|button)"/i.test(x));
    return inputs.some((x) => pdName(/name="([^"]*)"/.exec(x)?.[1] ?? '') || PD_SAID.test(x));
  });
}
/** Эталоны форм (convert, 80 §80.4): страницы-формы T27; прочие страницы с формой — до 4 */
const FORM_KEYS = ['T27:kontakty', 'T27:zapis-na-prosmotr', 'T27:partneram'];
const inline = pagesFor((h) => hasLeadForm(h), etalons(FORM_KEYS), 4);
/** Тестовые ПДн — их не должно быть в URL после отправки */
const PII = ['9000000000', 'test@example.ru', 'Тест', encodeURIComponent('Тест')];
/**
 * Диалог #lead: первая страница с кнопкой формы и её шаблоном tpl-lead-{form} (convert) с формой заявки — с согласиями
 * или без: диалог, потерявший consent_pd, проверка и должна поймать (ревью r1·10.11). Без шаблона — заглушка D125
 */
const dialogs = new Map<string, string>();
for (const p of distPages())
  for (const m of p.html.matchAll(/<button\b[^>]*commandfor="lead"[^>]*command="show-modal"[^>]*value="([a-z]+)"/g)) {
    const id = m[1]!;
    const tpl = new RegExp(`<template id="tpl-lead-${id}"[\\s\\S]*?</template>`).exec(p.html)?.[0] ?? '';
    if (!dialogs.has(id) && hasLeadForm(tpl, { templates: true })) dialogs.set(id, p.path);
  }
/** Поля, по которым форма — заявка: телефон и почта (type, inputmode) и имя ПДн */
const PD_FIELDS =
  'input[type="tel" i], input[type="email" i], input[inputmode="tel"], input[inputmode="email"], input[name="phone"], input[name="name"], input[name="email"]';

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

/**
 * Проверка формы: согласия, обязательность, stub без сети, payload согласий, URL без ПДн. withAd — отметить и рекламное
 * согласие (у subscribe и waitlist оно обязательно — всегда true)
 */
async function checkForm(page: Page, form: Locator, at: string, withAd: boolean) {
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
  const adRequired = id === 'subscribe' || id === 'waitlist';
  if (adRequired) await expect(ad, `${at}: ${id}: consent_ad обязателен`).toHaveAttribute('required', '');
  else expect(await ad.getAttribute('required'), `${at}: ${id}: consent_ad необязателен`).toBeNull();
  const adOn = withAd || adRequired;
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
  // без согласия ПДн заявка не уходит: «ничего не случилось» проверяем дольше паузы stub (400 мс, D86 п. 4)
  expect(await pd.evaluate((el) => (el as HTMLInputElement).validity.valueMissing), `${at}: consent_pd — valueMissing`).toBe(true);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as unknown as { __stub: unknown[] }).__stub.length), `${at}: без consent_pd заявка ушла`).toBe(
    0,
  );
  // с согласием ПДн (и рекламы — во втором проходе) — успех без сети
  await pd.check({ force: true });
  if (adOn) await ad.check({ force: true });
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
  expect.soft(c.ad, `${at}: consent.ad`).toBe(adOn);
  expect.soft(String(c.pdDoc ?? ''), `${at}: pdDoc = <html data-pd-ver> «${ver.pd}»`).toBe(ver.pd);
  if (adOn) expect.soft(String(c.adDoc ?? ''), `${at}: adDoc = <html data-ad-ver> «${ver.ad}» при ad`).toBe(ver.ad);
  else expect.soft(c.adDoc, `${at}: adDoc без согласия на рекламу (70 §70.10.4)`).toBeUndefined();
  // [forms-no-pii-url]: ПДн в URL — никогда (адрес, query, hash)
  const url = decodeURIComponent(page.url());
  for (const v of PII) expect.soft(url.includes(decodeURIComponent(v)), `${at}: ПДн «${v}» в URL ${url} (70 §70.10.5)`).toBe(false);
  expect
    .soft(String(c.ts ?? ''), `${at}: ts — ISO с +03:00 (70 §70.10.4)`)
    .toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\+03:00$/);
  if (id === 'partner') expect.soft(stub?.payload?.partner?.clientConsent, `${at}: partner.clientConsent`).toBe(true);
}

test.describe('[forms-consent] формы в stub', () => {
  test.beforeEach(({}, info) => test.skip(!['chromium-360', 'chromium-1440'].includes(info.project.name), 'chromium-360 и chromium-1440'));
  test.skip(!inline.length && !dialogs.size, 'в сборке нет форм заявки и эталонов форм (LeadForm convert — заглушка D125)');

  /** Формы заявки страницы — все, включая футер (подписка) и поиск с телефоном: не только первая в main */
  const leadForms = (page: Page) =>
    page
      .locator('form')
      .filter({ has: page.locator('input[type="tel" i], input[type="email" i], input[inputmode="tel"], input[inputmode="email"]') })
      .or(
        page
          .locator('form:not([role="search"])')
          .filter({ has: page.locator('input[name="phone"], input[name="name"], input[name="email"]') }),
      )
      .filter({ visible: true });

  for (const { url, etalon } of inline)
    for (const withAd of [false, true])
      test(`${etalon ? `${etalon.key} ` : ''}формы на странице ${url} · реклама ${withAd ? 'да' : 'нет'}`, async ({ page }) => {
        const why = requireEtalon(etalon, url, hasLeadForm, 'формы заявки');
        test.skip(!!why, why ?? '');
        await page.goto(url, { waitUntil: 'load' });
        const n = await leadForms(page).count();
        expect(n, `${url}: форма заявки`).toBeGreaterThan(0);
        for (let i = 0; i < n; i++) {
          if (i) await page.goto(url, { waitUntil: 'load' }); // после успеха форма в состоянии «спасибо» — заново
          const form = leadForms(page).nth(i);
          await form.scrollIntoViewIfNeeded();
          await checkForm(page, form, `${url} форма ${i + 1}/${n}`, withAd);
        }
      });

  for (const [id, url] of dialogs)
    test(`диалог #lead «${id}» (${url})`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'load' });
      const btn = page.locator(`button[commandfor="lead"][command="show-modal"][value="${id}"]`).first();
      expect(await btn.count(), `${url}: кнопка формы ${id}`).toBe(1);
      await btn.evaluate((b) => (b as HTMLButtonElement).click()); // кнопка может быть в баре или меню — команда та же
      const dlg = page.locator('dialog#lead');
      await expect(dlg, `${url}: диалог #lead открыт`).toBeVisible();
      const form = dlg
        .locator('form')
        .filter({ has: page.locator(PD_FIELDS) })
        .first();
      await expect(form, `${url}: форма заявки в диалоге ${id}`).toBeVisible();
      await checkForm(
        page,
        form,
        `${url} #lead ${id}`,
        id !== 'viewing', // viewing — без рекламы (ad: false, adDoc нет), прочие — с ней
      );
    });
});
