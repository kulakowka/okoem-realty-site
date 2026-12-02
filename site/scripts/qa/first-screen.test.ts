import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
import { context, launch } from './cli.mjs';
import {
  coordsDiag,
  dialogVerdict,
  judge,
  judgeBar,
  judgeHeader,
  judgeLength,
  lengthGrowth,
  lengthTargets,
  probe,
  recordMotion,
  type Probe,
} from './first-screen-lib.mjs';
import { fixtureDist, page } from './fixture-dist.ts';
import { keyOf } from './known.mjs';

const run = promisify(execFile);
const box = (top: number, bottom: number, left = 16, right = 344) => ({ top, bottom, left, right });
/** Замер «всё хорошо» на 360×640; тесты портят по одному полю */
const good = (): Probe => ({
  vw: 360,
  vh: 640,
  scrollW: 360,
  docH: 6_000,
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

describe('first-screen: [page-length] и [dialog] (ревью qa r2 P1-2, P2-5)', () => {
  it('[page-length] 20 §20.25 п. 11: норма по шаблону, ключ без замера, замер — предупреждением', () => {
    const at = (t: string | null, docH: number) => judgeLength({ ...good(), docH }, t);
    expect(at('T01', 18_000)).toEqual({ errors: [], warnings: [] }); // ровно норма (D145)
    expect(at('T01', 17_174)).toEqual({ errors: [], warnings: [] }); // замер интеграции r2
    expect(at('T01', 19_800)).toEqual({
      errors: ['[page-length] T01 на 360: длина больше 18 000 px'],
      warnings: ['[page-length] T01 на 360: 19 800 px (+10 %, норма 18 000)'],
    });
    expect(at('T03', 18_001).errors).toEqual(['[page-length] T03 на 360: длина больше 18 000 px']);
    expect(at('T08', 11_309).errors).toEqual(['[page-length] T08 на 360: длина больше 11 000 px']);
    expect(at('T08t', 8_635).errors).toHaveLength(0);
    expect(at('T08t', 11_001).errors).toHaveLength(1);
    expect(at('T07', 20_000).errors).toEqual([]); // нормы нет
    expect(at(null, 20_000).errors).toEqual([]);
  });
  it('[dialog]: до сдачи convert — предупреждения, после — ошибки; кнопка вне окна — всегда ошибка', () => {
    const closed = { opened: 'closed' as const };
    expect(dialogVerdict(closed, { convert: false })).toEqual({
      errors: [],
      warnings: ['[dialog] #lead не открылся по команде (convert ещё не сдан)'],
    });
    expect(dialogVerdict(closed, { convert: true })).toEqual({ errors: ['[dialog] #lead не открылся по команде'], warnings: [] });
    expect(dialogVerdict({ opened: 'open', btn: null }, { convert: true }).errors).toEqual([
      '[dialog] в #lead нет кнопки отправки формы viewing',
    ]);
    expect(dialogVerdict({ opened: 'open', btn: { top: 600, bottom: 656, vh: 640 } }, { convert: false }).errors).toEqual([
      '[dialog] кнопка формы показа 600–656 вне окна 640',
    ]);
    expect(dialogVerdict({ opened: 'open', btn: { top: 560, bottom: 608, vh: 640 } }, { convert: true })).toEqual({
      errors: [],
      warnings: [],
    });
    expect(dialogVerdict({ opened: 'no-trigger', link: true }, { convert: true })).toEqual({ errors: [], warnings: [] });
    expect(dialogVerdict({ opened: 'no-trigger', link: false }, { convert: true }).errors).toHaveLength(1);
    // форма показа на самой странице (/zapis-na-prosmotr/, интеграция r1: 2 ложных ✗) — проверять нечего
    expect(dialogVerdict({ opened: 'no-trigger', link: false, inPage: true }, { convert: true })).toEqual({ errors: [], warnings: [] });
    expect(dialogVerdict({ opened: 'no-trigger', link: false, inPage: false }, { convert: true }).errors).toHaveLength(1);
    // кнопка выше окна (прокрутка диалога уехала) — тоже вне окна (мутант без `top < 0`)
    expect(dialogVerdict({ opened: 'open', btn: { top: -4, bottom: 44, vh: 640 } }, { convert: true }).errors).toEqual([
      '[dialog] кнопка формы показа -4–44 вне окна 640',
    ]);
  });
  it('храповик [page-length] с величиной (ревью qa r3 P2-3): рост сверх max + 2 % — ошибка, запись без max — ошибка', () => {
    const e = '[page-length] T01 на 360: длина больше 15 500 px · 360x640 T01 /';
    const known = { [keyOf(e)]: { zone: 'core', n: 1, max: 14_703 } };
    expect(lengthGrowth([e], 14_703, known, keyOf)).toEqual([]);
    expect(lengthGrowth([e], 14_997, known, keyOf)).toEqual([]); // ровно +2 %
    expect(lengthGrowth([e], 14_998, known, keyOf)).toEqual([
      '[page-length] T01 на 360: длина 14 998 px > записанных 14 703 + 2 % · 360x640 T01 /',
    ]);
    expect(lengthGrowth([e], 30_000, { [keyOf(e)]: { zone: 'core', n: 1 } }, keyOf)).toEqual([
      '[page-length] запись known.json без max — храповик без величины · 360x640 T01 /',
    ]);
    expect(lengthGrowth([e], 30_000, {}, keyOf)).toEqual([]); // не известна — ошибку даёт judgeLength
  });
  it('[page-length] сверх эталонов (ревью qa r3 P2-2): T03 каждого ЖК и самые длинные лоты каждого ЖК × тип', () => {
    const html = (text: string, sections = 1) => `<main>${'<section>'.repeat(sections)}<p>${text}</p></main>`;
    const dirs: Record<string, { url: string; html: string }[]> = {
      '/zhk/tz/kvartira/': [
        { url: '/zhk/tz/kvartira/k1-1/', html: html('a'.repeat(100)) },
        { url: '/zhk/tz/kvartira/k1-2/', html: html('a'.repeat(100), 4) },
        { url: '/zhk/tz/kvartira/k1-3/', html: html('a'.repeat(3000)) },
      ],
      '/zhk/sg/taunhaus/': [{ url: '/zhk/sg/taunhaus/t1-1/', html: html('x') }],
    };
    expect(lengthTargets(['tz', 'sg'], (d) => dirs[d] ?? [], { top: 2 })).toEqual([
      '/zhk/tz/',
      '/zhk/tz/kvartira/k1-3/',
      '/zhk/tz/kvartira/k1-2/',
      '/zhk/sg/',
      '/zhk/sg/taunhaus/t1-1/',
    ]);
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

  it('CLI: [page-length] на 360×640 у сданного T01 и [dialog] при сданном convert (фикстура)', async () => {
    const long = page(`<main><section><h1>Главная</h1><a data-hero-cta href="/">Выбрать</a></section><div style="height:18500px"></div>
      <button type="button" commandfor="lead" command="show-modal" value="viewing">Записаться</button><dialog id="lead"><p>заглушка</p></dialog></main>`);
    const fx = await fixtureDist({ '/': long });
    const env = { ...process.env, QA_DELIVERED: 'T01,T27:kontakty,T27:zapis-na-prosmotr,T27:partneram,T29:spasibo' };
    try {
      const r = await run(process.execPath, ['scripts/qa/first-screen.mjs', fx.base, '--viewports', '360x640', '/'], { env }).catch(
        (e) => e,
      );
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/✗ 360x640 T01 \/ — .*\[page-length\] T01 на 360: длина больше 18 000 px/);
      expect(r.stdout).toMatch(/\[dialog\] (?:#lead не открылся|в #lead нет кнопки отправки)/);
    } finally {
      await fx.stop();
    }
  }, 120_000);

  it('CLI: хорошая страница — 0, сломанная — код 1 и [h1], [cta]', async () => {
    // хорошая — с формой показа на странице (как /zapis-na-prosmotr/): после сдачи convert без неё, ◇ и ссылки — [dialog]
    // (интеграция r1: тест держался за pending convert в живом templates.json)
    const ok = page(`<main><section><h1>Дом с горизонтом</h1><a data-hero-cta href="/">Выбрать квартиру</a></section>
      <form><input type="hidden" name="lead" value="viewing page"><button>Записаться</button></form></main>`);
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
  }, 120_000);

  it('CLI --engine webkit (ревью r1 mobile P2-11): окно с префиксом «webkit», [overflow] страницы шире 320', async () => {
    const wide = page(`<main><section><h1>Дом</h1><a data-hero-cta href="/">Выбрать</a></section>
      <div style="width:340px;height:10px"></div><form><input type="hidden" name="lead" value="viewing page"><button>Записаться</button></form></main>`);
    const fx = await fixtureDist({ '/qa-wide/': wide });
    try {
      const r = await run(process.execPath, [
        'scripts/qa/first-screen.mjs',
        fx.base,
        '--engine',
        'webkit',
        '--viewports',
        '320x568',
        '/qa-wide/',
      ]).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/✗ webkit 320x568 \/qa-wide\/ \/qa-wide\/ — .*\[overflow\] scrollWidth 34\d > 320/);
    } finally {
      await fx.stop();
    }
  }, 120_000);
});
