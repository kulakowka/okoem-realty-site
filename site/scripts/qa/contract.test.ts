import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFile, checkHtml, contractIssues, distIssues, stripComments } from './contract.mjs';

describe('qa/contract: канон §7.3 по src', () => {
  it('data-* — только из §7.3 Е (и data-nosnippet); комментарии не считаются', () => {
    expect(checkFile('src/a.astro', '<p data-price data-nosnippet>1</p>')).toEqual([]);
    expect(checkFile('src/a.astro', '<p data-track>1</p>')).toEqual(['[contract] src/a.astro:1: data-track вне §7.3 Е']);
    expect(checkFile('src/a.ts', '// data-track — нельзя\nel.dataset.lot')).toEqual([]);
    expect(checkFile('src/a.ts', 'el.dataset.surface')).toEqual(['[contract] src/a.ts:1: dataset.surface (data-surface) вне §7.3 Е']);
  });
  it('commandfor — только диалоги §7.3 Д; якоря <a> — канон и локальные', () => {
    expect(checkFile('src/a.astro', '<button commandfor="lead" command="show-modal">')).toEqual([]);
    expect(checkFile('src/a.astro', '<button commandfor="write">')).toEqual([
      '[contract] src/a.astro:1: commandfor="write" — не диалог §7.3 Д',
    ]);
    expect(checkFile('src/a.astro', '<a href="#raschet">x</a><a href="#k2-e7">y</a><a href="#q12">z</a>')).toEqual([]);
    expect(checkFile('src/a.astro', '<a class="x" href="#calc">x</a>')).toEqual(['[contract] src/a.astro:1: якорь #calc вне §7.3 Д']);
  });
  it('остров: тег и папка — по ISLANDS, define с тем же тегом', () => {
    const ok = "customElements.define('fav-list', class extends HTMLElement {});";
    expect(checkFile('src/components/catalog/islands/fav-list.ts', ok)).toEqual([]);
    expect(checkFile('src/components/lot/islands/fav-list.ts', ok)).toEqual([
      '[contract] src/components/lot/islands/fav-list.ts: остров <fav-list> — папка catalog, не lot',
    ]);
    expect(checkFile('src/components/catalog/islands/engine.ts', 'export {}')).toEqual([
      '[contract] src/components/catalog/islands/engine.ts: остров <engine> вне §7.3 Ж (новый остров — только через ядро)',
      "[contract] src/components/catalog/islands/engine.ts: нет customElements.define('engine')",
    ]);
  });
  it('класс кита data-table и селектор .data-table — не атрибуты; hash-состояние калькулятора — не якорь', () => {
    expect(checkFile('src/a.astro', '<table class="data-table num">\n<div class:list={["data-table", x]}>')).toEqual([]);
    expect(checkFile('src/a.ts', "el.querySelector('.data-table'); el.querySelector('[data-price]')")).toEqual([]);
    expect(checkFile('src/a.astro', '<a href="#prog=market">р</a><a href="#prog=family&children=2">с</a>')).toEqual([]);
    expect(checkFile('src/a.astro', '<table class="data-table">\n<p data-track>')).toEqual([
      '[contract] src/a.astro:2: data-track вне §7.3 Е',
    ]);
  });
  it('stripComments не трогает URL в строках', () => {
    expect(stripComments("const u = 'https://x.ru/'; // data-zzz")).toBe("const u = 'https://x.ru/'; ");
  });
  it('репозиторий: src соответствует канону', () => expect(contractIssues()).toEqual([]));
});

describe('qa/contract: канон §7.3 по dist', () => {
  const ok = `<html lang="ru" class="js cta-in-view started-20261114" data-pd-ver="soglasie-pd@1" data-ad-ver="soglasie-reklama@1"><body>
    <main id="main"><button commandfor="lead" command="show-modal">x</button><dialog id="lead" closedby="closerequest"></dialog>
    <button commandfor="menu">≡</button><template id="tpl-menu"></template>
    <lot-filter data-load="idle"></lot-filter><a class="zhk-card zhk-card--feature zhk--tz" href="/zhk/tihiy-zaton/">ЖК</a>
    <p class="disclaimer disclaimer--zhk disclaimer--short" data-disclaimer="zhk" data-queues="tz-1">СЗ</p>
    <img src="/plans/tz-3e-72m-m.svg" alt=""><meta property="og:image" content="https://localhost/og/zhk-tihiy-zaton.jpg">
    <svg><use href="/_astro/icons.DlyUAnOE.svg#i-heart"></use><use href="#brand-wordmark"></use><use href="/plans/tz-3e-72m.svg#plan"></use></svg>
    <section id="cell-preview" popover="manual"></section></main></body></html>`;
  it('страница по канону — без нарушений', () => expect(checkHtml('/x/', ok)).toEqual([]));
  it('нарочно сломанная страница: каждое правило — своя ошибка', () => {
    const bad = `<html lang="ru" class="dark" data-store="0"><body><div data-store="0"></div>
      <div data-track="1" data-act="like" data-disclaimer="legal"></div>
      <x-widget></x-widget><fav-list data-load="visible"></fav-list><div data-load="idle"></div>
      <button commandfor="quiz">?</button><dialog id="napisat" closedby="closerequest"></dialog>
      <a class="lot-card lot-card--big zhk--xx">л</a><img src="/plans/plan-tz.svg" alt=""><use href="/sprite.svg#heart"></use>
      <div id="cell-preview" popover="auto"></div></body></html>`;
    expect(checkHtml('/b/', bad)).toEqual([
      '[contract] /b/ <html>: класс dark вне §7.3 Е',
      '[contract] /b/ <div>: data-store — только на <html>',
      '[contract] /b/ <div>: data-track вне §7.3 Е',
      '[contract] /b/ <div>: data-act="like" — не из fav·cmp·share·copy·print',
      '[contract] /b/ <div>: data-disclaimer="legal" — не из zhk·mortgage·installment·offer·price·render·demo',
      '[contract] /b/ <x-widget>: custom element <x-widget> вне островов §7.3 Ж',
      '[contract] /b/ <fav-list>: data-load="visible" — у <fav-list> idle',
      '[contract] /b/ <div>: data-load не на острове',
      '[contract] /b/ <button>: commandfor="quiz" — нет #quiz и <template id="tpl-quiz">',
      '[contract] /b/ <dialog#napisat>: closedby="closerequest" ≠ any (§7.3 Д)',
      '[contract] /b/ <a>: .lot-card--big — вариант вне row·tile·compact',
      '[contract] /b/ <a>: .zhk--xx — вариант вне sg·sl·tz·oy·vl',
      '[contract] /b/ <img>: /plans/plan-tz.svg — путь вне §7.3 З',
      '[contract] /b/ <use>: <use href="/sprite.svg#heart"> — не спрайт иконок и не символ плана /plans/…#plan (временно, до строки core в §7.3 З)',
      '[contract] /b/ <div#cell-preview>: #cell-preview — <section popover="manual"> (§7.3 Д)',
      '[contract] /b/: нет <main id="main"> (цель skip-link, §7.3 Д)',
    ]);
  });
  it('data-kind — канон D105: article[data-kind="guide"]; news и чужой элемент — ошибки (ревью qa r2 P1-1)', () => {
    const m = (b: string) => `<html lang="ru"><body><main id="main">${b}</main></body></html>`;
    expect(checkHtml('/g/', m('<article data-kind="guide"><h1>Г4</h1></article>'))).toEqual([]);
    expect(checkHtml('/n/', m('<article data-kind="news"></article><div data-kind="guide"></div>'))).toEqual([
      '[contract] /n/ <article>: data-kind="news" — не из guide',
      '[contract] /n/ <div>: data-kind — только на <article> (§7.3 Е)',
    ]);
  });
  it('--leads: у [commandfor=lead][value=X] есть форма X (шаблон или inline); callback и viewing (80 §80.1) — нет (ревью core r2)', () => {
    const m = (b: string) =>
      `<html lang="ru"><body><main id="main"><dialog id="lead" closedby="closerequest"></dialog>${b}</main></body></html>`;
    const page =
      m(`<button commandfor="lead" command="show-modal" value="viewing">П</button><button commandfor="lead" command="show-modal" value="viewing">П2</button>
      <button commandfor="lead" command="show-modal" value="mortgage">И</button><button commandfor="lead" command="show-modal" value="mortgage">И2</button>
      <button commandfor="lead" command="show-modal" value="callback">З</button><button commandfor="lead" command="show-modal" value="lot">Л</button>
      <lead-form class="lead lead--lot" data-load="intent"></lead-form>`);
    expect(checkHtml('/l/', page)).toEqual([]); // до сдачи convert — не проверяется
    expect(checkHtml('/l/', page, { leads: true })).toEqual([
      '[contract] /l/ <button>: [commandfor="lead"][value="mortgage"] — на странице нет формы mortgage (template#tpl-lead-mortgage или lead-form.lead--mortgage)',
    ]);
  });
  it('сборка: имена файлов /og/ и /plans/ — по §7.3 З', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-contract-'));
    try {
      mkdirSync(join(dir, 'og'));
      mkdirSync(join(dir, 'plans'));
      writeFileSync(join(dir, 'index.html'), ok);
      writeFileSync(join(dir, 'og', 'default.jpg'), '');
      writeFileSync(join(dir, 'og', 'home.jpg'), '');
      writeFileSync(join(dir, 'plans', 'genplan-tz-k2.svg'), '');
      expect(distIssues(dir)).toEqual(['[contract] файл /og/home.jpg — имя вне §7.3 З']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
