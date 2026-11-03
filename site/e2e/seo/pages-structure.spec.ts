// Структура эталонов в браузере (50 §50.14): один видимый H1 ненулевого размера, весь текст H1 видим (.rest не спрятан)
// и равен meta().h1 (полный: main + rest). Эталон pending (D112) — диагностика: аннотация вместо провала.
import { expect, test } from '@playwright/test';
import { match } from '../../src/lib/routes.ts';
import { expectedH1, referencePages } from './meta-ctx.ts';

const PROJECTS = new Set(['chromium-360', 'chromium-1440']); // H1 по строкам на узком и широком; WebKit — e2e qa
const norm = (s: string) =>
  s
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/[\u00ad\u200b\u2060]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

for (const e of referencePages()) {
  test(`${e.key} ${e.url}: видимый H1 = meta().h1`, async ({ page }, info) => {
    test.skip(!PROJECTS.has(info.project.name), 'только chromium-360 и chromium-1440');
    const path = e.url.split('?')[0];
    const t = path === '/404.html' ? 'T29e' : (match(path)?.route.t ?? e.t);
    const want = expectedH1(path, t);
    const res = await page.goto(e.url);
    expect(res?.status(), 'статус').toBe(200);
    const h1 = page.locator('h1');
    await expect(h1, 'ровно один H1').toHaveCount(1);
    await expect(h1).toBeVisible();
    const box = await h1.boundingBox();
    expect(box && box.width * box.height, 'H1 не нулевой').toBeGreaterThan(0);
    const visible = norm(await h1.innerText());
    const dom = norm((await h1.textContent()) ?? '');
    if (e.pending) {
      info.annotations.push({ type: 'pending', description: `шаблон не сдан: H1 «${visible}», meta() «${want}»` });
      return;
    }
    expect(visible, 'весь H1 видим (.rest не спрятан)').toBe(dom);
    if (want !== null) expect(visible, 'H1 = meta().h1').toBe(norm(want));
  });
}
