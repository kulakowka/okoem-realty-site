// Фикстура самопроверки [forms-consent] (ревью r3·10.11): форма заявки по контракту convert (consent_pd, consent_ad,
// lead, tel) с тремя утечками ПДн — POST fetch черновика на вводе (до согласия), пиксель своего origin с ?phone= и маяк
// по таймеру (после `lead:stub`). Страница и адреса утечек — page.route на origin сборки: сервер и сборка не меняются,
// ответы 2xx (noConsole фикстур e2e не краснеет).
import type { Page } from '@playwright/test';

export const LEAK_URL = '/__qa/leak-form/';
/** GIF 1×1 */
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');

const HTML = `<!doctype html><html lang="ru" data-pd-ver="2026-10-01" data-ad-ver="2026-10-01"><head><meta charset="utf-8">
<title>Фикстура утечек · qa-gates</title><link rel="icon" href="data:,"></head><body><main>
<form method="post" action="/spasibo/">
  <input type="hidden" name="lead" value="callback">
  <label>Ваш телефон <input type="tel" name="phone" required></label>
  <label><input type="checkbox" name="consent_pd" required> Даю согласие на обработку персональных данных</label>
  <label><input type="checkbox" name="consent_ad"> Даю согласие получать рекламу</label>
  <button type="submit">Отправить</button>
</form></main>
<script>
  const f = document.querySelector('form');
  const phone = f.querySelector('[name=phone]');
  // утечка 1: черновик заявки на вводе — до согласия
  phone.addEventListener('input', () => fetch('/api/lead-draft', { method: 'POST', body: phone.value }));
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const ad = f.querySelector('[name=consent_ad]').checked;
    const ts = new Date(Date.now() + 3 * 3600e3).toISOString().replace('Z', '+03:00');
    const consent = { pd: true, ad, pdDoc: document.documentElement.dataset.pdVer, ...(ad ? { adDoc: document.documentElement.dataset.adVer } : {}), ts };
    document.dispatchEvent(new CustomEvent('lead:stub', { detail: { payload: { consent } } }));
    // утечка 2: пиксель своего origin с query; утечка 3: маяк по таймеру
    new Image().src = '/px.gif?phone=' + encodeURIComponent(phone.value);
    setTimeout(() => navigator.sendBeacon('/beacon', 'x'), 200);
  });
</script></body></html>`;

/** Маршруты фикстуры: страница и адреса утечек отвечают 2xx */
export async function leakRoutes(page: Page): Promise<void> {
  await page.route(`**${LEAK_URL}`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
  await page.route('**/api/lead-draft', (r) => r.fulfill({ status: 204 }));
  await page.route('**/px.gif?**', (r) => r.fulfill({ status: 200, contentType: 'image/gif', body: GIF }));
  await page.route('**/beacon', (r) => r.fulfill({ status: 204 }));
}
