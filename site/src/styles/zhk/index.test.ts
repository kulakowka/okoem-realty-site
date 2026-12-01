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
  test('hero.css — только общее T01 и T03: своё hero T03 — в t03.css (инлайн T01 в dist-ym ≤ 9 КБ br, ym-diag)', () => {
    const hero = css('./critical/hero.css');
    expect(hero).not.toMatch(/\.hero__(?:stage|h1-name|offer|promo|where|facts|legal)\b|\.hero--zhk \.hero__(?:plate|wrap)/);
    expect(css('./critical/t03.css')).toMatch(/\.hero--zhk \.hero__plate\{grid-column:1\/7;container-type:inline-size\}/);
  });
});
