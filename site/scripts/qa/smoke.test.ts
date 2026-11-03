import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { expectedHeaders, headerIssues, samplePaths } from './smoke.mjs';
import { fixtureDist, page } from './fixture-dist.ts';

const run = promisify(execFile);

describe('smoke: ожидания из hosting({mode})', () => {
  it('план: noindex только в closed; фид — всегда; HTML — без кеша; HSTS — не в local', () => {
    expect(expectedHeaders('/plans/tz-3e-72m.svg', { mode: 'closed' })['x-robots-tag']).toBe('noindex');
    expect(expectedHeaders('/plans/tz-3e-72m.svg', { mode: 'open' })['x-robots-tag']).toBeUndefined();
    expect(expectedHeaders('/feeds/yml-realty.xml', { mode: 'open' })).toMatchObject({
      'x-robots-tag': 'noindex',
      'content-type': 'application/xml; charset=utf-8',
    });
    expect(expectedHeaders('/zhk/', { mode: 'open' })['cache-control']).toBe('public, max-age=0, must-revalidate');
    expect(expectedHeaders('/', { mode: 'open' })['strict-transport-security']).toMatch(/max-age=31536000/);
    expect(expectedHeaders('/', { mode: 'open', local: true })['strict-transport-security']).toBeUndefined();
  });
  it('пути из главной и сверка заголовков', () => {
    const s = samplePaths(
      '<link rel="canonical" href="https://okoem.demo.antonkulakov.com/"><link rel="icon" href="/favicon.svg"><img src="/plans/tz-3e-72m.svg">' +
        '<meta property="og:image" content="https://okoem.demo.antonkulakov.com/og/default.jpg"><video src="/video/v1.0a1b2c3d.h264-1080.mp4">',
    );
    expect(s).toEqual({
      plan: '/plans/tz-3e-72m.svg',
      og: '/og/default.jpg',
      video: '/video/v1.0a1b2c3d.h264-1080.mp4',
      json: undefined,
      icons: ['/favicon.svg'],
      canonical: 'https://okoem.demo.antonkulakov.com/',
    });
    expect(
      headerIssues('/p', { 'x-frame-options': 'SAMEORIGIN', 'x-robots-tag': 'noindex' }, { 'x-frame-options': 'DENY', nosniff: 'x' }),
    ).toEqual([
      '[smoke] /p: x-frame-options «SAMEORIGIN» ≠ «DENY»',
      '[smoke] /p: нет nosniff (ждём «x»)',
      '[smoke] /p: лишний x-robots-tag «noindex»',
    ]);
  });
});

describe('smoke: CLI по h2.mjs на сборке-фикстуре', () => {
  it('open-сборка проходит в open; в closed — ошибки режима (Sitemap, sitemap.xml, noindex планов)', async () => {
    const home = page(
      '<main id="main"><h1>Окоём</h1><img src="/plans/tz-3e-72m.svg" alt=""></main>',
      '<meta property="og:image" content="/og/default.jpg">',
    );
    const fx = await fixtureDist({
      '/': home,
      '/zhk/': page('<h1>ЖК</h1>'),
      '/robots.txt': 'User-agent: *\nAllow: /\nSitemap: https://localhost/sitemap.xml\n',
      '/sitemap.xml': '<?xml version="1.0"?><urlset/>',
      '/llms.txt': '# Окоём',
      '/plans/tz-3e-72m.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
      '/og/default.jpg': Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    });
    try {
      const ok = await run(process.execPath, ['scripts/qa/smoke.mjs', fx.base, '--mode', 'open', '--local']);
      expect(ok.stdout).toMatch(/✓ smoke .* \(open, local\): файлов 2, ошибок 0/);
      const r = await run(process.execPath, ['scripts/qa/smoke.mjs', fx.base, '--mode', 'closed', '--local']).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toContain('✗ [smoke] /robots.txt: строка Sitemap в closed');
      expect(r.stdout).toContain('✗ [smoke] /sitemap.xml: 200 вместо 404');
      expect(r.stdout).toContain('✗ [smoke] /plans/tz-3e-72m.svg: нет x-robots-tag (ждём «noindex»)');
    } finally {
      await fx.stop();
    }
  }, 60_000);
});
