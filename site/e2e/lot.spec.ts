// Лот T08 (SPEC §6.7, 20 §20.10, 30 §30.16): печать (каркас скрыт, H1, цена, план, Dz — на листе), вьюер плана —
// зум кнопкой и pinch двумя пальцами через CDP (Chromium touch), Esc закрывает.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { isOpen, need, only, run, visit } from './helpers.ts';

/** План во вьюере — инлайн `svg.plan` (D77) или файл `/plans/` (иконки диалога — не план) */
const PLAN = '#plan-viewer :is(svg.plan, img[src*="/plans/"])';
/** Кнопка «+» вьюера (подпись — «Увеличить»; `value="in"` — команда зума) */
const ZOOM_IN = '#plan-viewer button:is([value="in"], [aria-label^="Увеличить"])';
/** Ширина плана во вьюере (масштаб меняет его box) */
const planWidth = (page: Page) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect().width : 0;
  }, PLAN);

test('печать лота: каркас скрыт, H1, цена, план и Dz на листе', async ({ page }, info) => {
  only(info, 'chromium-1440');
  await visit(page, 'T08:free');
  await page.emulateMedia({ media: 'print' });
  const r = await page.evaluate(() => {
    const vis = (s: string) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
    };
    return {
      h1: vis('main h1'),
      price: vis('main [data-price]'),
      plan: vis('main svg[role="img"], main img[src*="/plans/"]'),
      dz: vis('main [data-disclaimer]'),
      header: vis('body > header, header.hdr'),
      demo: vis('.demo-bar'),
    };
  });
  expect(r).toMatchObject({ h1: true, price: true, plan: true, dz: true });
  expect(r.header, 'шапка не печатается').not.toBe(true);
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.byteLength).toBeGreaterThan(10_000);
});

test('вьюер плана: «Увеличить» увеличивает план, Esc закрывает', async ({ page }, info) => {
  only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone');
  await visit(page, 'T08:free');
  await run(page, 'plan-open');
  await expect.poll(() => isOpen(page, 'plan-viewer')).toBe(true);
  const w0 = await planWidth(page);
  await (await need(page, ZOOM_IN)).click();
  await expect.poll(() => planWidth(page)).toBeGreaterThan(w0 * 1.1);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page, 'plan-viewer')).toBe(false);
});

test('вьюер плана: pinch двумя пальцами (CDP)', async ({ page }, info) => {
  only(info, 'chromium-412');
  await visit(page, 'T08:free');
  await run(page, 'plan-open');
  const box = (await (await need(page, PLAN)).boundingBox())!;
  const w0 = await planWidth(page);
  const cdp = await page.context().newCDPSession(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd'
          ? []
          : [
              { x: cx - d, y: cy, id: 1 },
              { x: cx + d, y: cy, id: 2 },
            ],
    });
  await touch('touchStart', 20);
  for (let d = 30; d <= 120; d += 15) await touch('touchMove', d);
  await touch('touchEnd', 0);
  await expect.poll(() => planWidth(page)).toBeGreaterThan(w0 * 1.2);
});
