// qa/csp-noise.mjs (фикстура noConsole e2e, ревью r1 mobile P2-11): шум WebKit Playwright у <select> отсеян, нарушения
// сайта — нет. Предикат — на значениях; init-скрипт — в настоящих WebKit и Chrome на странице с CSP `style-src 'self'`.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { cspInitScript, uaSelectNoise } from './csp-noise.mjs';

const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright') as typeof import('playwright');

describe('uaSelectNoise', () => {
  const v = { webkit: true, directive: 'style-src-attr', tag: 'select', hasStyle: false };
  it('WebKit, style-src-attr, <select> без style — шум', () => expect(uaSelectNoise(v)).toBe(true));
  it('не WebKit, другая директива, свой style, другой тег — нарушение', () => {
    expect(uaSelectNoise({ ...v, webkit: false })).toBe(false);
    expect(uaSelectNoise({ ...v, directive: 'style-src-elem' })).toBe(false);
    expect(uaSelectNoise({ ...v, hasStyle: true })).toBe(false);
    expect(uaSelectNoise({ ...v, tag: 'div' })).toBe(false);
  });
});

/** Ошибки консоли страницы с CSP после init-скрипта noConsole */
async function errorsOn(engine: 'chromium' | 'webkit', body: string) {
  const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const out: string[] = [];
    page.on('console', (m) => m.type() === 'error' && m.text().startsWith('[csp]') && out.push(m.text().trim()));
    await page.addInitScript({ content: cspInitScript(engine === 'webkit') });
    await page.route('https://csp.test/', (r) =>
      r.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><meta charset="utf-8"><meta http-equiv="content-security-policy" content="style-src 'self'">${body}`,
      }),
    );
    await page.goto('https://csp.test/');
    await page.waitForTimeout(300);
    return out;
  } finally {
    await browser.close();
  }
}

describe('cspInitScript в браузере', () => {
  for (const engine of ['webkit', 'chromium'] as const) {
    it(`${engine}: голый <select> — тихо; style="…" на <select> и <div> — [csp] style-src-attr`, async () => {
      expect(await errorsOn(engine, '<select><option>a</option></select>')).toEqual([]);
      const bad = await errorsOn(engine, '<select style="color:red"><option>a</option></select><div style="color:red">x</div>');
      // WebKit шлёт по <select style> два события (сайта и UA) — оба уходят в noConsole: важно, что нарушение не потеряно
      expect([...new Set(bad)]).toEqual(['[csp] style-src-attr inline select', '[csp] style-src-attr inline div']);
    }, 60_000);
  }
});
