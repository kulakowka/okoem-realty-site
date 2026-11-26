import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { adTargets, G1, groupOf, hasAdHtml, judgeAd, pagesWithAd, PHRASES, STATES } from './ad-area.mjs';
import { loadTemplates } from './templates.mjs';
import { page } from './fixture-dist.ts';

const run = promisify(execFile);
const warn = (h: number, extra = {}) => ({
  w: 328,
  h,
  inner: 328,
  padTop: 6,
  padBottom: 6,
  textH: h * 0.8,
  minH: 'auto',
  text: PHRASES[0],
  ...extra,
});
const sec = (h: number, warns: ReturnType<typeof warn>[]) => ({ kind: 'mortgage', w: 360, h, warns, text: PHRASES.join(' ') });

describe('ad-area: правило 5 % (70 §70.4.6)', () => {
  it('группы токена: s < 37.5em ≤ m < 64em ≤ l', () => expect([360, 390, 768, 1280, 1440].map(groupOf)).toEqual(['s', 's', 'm', 'l', 'l']));
  it('секция 1 000 px, полосы по 60 px — 5,8 %: без ошибок', () => expect(judgeAd(sec(1000, [warn(60), warn(60)]), 360)).toEqual([]));
  it('мелкая полоса, узкая, с полями, с min-block-size, высокая секция — ошибки', () => {
    // D132: худшее состояние на 360 — ≤ 2 500 (было 1 400)
    expect(judgeAd(sec(2400, [warn(140), warn(140)]), 360)).toEqual([]);
    const e = judgeAd(sec(2600, [warn(40), warn(80, { w: 300, padTop: 16, textH: 40, minH: '80px' })]), 360);
    expect(e).toEqual([
      '[ad-area] mortgage: секция 2600 px > 2500 на 360',
      expect.stringMatching(/^\[ad-area\] mortgage \.ad-warn 1 «Изучите.*»: 1\.4 % площади секции < 5 %$/),
      expect.stringMatching(/^\[ad-area\] mortgage \.ad-warn 2 .*: 2\.6 % площади секции < 5 %$/),
      expect.stringMatching(/ширина 300 < 328 \(во всю ширину\)$/),
      expect.stringMatching(/padding-block 16 > 12$/),
      expect.stringMatching(/текст 50 % высоты полосы < 70 %$/),
      expect.stringMatching(/min-block-size 80px \(полосу заполняет текст\)$/),
    ]);
  });
  it('у mortgage обе фразы и две полосы', () => {
    const s = { ...sec(1000, [warn(60)]), text: PHRASES[0] };
    expect(judgeAd(s, 390)).toEqual([
      `[ad-area] mortgage: нет фразы «${PHRASES[1]}» (70 §70.4.6)`,
      '[ad-area] mortgage: полос .ad-warn 1 < 2',
    ]);
  });
});

describe('ad-area: CLI --dist на нарочно сломанной секции', () => {
  const css = `<style>body{margin:0;font:16px/24px sans-serif}section{padding:16px}.ad-warn{margin:0;padding:6px 0;font:600 12px/16px sans-serif}</style>`;
  const raschet = (fill: string) =>
    page(`${css}<main><section id="raschet" data-ad="mortgage"><p style="height:${fill}">Полная стоимость кредита …</p>
      <p class="ad-warn">${PHRASES[0]}</p><p class="ad-warn">${PHRASES[1]}</p></section></main>`);
  it('страница без [data-ad] не проверяется; мелкие полосы — код 1', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-ad-'));
    try {
      for (const [p, html] of Object.entries({ '': page('<main><h1>Главная</h1></main>'), 'kak-kupit/ipoteka/': raschet('900px') })) {
        mkdirSync(join(dir, p), { recursive: true });
        writeFileSync(join(dir, p, 'index.html'), html);
      }
      writeFileSync(join(dir, '404.html'), page('<h1>404</h1>'));
      expect(pagesWithAd(dir)).toEqual(['/kak-kupit/ipoteka/']);
      const r = await run(process.execPath, ['scripts/qa/ad-area.mjs', '--dist', dir, '--all']).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(
        /✗ \[ad-area\] mortgage \.ad-warn 1 «Изучите все условия кредита[^»]*»: [0-4]\.\d % площади секции < 5 % · 360 \/kak-kupit\/ipoteka\//,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});

describe('ad-area: цели по умолчанию — эталоны с расчётом и Г1 (ревью qa r1 P1-20)', () => {
  // pending — из списка, а не из живого templates.json: интегратор снимает pending (64ccaeb), тест не должен краснеть
  it('T07, T08, T08t, T18 из templates.json + Г1; Г1 pending, пока pending T23a', () => {
    const live = loadTemplates();
    const t = adTargets(live);
    expect([...new Set(t.map((x) => x.t))]).toEqual(['T07', 'T08', 'T08t', 'T18', 'T23a']);
    expect(t.at(-1)).toMatchObject({ key: 'Г1', url: G1, t: 'T23a', pending: live.some((e) => e.t === 'T23a' && e.pending) });
    const withT23a = (pending: boolean) => live.map((e) => (e.t === 'T23a' ? { ...e, pending } : { ...e, pending: false }));
    expect(adTargets(withT23a(true)).at(-1)?.pending).toBe(true);
    expect(adTargets(withT23a(false)).at(-1)?.pending).toBe(false);
    // T23a нет в списке — Г1 ждёт сдачи
    expect(adTargets(live.filter((e) => e.t !== 'T23a')).at(-1)?.pending).toBe(true);
  });
  it('плюс любой эталон, чья страница несёт section[data-ad] (ревью qa r1 P2-19): тизер расчёта на T03 — в целях', () => {
    const t = adTargets(loadTemplates(), (e) => e.url === '/zhk/tihiy-zaton/');
    expect(t.filter((x) => x.t === 'T03').map((x) => x.url)).toEqual(['/zhk/tihiy-zaton/']);
    expect(hasAdHtml('<section class="s" data-ad="installment">')).toBe(true);
    expect(hasAdHtml('<section data-adx="mortgage">')).toBe(false);
    // ставки акции и сравнения — не расчёт: цели правила 5 % — только mortgage и installment (мутант «любой data-ad»)
    expect(hasAdHtml('<section class="s" data-ad="offer">')).toBe(false);
    expect(hasAdHtml('<section data-ad="compare">')).toBe(false);
    expect(hasAdHtml('<div data-ad="mortgage">')).toBe(false);
  });
  it('сданный эталон без страницы и без section[data-ad] — ошибки; pending без страницы — пропуск', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-ad-'));
    try {
      writeFileSync(join(dir, 'index.html'), page('<main><h1>Главная</h1></main>'));
      mkdirSync(join(dir, 'kak-kupit', 'semeynaya-ipoteka'), { recursive: true });
      writeFileSync(join(dir, 'kak-kupit', 'semeynaya-ipoteka', 'index.html'), page('<main><h1>Семейная</h1></main>'));
      // фикстура списка эталонов (QA_TEMPLATES): T18 и T23a pending — исход не зависит от живого templates.json
      const tpl = join(dir, 'templates.json');
      const live = loadTemplates();
      const fx = live.filter((e) => e.t === 'T18' || e.t === 'T23a').map(({ key: _k, ...e }) => ({ ...e, pending: true }));
      expect(fx.filter((e) => e.t === 'T18').map((e) => e.url)).toEqual(
        expect.arrayContaining(['/kak-kupit/rassrochka/', '/kak-kupit/semeynaya-ipoteka/']),
      );
      writeFileSync(tpl, JSON.stringify(fx));
      const env = { ...process.env, QA_TEMPLATES: tpl };
      const r = await run(process.execPath, ['scripts/qa/ad-area.mjs', '--dist', dir], {
        env: { ...env, QA_DELIVERED: 'T18' },
      }).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/✗ \[ad-area\] T18:rassrochka \/kak-kupit\/rassrochka\/: сдан, нет в dist/);
      expect(r.stdout).toMatch(/✗ \[ad-area\] T18:semeynaya-ipoteka \/kak-kupit\/semeynaya-ipoteka\/: нет section\[data-ad\] · 360/);
      // Г1 pending (T23a не сдан) — без страницы не ошибка
      expect(r.stdout).not.toMatch(/Г1 .*сдан, нет в dist/);
      const p = await run(process.execPath, ['scripts/qa/ad-area.mjs', '--dist', dir], { env: { ...env, QA_DELIVERED: '' } });
      expect(p.stdout).toMatch(/\(pending, диагностика\)/);
      expect(p.stdout).not.toMatch(/rassrochka.*сдан, нет в dist/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);
});

describe('ad-area: худшее состояние — вводом, предусловие «два договора» (ревью qa r2 P0-12)', () => {
  // остров-макет: цена > 12 млн при «Семейной» — второй договор k1 и длинный расчёт (полосы < 5 %);
  // grow=false — остров «ломается»: второй договор не появляется (состояние не достигнуто)
  const calcPage = (grow: boolean) =>
    page(`<style>body{margin:0;font:16px/24px sans-serif}section{padding:16px}.ad-warn{margin:0;padding:6px 0;font:600 12px/16px sans-serif}
      [data-slot="k1"] p{height:1200px}</style>
      <main><section id="raschet" data-ad="mortgage"><mortgage-calc data-load="intent">
        <label><input type="radio" name="m-prog" value="market">Рыночная</label>
        <label><input type="radio" name="m-prog" value="family" checked>Семейная</label>
        <label><input type="radio" name="m-children" value="1">1</label><label><input type="radio" name="m-children" value="2" checked>2</label>
        <input type="text" name="m-price" value="11 767 460"><input type="range" name="m-down" min="20" max="90" value="30">
      </mortgage-calc><div data-slot="k0"><p>Договор 1</p></div><div data-slot="k1" hidden><p>Договор 2</p></div>
      <p class="ad-warn">${PHRASES[0]}</p><p class="ad-warn">${PHRASES[1]}</p></section></main>
      <script>customElements.define('mortgage-calc', class extends HTMLElement { connectedCallback() {
        this.addEventListener('input', () => {
          const price = Number(this.querySelector('[name$="price"]').value.replace(/\\D/g, ''));
          const family = this.querySelector('[name$="prog"][value="family"]').checked;
          // кредит = цена × (1 − взнос): второй договор — сверх лимита семейной 12 млн; взнос влияет (ревью qa r1 P2-18:
          // мутант «взнос = максимум» давал бы кредит 2,5 млн — один договор)
          const down = Number(this.querySelector('[name$="down"]').value);
          document.querySelector('[data-slot="k1"]').hidden = !(${grow} && family && price * (1 - down / 100) > 12e6);
        });
      } });</script>`);
  const withDist = async (html: string, fn: (dir: string) => Promise<void>) => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-ad-'));
    try {
      writeFileSync(join(dir, 'index.html'), page('<main><h1>Главная</h1></main>'));
      writeFileSync(join(dir, '404.html'), page('<h1>404</h1>'));
      mkdirSync(join(dir, 'kak-kupit', 'semeynaya-ipoteka'), { recursive: true });
      writeFileSync(join(dir, 'kak-kupit', 'semeynaya-ipoteka', 'index.html'), html);
      await fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const cli = (dir: string) =>
    run(process.execPath, ['scripts/qa/ad-area.mjs', '--dist', dir, '/kak-kupit/semeynaya-ipoteka/'], {
      env: { ...process.env, QA_DELIVERED: 'T18' },
    }).catch((e) => e);
  it('состояния: SSR и две цены сверх лимита семейной (не hash: `down=0` вне грамматики)', () =>
    expect(STATES.map((s) => s.price ?? 0)).toEqual([0, 25_000_000, 60_000_000]));
  it('комбо достигнуто вводом цены: полосы < 5 % видны в состоянии combo, SSR — в норме', async () => {
    await withDist(calcPage(true), async (dir) => {
      const r = await cli(dir);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/✗ \[ad-area\] mortgage \.ad-warn 1 .*площади секции < 5 % · 360 T18:semeynaya-ipoteka combo/);
      expect(r.stdout).not.toMatch(/площади секции < 5 % · 360 T18:semeynaya-ipoteka ssr/);
      expect(r.stdout).not.toMatch(/не достигнуто/);
    });
  }, 180_000);
  it('второй договор не появился — ошибка «состояние не достигнуто», а не зелёный SSR', async () => {
    await withDist(calcPage(false), async (dir) => {
      const r = await cli(dir);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/✗ \[ad-area\] T18:semeynaya-ipoteka \/kak-kupit\/semeynaya-ipoteka\/: состояние «combo» .* не достигнуто/);
      expect(r.stdout).not.toMatch(/площади секции/);
    });
  }, 180_000);
});
