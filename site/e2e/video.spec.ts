// Hero-видео V1 (SPEC §6.1, D39, 40 §40.9): только T01 ≥ 64em, только по клику ▶; до клика, < 64em, при `reduce`,
// `saveData` и 2g/3g — ни кнопки, ни запросов `/video/`; кнопка 44 × 44 с `aria-pressed`, ⏸ останавливает (2.2.2);
// 3 цикла → кроссфейд в `<picture>` и пауза; файлы отдаются Range → 206.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './fixtures.ts';
import { awaitMedia, DIST, inMediaManifest, need, needAttached, only, visit } from './helpers.ts';

/**
 * hero-video на T01: есть только при V1 в media-manifest. V1 отклонён media (главная — фолбэк без видео, 40 §40.9.6):
 * тесты воспроизведения — skip `media:V1` (отчёт сверяет с манифестом), после выпуска V1 — провал без острова
 */
async function heroVideo(page: import('@playwright/test').Page, why: string) {
  if (!inMediaManifest('V1') && !(await page.locator('hero-video').count())) awaitMedia('V1', `нет hero-video на T01 (${why})`);
  return needAttached(page, 'hero-video', `нет hero-video, хотя V1 в media-manifest (${why})`);
}

const videoReqs = (page: import('@playwright/test').Page) => {
  const out: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/video/')) out.push(r.url());
  });
  return out;
};

test('≥ 64em: до клика 0 запросов; ▶ — играет, ⏸ — пауза (2.2.2)', async ({ page }, info) => {
  only(info, 'chromium-1440');
  const reqs = videoReqs(page);
  await visit(page, 'T01');
  await heroVideo(page, '▶ / ⏸');
  await page.waitForTimeout(2_500); // idle-загрузка острова
  expect(reqs, 'источники в <template> до клика инертны').toEqual([]);
  const btn = await need(page, 'hero-video button[aria-pressed]');
  const box = (await btn.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('hero-video')).toHaveClass(/\bis-on\b/, { timeout: 10_000 });
  expect(reqs.length).toBeGreaterThan(0);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => page.locator('hero-video video').evaluate((v: HTMLVideoElement) => v.paused), { timeout: 3_000 }).toBe(true);
});

/** navigator.connection до скриптов страницы (Network Information API: Chrome) */
const connection = (page: import('@playwright/test').Page, c: { saveData: boolean; effectiveType: string }) =>
  page.addInitScript((v) => {
    Object.defineProperty(Navigator.prototype, 'connection', {
      configurable: true,
      get: () => ({ ...v, addEventListener() {}, removeEventListener() {} }),
    });
  }, c);

for (const [name, setup] of [
  ['< 64em', 'narrow'],
  ['prefers-reduced-motion: reduce', 'reduce'],
  ['saveData', 'save'],
  ['effectiveType 3g', '3g'],
  ['effectiveType 2g', '2g'],
] as const)
  test(`${name}: ни кнопки, ни запросов /video/`, async ({ page }, info) => {
    only(info, setup === 'narrow' ? 'chromium-412' : 'chromium-1440');
    if (setup === 'reduce') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (setup === 'save') await connection(page, { saveData: true, effectiveType: '4g' });
    if (setup === '3g' || setup === '2g') await connection(page, { saveData: false, effectiveType: setup });
    const reqs = videoReqs(page);
    await visit(page, 'T01');
    // без V1 (фолбэк без видео) инвариант «ни кнопки, ни запросов» проверяем так же — острова нет вовсе
    if (inMediaManifest('V1')) await needAttached(page, 'hero-video', 'нет hero-video, хотя V1 в media-manifest');
    await page.waitForTimeout(2_500);
    await expect(page.locator('hero-video button')).toBeHidden();
    expect(reqs).toEqual([]);
  });

test('3 цикла → кроссфейд в <picture> и пауза (40 §40.9.3)', async ({ page }, info) => {
  only(info, 'chromium-1440');
  test.setTimeout(90_000);
  await visit(page, 'T01');
  await heroVideo(page, '3 цикла');
  const btn = await need(page, 'hero-video button[aria-pressed]');
  await btn.click();
  await expect(page.locator('hero-video')).toHaveClass(/\bis-on\b/, { timeout: 10_000 });
  // ускорение ×16: три цикла петли за секунды; остров считает циклы по скачку currentTime назад
  await page.locator('hero-video video').evaluate((v: HTMLVideoElement) => (v.playbackRate = 16));
  await expect(page.locator('hero-video'), 'после 3 циклов — кроссфейд в постер').not.toHaveClass(/\bis-on\b/, { timeout: 60_000 });
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => page.locator('hero-video video').evaluate((v: HTMLVideoElement) => v.paused), { timeout: 5_000 }).toBe(true);
  await expect(page.locator('hero-video picture img').first()).toBeVisible();
});

test('файлы /video/*.mp4 — Range → 206', async ({ request }, info) => {
  only(info, 'chromium-1440');
  let files: string[] = [];
  try {
    files = readdirSync(join(DIST, 'video')).filter((f) => f.endsWith('.mp4'));
  } catch {
    /* каталога нет */
  }
  // страница ссылается на /video/, а файлов нет — провал; ссылок нет — V1 ещё не в сборке (media)
  if (!files.length && /\/video\/v1\./.test(readFileSync(join(DIST, 'index.html'), 'utf8')))
    throw new Error(`главная ссылается на /video/v1.*, а в ${DIST}/video нет mp4`);
  if (!files.length) awaitMedia('V1', `нет V1 в сборке (${DIST}/video без mp4)`);
  for (const f of files) {
    const r = await request.get(`/video/${f}`, { headers: { Range: 'bytes=0-1023' } });
    expect(r.status(), f).toBe(206);
    expect(r.headers()['content-range'], f).toMatch(/^bytes 0-1023\/\d+$/);
  }
});
