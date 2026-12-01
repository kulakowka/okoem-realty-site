import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { clsOf, domBudget, intentOf, intentTotal, isQuery, jsBudget, judge, kindOf, splitQuery, summarize } from './transfer-lib.mjs';
import { fixtureDist, page } from './fixture-dist.ts';

const run = promisify(execFile);
const O = 'https://localhost:4410';
const req = (path: string, bytes: number, phase: 'start' | 'scroll' | 'intent' = 'start', type = 'Other', mime = '') => ({
  url: path.startsWith('http') ? path : O + path,
  type,
  mime,
  bytes,
  phase,
});

describe('transfer: сводка и бюджеты 60 §60.14', () => {
  it('тип запроса — по типу CDP, MIME и пути', () => {
    expect(kindOf(req('/_astro/a.js', 1))).toBe('js');
    expect(kindOf(req('/fonts/o.woff2', 1, 'start', 'Font'))).toBe('font');
    expect(kindOf(req('/_astro/catalog.ab.json', 1, 'start', 'Fetch', 'application/json'))).toBe('json');
    expect(kindOf(req('/video/v1.x.h264-1080.mp4', 1, 'start', 'Media'))).toBe('video');
    expect(kindOf(req('/_astro/a.avif', 1, 'start', 'Image', 'image/avif'))).toBe('img');
  });
  it('старт = внешний JS фазы start + br инлайн; трафик без видео и намерений; сторонние хосты', () => {
    const s = summarize(
      [
        req('/', 20 * 1024, 'start', 'Document'),
        req('/_astro/frame.js', 3 * 1024, 'start', 'Script'),
        req('/_astro/island.js', 4 * 1024, 'intent', 'Script'),
        req('/fonts/o.woff2', 24 * 1024, 'start', 'Font'),
        req('/video/v.mp4', 900 * 1024, 'scroll', 'Media'),
        req('https://mc.yandex.ru/metrika/tag.js', 1024, 'start', 'Script'),
      ],
      O,
      1024,
    );
    expect(s.startJs).toBe(5); // 3 + 1 (метрика) + 1 инлайн
    expect(s.fonts).toBe(24);
    expect(s.traffic).toBe(48); // документ 20 + frame 3 + шрифт 24 + метрика 1
    expect(s.third).toEqual(['mc.yandex.ru']);
    expect(
      intentOf([req('/_astro/island.js', 4096, 'intent', 'Script'), req('/c.json', 2048, 'intent', 'Fetch', 'application/json')]),
    ).toEqual({
      js: 4,
      json: 2,
      files: { '/_astro/island.js': 4096 },
    });
    // только новые URL: повтор файла старта и повтор внутри намерения (навигация при выключенном кеше) — не в счёт
    expect(
      intentOf([
        req('/_astro/frame.js', 3072, 'start', 'Script'),
        req('/_astro/engine.js', 8192, 'start', 'Script'),
        req('/_astro/frame.js', 3072, 'intent', 'Script'),
        req('/_astro/engine.js', 8192, 'intent', 'Script'),
        req('/_astro/render.js', 2048, 'intent', 'Script'),
        req('/_astro/render.js', 2048, 'intent', 'Script'),
      ]),
    ).toEqual({ js: 2, json: 0, files: { '/_astro/render.js': 2048 } });
    // сумма намерений — без повторов: общий движок в двух холодных сценариях считается раз
    expect(
      intentTotal([
        { js: 14, files: { '/_astro/engine.js': 10 * 1024, '/_astro/a.js': 4 * 1024 } },
        { js: 12, files: { '/_astro/engine.js': 10 * 1024, '/_astro/b.js': 2 * 1024 } },
        { js: 3 },
      ]),
    ).toBe(19);
  });
  it('бюджеты по шаблону: старт T15 — 11, T18 и прочие — 6; ошибки по каждому правилу', () => {
    expect(jsBudget('T15')).toEqual([11, 8]);
    // заход с `?` — бюджеты T15, а не «прочие» 6/6 и 1000 (ревью qa r1 P1-2)
    expect(jsBudget('T15q')).toEqual([11, 8]);
    expect(domBudget('T15q')).toBe(1400);
    expect(jsBudget('T18')).toEqual([6, 6]);
    expect(jsBudget(null)).toEqual([6, 6]);
    const sum = { startJs: 7, startJson: 0, fonts: 71, traffic: 950, third: ['cdn.example'], byKind: {} };
    const j = judge({ t: 'T29e', form: 'mobile', dom: 1200, cls: 0.02, sum, intents: [{ id: 'form', js: 8.5, json: 0 }] });
    expect(j.errors).toEqual([
      '[js-start] 7.0 КБ > 6',
      '[fonts] 71.0 КБ > 70',
      '[traffic] до футера 950.0 КБ > 921.6 (без видео)',
      '[third-party] запрос на cdn.example',
      '[cls] 0.020 > 0.01 (загрузка и прокрутка до футера)',
      '[dom] 1200 узлов ≥ 1150 (бюджет 1000 + 15 %)',
      '[js-intent] form: 8.5 КБ > 8',
    ]);
    const warn = judge({
      t: 'T01',
      form: 'mobile',
      dom: 1450,
      cls: 0,
      sum: { ...sum, startJs: 9, fonts: 30, traffic: 100, third: [] },
      intents: [],
    });
    expect(warn).toEqual({ errors: [], warnings: ['[dom] 1450 узлов > 1400'] });
  });
  it('CLS — максимум окна сессии; сдвиги после ввода не считаются', () => {
    const s = (value: number, time: number, input = false) => ({ value, time, input });
    expect(clsOf([s(0.005, 100), s(0.004, 500), s(0.02, 3000, true), s(0.003, 4000)])).toBeCloseTo(0.009);
    expect(clsOf([s(0.004, 0), s(0.004, 900), s(0.004, 1800), s(0.004, 2700)])).toBeCloseTo(0.016); // разрывы < 1 с — одно окно
  });
});

describe('transfer: CLI на нарочно сломанной странице', () => {
  it('тяжёлый инлайн-JS, сторонний запрос и сдвиг макета — код 1', async () => {
    const noise = randomBytes(12 * 1024).toString('base64'); // не сжимается: ≈ 12 КБ br
    const bad = page(
      `<main id="main"><h1>Каталог</h1><p style="height:600px;background:#eee">Текст</p><img src="https://cdn.invalid/x.png" width="10" height="10" alt="">
       <script>var n='${noise}';setTimeout(()=>{const d=document.createElement('div');d.style.height='200px';document.getElementById('main').prepend(d)},300)</script>
       </main><footer>футер</footer>`,
    );
    const fx = await fixtureDist({ '/qa-bad/': bad, '/qa-ok/': page('<main><h1>Ок</h1></main><footer>ф</footer>') });
    try {
      const cli = ['scripts/qa/transfer.mjs', fx.base, '--form', 'mobile', '--no-intent'];
      await expect(run(process.execPath, [...cli, '/qa-ok/'])).resolves.toBeTruthy();
      const r = await run(process.execPath, [...cli, '/qa-bad/']).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/\[js-start\] \d+\.\d КБ > 6/);
      expect(r.stdout).toMatch(/\[third-party\] запрос на cdn\.invalid/);
      expect(r.stdout).toMatch(/\[cls\] 0\.\d+ > 0\.01/);
    } finally {
      await fx.stop();
    }
  }, 90_000);
});

describe('T15q: заход с ? (D46)', () => {
  it('JS сверх каркаса до тишины сети — намерение query, старт — каркас; JSON — в намерении', () => {
    const sum = { startJs: 17.7, startJson: 6.6, fonts: 40, traffic: 300, third: [], byKind: {} };
    const q = splitQuery(sum, 4.2);
    expect(q.sum.startJs).toBe(4.2);
    expect(q.intent).toEqual({ id: 'query', js: 17.7 - 4.2, json: 6.6 });
    expect(isQuery('T15q')).toBe(true);
    expect(isQuery('T15')).toBe(false);
    // опыт ревью на .builds/catalog: [js-start] 17,7 > 6 и [dom] 1216 ≥ 1150 — ложные; query ≤ 16 (D127)
    const j = judge({ t: 'T15q', form: 'mobile', dom: 1216, cls: 0, sum: q.sum, intents: [q.intent] });
    expect(j.errors).toEqual([]);
    expect(j.warnings).toEqual([]);
    const big = judge({ t: 'T15q', form: 'mobile', dom: 1216, cls: 0, sum: q.sum, intents: [{ id: 'query', js: 16.6, json: 6.6 }] });
    expect(big.errors).toEqual(['[js-intent] query: 16.6 КБ > 16']);
  });
});

describe('D127, D128: исключения бюджетов JS', () => {
  const sum = { startJs: 13.6, startJson: 4, fonts: 30, traffic: 300, third: [], byKind: {} };
  it('T29 с отметками — старт ≤ 14; T09 — старт ≤ 11; прочие — 6', () => {
    expect(jsBudget('T29')).toEqual([14, 6]);
    expect(jsBudget('T09')).toEqual([11, 7]);
    expect(judge({ t: 'T29', form: 'mobile', dom: 900, cls: 0, sum, intents: [] }).errors).toEqual([]);
    expect(judge({ t: 'T27', form: 'mobile', dom: 900, cls: 0, sum, intents: [] }).errors).toEqual(['[js-start] 13.6 КБ > 6']);
  });
  it('форма через #lead — ≤ 8 на любом шаблоне, не ниже бюджета шаблона (T01 — 15)', () => {
    const s = { ...sum, startJs: 5 };
    const form = (t: string, js: number) =>
      judge({ t, form: 'mobile', dom: 900, cls: 0, sum: s, intents: [{ id: 'form', js, json: 0 }] }).errors;
    expect(form('T08', 7.7)).toEqual([]);
    expect(form('T18', 8.2)).toEqual(['[js-intent] form: 8.2 КБ > 8']);
    expect(form('T01', 9.2)).toEqual([]);
    expect(form('T08', 6.1).length).toBe(0);
    expect(judge({ t: 'T08', form: 'mobile', dom: 900, cls: 0, sum: s, intents: [{ id: 'plan-open', js: 6.1, json: 0 }] }).errors).toEqual([
      '[js-intent] plan-open: 6.1 КБ > 6',
    ]);
  });
});
