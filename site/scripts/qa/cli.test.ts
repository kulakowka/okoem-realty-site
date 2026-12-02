// qa/cli.mjs: хранилище эталона (ревью qa r1 P2-18) — fixtureOf и seed в браузере через h2: фикстура только в своей
// вкладке, следующая вкладка того же контекста — с чистым хранилищем, переходы внутри вкладки ввод не сбрасывают.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FIXTURES } from '../../e2e/fixture-data.ts';
import { context, eachPage, engineOf, fixtureOf, launch, seed } from './cli.mjs';
import { fixtureDist } from './fixture-dist.ts';

describe('qa/cli: fixtureOf', () => {
  it('фикстура templates.json → её localStorage; неизвестная и без фикстуры — пусто', () => {
    expect(fixtureOf({ fixture: 'cmp-2' })).toEqual(FIXTURES['cmp-2'].local);
    expect(Object.keys(fixtureOf({ fixture: 'fav-2' })).length).toBeGreaterThan(0);
    expect(fixtureOf({ fixture: 'нет-такой' })).toEqual({});
    expect(fixtureOf({})).toEqual({});
  });
});

describe('qa/cli: seed в браузере', () => {
  let fx: Awaited<ReturnType<typeof fixtureDist>>;
  let browser: Awaited<ReturnType<typeof launch>>;
  beforeAll(async () => {
    fx = await fixtureDist({});
    browser = await launch();
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
    await fx?.stop();
  }, 60_000);

  const keys = (p: import('playwright').Page) => p.evaluate(() => Object.keys(localStorage).sort());

  it('фикстура — в своей вкладке; новая вкладка того же контекста — чистое хранилище; reload ввод не сбрасывает', async () => {
    const ctx = await context(browser, 360, 640, { baseURL: fx.base });
    try {
      const a = await ctx.newPage();
      await seed(a, { fixture: 'cmp-2' });
      await a.goto('/');
      expect(await keys(a)).toEqual(Object.keys(FIXTURES['cmp-2'].local).sort());
      // ввод сценария внутри вкладки переживает переход: сид — один раз на вкладку
      await a.evaluate(() => localStorage.setItem('qa:typed', '1'));
      await a.reload();
      expect(await keys(a)).toContain('qa:typed');
      // следующий эталон без фикстуры в общем контексте ширины — фикстура и ввод не протекают
      const b = await ctx.newPage();
      await seed(b, {});
      await b.goto('/');
      expect(await keys(b)).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 90_000);
});

// ревью r1 mobile P2-11: WebKit-телефон в гейтах — как проект webkit-iphone (UA и DPR iPhone 15 Pro), десктоп — DPR 1
describe('qa/cli: движок', () => {
  it('engineOf: по умолчанию chromium, webkit, прочее — ошибка', () => {
    expect(engineOf(undefined)).toBe('chromium');
    expect(engineOf('webkit')).toBe('webkit');
    expect(() => engineOf('firefox')).toThrow(/--engine firefox/);
  });
  it('WebKit < 768 — iPhone (UA, DPR 3, touch); ≥ 768 — DPR 1 без touch', async () => {
    const browser = await launch('webkit');
    try {
      const phone = await context(browser, 320, 568);
      const p = await phone.newPage();
      await p.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><p>т</p>');
      expect(
        await p.evaluate(() => [/iPhone/.test(navigator.userAgent), devicePixelRatio, matchMedia('(pointer: coarse)').matches, innerWidth]),
      ).toEqual([true, 3, true, 320]);
      await phone.close();
      const desk = await context(browser, 1440, 900);
      const d = await desk.newPage();
      expect(await d.evaluate(() => [/iPhone/.test(navigator.userAgent), devicePixelRatio])).toEqual([false, 1]);
      await desk.close();
    } finally {
      await browser.close();
    }
  }, 60_000);
});

// интеграция r2: glyphs упал на `page.goto` 30 с (сон машины) и не проверил остальные эталоны — сбой страницы не роняет гейт
describe('qa/cli: eachPage — сбой страницы', () => {
  /** Браузер-заглушка: goto по URL → сценарий из очереди (Error — исключение, число — статус) */
  const fake = (plan: Record<string, (Error | number)[]>) => {
    const opened: string[] = [];
    let closed = 0;
    const page = () => {
      let url = '';
      return {
        addInitScript: async () => {},
        goto: async (u: string) => {
          url = u;
          opened.push(u);
          const step = plan[u]?.shift() ?? 200;
          if (step instanceof Error) throw step;
          return { status: () => step };
        },
        close: async () => {
          closed++;
          if (url.endsWith('/bad/')) throw new Error('Target page, context or browser has been closed');
        },
      };
    };
    const browser = { newContext: async () => ({ newPage: async () => page(), close: async () => {} }) };
    return { browser: browser as unknown as import('playwright').Browser, opened, closed: () => closed };
  };
  const timeout = () => new Error('page.goto: Timeout 30000ms exceeded.\nCall log:\n  - navigating to "…"');
  const T = (url: string, pending = false) => ({ key: url, url, t: null, pending });

  it('таймаут — повтор на новой вкладке; второй таймаут — строка [page] и следующая страница', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const f = fake({ 'https://x/a/': [timeout()], 'https://x/bad/': [timeout(), timeout()] });
      const fn = vi.fn(async () => [] as string[]);
      const r = await eachPage(f.browser, [[360, 800]], [T('/a/'), T('/bad/'), T('/c/')], fn, { baseURL: 'https://x' });
      expect(f.opened).toEqual(['https://x/a/', 'https://x/a/', 'https://x/bad/', 'https://x/bad/', 'https://x/c/']);
      expect(r.checked).toBe(2);
      expect(fn).toHaveBeenCalledTimes(2);
      expect(r.errors).toEqual(['[page] 360x800 /bad/: сбой × 2 — page.goto: Timeout 30000ms exceeded.']);
      expect(f.closed()).toBe(5); // каждая вкладка закрыта, сбой close не роняет обход
      expect(log.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith('△'))).toHaveLength(2);
    } finally {
      log.mockRestore();
    }
  });

  it('сбой fn — тоже повтор; pending — предупреждение; ответ ≥ 400 — без повтора', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const f = fake({ 'https://x/p/': [timeout(), timeout()], 'https://x/404/': [404] });
      let n = 0;
      const fn = async () => {
        if (n++ === 0) throw new Error('page.evaluate: Execution context was destroyed');
        return ['[glyphs] x'];
      };
      const r = await eachPage(f.browser, [[1440, 900]], [T('/f/'), T('/p/', true), T('/404/')], fn, { baseURL: 'https://x' });
      expect(r.errors).toEqual(['[glyphs] x · 1440x900 /f/', '[page] 1440x900 /404/: 404']);
      expect(r.warnings).toEqual(['[page] 1440x900 /p/: сбой × 2 — page.goto: Timeout 30000ms exceeded. (pending, диагностика)']);
      expect(f.opened.filter((u) => u.endsWith('/404/'))).toHaveLength(1);
    } finally {
      log.mockRestore();
    }
  });
});
