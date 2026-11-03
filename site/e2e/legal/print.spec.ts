// Печать (70 §70.15.5, D85 п. 7): лот, планировка, избранное — видны Dz, цена и price-оговорка, «Демо-проект: компания
// и цены вымышлены»; скрыты cookie, шторки, бар, плашка и весь [data-ad] — вместо него «Расчёт ипотеки — на странице
// {url}#raschet». Эталоны T07, T08, T08t, T29 izbrannoe — все, без лимита (сданный без страницы — ✗, pending — skip);
// прочие лоты с расчётом — до 3. Один проект — chromium-1440, emulateMedia print.
import { expect, test } from '@playwright/test';
import { etalons, pagesFor, requireEtalon } from './legal-ctx.ts';

const LOT = (h: string) => /data-lot=|data-price/.test(h);
const LOT_PATH = /^\/zhk\/[^/]+\/(?:planirovki|kvartira|taunhaus)\/[^/]+\/$/; // прочие — только T07, T08, T08t
const pages = pagesFor(
  (h, path) => LOT_PATH.test(path) && /data-ad="mortgage"/.test(h),
  etalons(['T07', 'T08', 'T08t', 'T29:izbrannoe']),
  3,
);

test.describe('[print] печать лота, планировки, избранного', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'один проект'));

  for (const { url, etalon } of pages)
    test(`${etalon ? `${etalon.key} ` : ''}${url}`, async ({ page }) => {
      const why = requireEtalon(etalon, url, etalon?.key === 'T29:izbrannoe' ? () => true : LOT, 'цены');
      test.skip(!!why, why ?? '');
      await page.goto(url, { waitUntil: 'load' });
      const hadAd = (await page.locator('[data-ad="mortgage"]').count()) > 0;
      await page.emulateMedia({ media: 'print' });
      const hidden = await page.evaluate(() => {
        const vis = (el: Element) => {
          const r = (el as HTMLElement).getBoundingClientRect();
          return getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && r.width * r.height > 0;
        };
        const sel = ['[data-ad]', '.demo-bar', 'cookie-banner', '.mobile-bar', 'dialog'];
        return sel.flatMap((s) => [...document.querySelectorAll(s)].filter((el) => !el.closest('template') && vis(el)).map(() => s));
      });
      expect.soft(hidden, `${url}: в печати видно то, что прячем`).toEqual([]);
      if (etalon?.key !== 'T29:izbrannoe')
        await expect.soft(page.locator('main [data-disclaimer="zhk"]').first(), `${url}: Dz в печати`).toBeVisible();
      const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      expect.soft(text, `${url}: демо-строка печати`).toMatch(/Демо-проект: компания и цены вымышлены/u);
      if (hadAd) expect.soft(text, `${url}: вместо расчёта — ссылка`).toMatch(/Расчёт ипотеки — на странице \S+#raschet/u);
    });
});
