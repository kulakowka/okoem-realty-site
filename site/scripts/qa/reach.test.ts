// qa/reach.mjs (письмо core 02.12, dialogs.spec webkit-iphone): цель выбирается после L2 (`html.motion-ready`), в центре
// окна и не перекрыта; без JS — без ожидания. Chrome на setContent-страницах.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launch } from './cli.mjs';
import { firstReachable } from './reach.mjs';

type Browser = Awaited<ReturnType<typeof launch>>;
let browser: Browser;
beforeAll(async () => {
  browser = await launch();
}, 30_000);
afterAll(() => browser?.close());

async function pageWith(html: string) {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  await page.setContent(`<!doctype html><html${html.startsWith('<html') ? html.slice(5) : `>${html}`}`);
  return page;
}

describe('qa/reach.mjs firstReachable', () => {
  it('ждёт html.motion-ready, если L0 поставил html.js (L2 поднимает каркас позже)', async () => {
    const page = await pageWith(
      `<html class="js"><body><button class="b">Написать</button><script>setTimeout(() => document.documentElement.classList.add('motion-ready'), 400)</script></body></html>`,
    );
    const el = await firstReachable(page.locator('.b'));
    expect(el).not.toBeNull();
    expect(await page.evaluate(() => document.documentElement.classList.contains('motion-ready'))).toBe(true);
    await page.close();
  });

  it('без html.js (нет JS, тестовая страница) — без ожидания каркаса', async () => {
    const page = await pageWith(`<body><button class="b">Написать</button></body>`);
    const t = Date.now();
    expect(await firstReachable(page.locator('.b'))).not.toBeNull();
    expect(Date.now() - t).toBeLessThan(1_500);
    await page.close();
  });

  it('контекст без JS (nojs.spec): цель у низа — без зависания на кадрах (accept qa 02.12)', async () => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 640 } });
    const page = await ctx.newPage();
    await page.setContent(`<!doctype html><body><div style="height:2000px"></div><a class="b" href="/x/">Лот</a></body>`);
    const t = Date.now();
    expect(await firstReachable(page.locator('.b'))).not.toBeNull();
    expect(Date.now() - t).toBeLessThan(1_500);
    await ctx.close();
  });

  it('цель у нижнего края — в центре окна; перекрытая первая — берётся следующая', async () => {
    const page = await pageWith(
      `<body style="margin:0"><div style="height:2000px"></div>
       <div style="position:relative"><button class="b" data-i="0">Написать</button>
         <div style="position:absolute;inset:-4px;background:#0003"></div></div>
       <div style="height:300px"></div><button class="b" data-i="1">Написать</button><div style="height:1000px"></div></body>`,
    );
    const el = await firstReachable(page.locator('.b'));
    expect(await el?.getAttribute('data-i')).toBe('1');
    const mid = await el!.evaluate((x) => {
      const r = x.getBoundingClientRect();
      return Math.round(r.top + r.height / 2 - innerHeight / 2);
    });
    expect(Math.abs(mid)).toBeLessThanOrEqual(2);
    await page.close();
  });

  it('перекрыты все — первая из них (как до правки), не null', async () => {
    const page = await pageWith(
      `<body><button class="b" data-i="0">A</button><button class="b" data-i="1">B</button>
       <div style="position:fixed;inset:0;background:#0001"></div></body>`,
    );
    expect(await (await firstReachable(page.locator('.b')))?.getAttribute('data-i')).toBe('0');
    await page.close();
  });
});
