// Печать (70 §70.15.5, D85 п. 7): лот, планировка, избранное — видны Dz, цена и price-оговорка, «Демо-проект: компания
// и цены вымышлены»; скрыты cookie, шторки, бар, плашка и весь [data-ad] — вместо него «Расчёт ипотеки — на странице
// {url}#raschet». Один проект — chromium-1440, emulateMedia print.
import { expect, test } from '@playwright/test';
import { etalonsIn, pagesWith } from './legal-ctx.ts';

const pages = [
  ...new Set([
    ...etalonsIn(['T07', 'T08', 'T08t']).map((e) => e.url),
    ...pagesWith((h) => /data-lot=/.test(h) && /data-ad="mortgage"/.test(h), 3),
    ...etalonsIn(['T29:izbrannoe']).map((e) => e.url),
  ]),
].slice(0, 6);

test.describe('[print] печать лота, планировки, избранного', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'один проект'));
  test.skip(!pages.length, 'в сборке нет T07, T08, T08t и избранного');

  for (const url of pages)
    test(`${url}`, async ({ page }) => {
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
      await expect.soft(page.locator('main [data-disclaimer="zhk"]').first(), `${url}: Dz в печати`).toBeVisible();
      const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      expect.soft(text, `${url}: демо-строка печати`).toMatch(/Демо-проект: компания и цены вымышлены/u);
      if (hadAd) expect.soft(text, `${url}: вместо расчёта — ссылка`).toMatch(/Расчёт ипотеки — на странице \S+#raschet/u);
    });
});
