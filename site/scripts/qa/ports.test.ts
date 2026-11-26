// Порты «Сажени» (crumbs, cells, hyphen, glyphs, photocontrast): чистые части и CLI на нарочно сломанных страницах.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkFaces, fontFaces, judgeText, outside, parseRange } from './glyphs.mjs';
import { need } from './photocontrast.mjs';
import { fixtureDist, page } from './fixture-dist.ts';

const run = promisify(execFile);
const cli = (script: string, ...a: string[]) => run(process.execPath, [`scripts/qa/${script}.mjs`, ...a]).catch((e) => e);

describe('glyphs: чистые функции', () => {
  it('unicode-range и символы вне набора; невидимые форматные (U+2060) не считаются', () => {
    expect([...(parseRange('U+0041-0043,U+2011') ?? [])]).toEqual([0x41, 0x42, 0x43, 0x2011]);
    expect(parseRange(undefined)).toBeNull();
    expect(outside('AB C⁠D', new Set([0x41, 0x42, 0x43]))).toEqual([0x44]);
  });
  it('грани: unicode-range шире шрифта, курсив, нет U+2011 — ошибки', () => {
    const faces = fontFaces(
      '@font-face{font-family:"SS4";src:url("/fonts/a.woff2") format("woff2");font-style:normal;unicode-range:U+0410-0412}' +
        '@font-face{font-family:"Onest";src:url("/fonts/b.woff2") format("woff2");font-style:italic}',
    );
    const cmap = (url: string) => new Set(url.endsWith('a.woff2') ? [0x410, 0x411, 0x2011] : [0x41]);
    expect(checkFaces(faces, cmap)).toEqual([
      '[glyphs] SS4 a.woff2: в unicode-range, но нет в шрифте — U+0412',
      '[glyphs] SS4 a.woff2: нет обязательных U+20BD U+0451 U+00AB U+00BB U+2014 U+2116 U+00A0 U+202F (build-fonts.sh BASIC)',
      '[glyphs] Onest b.woff2: font-style italic — курсива нет (30 §30.4.1)',
      '[glyphs] Onest b.woff2: нет обязательных U+20BD U+0451 U+00AB U+00BB U+2014 U+2116 U+00A0 U+202F U+2011 (build-fonts.sh BASIC)',
    ]);
  });
  it('текст: символ вне SS4 и курсив', () => {
    const sets = { SS4: new Set([...'Дом с горизонтом'].map((c) => c.codePointAt(0)!)), Onest: new Set([0x49, 0x56]) };
    expect(
      judgeText(
        [
          { family: 'SS4', style: 'normal', text: 'Дом с горизонтом — IV', el: 'h1' },
          { family: 'Onest', style: 'italic', text: 'IV', el: 'em' },
        ],
        sets,
      ),
    ).toEqual(['[glyphs] SS4 в h1: «—» U+2014, «I» U+0049, «V» U+0056 — нет в шрифте', '[glyphs] курсив в em: «IV»']);
  });
  it('photocontrast: порог крупного текста', () =>
    expect([need({ fs: 24, fw: 400 }), need({ fs: 19, fw: 700 }), need({ fs: 16, fw: 700 })]).toEqual([3, 3, 4.5]));
});

describe('порты: CLI на нарочно сломанных страницах', () => {
  let fx: Awaited<ReturnType<typeof fixtureDist>>;
  beforeAll(async () => {
    const white = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#ffffff' } })
      .png()
      .toBuffer();
    const hero = (color: string) =>
      page(`<main id="main"><div style="position:relative;width:400px;height:300px"><img src="/w.png" width="400" height="300" alt="">
        <p style="position:absolute;top:20px;left:20px;margin:0;font:16px/20px sans-serif;color:${color}">Окоём — дом с горизонтом</p></div></main>`);
    fx = await fixtureDist({
      '/w.png': white,
      '/hero-bad/': hero('#f4f4f4'),
      '/hero-ok/': hero('#191c18'),
      // светлый текст на кадре, но под фиксированным баром — пользователь его не видит (просьба complex 10.11)
      '/hero-bar/': page(
        `<main id="main"><div style="position:relative;width:400px;height:300px"><img src="/w.png" width="400" height="300" alt="">
        <p style="position:absolute;top:20px;left:20px;margin:0;font:16px/20px sans-serif;color:#f4f4f4">Метка кадра под баром</p></div></main>
        <div class="bar" style="position:fixed;top:0;left:0;right:0;height:60px;background:#191c18;z-index:5"></div>`,
      ),
      '/crumbs-bad/': page(
        `<header class="site-header" style="position:sticky;top:0;height:80px;background:#fff;z-index:2"><a href="/">Окоём</a></header>
         <nav class="crumbs" style="margin-top:-60px;position:relative"><ol><li><a href="/zhk/">Проекты</a></li><li aria-current="page">ЖК</li></ol></nav><main id="main"><h1>ЖК</h1></main>`,
      ),
      '/cells-bad/': page(
        `<main><table style="width:60px"><tr><th style="font:16px/20px sans-serif">Площадь кухни и гостиной с террасой, м²</th><td>12</td></tr></table></main>`,
      ),
      '/hyphen-bad/': page(`<main><p style="width:110px;font:16px/20px sans-serif">Квартира-студия и пентхаус-резиденция</p></main>`),
      // мета-строка из span: «·» переносится в начало строки — [sep-lead]; в конце строки и первым в блоке — норма
      '/sep-bad/': page(
        `<main><p class="where" style="width:200px;font:16px/20px sans-serif"><span style="display:inline-block;width:200px">Красногорск</span> <span>· 12 км от МКАД</span></p>
        <p class="ok" style="width:200px;font:16px/20px sans-serif">Красногорск ·<br>12 км от МКАД</p><p>— реплика с тире</p></main>`,
      ),
      // ревью qa r3 P2-13: «—» в span, flex-wrap (элементы — свои блоки), ::before в flex-строке; норма — ::before у первого
      // в блоке и «·» в конце строки псевдоэлементом
      '/sep-more/': page(
        `<main style="font:16px/20px sans-serif">
        <p style="width:200px"><span style="display:inline-block;width:200px">Срок сдачи</span> <span>— IV кв. 2027</span></p>
        <p class="flex" style="display:flex;flex-wrap:wrap;width:200px;gap:0 4px;margin:0"><span style="width:200px">Красногорск</span><span>· 12 км</span></p>
        <ul class="meta"><li class="a">Тихий затон</li><li class="b">Красногорск</li></ul>
        <ul class="list"><li>первый пункт</li></ul>
        <p style="width:200px"><span class="end">Красногорск</span> <span>12 км от МКАД, Новорижское</span></p></main>`,
        `<style>.meta{display:flex;flex-wrap:wrap;width:200px;gap:0 4px;list-style:none;margin:0;padding:0}.meta .a{width:200px}
        .meta li+li::before{content:"·\\00a0"}.list li::before{content:"— "}.end::after{content:" ·"}</style>`,
      ),
    });
  }, 30_000);
  afterAll(() => fx?.stop());

  it('crumbs: крошка под sticky-шапкой — код 1', async () => {
    const r = await cli('crumbs', fx.base, '/crumbs-bad/', '--sizes', '320x256');
    expect(r.code).toBe(1);
    expect(r.stdout).toMatch(/\[crumbs\] крошка «Проекты» y=\d+ выше низа шапки \d+/);
    expect(r.stdout).toMatch(/\[crumbs\] фокус на «Проекты» перекрыт: видно \d из 3 точек/);
  }, 120_000);
  it('cells: подпись в 24 px столбиком — код 1', async () => {
    const r = await cli('cells', fx.base, '/cells-bad/', '--widths', '360');
    expect(r.code).toBe(1);
    expect(r.stdout).toMatch(/✗ cells: ячеек < 60 зн\. — 2, выше 4 строк — 1/);
  }, 120_000);
  it('hyphen: перенос после дефиса — код 1', async () => {
    const r = await cli('hyphen', fx.base, '/hyphen-bad/', '--widths', '360', '--json', '/dev/stdout');
    expect(r.code).toBe(1);
    expect(r.stdout).toMatch(/\[hyphen\] «(Квартира-студия|пентхаус-резиденция)» в p/);
  }, 120_000);
  it('hyphen [sep-lead]: «·» первым в строке блока — код 1; в конце строки и первым в блоке — нет (просьба complex)', async () => {
    const r = await cli('hyphen', fx.base, '/sep-bad/', '--widths', '360', '--json', '/dev/stdout');
    expect(r.code).toBe(1);
    const errs = (JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))) as { errors: string[] }).errors;
    expect(errs).toEqual([expect.stringMatching(/^\[sep-lead\] «· 12 км от МКАД» в начале строки — span · 360x800 \/sep-bad\/$/)]);
  }, 120_000);
  it('hyphen [sep-lead]: «—», flex-wrap и ::before в начале строки — ошибки; ::before первым в блоке и ::after в конце — нет', async () => {
    const r = await cli('hyphen', fx.base, '/sep-more/', '--widths', '360', '--json', '/dev/stdout');
    expect(r.code).toBe(1);
    const errs = (JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))) as { errors: string[] }).errors;
    expect(errs).toEqual([
      '[sep-lead] «— IV кв. 2027» в начале строки — span · 360x800 /sep-more/',
      '[sep-lead] «· 12 км» в начале строки — span · 360x800 /sep-more/',
      '[sep-lead] «·» (::before) в начале строки — li.b · 360x800 /sep-more/',
    ]);
  }, 120_000);
  it('photocontrast: светлый текст на белом кадре — код 1, тёмный — 0', async () => {
    const bad = await cli('photocontrast', fx.base, '/hero-bad/', '--sizes', '1280x720');
    expect(bad.code).toBe(1);
    expect(bad.stdout).toMatch(/\[photocontrast\] «Окоём — дом с горизонтом» 16 px: p5 1\.\d\d < 4\.5/);
    const ok = await cli('photocontrast', fx.base, '/hero-ok/', '--sizes', '1280x720');
    expect(ok.stdout).toMatch(/✓ photocontrast: страниц × окон 1, участков на фото 1, ошибок 0/);
    const bar = await cli('photocontrast', fx.base, '/hero-bar/', '--sizes', '1280x720');
    expect(bar.stdout).toMatch(/✓ photocontrast: страниц × окон 1, участков на фото 0, ошибок 0/);
  }, 120_000);
  it('glyphs: шрифты репозитория и страница без шрифтов проекта — 0', async () => {
    const r = await cli('glyphs', fx.base, '/hyphen-bad/', '--widths', '360');
    expect(r.stdout).toMatch(/✓ glyphs: граней \d+, ошибок 0/);
  }, 120_000);
});
