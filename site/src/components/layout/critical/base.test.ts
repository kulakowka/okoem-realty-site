// Предел критической базы каркаса (ревью core r2 perf п. 5): инлайн-CSS каждой страницы = база (reset, tokens, fonts,
// base, layout, utilities) + модуль страницы. Лоту T08 база + своя часть lot (≈ 2,3 КБ br) должны влезть в 9 КБ (60 §60.14),
// поэтому база держит предел, и правило в base.css / layout.css добавляется только с вычитанием. Сборка Vite минифицирует
// тем же lightningcss с теми же целями — расхождение с `dist` ≤ 1 % (калибровка — заметки core).
import { readFileSync } from 'node:fs';
import { transform } from 'lightningcss';
import { describe, expect, it } from 'vitest';
import { brotliCompressSync, constants } from 'node:zlib';
import { CSS_TARGETS } from '../../../../scripts/postbuild.mjs';

/** Предел базы, Б br; сейчас ≈ 6,8 КБ */
const BASE_MAX = 6_900;
const FILES = ['reset', 'tokens', 'fonts', 'base', 'layout', 'utilities'];

const minified = (name: string) =>
  transform({
    filename: `${name}.css`,
    code: readFileSync(new URL(`../../../styles/${name}.css`, import.meta.url)),
    minify: true,
    targets: CSS_TARGETS,
  }).code.toString();
const br = (s: string) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

describe('критическая база каркаса', () => {
  it(`≤ ${BASE_MAX} Б br: лоты T08 не выходят из 9 КБ инлайна`, () => {
    const size = br(FILES.map(minified).join(''));
    expect(size).toBeGreaterThan(5_000); // файлы на месте
    expect(size).toBeLessThanOrEqual(BASE_MAX);
  });
  it('правила по месту (шапка над hero с ◀, служебный .site-hero) — не в базе', () => {
    const base = FILES.map(minified).join('');
    expect(base).not.toMatch(/site-header--over|hero-passed \.hdr__cta|\.site-hero\{/);
  });
});
