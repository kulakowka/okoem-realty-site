// qa/overflow.mjs (гейты overflow-360 и layout [mid-word], шторки §6.7) — CLI на нарочно сломанных страницах через h2
// (ревью qa r1 P1-12): широкий блок, обрезка предком, шторка шире окна и шторка, что не открылась, разрыв слова, hyphens.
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

  it('--words: разрыв слова без дефиса — [mid-word]; при hyphens: auto — перенос браузера, не разрыв', async () => {
    const r = await overflow(fx.base, '/words/,/hyph/', '1024', '--words');
    expect(r.at('/words/')?.problems.join(' ')).toMatch(/\[mid-word\] h1 «Ольховый»/);
    expect(r.at('/hyph/')?.problems ?? []).toEqual([]);
  }, 180_000);
});
