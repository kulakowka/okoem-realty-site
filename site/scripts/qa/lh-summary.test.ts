import { describe, expect, it } from 'vitest';
import { criticalBytes, lcpMatches, median, summarize, verdict } from './lh-summary.mjs';

/** Минимальный отчёт LH 13 */
const lhr = (
  o: { perf?: number; seo?: number; cls?: number; lcpAt?: number; snippet?: string; reqs?: object[]; console?: number } = {},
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
    'lcp-breakdown-insight': { details: { items: [{ type: 'node', selector: 'main > h1', snippet: o.snippet ?? '<h1 class="x">' }] } },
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
