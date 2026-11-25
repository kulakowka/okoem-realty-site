// M3 «уход hero» (40 §40.5) переживает минификацию сборки: lightningcss сливал animation-timeline в шорткат
// animation («animation: … scroll(root)» — невалидно, декларация отбрасывалась). Минифицируем hero.css как Vite и
// проверяем, что timeline — отдельной декларацией, а в шорткате его нет.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from 'lightningcss';
import { describe, expect, test } from 'vitest';

const file = fileURLToPath(new URL('./hero.css', import.meta.url));
// цели — как css.lightningcss.targets в astro.config.mjs
const targets = { chrome: 123 << 16, edge: 123 << 16, firefox: 125 << 16, safari: (17 << 16) | (4 << 8), ios_saf: (17 << 16) | (4 << 8) };
const css = bundle({ filename: file, minify: true, targets }).code.toString();

describe('hero.css после минификации', () => {
  test('animation-timeline и animation-range — отдельные декларации, шорткат без scroll()', () => {
    expect(css).toMatch(/animation-timeline:scroll\(root\)/u);
    expect(css).toMatch(/animation-range:0 100vh/u);
    for (const m of css.matchAll(/animation:([^;}]+)/gu)) expect(m[1]).not.toMatch(/scroll\(|view\(/u);
  });
  test('шорткаты hero-out и hero-plate-out на месте', () => {
    expect(css).toMatch(/animation:[^;}]*hero-out/u);
    expect(css).toMatch(/animation:[^;}]*hero-plate-out/u);
  });
  test('скрима над кадром T01 нет (30 §30.1 п. 2)', () => {
    expect(readFileSync(file, 'utf8')).not.toMatch(/hero__media::after/u);
  });
});
