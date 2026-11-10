// Печать (70 §70.15.5, D85 п. 7): лот, планировка, избранное — видны Dz, цена и price-оговорка, «Демо-проект: компания
// и цены вымышлены» и URL страницы; скрыты cookie, шторки, бар, плашка и весь [data-ad] — вместо него «Расчёт ипотеки — на
// странице {url}#raschet». Эталоны T07, T08, T08t, T29 izbrannoe — все, без лимита (сданный без страницы — ✗, pending —
// skip); /izbrannoe/ — с фикстурой ♡ fav-2 (две карточки, иначе пустая страница без Dz); прочие лоты с расчётом — до 3.
// Расчёт — заглушка чужой зоны (<Raschet> buy, D125): [data-ad] и строка «Расчёт ипотеки — …» до интеграции не сверяются.
// Один проект — chromium-1440, emulateMedia print.
import { expect, test } from '../fixtures.ts';
import { etalons, isAd, pagesFor, requireEtalon, stubAt } from './legal-ctx.ts';

const LOT = (h: string) => /data-lot=|data-price/.test(h);
const LOT_PATH = /^\/zhk\/[^/]+\/(?:planirovki|kvartira|taunhaus)\/[^/]+\/$/; // прочие — только T07, T08, T08t
const FAV = 'T29:izbrannoe';
const pages = pagesFor((h, path) => LOT_PATH.test(path) && /data-ad="mortgage"/.test(h), etalons(['T07', 'T08', 'T08t', FAV]), 3);

test.describe('[print] печать лота, планировки, избранного', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'один проект'));

  for (const { url, etalon } of pages)
    test.describe(`${etalon ? `${etalon.key} ` : ''}${url}`, () => {
      // избранное печатается с ♡: фикстура хранилища до первой загрузки (e2e/fixtures.ts)
      if (etalon?.key === FAV) test.use({ fixture: 'fav-2' });
      test('печать', async ({ page }) => {
        const why = requireEtalon(etalon, url, etalon?.key === FAV ? () => true : LOT, 'цены');
        test.skip(!!why, why ?? '');
        await page.goto(url, { waitUntil: 'load' });
        // избранное рисует карточки из fav.v1 на клиенте — ждём их, иначе печатать нечего
        if (etalon?.key === FAV) await expect(page.locator('main [data-lot]').first(), `${url}: карточки ♡ (fav-2)`).toBeVisible();
        const hadAd = (await page.locator('[data-ad="mortgage"]').count()) > 0;
        // расчёт — заглушка чужой зоны (<Raschet> buy, D125): её печать (скрыть [data-ad], строка «Расчёт ипотеки — …») —
        // часть настоящего компонента; до интеграции не проверяем, причина — в аннотации теста
        const adStub = hadAd ? stubAt(url, isAd()) : null;
        if (adStub) test.info().annotations.push({ type: 'qa-pending', description: `[data-ad] в печати: ${adStub}` });
        await page.emulateMedia({ media: 'print' });
        const hidden = await page.evaluate((stub) => {
          const vis = (el: Element) => {
            const r = (el as HTMLElement).getBoundingClientRect();
            return getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && r.width * r.height > 0;
          };
          const sel = ['[data-ad]', '.demo-bar', 'cookie-banner', '.mobile-bar', 'dialog'].filter((s) => !(stub && s === '[data-ad]'));
          return sel.flatMap((s) => [...document.querySelectorAll(s)].filter((el) => !el.closest('template') && vis(el)).map(() => s));
        }, !!adStub);
        expect.soft(hidden, `${url}: в печати видно то, что прячем`).toEqual([]);
        await expect.soft(page.locator('main [data-disclaimer="zhk"]').first(), `${url}: Dz в печати`).toBeVisible();
        await expect.soft(page.locator('main [data-price]').first(), `${url}: цена в печати`).toBeVisible();
        await expect.soft(page.locator('[data-disclaimer="price"]').first(), `${url}: оговорка price в печати`).toBeVisible();
        const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
        // демо-строка с URL страницы (70 §70.15.5): «Демо-проект: компания и цены вымышлены · {сайт}{путь}»
        const esc = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        expect
          .soft(text, `${url}: демо-строка печати с URL страницы`)
          .toMatch(new RegExp(`Демо-проект: компания и цены вымышлены · https?://[^\\s/]+${esc}(?:\\s|$)`, 'u'));
        if (hadAd && !adStub) expect.soft(text, `${url}: вместо расчёта — ссылка`).toMatch(/Расчёт ипотеки — на странице \S+#raschet/u);
      });
    });
});
