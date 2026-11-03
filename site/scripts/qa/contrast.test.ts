import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkContrast, checkTokensCss, clampAt, hex, ratio, undeclaredVars } from './contrast.mjs';
import { fluid, render } from '../build-tokens.mjs';

const T = JSON.parse(readFileSync(new URL('../../src/data/tokens.json', import.meta.url), 'utf8'));
const CSS = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
const clone = () => structuredClone(T);

describe('contrast: WCAG 2.x', () => {
  it('эталонные отношения: чёрный/белый 21, серый #777 на белом 4,48', () => {
    expect(ratio(hex('#000')!, hex('#FFFFFF')!)).toBeCloseTo(21, 5);
    expect(ratio(hex('#777777')!, hex('#fff')!)).toBeCloseTo(4.48, 2);
    expect(hex('rgb(0 0 0)')).toBeNull();
  });
  it('репозиторий: все пары contrast[] и производные под-тем проходят', () => {
    const c = checkContrast(T);
    expect(c.errors).toEqual([]);
    expect(c.pairs.length).toBeGreaterThanOrEqual(T.contrast.length);
  });
  it('нарочно сломанная пара и производная пара под-темы — ошибки; неизвестный цвет — ошибка', () => {
    const t = clone();
    t.color['stone-700'] = '#8A877E'; // светлее: на chalk-50 ≈ 3,4
    t.color['water-700'] = '#6F8C99'; // --zhk-fg tz на тинте и chalk-200
    t.contrast.push(['ink-950', 'chalk-0', 4.5]);
    const e = checkContrast(t).errors;
    expect(e).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^\[contrast\] stone-700 на chalk-50: 3\.\d\d < 4\.5$/),
        expect.stringMatching(/^\[contrast\] water-700 на chalk-200: \d\.\d\d < 4\.5$/),
        '[contrast] ink-950 на chalk-0: нет цвета в tokens.json color (ink-950)',
      ]),
    );
  });
});

describe('contrast: tokens.css ↔ tokens.json', () => {
  it('clamp по формуле 30 §30.4.2: на 360 — min, на 1440 — max', () => {
    expect(clampAt(fluid([36, 80]), 360)).toBeCloseTo(36, 2);
    expect(clampAt(fluid([36, 80]), 1440)).toBeCloseTo(80, 2);
    expect(clampAt(fluid([36, 80]), 1920)).toBeCloseTo(80, 2);
    expect(clampAt('2rem', 360)).toBeNull();
  });
  it('репозиторий: tokens.css = tokens.json; рендер build-tokens тоже', () => {
    expect(checkTokensCss(T, CSS)).toEqual([]);
    expect(checkTokensCss(T, render(T))).toEqual([]);
  });
  it('нарочно сломанный CSS: цвет, кегль, под-тема, ad-warn — ошибки', () => {
    const bad = CSS.replace('--ink-900:#191C18', '--ink-900:#191C19')
      .replace(/--fs-h1:clamp\([^;]+\)/, '--fs-h1:clamp(2.25rem,1rem + 4vw,5rem)')
      .replace('.zhk--tz{--zhk-tint:var(--sky-100)', '.zhk--tz{--zhk-tint:var(--chalk-100)')
      .replace('--ad-warn-fs-l:1.125rem', '--ad-warn-fs-l:1.25rem');
    expect(checkTokensCss(T, bad)).toEqual([
      '[tokens-css] --ink-900: #191C19 ≠ #191C18 (tokens.json)',
      expect.stringMatching(/^\[tokens-css\] --fs-h1: на 360 — 36 px, на 1440 — 73\.6 px ≠ 36→80/),
      '[tokens-css] --ad-warn-fs-l: 1.25rem ≠ 1.125rem (tokens.json)',
      '[tokens-css] .zhk--tz --zhk-tint: var(--chalk-100) ≠ var(--sky-100)',
    ]);
  });
  it('[var]: использование без объявления; запасное значение и setProperty — не ошибка', () => {
    const files = [
      { file: 'a.css', src: '.a{--x:1;color:var(--x);margin:var(--y);gap:var(--z, 4px)} /* var(--c) */' },
      { file: 'b.ts', src: "el.style.setProperty('--w', '1px')" },
      { file: 'c.astro', src: '<div class="w"></div>\n.w{inline-size:var(--w);top:var(--header-hh)}' },
    ];
    expect(undeclaredVars(files)).toEqual([
      '[var] a.css:1: var(--y) без объявления и без запасного значения',
      '[var] c.astro:2: var(--header-hh) без объявления и без запасного значения',
    ]);
  });
});
