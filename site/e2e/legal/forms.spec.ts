// [forms-consent] в браузере и stub (70 §70.10, D86, D84, D59): каждая форма заявки — признак isLeadForm lint-ads (поле
// ПДн: контакт, name по частям, autocomplete, подпись, «+7 …»; поиск — только без ПДн) — на странице и в диалоге #lead
// (callback, lot, quiz, waitlist, partner, viewing … — по кнопкам [commandfor="lead"][value]). Согласия не отмечены, ПДн
// обязательно, без ПДн форма не уходит; с ПДн — событие `lead:stub`. Сеть слушается с goto до конца теста (ревью
// r3·10.11): ни одного запроса с данными ни до согласия (ввод, отправка без галочки), ни после stub (carriesData: не GET,
// маяк, канал, чужой origin, любой query, ПДн теста в адресе или заголовке; статика сборки — можно); payload.consent: pd,
// pdDoc = <html data-pd-ver>, adDoc = data-ad-ver только при ad (при ad: false adDoc нет), ts — ISO с +03:00; ПДн в URL
// после отправки нет (80 §80.17, 70 §70.10.5). Формы — все на странице, включая футер (подписку), на эталонах convert
// (kontakty, zapis-na-prosmotr, partneram — сданный без формы ✗) и прочих страницах с формой до 4. Самопроверка — фикстура
// с утечками (fetch на вводе до согласия, пиксель ?phone= и маяк после stub): все три ловятся. Статическая часть (две
// галочки, подписи D86, ссылки вне <label>, Политика, демо-строка, method=post) — lint-ads. Проекты chromium-360 и 1440.
import { expect, test } from '../fixtures.ts';
import type { Locator, Page, Request, WebSocket } from '@playwright/test';
import { carriesData, isLeadForm } from '../../scripts/lint-ads.mjs';
import { findAll, inTemplate, parseHtml } from '../../scripts/seo-assert.mjs';
import { distPages, etalons, onlyIn, pagesFor, requireEtalon } from './legal-ctx.ts';
import { LEAK_URL, leakRoutes } from './leak-fixture.ts';

type HNode = { tag: string; attrs: Record<string, string> };
/** <form> разметки по порядку документа: живые (вне <template>) — как document.querySelectorAll('form'), или все */
const formsOf = (html: string, templates = false): HNode[] =>
  findAll(parseHtml(html), (n: HNode) => n.tag === 'form' && (templates || !inTemplate(n)));
/** Форма заявки — тот же предикат isLeadForm, что у lint-ads (ревью r2·10.11: один признак вместо трёх) */
function hasLeadForm(html: string, { templates = false } = {}) {
  return formsOf(html, templates).some(isLeadForm);
}
/** Номера форм заявки среди живых <form> разметки (живой DOM: page.content(), диалог — outerHTML) */
const leadIdx = (html: string) => formsOf(html).flatMap((f, i) => (isLeadForm(f) ? [i] : []));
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
/** Поле контакта формы заявки: телефон или почта (type, inputmode, name) */
const CONTACT =
  'input[type="tel" i], input[type="email" i], input[inputmode="tel"], input[inputmode="email"], input[name="phone"], input[name="email"]';

/** ИНН юрлица (10 цифр) с контрольной цифрой — тестовое значение формы partner */
function innOf(nine: string) {
  const w = [2, 4, 10, 3, 5, 9, 4, 6, 8];
  const sum = [...nine].reduce((acc, d, i) => acc + Number(d) * (w[i] ?? 0), 0);
  return `${nine}${(sum % 11) % 10}`;
}
/** Значения ПДн, которые вводит тест (и ИНН формы partner): их нет ни в адресе, ни в заголовках запросов */
const PII_SENT = ['9000000000', 'test@example.ru', 'Тест', innOf('770000000')];

/** Наблюдатель сети страницы: запросы с данными (carriesData) с goto до stop() — до согласия, после stub и в конце теста */
type Net = { sent: string[]; stop: () => void };
function watchNet(page: Page, origin: string): Net {
  const sent: string[] = [];
  const onRequest = (r: Request) => {
    if (carriesData({ url: r.url(), method: r.method(), type: r.resourceType(), headers: r.headers() }, origin, PII_SENT))
      sent.push(`${r.method()} ${r.resourceType()} ${r.url()}`);
  };
  const onSocket = (ws: WebSocket) => sent.push(`websocket ${ws.url()}`);
  page.on('request', onRequest);
  page.on('websocket', onSocket);
  return {
    sent,
    stop: () => {
      page.off('request', onRequest);
      page.off('websocket', onSocket);
    },
  };
}
/** Сверка сети на шаге: запросов с данными нет (D84, 152-ФЗ: до согласия — тем более) */
type NetCheck = (stage: string, sent: string[]) => void;
const noData: NetCheck = (stage, sent) => expect(sent, `${stage} — запросы с данными (D84, 70 §70.10.1)`).toEqual([]);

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
 * Проверка формы: согласия, обязательность, сеть без данных до согласия и после stub, payload согласий, URL без ПДн.
 * withAd — отметить и рекламное согласие (у subscribe и waitlist оно обязательно — всегда true); net — наблюдатель с
 * goto, check — сверка его списка на шаге (самопроверка фикстуры копит, а не падает)
 */
async function checkForm(page: Page, form: Locator, at: string, withAd: boolean, net: Net, check: NetCheck = noData) {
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
  expect(await form.locator(CONTACT).count(), `${at}: поле телефона или почты`).toBeGreaterThan(0);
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
  // до согласия (ввод и отправка без галочки) данные не уходят никуда (152-ФЗ, ревью r3·10.11)
  check(`${at}: до согласия`, [...net.sent]);
  // с согласием ПДн (и рекламы — во втором проходе) — успех без сети
  await pd.check({ force: true });
  if (adOn) await ad.check({ force: true });
  if (id === 'partner') await form.locator('input[name="clientConsent"]').check({ force: true });
  // D84: заявка никуда не уходит — сеть слушается с goto (наблюдатель теста); статика той же сборки после «спасибо»
  // (шрифт, картинка) — не передача (ревью r2·10.11); отложенная отправка (маяк по таймеру) — ловится и в конце теста
  await submit.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __stub: unknown[] }).__stub.length), { timeout: 5000 }).toBe(1);
  await page.waitForTimeout(450);
  check(`${at}: stub`, [...net.sent]);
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
  test.beforeEach(({}, info) => onlyIn(info, 'chromium-360', 'chromium-1440'));
  test.skip(!inline.length && !dialogs.size, 'в сборке нет форм заявки и эталонов форм (LeadForm convert — заглушка D125)');

  /**
   * Видимые формы заявки страницы — все, включая футер (подписку) и поиск с ПДн: isLeadForm по живому DOM после загрузки
   * (номер среди document.querySelectorAll('form'))
   */
  const leadForms = async (page: Page): Promise<Locator[]> => {
    const all = page.locator('form');
    const out: Locator[] = [];
    for (const i of leadIdx(await page.content())) if (await all.nth(i).isVisible()) out.push(all.nth(i));
    return out;
  };

  /** Наблюдатель с goto до конца теста: в конце — пауза отложенной отправки и та же сверка (ревью r3·10.11) */
  let net: Net | null = null;
  test.beforeEach(({ page, baseURL }) => {
    net = watchNet(page, new URL(baseURL ?? 'https://localhost').origin);
  });
  test.afterEach(async ({ page }, info) => {
    if (!net) return;
    if (info.status === 'passed') {
      await page.waitForTimeout(500);
      noData('до конца теста', [...net.sent]);
    }
    net.stop();
    net = null;
  });

  for (const { url, etalon } of inline)
    for (const withAd of [false, true])
      test(`${etalon ? `${etalon.key} ` : ''}формы на странице ${url} · реклама ${withAd ? 'да' : 'нет'}`, async ({ page }) => {
        const why = requireEtalon(etalon, url, hasLeadForm, 'формы заявки');
        test.skip(!!why, why ?? '');
        await page.goto(url, { waitUntil: 'load' });
        const n = (await leadForms(page)).length;
        expect(n, `${url}: форма заявки`).toBeGreaterThan(0);
        for (let i = 0; i < n; i++) {
          if (i) await page.goto(url, { waitUntil: 'load' }); // после успеха форма в состоянии «спасибо» — заново
          const form = (await leadForms(page))[i];
          expect(form, `${url}: форма ${i + 1}/${n} после перезагрузки`).toBeDefined();
          await form!.scrollIntoViewIfNeeded();
          await checkForm(page, form!, `${url} форма ${i + 1}/${n}`, withAd, net!);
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
      // форма заявки диалога — тот же isLeadForm по его разметке после клонирования шаблона
      await expect(dlg.locator('form').first(), `${url}: форма в диалоге ${id}`).toBeAttached();
      const [first] = leadIdx(await dlg.evaluate((el) => el.outerHTML));
      expect(first, `${url}: форма заявки в диалоге ${id}`).toBeDefined();
      const form = dlg.locator('form').nth(first ?? 0);
      await expect(form, `${url}: форма заявки в диалоге ${id}`).toBeVisible();
      await checkForm(
        page,
        form,
        `${url} #lead ${id}`,
        id !== 'viewing', // viewing — без рекламы (ad: false, adDoc нет), прочие — с ней
        net!,
      );
    });
});

// самопроверка спека (ревью r3·10.11): фикстура с тремя утечками — fetch POST на вводе до согласия, пиксель
// /px.gif?phone=… своего origin после stub и маяк по таймеру; каждая видна на своём шаге. От сборки не зависит
test('[forms-consent] самопроверка: утечки фикстуры до согласия и после stub ловятся', async ({ page, baseURL }, info) => {
  onlyIn(info, 'chromium-1440');
  await leakRoutes(page);
  const net = watchNet(page, new URL(baseURL ?? 'https://localhost').origin);
  await page.goto(LEAK_URL, { waitUntil: 'load' });
  const stages: Record<string, string[]> = {};
  await checkForm(page, page.locator('form').first(), 'фикстура', false, net, (stage, sent) => (stages[stage] = sent));
  net.stop();
  expect(stages['фикстура: до согласия'], 'до согласия: черновик заявки fetch POST').toEqual([
    expect.stringMatching(/^POST fetch https?:\/\/[^/]+\/api\/lead-draft$/),
  ]);
  expect((stages['фикстура: stub'] ?? []).slice(1), 'после stub: пиксель своего origin с query и маяк').toEqual([
    expect.stringMatching(/^GET image https?:\/\/[^/]+\/px\.gif\?phone=/),
    expect.stringMatching(/^POST ping https?:\/\/[^/]+\/beacon$/),
  ]);
});
