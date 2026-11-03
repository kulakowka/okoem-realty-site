// Hero-видео V1 (SPEC §6.1, D39, 40 §40.9): только T01 ≥ 64em, только по клику ▶; до клика, < 64em и при `reduce` —
// 0 запросов `/video/`; кнопка 44 × 44 с `aria-pressed`, ⏸ останавливает (2.2.2); файлы отдаются Range → 206.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './fixtures.ts';
import { DIST, need, needAttached, only, visit } from './helpers.ts';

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
  await needAttached(page, 'hero-video', 'нет hero-video — V1 нет в манифесте или T01 не сдан');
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

for (const [name, setup] of [
  ['< 64em', 'narrow'],
  ['prefers-reduced-motion: reduce', 'reduce'],
] as const)
  test(`${name}: ни кнопки, ни запросов /video/`, async ({ page }, info) => {
    only(info, setup === 'narrow' ? 'chromium-412' : 'chromium-1440');
    if (setup === 'reduce') await page.emulateMedia({ reducedMotion: 'reduce' });
    const reqs = videoReqs(page);
    await visit(page, 'T01');
    await needAttached(page, 'hero-video', 'нет hero-video — V1 нет или T01 не сдан');
    await page.waitForTimeout(2_500);
    await expect(page.locator('hero-video button')).toBeHidden();
    expect(reqs).toEqual([]);
  });

test('файлы /video/*.mp4 — Range → 206', async ({ request }, info) => {
  only(info, 'chromium-1440');
  let files: string[] = [];
  try {
    files = readdirSync(join(DIST, 'video')).filter((f) => f.endsWith('.mp4'));
  } catch {
    /* каталога нет */
  }
  test.skip(!files.length, `в ${DIST}/video нет mp4 — V1 не сдан (media)`);
  for (const f of files) {
    const r = await request.get(`/video/${f}`, { headers: { Range: 'bytes=0-1023' } });
    expect(r.status(), f).toBe(206);
    expect(r.headers()['content-range'], f).toMatch(/^bytes 0-1023\/\d+$/);
  }
});
