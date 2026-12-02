// hosting.config.mjs (60 §60.11): заголовки из FILES по режиму — ровно один Cache-Control, ≤ 1 Content-Type,
// X-Robots-Tag строго по ix; HSTS — только не локально. Матчинг — как у Firebase и h2.mjs (picomatch / regex).
import picomatch from 'picomatch';
import { describe, expect, it } from 'vitest';
import { hosting } from './hosting.config.mjs';
import { match } from './src/lib/routes.ts';

type Rule = { source?: string; regex?: string; headers: { key: string; value: string }[] };
const headersOf = (rules: Rule[], path: string) => {
  const out: Record<string, string[]> = {};
  for (const r of rules) {
    const hit = r.regex ? new RegExp(r.regex).test(path) : picomatch(r.source ?? '', { dot: true })(path);
    if (hit) for (const h of r.headers) (out[h.key] ??= []).push(h.value);
  }
  return out;
};
const PATHS = [
  '/',
  '/zhk/tihiy-zaton/',
  '/404.html',
  '/robots.txt',
  '/sitemap.xml',
  '/llms.txt',
  '/feeds/yrl-realty.xml',
  '/files/dokumenty/tz/rns.pdf',
  '/og/default.jpg',
  '/_astro/catalog.abc.json',
  '/plans/tz-2e-44m.svg',
  '/video/v1.abcd1234.h264-1080.mp4',
  '/_astro/vl-EXT.abc.avif',
  '/_astro/frame.abc.js',
  '/fonts/onest-400-600.abc.woff2',
  '/favicon.ico',
];

describe('hosting()', () => {
  for (const mode of ['closed', 'open', 'prod'] as const) {
    const cfg = hosting({ mode }) as { headers: Rule[]; cleanUrls: boolean; trailingSlash: boolean };
    it(`${mode}: один Cache-Control, ≤ 1 Content-Type, X-Robots-Tag по ix`, () => {
      for (const p of PATHS) {
        const h = headersOf(cfg.headers, p);
        expect(h['Cache-Control']?.length ?? 0, p).toBeLessThanOrEqual(1);
        expect(h['Content-Type']?.length ?? 0, p).toBeLessThanOrEqual(1);
        if (p.endsWith('/') || p.endsWith('.html')) {
          expect(h['Cache-Control'], p).toEqual(['public, max-age=0, must-revalidate']);
          expect(h['X-Robots-Tag'], `${p}: на HTML X-Robots-Tag нет`).toBeUndefined();
          expect(match(p)).not.toBeNull();
        }
      }
      const robots = (p: string) => headersOf(cfg.headers, p)['X-Robots-Tag'];
      expect(robots('/feeds/yrl-realty.xml')).toEqual(['noindex']);
      expect(robots('/og/default.jpg')).toEqual(['noindex']);
      expect(robots('/plans/tz-2e-44m.svg')).toEqual(mode === 'closed' ? ['noindex'] : undefined);
      expect(headersOf(cfg.headers, '/feeds/a.xml')['Content-Type']).toEqual(['application/xml; charset=utf-8']);
      expect(headersOf(cfg.headers, '/sitemap.xml')['Cache-Control']).toEqual(mode === 'closed' ? undefined : ['public, max-age=3600']);
      expect(cfg.cleanUrls).toBe(false);
      expect(cfg.trailingSlash).toBe(true);
    });
  }
  it('HSTS — только не локально (h2.mjs)', () => {
    const hsts = (local: boolean) =>
      headersOf((hosting({ mode: 'open', local }) as { headers: Rule[] }).headers, '/')['Strict-Transport-Security'];
    expect(hsts(false)).toHaveLength(1);
    expect(hsts(true)).toBeUndefined();
  });
  it('/index.html и /{путь}/index.html — 301 на каталог, сам каталог — нет (ревью r1 seo № 7)', () => {
    type Redirect = { source?: string; regex?: string; destination: string; type: number };
    const r = (hosting({ mode: 'open' }) as { redirects: Redirect[] }).redirects;
    expect(r).toContainEqual({ source: '/index.html', destination: '/', type: 301 });
    const rx = r.find((x) => x.regex);
    const re = new RegExp((rx?.regex ?? '').replace('(?P<', '(?<')); // RE2 Firebase → JS
    const to = (p: string) => p.replace(re, (rx?.destination ?? '').replace(':p', '$<p>'));
    expect(to('/zhk/tihiy-zaton/index.html')).toBe('/zhk/tihiy-zaton/');
    expect(to('/kvartiry/2-komnatnye/index.html')).toBe('/kvartiry/2-komnatnye/');
    expect(re.test('/zhk/tihiy-zaton/')).toBe(false);
    expect(re.test('/404.html')).toBe(false);
    expect(rx?.type).toBe(301);
  });
});
