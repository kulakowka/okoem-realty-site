// qa/overflow.mjs (гейты overflow-360 и layout [mid-word], шторки §6.7) — CLI на нарочно сломанных страницах через h2
// (ревью qa r1 P1-12): широкий блок, обрезка предком, шторка шире окна и шторка, что не открылась, разрыв слова, hyphens;
// ревью r1 mobile P2-11: [field-font], [seg-fill], [control-fit] (qa/fit-lib.mjs) и прогон WebKit (--engine webkit).
import { execFile } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fixtureDist, page } from './fixture-dist.ts';

const run = promisify(execFile);
type Out = { code?: number; stdout: string };
type Report = { checked: number; failed: number; bad: { w: number; url: string; problems: string[]; warns: string[] }[] };

/** overflow.mjs с отчётом --json: код, вывод и разобранный отчёт */
async function overflow(base: string, urls: string, widths: string, ...flags: string[]) {
  const json = join(tmpdir(), `okoem-overflow-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  const r: Out = await run(process.execPath, [
    'scripts/qa/overflow.mjs',
    base,
    urls,
    widths,
    '800',
    ...flags,
    '--jobs',
    '2',
    '--json',
    json,
  ]).catch((e) => e);
  const rep = JSON.parse(readFileSync(json, 'utf8')) as Report;
  rmSync(json, { force: true });
  return { code: r.code ?? 0, out: r.stdout, rep, at: (url: string) => rep.bad.find((b) => b.url === url) };
}

const FONT = 'font:16px/20px sans-serif;margin:0';
/** Шторка §7.3 Д: кнопка команды и dialog с телом .sheet__body */
const sheet = (id: string, body: string) =>
  `<button type="button" commandfor="${id}" command="show-modal">Открыть</button>
   <dialog id="${id}" style="max-width:100vw;padding:0"><div class="sheet__body" style="overflow-x:auto">${body}</div></dialog>`;

describe('qa/overflow.mjs: CLI на нарочно сломанных страницах', () => {
  let fx: Awaited<ReturnType<typeof fixtureDist>>;
  beforeAll(async () => {
    fx = await fixtureDist({
      '/ok/': page(`<main><p style="${FONT}">Квартиры в ЖК «Тихий затон»</p></main>`),
      '/wide/': page(`<main><div class="estimate" style="width:600px;height:40px;background:#eee">шире окна</div></main>`),
      // текст срезан предком без прокрутки — контент потерян (предупреждение); карусель (auto) — норма
      '/clip/': page(
        `<main><div class="strip" style="overflow-x:hidden;width:100%"><p class="t" style="${FONT};white-space:nowrap;width:900px">Скидка на квартиры с террасой в «Тихом затоне» до конца месяца</p></div>
         <div class="carousel" style="overflow-x:auto;width:100%"><p style="${FONT};white-space:nowrap;width:900px">Лента карточек прокручивается пальцем</p></div>
         <table><thead class="sr" style="position:absolute;overflow:hidden;width:1px;height:1px;clip-path:inset(50%);white-space:nowrap"><tr><th style="${FONT}">Год ввода дома в эксплуатацию по разрешению</th><th style="${FONT}">Квартир в доме по проектной декларации</th></tr></thead><tbody><tr><td>2024</td><td>310</td></tr></tbody></table></main>`,
      ),
      // URL эталонов templates.json: шторки меряются только на них
      '/kvartiry/': page(`<main><h1>Квартиры</h1>${sheet('filters', '<form style="min-width:700px">чип акции nowrap</form>')}</main>`),
      '/zhk/': page(`<main><h1>Проекты</h1><button type="button" commandfor="lead" command="show-modal">Записаться</button></main>`),
      '/words/': page(`<main><h1 style="width:120px;font:32px/40px sans-serif;overflow-wrap:anywhere;margin:0">Ольховый яр</h1></main>`),
      // поле 14 px (iOS увеличит страницу при фокусе); 16 px, чекбокс и honeypot (inert) — норма
      '/fields/': page(
        `<main><select name="sort" class="flt-sort__sel" style="font-size:14px"><option>По проектам</option></select>
         <input name="name" type="text" style="font-size:16px"><input name="ok" type="checkbox" style="font-size:12px">
         <div inert aria-hidden="true" style="position:absolute;left:-10000px"><input name="website" style="font-size:12px"></div></main>`,
      ),
      // сегмент: подписи 20 px в рамке 48 (P1-2, fieldset с display: grid в Chromium) — [seg-fill]; заполненный — норма
      '/seg/': page(
        `<main><div class="seg bad" style="display:flex;align-items:flex-start;block-size:48px;border:1px solid #000;margin:0 0 8px">
           <label style="${FONT};flex:1">Показ</label><label style="${FONT};flex:1">Звонок</label></div>
         <div class="seg ok" style="display:grid;grid-auto-flow:column;grid-auto-columns:1fr;min-block-size:48px;border:1px solid #000">
           <label style="${FONT};display:grid;place-items:center">Показ</label><label style="${FONT};display:grid;place-items:center">Звонок</label></div></main>`,
      ),
      // чип: текст за правой рамкой (P1-3: WebKit не учёл иконку) — [control-fit]; кнопка с паддингом 24, где текст залез
      // в паддинг на 5 px, и кнопка без рамки и фона — норма
      '/frame/': page(
        `<main><span class="chip" style="${FONT};display:inline-flex;box-sizing:border-box;inline-size:70px;padding:0 12px;border:1px solid #000;white-space:nowrap">Все · 16 шт.</span>
         <button class="btn" style="${FONT};display:block;inline-size:max-content;padding:0 24px;border:0;background:#234;color:#fff;white-space:nowrap"><span style="margin-inline-end:-10px">Записаться на показ</span></button>
         <button class="btn btn--tertiary" style="${FONT};display:block;inline-size:60px;padding:0;border:0;background:none;white-space:nowrap">Все 2-комнатные</button></main>`,
      ),
      '/hyph/': page(
        `<main><h1 lang="ru" style="width:120px;font:32px/40px sans-serif;overflow-wrap:anywhere;hyphens:auto;margin:0">Ольховый яр</h1></main>`,
      ),
    });
  }, 30_000);
  afterAll(() => fx?.stop());

  it('широкий блок — OVERFLOW и FULL-PAGE, код 1; чистая страница — 0', async () => {
    const r = await overflow(fx.base, '/wide/,/ok/', '360');
    expect(r.code).toBe(1);
    expect(r.rep.failed).toBe(1);
    expect(r.at('/wide/')?.problems.join(' ')).toMatch(/FULL-PAGE 6\d\d > 360/);
    expect(r.at('/wide/')?.problems.join(' ')).toMatch(/OVERFLOW div\.estimate L\d+ R6\d\d/);
    expect(r.at('/ok/')?.problems ?? []).toEqual([]);
  }, 180_000);

  it('текст, срезанный overflow-x: hidden, — предупреждение [clip], не провал; карусель auto и визуально скрытая шапка таблицы — ничего', async () => {
    const r = await overflow(fx.base, '/clip/', '360');
    expect(r.code).toBe(0);
    expect(r.at('/clip/')?.problems).toEqual([]);
    expect(r.at('/clip/')?.warns).toEqual([expect.stringMatching(/^\[clip\] p\.t обрезан div\.strip \(overflow-x: hidden\) L\d+ R9\d\d$/)]);
  }, 180_000);

  it('--dialogs: шторка шире окна — SHEET; кнопка есть, а шторка не открылась — SHEET «не открылась»', async () => {
    const r = await overflow(fx.base, '/kvartiry/,/zhk/', '360', '--dialogs');
    expect(r.code).toBe(1);
    expect(r.at('/kvartiry/')?.problems.join(' ')).toMatch(/#filters \.sheet__body scrollWidth 7\d\d > \d{3}/);
    expect(r.at('/zhk/')?.problems.join(' ')).toMatch(/SHEET #lead: видимая кнопка команды есть, шторка не открылась/);
  }, 180_000);

  it('[field-font]: поле < 16 px на телефоне — ошибка; 16 px, чекбокс, honeypot и десктоп — нет', async () => {
    const r = await overflow(fx.base, '/fields/', '360');
    expect(r.code).toBe(1);
    expect(r.at('/fields/')?.problems).toEqual(['[field-font] select.flt-sort__sel «sort» 14 px < 16']);
    const d = await overflow(fx.base, '/fields/', '1024');
    expect(d.at('/fields/')?.problems ?? []).toEqual([]);
  }, 180_000);

  it('[seg-fill] и [control-fit]: подписи сегмента 20 из 48 px, текст чипа за рамкой; заполненный сегмент и кнопки — норма', async () => {
    const r = await overflow(fx.base, '/seg/,/frame/', '360');
    expect(r.at('/seg/')?.problems).toEqual([
      expect.stringMatching(/^\[seg-fill\] div\.seg\.bad «Показ»: подпись 20 px из 48 — ниже 44 не нажимается$/),
    ]);
    expect(r.at('/frame/')?.problems).toEqual([
      expect.stringMatching(/^\[control-fit\] span\.chip «Все · 16 шт\.»: текст за рамкой на \d+ px справа \(нужно ≥ 4\)$/),
    ]);
  }, 180_000);

  it('--engine webkit: телефон как iPhone — FULL-PAGE и OVERFLOW широкого блока, [field-font]; отчёт с engine', async () => {
    const r = await overflow(fx.base, '/wide/,/fields/,/ok/', '320', '--engine', 'webkit');
    expect(r.code).toBe(1);
    expect((r.rep as unknown as { engine: string }).engine).toBe('webkit');
    expect(r.at('/wide/')?.problems.join(' ')).toMatch(/OVERFLOW div\.estimate L\d+ R6\d\d/);
    expect(r.at('/fields/')?.problems).toEqual(['[field-font] select.flt-sort__sel «sort» 14 px < 16']);
    expect(r.at('/ok/')?.problems ?? []).toEqual([]);
  }, 180_000);

  it('--words: разрыв слова без дефиса — [mid-word]; при hyphens: auto — перенос браузера, не разрыв', async () => {
    const r = await overflow(fx.base, '/words/,/hyph/', '1024', '--words');
    expect(r.at('/words/')?.problems.join(' ')).toMatch(/\[mid-word\] h1 «Ольховый»/);
    expect(r.at('/hyph/')?.problems ?? []).toEqual([]);
  }, 180_000);
});
