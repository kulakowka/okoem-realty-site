import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { judge, median, windowInp, windowLoaf } from './inp-lib.mjs';
import { SCENARIO_IDS, SCENARIOS, scenariosFor } from '../../e2e/scenarios.ts';
import { fixtureDist, page } from './fixture-dist.ts';

const run = promisify(execFile);

describe('inp: окно сценария и вердикт', () => {
  it('медиана', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it('INP окна — максимум по interactionId, начатым после t0; без взаимодействий — null', () => {
    const ev = [
      { id: 1, start: 50, duration: 300 }, // до окна (pre-шаг)
      { id: 2, start: 120, duration: 40 },
      { id: 2, start: 121, duration: 72 },
      { id: 3, start: 400, duration: 64 },
      { id: 0, start: 500, duration: 400 }, // не взаимодействие (mousemove)
    ];
    expect(windowInp(ev, 100)).toBe(72);
    expect(windowInp(ev, 1000)).toBeNull();
    const frames = [
      { start: 10, duration: 200 },
      { start: 105, duration: 60 }, // задачи CDP до касания — кончились до события
      { start: 150, duration: 38 },
    ];
    expect(windowLoaf(frames, 100)).toBe(60); // прокрутка: все кадры окна
    expect(windowLoaf(frames, 100, [{ id: 7, start: 170, duration: 20 }])).toBe(38);
    // отложенный кадр ответа (перерисовка после popstate, +120 мс) — в счёт; до первого события — нет
    expect(windowLoaf([...frames, { start: 300, duration: 57 }], 100, [{ id: 7, start: 170, duration: 20 }])).toBe(57);
    // кадр позже хвоста ответа (событие кончилось на 190, хвост 500) — не ответ
    expect(windowLoaf([...frames, { start: 700, duration: 80 }], 100, [{ id: 7, start: 170, duration: 20 }])).toBe(38);
    // взаимодействия в окне нет — 0 (не кадры до него)
    expect(windowLoaf(frames, 100, [{ id: 0, start: 170, duration: 20 }])).toBe(0);
  });
  it('пороги INP 100 и LoAF 50 — по медиане прогонов', () => {
    expect(
      judge(
        'chip-2k',
        [
          { inp: 80, loaf: 20 },
          { inp: 140, loaf: 60 },
          { inp: 90, loaf: 30 },
        ],
        { inp: true },
      ),
    ).toEqual({
      inp: 90,
      loaf: 30,
      errors: [],
    });
    expect(judge('chip-2k', [{ inp: 180, loaf: 70 }], { inp: true }).errors).toEqual([
      '[inp] chip-2k: INP 180 мс > 100 (медиана 1)',
      '[loaf] chip-2k: LoAF 70 мс > 50 (медиана 1)',
    ]);
    expect(judge('scroll:T01', [{ inp: null, loaf: 10 }], { inp: false }).errors).toEqual([]);
    expect(judge('more-24', [{ inp: null, loaf: 10 }], { inp: true }).errors).toEqual([
      '[inp] more-24: взаимодействие не зафиксировано (Event Timing)',
    ]);
  });
  it('сценарии: id из 60 §60.15.3, INP-эталоны §6.1, предусловия существуют', () => {
    expect(SCENARIOS.map((s) => s.id)).toEqual([...SCENARIO_IDS]);
    expect(Object.fromEntries(SCENARIOS.filter((s) => s.inp).map((s) => [s.id, s.inp]))).toEqual({
      'filter-open': 'T15',
      'chip-2k': 'T15',
      'show-n': 'T15',
      'more-24': 'T15',
      'chess-cell': 'T09k', // самая тяжёлая шахматка ТЗ К4 (ревью qa r1 P2-13)
      'calc-slider': 'T18:semeynaya-ipoteka',
      'plan-open': 'T08:free',
    });
    for (const s of SCENARIOS) for (const p of s.pre ?? []) expect(SCENARIO_IDS).toContain(p);
    // у каждого сценария — зона-владелец хука из zones.json (skip чужого острова — до сдачи его зоны)
    const zones = Object.keys(JSON.parse(readFileSync(new URL('../zones.json', import.meta.url), 'utf8')));
    for (const s of SCENARIOS) expect(zones, s.id).toContain(s.owner);
    expect(scenariosFor('T08:free', 'T08').map((s) => s.id)).toEqual(['calc', 'plan-open', 'plan-zoom', 'form']);
    // inline-форма T27 (60 §60.14 «прочие ≤ 6: form»; ревью qa r1 P2-6) — по варианту: у карты сайта формы нет
    for (const k of ['T27:zapis-na-prosmotr', 'T27:kontakty', 'T27:partneram'])
      expect(scenariosFor(k, 'T27').map((s) => s.id)).toContain('form');
    expect(scenariosFor('T27:karta-sayta', 'T27').map((s) => s.id)).not.toContain('form');
  });
});

describe('inp: CLI на нарочно медленном обработчике', () => {
  const list = (busy: number) =>
    page(`<main><div data-lot>1</div><button type="button">Показать ещё 24</button></main>
      <script>document.querySelector('button').addEventListener('click',()=>{const t=performance.now();while(performance.now()-t<${busy}){}
      const d=document.createElement('div');d.setAttribute('data-lot','');d.textContent='2';document.querySelector('main').prepend(d)})</script>`);
  // Под нагрузкой машины (12 зон) тривиальный клик при CPU × 4 занимает 40–90 мс: «хороший» пример сравниваем с плохим,
  // а не с порогом — иначе тест мерил бы загрузку машины, а не гейт
  it('more-24: обработчик 300 мс — [inp] и [loaf], код 1; без задержки — INP заметно меньше', async () => {
    const fx = await fixtureDist({ '/qa-ok/': list(0), '/qa-bad/': list(300) });
    const env = { ...process.env, LH_LOCK: join(tmpdir(), `okoem-inp-test-${process.pid}.lock`) }; // не ждать чужой LH
    const inpOf = (out: string) => Number(/INP (\d+) мс/.exec(out)?.[1]);
    try {
      const cli = ['scripts/qa/inp.mjs', fx.base, 'more-24', '--runs', '1'];
      const ok = await run(process.execPath, [...cli, '--url', '/qa-ok/'], { env }).catch((e) => e);
      expect(ok.stdout).toMatch(/more-24 · \/qa-ok\/ \/qa-ok\/ — INP \d+ мс/); // порог не проверяем: под нагрузкой и пустой клик > 100
      const r = await run(process.execPath, [...cli, '--url', '/qa-bad/'], { env }).catch((e) => e);
      expect(r.code).toBe(1);
      expect(r.stdout).toMatch(/\[inp\] more-24: INP \d{3,} мс > 100/);
      expect(r.stdout).toMatch(/\[loaf\] more-24: LoAF \d{3,} мс > 50/);
      expect(r.stdout).toMatch(/ · pointer .*button/); // подпись web-vitals у провала
      expect(inpOf(r.stdout)).toBeGreaterThan(inpOf(ok.stdout) + 200);
    } finally {
      await fx.stop();
    }
  }, 120_000);

  // интеграция r2: после scrollIntoView раскладка сдвигает кнопку (content-visibility соседей + якорь прокрутки) —
  // касание по рамке до сдвига шло мимо, more-24 падал по таймауту 5 с. Обработчик 30 мс — взаимодействие длиннее порога
  // Event Timing 16 мс при любой загрузке машины (пустой клик в полном vitest не попадал в замер)
  it('more-24: кнопка уезжает на 64 px после прокрутки — касание по рамке после покоя, замер есть', async () => {
    const shift = page(`<main style="overflow-anchor:none"><div data-lot>1</div><div id="gap" style="height:2400px"></div>
      <button type="button" style="height:48px">Показать ещё 24</button><div style="height:1200px"></div></main>
      <script>addEventListener('scroll',()=>setTimeout(()=>{document.getElementById('gap').style.height='2464px'},30),{once:true});
      document.querySelector('button').addEventListener('click',()=>{const t=performance.now();while(performance.now()-t<30){}const d=document.createElement('div');d.setAttribute('data-lot','');d.textContent='2';document.querySelector('main').prepend(d)})</script>`);
    const fx = await fixtureDist({ '/qa-shift/': shift });
    const env = { ...process.env, LH_LOCK: join(tmpdir(), `okoem-inp-test-${process.pid}.lock`) };
    try {
      const r = await run(process.execPath, ['scripts/qa/inp.mjs', fx.base, 'more-24', '--runs', '1', '--url', '/qa-shift/'], {
        env,
      }).catch((e) => e);
      expect(r.stdout).toMatch(/more-24 · \/qa-shift\/ \/qa-shift\/ — INP \d+ мс/);
      expect(r.stdout).not.toMatch(/ошибка|Timeout/);
    } finally {
      await fx.stop();
    }
  }, 120_000);
});
