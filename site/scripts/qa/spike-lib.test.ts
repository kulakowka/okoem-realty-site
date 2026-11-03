import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  AI_BOTS,
  KB,
  br,
  cssChannel,
  fontPreload,
  foucDiff,
  lcpCandidates,
  padIsobmff,
  robotsTxt,
  sourceClass,
  standinCss,
  stylesheets,
  weightOf,
} from './spike-lib.mjs';

const sha = (s: string) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const CRIT = '@layer reset,tokens;body{margin:0}';
const page = (body = '') =>
  `<!DOCTYPE html><html><head><meta http-equiv="content-security-policy" content="style-src 'self' ${sha(CRIT)};">` +
  `<link rel="preload" href="/fonts/onest-400-600.aa.woff2" as="font" type="font/woff2" crossorigin>` +
  `<link rel="preload" href="/fonts/ss4-48-400-cyr.bb.woff2" as="font" type="font/woff2" crossorigin media="(min-width: 64em)">` +
  `<style>${CRIT}</style></head><body><main><h1>Дом</h1><link rel="stylesheet" href="/_astro/site.x.css">${body}</main></body></html>`;
const files: Record<string, string> = { '/_astro/site.x.css': '.mega{color:red}', '/_astro/catalog.y.css': '.cat{color:blue}' };
const io = { read: (h: string) => files[h]!, write: () => '/_astro/critical.z.css' };

describe('standinCss', () => {
  it('вес br — в пределах 1 % от цели, слой components, детерминирован', () => {
    const css = standinCss('cat', 8 * KB);
    expect(Math.abs(br(css) - 8 * KB)).toBeLessThan(0.01 * 8 * KB);
    expect(css).toContain('@layer components{.cat-');
    expect(standinCss('cat', 8 * KB)).toBe(css);
  }, 30_000); // подбор br q11 по шагам: под нагрузкой машины (12 зон, браузерные тесты рядом) — до 9 с
});

describe('padIsobmff', () => {
  it('добивает боксом free до размера, исходные байты не трогает', () => {
    const src = Buffer.from('0000ftypavif', 'latin1');
    const out = padIsobmff(src, 100);
    expect(out.length).toBe(100);
    expect(out.subarray(0, src.length).equals(src)).toBe(true);
    expect(out.readUInt32BE(src.length)).toBe(100 - src.length);
    expect(out.toString('latin1', src.length + 4, src.length + 8)).toBe('free');
  });
  it('файл не меньше цели (или места нет даже под заголовок бокса) — без изменений', () => {
    const src = Buffer.alloc(96);
    expect(padIsobmff(src, 90)).toBe(src);
    expect(padIsobmff(src, 100)).toBe(src);
  });
});

describe('LCP-кандидаты и вес', () => {
  it('ширины из imagesrcset, класс по media', () => {
    const html =
      '<link rel="preload" as="image" type="image/avif" imagesrcset="/a.avif 640w, /b.avif 768w" imagesizes="100vw" media="(width < 37.5em)" fetchpriority="high">' +
      '<link rel="preload" as="image" type="image/avif" imagesrcset="/c.avif 1920w" imagesizes="100vw" media="(width >= 64em)" fetchpriority="high">';
    expect(lcpCandidates(html)).toEqual([
      { url: '/a.avif', w: 640, cls: 'mobile' },
      { url: '/b.avif', w: 768, cls: 'mobile' },
      { url: '/c.avif', w: 1920, cls: 'desktop' },
    ]);
    expect(sourceClass('(37.5em <= width < 64em)')).toBe('tablet');
  });
  it('бюджет на опорной ширине, прочие — по площади', () => {
    expect(weightOf('mobile', 768)).toBe(42 * KB);
    expect(weightOf('desktop', 1920)).toBe(150 * KB);
    expect(weightOf('mobile', 1536)).toBe(4 * 42 * KB);
  });
});

describe('cssChannel (спайк a)', () => {
  const html = page('<link rel="stylesheet" href="/_astro/catalog.y.css"><p>…</p>');
  it('main — без изменений', () => {
    expect(cssChannel(html, 'main', io)).toBe(html);
  });
  it('head — все <link> в конец <head>, в <body> их нет', () => {
    const out = cssChannel(html, 'head', io);
    const [head, body] = out.split('</head>');
    expect(stylesheets(head!)).toEqual(['/_astro/site.x.css', '/_astro/catalog.y.css']);
    expect(stylesheets(body!)).toEqual([]);
    expect(out).toContain(`<style>${CRIT}</style>`);
  });
  it('sazhen — критический тоже файлом, первым', () => {
    const out = cssChannel(html, 'sazhen', io);
    expect(out).not.toContain('<style>');
    expect(stylesheets(out.split('</head>')[0]!)).toEqual(['/_astro/critical.z.css', '/_astro/site.x.css', '/_astro/catalog.y.css']);
  });
  it('inline — один <style> со всем CSS, хеш CSP пересчитан', () => {
    const out = cssChannel(html, 'inline', io);
    const all = CRIT + files['/_astro/site.x.css'] + files['/_astro/catalog.y.css'];
    expect(stylesheets(out)).toEqual([]);
    expect(out).toContain(`<style>${all}</style>`);
    expect(out).toContain(sha(all));
    expect(out).not.toContain(sha(CRIT));
  });
});

describe('fontPreload (спайк b)', () => {
  const html = page();
  const fonts = (h: string) => [...h.matchAll(/<link[^>]*as="font"[^>]*>/g)].map((m) => m[0]);
  it('spec — как в сборке; onest — без SS4; none — без шрифтов', () => {
    expect(fontPreload(html, 'spec')).toBe(html);
    expect(fonts(fontPreload(html, 'onest'))).toHaveLength(1);
    expect(fonts(fontPreload(html, 'onest'))[0]).toContain('onest');
    expect(fonts(fontPreload(html, 'none'))).toHaveLength(0);
  });
  it('ss4all — SS4 без media', () => {
    const ss4 = fonts(fontPreload(html, 'ss4all')).find((t) => t.includes('ss4'));
    expect(ss4).toBeDefined();
    expect(ss4).not.toContain('media=');
  });
});

describe('robotsTxt (50 §50.11)', () => {
  const cp = ['Clean-param: utm_source&utm_medium', 'Clean-param: zhk&rooms'];
  it('closed: ИИ-группа Disallow: /, общий агент открыт, без Sitemap', () => {
    const txt = robotsTxt('closed', cp, 'https://localhost');
    for (const b of AI_BOTS) expect(txt).toContain(`User-agent: ${b}\n`);
    expect(txt).toMatch(/User-agent: YandexAdditionalBot\nDisallow: \/\n\nUser-agent: \*\nDisallow:\nClean-param/);
    expect(txt).not.toContain('Sitemap');
  });
  it('open: без ИИ-группы, с Sitemap', () => {
    const txt = robotsTxt('open', cp, 'https://localhost');
    expect(txt).not.toContain('GPTBot');
    expect(txt.trim().endsWith('Sitemap: https://localhost/sitemap.xml')).toBe(true);
  });
});

describe('foucDiff', () => {
  it('сдвиг > 1 px и смена стиля — расхождение; шум ≤ 1 px — нет', () => {
    const a = [{ sel: 'header', rect: [0, 0, 412, 56], style: { display: 'flex' } }];
    expect(foucDiff(a, [{ sel: 'header', rect: [0, 1, 412, 56], style: { display: 'flex' } }])).toEqual([]);
    expect(foucDiff(a, [{ sel: 'header', rect: [0, 0, 412, 60], style: { display: 'grid' } }])).toEqual([
      { sel: 'header', prop: 'rect', before: '0,0,412,56', after: '0,0,412,60' },
      { sel: 'header', prop: 'display', before: 'flex', after: 'grid' },
    ]);
  });
});
