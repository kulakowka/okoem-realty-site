// Правила CSS зоны после минификации (как Vite): то, что глазами ловили ревью r3 design, — тестом по коду.
import { fileURLToPath } from 'node:url';
import { bundle } from 'lightningcss';
import { describe, expect, test } from 'vitest';

// цели — как css.lightningcss.targets в astro.config.mjs
const targets = { chrome: 123 << 16, edge: 123 << 16, firefox: 125 << 16, safari: (17 << 16) | (4 << 8), ios_saf: (17 << 16) | (4 << 8) };
const css = (f: string) => bundle({ filename: fileURLToPath(new URL(f, import.meta.url)), minify: true, targets }).code.toString();
/** Тело первого правила с селектором ровно `sel` (вне @media, если `top`) */
const rule = (src: string, sel: string, top = true) => {
  const flat = top ? src.replace(/@media[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '') : src;
  return new RegExp(`(?:^|[}{])${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`).exec(flat)?.[1] ?? '';
};

describe('zhk/index.css (site.css)', () => {
  const src = css('./index.css');
  test('бейдж «Образец · демо» — одной рамкой: inline-block и nowrap в базовом правиле (B10 на 360, ревью r3 P2-1)', () => {
    const b = rule(src, '.docs__tag');
    expect(b).toMatch(/display:inline-block/);
    expect(b).toMatch(/white-space:nowrap/);
  });
  test('документы: «Скачать PDF» прижат к низу плитки — кнопки ряда на одной высоте (ревью сайта r1 desktop P2-16)', () => {
    expect(rule(src, '.docs__card:not(.docs__card--row)')).toMatch(/display:flex/);
    expect(rule(src, '.docs__card:not(.docs__card--row)>.docs__acts')).toMatch(/margin-block-start:auto/);
  });
  test('стройка: кадр месяца — 16:9 у всех ЖК (ревью сайта r1 desktop P2-17)', () => {
    expect(rule(src, '.build__media')).toMatch(/aspect-ratio:16\/9/);
    expect(rule(src, '.build__media img')).toMatch(/object-fit:cover/);
  });
  test('мега-меню: кадр карточки — последний в DOM, первой строкой сетки (ревью сайта r1 perf-a11y P2-9)', () => {
    expect(rule(src, '.zhk-card--menu>:last-child')).toMatch(/grid-row:1/);
  });
  test('forced-colors: полосы стройки — заполнение CanvasText, остаток Canvas с обводкой (ревью r3 P2-3)', () => {
    const fc = /@media \(forced-colors:active\)\{[^@]*?\.build__fill[^@]*?\}\}/.exec(src)?.[0] ?? '';
    expect(fc).toMatch(/\.build__fill\{fill:canvastext\}/i);
    expect(fc).toMatch(/\.build__track\{fill:canvas;stroke:canvastext\}/i);
  });
});

describe('critical', () => {
  test('t03: «Класс в цифрах» без хвоста в 2 буквы — hyphenate-limit-chars 6 3 3 (ревью r3 P2-4)', () => {
    expect(css('./critical/t03.css')).toMatch(/\.zhk-trio dd\{[^}]*hyphenate-limit-chars:6 3 3/);
  });
  test('t02: таблица — кит .data-table core (D115), своих правил таблицы нет', () => {
    const t02 = css('./critical/t02.css');
    expect(t02).toMatch(/\.data-table\{/);
    expect(t02).not.toMatch(/zhk-cmp__table/);
  });
  test('t01: квиз convert (quiz.css) — в инлайне T01', () => {
    expect(css('./critical/t01.css')).toMatch(/\.quiz-block\{/);
  });
  test('hero: имя ЖК в H1 ниже 64em не рвётся (ревью r3 P2-2)', () => {
    expect(css('./critical/t03.css')).toMatch(/@media \(width<64em\)\{\.hero__h1-name\{white-space:nowrap\}/);
  });
  test('hero: плита и горизонт — от левого края окна, бейдж — по краю контейнера (ревью сайта r1 desktop P2-10, P2-11)', () => {
    const hero = css('./critical/hero.css');
    expect(hero).toMatch(/\.hero__plate:before\{[^}]*inset:0 0 0 -100vw/);
    expect(hero).toMatch(/\.hero__plate:before\{[^}]*background:var\(--chalk-50\)/);
    expect(hero).toMatch(/\.hero__badge\{[^}]*max\(var\(--page-margin\),\s*\(100% - var\(--container-max\)\)\s*\/\s*2\)/);
  });
  test('hero: видео V1 — модуль по месту opt/hero__vbtn.css, не инлайн каждой T01 и T03', () => {
    expect(css('./critical/hero.css')).not.toMatch(/hero__video|hero__vbtn/);
    expect(css('./opt/hero__vbtn.css')).toMatch(/\.hero__vbtn:not\(\[hidden\]\)\{/);
  });
  test('B03 presale: бокс PlanCard и сетка 3 × 2 — модуль по месту opt/zhk-apt__plans.css, не t03.css', () => {
    expect(css('./critical/t03.css')).not.toMatch(/zhk-apt__plans/);
    const opt = css('./opt/zhk-apt__plans.css');
    expect(opt).toMatch(/\.zhk-apt__plans article\{[^}]*border:1px solid var\(--chalk-300\)/);
    expect(opt).toMatch(/\.zhk-apt__plans article>div\{[^}]*aspect-ratio:8\/7/);
    expect(opt).toMatch(/grid-template-rows:subgrid/);
    expect(opt).not.toMatch(/repeat\(6/);
  });
  test('hero.css — только общее T01 и T03: своё hero T03 — в t03.css (инлайн T01 в dist-ym ≤ 9 КБ br, ym-diag)', () => {
    const hero = css('./critical/hero.css');
    expect(hero).not.toMatch(/\.hero__(?:stage|h1-name|offer|promo|where|facts|legal)\b|\.hero--zhk \.hero__(?:plate|wrap)/);
    expect(css('./critical/t03.css')).toMatch(/\.hero--zhk \.hero__plate\{grid-column:1\/7;container-type:inline-size\}/);
  });
});
