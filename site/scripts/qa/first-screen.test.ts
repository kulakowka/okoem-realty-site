import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
import { context, launch } from './cli.mjs';
import { coordsDiag, judge, judgeBar, judgeHeader, probe, recordMotion, type Probe } from './first-screen-lib.mjs';
import { fixtureDist, page } from './fixture-dist.ts';

const run = promisify(execFile);
const box = (top: number, bottom: number, left = 16, right = 344) => ({ top, bottom, left, right });
/** Замер «всё хорошо» на 360×640; тесты портят по одному полю */
const good = (): Probe => ({
  vw: 360,
  vh: 640,
  scrollW: 360,
  h1: { ...box(120, 176), text: 'Квартира' },
  h1Count: 1,
  heroCta: { ...box(427, 483), visible: true },
  headerCta: null,
  bar: null,
  price: box(452, 480),
  lcp: { node: 'h1', matches: true, box: box(120, 176) },
  dz: { exists: true, nearH1: true, afterPrice: true },
  anims: [],
  revealInView: 0,
  header: null,
});
const lot = { t: 'T08', zhkPage: true, video: 0 };

describe('first-screen: вердикт инвариантов D98 п. 4', () => {
  it('хороший 1Э — без ошибок', () => expect(judge(good(), lot)).toEqual({ errors: [], warnings: [] }));
  it('◀ ниже окна: ошибка, если бара с CTA нет; бар с CTA спасает', () => {
    const m = { ...good(), heroCta: { ...box(600, 656), visible: true } };
    expect(judge(m, lot).errors).toEqual([expect.stringMatching(/^\[cta\] ◀ \[data-hero-cta\] 600–656 вне окна/)]);
    const withBar = { ...m, bar: { shown: true, top: 584, cta: { ...box(588, 636), visible: true }, price: false, fit: [] } };
    expect(judge(withBar, lot).errors).toEqual([]);
    expect(judge({ ...good(), heroCta: { ...box(624, 640), visible: true } }, lot).errors).toHaveLength(1); // низ > vh − 16
  });
  it('без ◀, бара и CTA шапки — ошибка', () =>
    expect(judge({ ...good(), heroCta: null }, lot).errors).toEqual(['[cta] нет ◀ [data-hero-cta], бара с CTA и CTA шапки в окне']));
  it('H1 ниже середины, два H1, нет H1', () => {
    expect(judge({ ...good(), h1: { ...box(330, 380), text: 'x' } }, lot).errors).toEqual(['[h1] верх H1 330 ниже середины окна 320']);
    expect(judge({ ...good(), h1Count: 2 }, lot).errors).toEqual(['[h1] H1 на странице: 2']);
    expect(judge({ ...good(), h1: null, h1Count: 0 }, lot).errors).toContain('[h1] нет H1');
  });
  it('лот: цены нет ни в 1Э, ни в баре', () => {
    const m = { ...good(), price: box(700, 728) };
    expect(judge(m, lot).errors).toEqual(['[price] цены [data-price] нет в 1Э (700–728) и в баре']);
    expect(judge({ ...m, bar: { shown: true, top: 584, cta: null, price: true, fit: [] } }, lot).errors).toEqual([]);
    expect(judge(m, { ...lot, t: 'T04' }).errors).toEqual([]); // не лот
  });
  it('LCP-узел вне 1Э — ошибка, не по templates.json — предупреждение', () => {
    const m = { ...good(), lcp: { node: 'img', matches: false, box: box(900, 1200) } };
    const j = judge(m, lot);
    expect(j.errors).toEqual(['[lcp] LCP-узел img вне 1Э (900–1200)']);
    expect(j.warnings).toEqual(['[lcp] LCP-узел img не по templates.json.lcp']);
  });
  it('Dz D89 п. 7: на лоте — после цены, на прочих /zhk/** — под H1; вне /zhk/ не проверяется', () => {
    expect(judge({ ...good(), dz: { exists: true, nearH1: true, afterPrice: false } }, lot).errors).toEqual([
      '[dz] Dz не сразу после цены (D89 п. 7: тот же блок, после [data-price])',
    ]);
    const t03 = { t: 'T03', zhkPage: true, video: 0 };
    expect(judge({ ...good(), price: null, dz: { exists: true, nearH1: false, afterPrice: null } }, t03).errors).toEqual([
      '[dz] Dz не под H1 в первом блоке (D89 п. 7)',
    ]);
    expect(judge({ ...good(), dz: { exists: false, nearH1: false, afterPrice: null } }, t03).errors).toEqual([
      '[dz] на /zhk/** нет Dz [data-disclaimer="zhk"] в main',
    ]);
    expect(judge({ ...good(), dz: { exists: false, nearH1: false, afterPrice: null } }, { ...t03, zhkPage: false }).errors).toEqual([]);
  });
  it('[motion-1e]: анимации, .reveal-on и /video/; [overflow]', () => {
    const j = judge({ ...good(), anims: ['h1 fade'], revealInView: 2, scrollW: 380 }, { ...lot, video: 1 });
    expect(j.errors).toEqual([
      '[motion-1e] анимация в 1Э с начала загрузки: h1 fade',
      '[motion-1e] .reveal-on в 1Э: 2',
      '[motion-1e] запросов к /video/ без клика: 1',
      '[overflow] scrollWidth 380 > 360',
    ]);
  });
  it('[bar-fit], [header-fit], координаты', () => {
    expect(
      judgeBar({ ...good(), bar: { shown: true, top: 584, cta: null, price: false, fit: ['a.bar__cta «Записаться» 140 > 120'] } }),
    ).toEqual(['[bar-fit] a.bar__cta «Записаться» 140 > 120']);
    const header = { height: 96, expect: 72, overflow: 12, overlaps: ['a ↔ b (8 px)'], wrapped: [], phone: { visible: false, text: '+7' } };
    expect(judgeHeader({ ...good(), header }, { fit: true, phone: true })).toEqual([
      '[header-fit] ряд шапки шире на 12 px',
      '[header-fit] высота шапки 96 > --header-h 72',
      '[header-fit] перекрытие a ↔ b (8 px)',
      '[header-fit] номер текстом не виден в шапке',
    ]);
    expect(coordsDiag(good(), { h1: 120, cta: 380, price: 452 })).toEqual(['cta: Y 427 вместо 380 (+47)']);
  });
});

describe('first-screen: замер в браузере на нарочно сломанных страницах', () => {
  let browser: Browser;
  // общая машина (load 80+): запуск и закрытие Chrome — до минуты (просьба синхронизации, dc08b67)
  beforeAll(async () => {
    browser = await launch();
  }, 90_000);
  afterAll(() => browser?.close(), 90_000);

  const measure = async (html: string, w = 360, h = 640, wait = 300) => {
    const ctx = await context(browser, w, h, { reducedMotion: 'no-preference' });
    await ctx.addInitScript(recordMotion);
    const p = await ctx.newPage();
    await p.goto(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`, { waitUntil: 'load' });
    await p.waitForTimeout(wait);
    const m = await p.evaluate(probe, { lcpSel: 'h1', waitLcp: 100 });
    await ctx.close();
    return m;
  };
  const css = `<style>body{margin:0;font:16px/1.5 sans-serif}.mobile-bar{position:fixed;inset:auto 0 0;display:block}.bar__row{display:grid;grid-template-columns:64px 1fr}
    .bar__cta{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@keyframes f{to{opacity:.5}}.anim{animation:f 10s infinite}</style>`;

  it('бар с обрезанной подписью, анимация в 1Э, CTA за окном, Dz не под H1', async () => {
    const m = await measure(
      page(
        `${css}<nav class="mobile-bar"><div class="bar__row"><a class="bar__slot">Звонок</a><a class="btn btn--primary bar__cta">Записаться на показ квартиры прямо сейчас</a></div></nav>
        <main><section><h1 class="anim">Квартира № 118</h1><p style="height:900px">текст</p><a data-hero-cta href="#">Выбрать</a></section>
        <section><p class="disclaimer" data-disclaimer="zhk">СЗ</p></section></main>`,
      ),
    );
    expect(judgeBar(m)).toEqual([
      expect.stringMatching(/^\[bar-fit\] a\.btn\.btn--primary «Записаться на показ[^»]*» \d+ > \d+ \(многоточие\)$/),
    ]);
    const j = judge(m, { t: 'T03', zhkPage: true, video: 0 });
    expect(j.errors).toEqual(
      expect.arrayContaining([
        '[dz] Dz не под H1 в первом блоке (D89 п. 7)',
        expect.stringMatching(/^\[motion-1e\] анимация в 1Э с начала загрузки: h1\.anim (?:f|@keyframes f)$/),
      ]),
    );
    expect(m.heroCta?.top).toBeGreaterThan(640);
    expect(m.bar?.shown).toBe(true); // ◀ за окном, но бар с CTA виден — [cta] не падает
    expect(j.errors.some((e) => e.startsWith('[cta]'))).toBe(false);
  }, 20_000);

  it('[motion-1e]: вход 600 мс на load виден и через 1 с (CSS и WAAPI); scroll-driven — не вход (ревью qa r1 P1-18)', async () => {
    const m = await measure(
      page(`<style>@keyframes up{from{opacity:0}}h1{animation:up .6s}@keyframes sd{to{opacity:.9}}.sd{animation:sd linear;animation-timeline:view()}</style>
        <main><h1>Квартира</h1><p class="lede">Лид</p><p class="sd">прокрутка</p></main>
        <script>document.querySelector('.lede').animate([{ opacity: 0 }, { opacity: 1 }], 500)</script>`),
      360,
      640,
      1000,
    );
    expect(m.anims.sort()).toEqual(['h1 @keyframes up', 'p.lede animate(opacity)']);
  }, 20_000);

  it('шапка: перенос пункта и перекрытие; номер скрыт', async () => {
    const m = await measure(
      page(`<style>body{margin:0;font:16px/20px sans-serif}.hdr{display:flex;width:400px;gap:0}.hdr__item{width:60px}.hdr__phone{display:none}
        .x{margin-left:-30px}</style><header class="site-header"><div class="hdr"><a class="hdr__logo">Окоём</a>
        <a class="hdr__item">О компании и проекте</a><a class="hdr__item x">Акции</a><a class="hdr__phone">+7 495</a></div></header><main><h1>Т</h1></main>`),
      1280,
      720,
    );
    const e = judgeHeader(m, { fit: true, phone: true });
    expect(e).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^\[header-fit\] перенос a\.hdr__item «О компании и проекте» — \d строки$/),
        expect.stringMatching(/^\[header-fit\] перекрытие a\.hdr__item ↔ a\.hdr__item\.x/),
        '[header-fit] номер текстом не виден в шапке',
      ]),
    );
  }, 20_000);

  it('CLI: хорошая страница — 0, сломанная — код 1 и [h1], [cta]', async () => {
    const ok = page(`<main><section><h1>Дом с горизонтом</h1><a data-hero-cta href="/">Выбрать квартиру</a></section></main>`);
    const bad = page(`<main><div style="height:700px"></div><section><h1>Низко</h1></section></main>`);
    const fx = await fixtureDist({ '/qa-ok/': ok, '/qa-bad/': bad }); // URL вне templates.json — не pending
    try {
      const cli = ['scripts/qa/first-screen.mjs', fx.base, '--viewports', '360x640'];
      await expect(run(process.execPath, [...cli, '/qa-ok/'])).resolves.toBeTruthy();
      const r = await run(process.execPath, [...cli, '/qa-bad/']).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/✗ 360x640 \/qa-bad\/ \/qa-bad\/ — \[cta\] нет ◀.*\[h1\] верх H1 \d+ ниже середины/);
    } finally {
      await fx.stop();
    }
  }, 60_000);
});
