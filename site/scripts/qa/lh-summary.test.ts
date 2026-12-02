import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { criticalBytes, lcpMatches, lcpResource, median, runFault, strayTrap, summarize, verdict } from './lh-summary.mjs';

/** Минимальный отчёт LH 13 */
const lhr = (
  o: {
    perf?: number;
    seo?: number;
    cls?: number;
    lcpAt?: number;
    snippet?: string;
    reqs?: object[];
    console?: number;
    parts?: Record<string, number>;
  } = {},
) => ({
  categories: {
    performance: { score: o.perf ?? 1 },
    accessibility: { score: 1 },
    'best-practices': { score: 1 },
    seo: { score: o.seo ?? 1 },
  },
  audits: {
    'first-contentful-paint': { numericValue: 800 },
    'largest-contentful-paint': { numericValue: 900 },
    'total-blocking-time': { numericValue: 0 },
    'cumulative-layout-shift': { numericValue: o.cls ?? 0 },
    metrics: { details: { items: [{ observedLargestContentfulPaint: o.lcpAt ?? 500 }] } },
    'network-requests': { details: { items: o.reqs ?? [] } },
    'lcp-breakdown-insight': {
      details: {
        items: [
          { type: 'table', items: Object.entries(o.parts ?? {}).map(([subpart, duration]) => ({ subpart, duration })) },
          { type: 'node', selector: 'main > h1', snippet: o.snippet ?? '<h1 class="x">' },
        ],
      },
    },
    'errors-in-console': { details: { items: Array.from({ length: o.console ?? 0 }, () => ({})) } },
    'inspector-issues': { details: { items: [] } },
  },
});

describe('lcpMatches ([lcp-element], 60 §60.16 п. 10)', () => {
  it.each([
    ['h1', '<h1 class="hero__h1">', true],
    ['h1', '<p class="lead">', false],
    ['img[data-lcp]', '<img src="/a.avif" data-lcp alt="">', true],
    ['img[data-lcp]', '<img src="/a.avif" data-lcp="" alt="">', true],
    ['img[data-lcp]', '<img src="/a.avif" alt="">', false],
    ['img[data-lcp]', '<img data-lcpx>', false],
    ['[data-price]', '<span class="price" data-price="12000000">', true],
    ['[data-price]', '<span class="price">', false],
    // D133: лид hero `.lede` — узел LCP текстовых шаблонов
    ['.lede', '<p class="hero__lede lede">', true],
    ['.lede', '<p class="ledex">', false],
    ['p.lede', '<p class="lede">', true],
    ['p.lede', '<div class="lede">', false],
  ])('%s ~ %s → %s', (sel, snippet, ok) => expect(lcpMatches(sel, snippet)).toBe(ok));
  it('потомок h1 (H1-split .main) засчитывается за h1; атрибутный селектор потомка не берёт', () => {
    const path = '1,HTML,1,BODY,2,MAIN,0,SECTION,1,H1,0,SPAN';
    expect(lcpMatches('h1', '<span class="main">', path)).toBe(true);
    expect(lcpMatches('h1', '<p class="disclaimer">', '1,HTML,1,BODY,2,MAIN,0,SECTION,3,P')).toBe(false);
    expect(lcpMatches('[data-price]', '<span class="main">', path)).toBe(false);
  });
  it('список селекторов (D113): узел подходит под любой — H1 или Dz текстовых шаблонов mobile', () => {
    const list = 'h1, [data-disclaimer]';
    expect(lcpMatches(list, '<p class="disclaimer" data-disclaimer="zhk" data-queues="tz-1">')).toBe(true);
    expect(lcpMatches(list, '<span class="main">', '1,HTML,1,BODY,2,MAIN,0,SECTION,1,H1,0,SPAN')).toBe(true);
    expect(lcpMatches(list, '<p class="cookie">')).toBe(false);
    expect(lcpMatches('h1, .lede', '<p class="lede">')).toBe(true);
    expect(lcpMatches('h1, .lede', '<p class="consent">')).toBe(false);
  });
  it('сложный селектор не поддержан', () => expect(() => lcpMatches('main > h1', '<h1>')).toThrow());
});

describe('criticalBytes (п. 6)', () => {
  it('сумма до LCP без картинок Low/VeryLow', () => {
    const reqs = [
      { networkEndTime: 100, transferSize: 30_000, resourceType: 'Document', priority: 'VeryHigh' },
      { networkEndTime: 300, transferSize: 24_000, resourceType: 'Font', priority: 'High' },
      { networkEndTime: 400, transferSize: 50_000, resourceType: 'Image', priority: 'Low' },
      { networkEndTime: 450, transferSize: 42_000, resourceType: 'Image', priority: 'High' },
      { networkEndTime: 900, transferSize: 99_000, resourceType: 'Script', priority: 'Low' },
    ];
    expect(criticalBytes(lhr({ reqs, lcpAt: 500 }))).toBe(96_000);
  });
});

describe('lcpResource и [lcp-weight] (§6.1, D76: ≤ 42 / 150 КБ)', () => {
  const img = (url: string, end: number, kb: number) => ({
    url: `https://localhost:4410/_astro/${url}`,
    resourceType: 'Image',
    mimeType: 'image/avif',
    networkEndTime: end,
    transferSize: kb * 1024,
  });
  const snippet = '<img src="/_astro/vl-EXT.C8lfW_j-_Z2nG8Al.jpg" width="2560" data-lcp>';
  // кадр из <source> (кроп ~m115), а не jpg из src; соседний кадр-«обманка» тяжелее
  const reqs = [
    img('vl-EXT~m115.zqsO_Z6jQFg.avif', 120, 38),
    img('vl-EXT~m115.zqsO_2tKxoc.avif', 900, 60),
    img('tz-AER.x_1.avif', 118, 90),
  ];
  it('запрос LCP-картинки: тот же кадр, ближе всего к концу загрузки из подчастей', () => {
    const r = lcpResource(lhr({ snippet, reqs, parts: { timeToFirstByte: 20, resourceLoadDelay: 40, resourceLoadDuration: 58 } }));
    expect(r).toEqual({ url: 'https://localhost:4410/_astro/vl-EXT~m115.zqsO_Z6jQFg.avif', bytes: 38 * 1024 });
    expect(lcpResource(lhr({ snippet: '<h1 class="x">', reqs }))).toBeNull();
  });
  it('тяжелее 42 КБ на mobile — ошибка; 150 на desktop; картинка без запроса — ошибка', () => {
    const at = (kb: number, form: 'mobile' | 'desktop') =>
      verdict(summarize(lhr({ snippet, reqs: [img('vl-EXT.a_b.avif', 100, kb)], lcpAt: 500 })), { form, cats: ['performance'] });
    expect(at(38, 'mobile')).toEqual([]);
    expect(at(60, 'mobile')).toEqual(['[lcp-weight] 60.0 КБ > 42: /_astro/vl-EXT.a_b.avif']);
    expect(at(60, 'desktop')).toEqual([]);
    expect(at(151, 'desktop')).toEqual(['[lcp-weight] 151.0 КБ > 150: /_astro/vl-EXT.a_b.avif']);
    // граница — «≤»: ровно 42 / 150 КБ — в бюджете, на 1 КБ больше — ошибка (мутант `>` → `>=`, ревью qa r2 P2-25)
    expect(at(42, 'mobile')).toEqual([]);
    expect(at(43, 'mobile')).toEqual(['[lcp-weight] 43.0 КБ > 42: /_astro/vl-EXT.a_b.avif']);
    expect(at(150, 'desktop')).toEqual([]);
    expect(verdict(summarize(lhr({ snippet, reqs: [] })), { form: 'mobile', cats: ['performance'] })).toEqual([
      '[lcp-weight] LCP — картинка, запрос не найден в network-requests',
    ]);
  });
});

describe('verdict', () => {
  const v = (o: Parameters<typeof lhr>[0], extra: Partial<Parameters<typeof verdict>[1]> = {}) =>
    verdict(summarize(lhr(o)), { form: 'mobile', cats: ['performance', 'accessibility', 'best-practices', 'seo'], lcp: 'h1', ...extra });
  it('100 × 4, CLS 0, h1 — зелёный', () => expect(v({})).toEqual([]));
  it('балл < 0,995, CLS > 0,01, LCP-узел, консоль', () => {
    expect(v({ perf: 0.99, cls: 0.02, snippet: '<p class="lead">', console: 1 })).toEqual([
      '[lh] performance 99',
      '[cls] 0.02',
      '[lcp-element] <p class="lead"> ≠ h1',
      '[no-console] 1',
    ]);
  });
  it('критические байты: mobile ≤ 130 КБ, desktop ≤ 300 КБ', () => {
    const reqs = [{ networkEndTime: 10, transferSize: 140 * 1024, resourceType: 'Document', priority: 'VeryHigh' }];
    expect(v({ reqs })).toEqual(['[critical] 140.0 КБ > 130']);
    expect(v({ reqs }, { form: 'desktop' })).toEqual([]);
  });
  it('closed: только SEO — без метрик и LCP-узла', () => {
    expect(v({ perf: 0, cls: 1, snippet: '<p>' }, { cats: ['seo'] })).toEqual([]);
    expect(v({ seo: 0.9 }, { cats: ['seo'] })).toEqual(['[lh] seo 90']);
  });
});

describe('median (п. 4)', () => {
  it('по Performance, при равенстве — по LCP', () => {
    const run = (perf: number, lcp: number) => ({ s: { scores: { performance: perf }, lcp } });
    expect(median([run(1, 900), run(0.98, 800), run(1, 1000)])?.s).toEqual({ scores: { performance: 1 }, lcp: 1000 });
    expect(median([run(1, 900)])?.s.lcp).toBe(900);
    expect(median([])).toBeUndefined();
  });
});

describe('runFault: сбойный прогон LH — повтор, не медиана (ревью core r1 perf)', () => {
  it('runtimeError, LCP не измерен, Performance 0 — сбой; обычный прогон — нет', () => {
    expect(runFault({ runtimeError: { code: 'NO_LCP' } }, { scores: { performance: 0 }, lcp: NaN })).toBe('runtimeError NO_LCP');
    expect(runFault({}, { scores: { performance: 0.4 }, lcp: NaN })).toBe('LCP не измерен');
    expect(runFault({}, { scores: { performance: 0 }, lcp: 900 })).toBe('Performance 0');
    expect(runFault({}, { scores: { performance: 1 }, lcp: 900 })).toBe('');
    // closed SEO-прогон без performance — не сбой
    expect(runFault({}, { scores: { seo: 1 }, lcp: NaN })).toBe('');
  });
});

// интеграция r2: «Target.setAutoAttach timed out» из обработчика событий CDP — отказ вне await ронял lh.mjs после 4 из 54
describe('strayTrap: отказ вне await — сбой прогона, а не падение серии', () => {
  it('в отдельном node: процесс жив, take() отдаёт первую строку первого отказа и сбрасывает', () => {
    const mod = new URL('./lh-summary.mjs', import.meta.url).href;
    const code = `import { strayTrap } from ${JSON.stringify(mod)};
      const t = strayTrap();
      Promise.reject(new Error('Target.setAutoAttach timed out.\\nCall log'));
      Promise.reject('второй');
      await new Promise((r) => setTimeout(r, 50));
      console.log(JSON.stringify([t.take(), t.take()]));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual(['Target.setAutoAttach timed out.', '']);
  });
  it('подписка — на unhandledRejection переданного процесса', () => {
    const on: [string, (e: unknown) => void][] = [];
    const t = strayTrap({ on: (ev: string, fn: (e: unknown) => void) => (on.push([ev, fn]), process) } as never);
    expect(on.map(([ev]) => ev)).toEqual(['unhandledRejection']);
    on[0][1]('строка 1\nстрока 2');
    expect(t.take()).toBe('строка 1');
    expect(t.take()).toBe('');
  });
});
