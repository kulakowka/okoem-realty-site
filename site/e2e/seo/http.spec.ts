// HTTP под h2.mjs (заголовки прода из hosting.config.mjs): настоящий 404, слэш одним 301, регистр — 404, 301 из
// lifecycle.json одним шагом на 200 ([redirect-chain]), X-Robots-Tag по FILES и режиму ([asset-noindex]), типы файлов.
// Один проект (chromium-1440): ответы сервера от браузера не зависят.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import picomatch from 'picomatch';
import { FILES } from '../../src/lib/routes.ts';
import { DIST, SITE_DIR, distFiles } from './meta-ctx.ts';

const MODE = process.env.INDEXING_MODE ?? 'open';
const files = distFiles();
const pages = files.filter((f) => f.endsWith('/index.html') && f !== 'index.html').map((f) => `/${f.slice(0, -'index.html'.length)}`);
const lifecycle = JSON.parse(readFileSync(join(SITE_DIR, 'seo/lifecycle.json'), 'utf8')) as { redirects: { from: string; to: string }[] };
/** По файлу на правило FILES: первый файл сборки, для которого это правило — первое совпавшее */
const firstRule = (f: string) => FILES.find((r) => picomatch(r.p, { dot: true })(`/${f}`));
const samples = FILES.map((r) => ({ r, file: files.find((f) => !f.endsWith('.html') && firstRule(f) === r) })).filter(
  (x): x is { r: (typeof FILES)[number]; file: string } => !!x.file,
);

test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'HTTP — один проект'));

test('[404] неизвестный путь — статус 404 со страницей 404.html', async ({ request }) => {
  const res = await request.get('/net-takoy-stranicy/', { maxRedirects: 0 });
  expect(res.status()).toBe(404);
  expect(await res.text()).toMatch(/<h1>Страница не(?:\s|&nbsp;|\u00a0)найдена<\/h1>/);
  expect(res.headers()['x-robots-tag']).toBeUndefined();
});

test('[redirect-chain] каталог без слэша — один 301 на слэш, потом 200; регистр — 404', async ({ request }) => {
  test.skip(!pages.length, `в ${DIST} нет страниц кроме главной`);
  const path = pages[0];
  const res = await request.get(path.slice(0, -1), { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(new URL(res.headers().location ?? '', 'https://x').pathname).toBe(path);
  expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(200);
  // ФС без учёта регистра (APFS по умолчанию): h2.mjs найдёт /KARTA-SAYTA/index.html — Firebase так не делает.
  // Тогда регистр сервером не проверить: пометка в отчёте и просьба qa (h2.mjs — сверка регистра пути)
  const caseless = existsSync(join(DIST, `${path.toUpperCase().slice(1)}index.html`));
  if (caseless)
    test
      .info()
      .annotations.push({ type: 'skip-case', description: `ФС без учёта регистра: ${path.toUpperCase()} не проверен (h2.mjs, qa)` });
  else expect((await request.get(path.toUpperCase(), { maxRedirects: 0 })).status()).toBe(404);
});

test('[redirect-chain] 301 из lifecycle.json — одним шагом на 200', async ({ request }) => {
  const list = lifecycle.redirects.filter((r) => !/[*@(]/.test(r.from));
  test.skip(!list.length, 'lifecycle.json: редиректов нет (MVP)');
  for (const r of list) {
    const res = await request.get(r.from, { maxRedirects: 0 });
    expect(res.status(), r.from).toBe(301);
    expect(new URL(res.headers().location ?? '', 'https://x').pathname, r.from).toBe(r.to);
    expect((await request.get(r.to, { maxRedirects: 0 })).status(), r.to).toBe(200);
  }
});

test('[asset-noindex] HTML без X-Robots-Tag; файлы — по FILES и режиму', async ({ request }) => {
  const html = await request.get('/');
  expect(html.headers()['x-robots-tag']).toBeUndefined();
  for (const { r, file } of samples) {
    const res = await request.get(`/${file}`, { maxRedirects: 0 });
    expect(res.status(), file).toBe(200);
    const noindex = r.ix === 'a' || (r.ix === 'o' && MODE === 'closed');
    expect(res.headers()['x-robots-tag'], `${file} (${r.p}, ${r.ix})`).toBe(noindex ? 'noindex' : undefined);
    if (r.type) expect(res.headers()['content-type'], file).toBe(r.type);
  }
});
