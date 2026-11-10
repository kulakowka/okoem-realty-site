// Лот T08 (SPEC §6.7, 20 §20.10, 30 §30.16): печать (каркас скрыт, H1, цена, план с высотой > 0, Dz — на листе), вьюер
// плана — зум кнопкой и pinch двумя пальцами через CDP (Chromium touch), Esc закрывает; подписи инлайн-плана — каждая
// внутри своего помещения в WebKit 1440 и 768 (ревью plans r1 design: при --plan-k < 1 подписи съезжали в чужие комнаты);
// генпланы T10 всех ЖК: фигура ссылки дома не закрыта чужой ссылкой (плашкой) на 600 / 704 / 800 (ревью plans r2 design).
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { DIST, eachTemplate, isOpen, isPending, need, only, requirePage, run, urlOf, visit } from './helpers.ts';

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
      // инлайн-план на листе: высота svg.plan > 0 (ревью plans r1: в печати схлопывался в 0)
      planH: Math.max(0, ...[...document.querySelectorAll('main svg.plan')].map((s) => s.getBoundingClientRect().height)),
      dz: vis('main [data-disclaimer]'),
      header: vis('body > header, header.hdr'),
      demo: vis('.demo-bar'),
    };
  });
  expect(r).toMatchObject({ h1: true, price: true, plan: true, dz: true });
  expect(r.planH, 'svg.plan в печати — высота > 0').toBeGreaterThan(0);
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

/** Подписи помещений вне своих комнат: центр экранного bbox `.plan-label--{k}` → координаты SVG → `path.plan-r--{k}` */
const strayLabels = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    for (const svg of document.querySelectorAll<SVGSVGElement>('main svg.plan')) {
      if (!svg.checkVisibility()) continue;
      const inv = svg.getScreenCTM()?.inverse();
      if (!inv) continue;
      for (const t of svg.querySelectorAll<SVGTextElement>('.plan-label')) {
        if (!t.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const kind = [...t.classList].find((c) => c.startsWith('plan-label--'))?.slice('plan-label--'.length);
        const r = t.getBoundingClientRect();
        if (!kind || !r.width) continue;
        const p = new DOMPoint(r.left + r.width / 2, r.top + r.height / 2).matrixTransform(inv);
        const rooms = [...svg.querySelectorAll<SVGPathElement>(`path.plan-r--${kind}`)];
        if (!rooms.some((room) => room.isPointInFill(p)))
          out.push(`«${t.textContent}» (${kind}) вне своих помещений: ${Math.round(p.x)},${Math.round(p.y)}`);
      }
    }
    return out;
  });

for (const w of [1440, 768])
  eachTemplate(
    `инлайн-план: подписи внутри своих помещений — ${w} (WebKit, Chromium)`,
    async ({ page, e, bad, info }) => {
      only(info, 'webkit-1440', 'chromium-1440');
      await page.setViewportSize({ width: w, height: w === 768 ? 1024 : 900 });
      await page.goto(e.url);
      bad.push(...(await strayLabels(page)));
    },
    { filter: (x) => ['T07', 'T08', 'T08t'].includes(x.t) },
  );

/** Генпланы сборки (T10 всех ЖК): у эталона один ЖК, а перекрытие было на «Сосновой гряде» (ревью plans r2 design) */
const GENPLANS = (() => {
  try {
    return readdirSync(join(DIST, 'zhk'))
      .filter((z) => existsSync(join(DIST, 'zhk', z, 'genplan', 'index.html')))
      .map((z) => `/zhk/${z}/genplan/`);
  } catch {
    return [urlOf('T10')];
  }
})();

/** Доля точек фигуры каждой ссылки генплана, где сверху чужая ссылка (сетка 6 px внутри заливки дома или участка) */
const coveredLinks = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const links = [...document.querySelectorAll<SVGAElement>('a.plan-gp-a')];
    for (const a of links) {
      const shapes = [...a.querySelectorAll<SVGGeometryElement>('.plan-gp-b, .plan-gp-u')];
      let inside = 0;
      let foreign = 0;
      for (const sh of shapes) {
        const box = sh.getBoundingClientRect();
        const ctm = sh.getScreenCTM();
        const svg = sh.ownerSVGElement;
        if (!ctm || !svg || !box.width || !box.height) continue;
        const inv = ctm.inverse();
        for (let x = box.left + 3; x < box.right; x += 6)
          for (let y = box.top + 3; y < box.bottom; y += 6) {
            if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
            const p = new DOMPoint(x, y).matrixTransform(inv);
            if (!sh.isPointInFill(p)) continue;
            inside++;
            const hit = document.elementFromPoint(x, y)?.closest<Element>('a');
            if (hit && hit !== a) foreign++;
          }
      }
      if (inside && foreign / inside > 0.02)
        out.push(
          `${a.getAttribute('aria-label') ?? a.getAttribute('href')}: закрыта чужой ссылкой на ${Math.round((foreign / inside) * 100)} %`,
        );
    }
    return out;
  });

for (const url of GENPLANS)
  test(`генплан ${url}: фигура каждой ссылки не закрыта чужой ссылкой — 600, 704, 800`, async ({ page }, info) => {
    only(info, 'chromium-1440');
    await requirePage(page, url);
    const bad: string[] = [];
    for (const w of [600, 704, 800]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(url);
      await page
        .locator('a.plan-gp-a')
        .first()
        .scrollIntoViewIfNeeded()
        .catch(() => {});
      for (const m of await coveredLinks(page)) bad.push(`${w}: ${m}`);
    }
    if (isPending(url)) {
      for (const b of bad) info.annotations.push({ type: 'warning', description: `${url} pending: ${b}` });
      return;
    }
    expect(bad, bad[0] ?? '').toEqual([]);
  });
