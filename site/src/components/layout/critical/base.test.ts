// Предел критической базы каркаса (ревью core r2 perf п. 5, r3 п. 1): инлайн-CSS каждой страницы = база (reset, tokens,
// fonts, base, layout, utilities) + CSS по месту (critical/*.css, postbuild шаг 2b) + модуль страницы. Лоту T08 база +
// lot/critical/lot.css + plans/critical/plan.css должны влезть в 9 КБ (60 §60.14) с запасом на предохранитель дат,
// поэтому база держит предел, и правило в base.css / layout.css добавляется только с вычитанием; отклик (hover, :active,
// состояния от L2) — в site.css. Сборка Vite минифицирует тем же lightningcss с теми же целями — расхождение с `dist`
// ≤ 1 % (калибровка — заметки core).
import { existsSync, readFileSync } from 'node:fs';
import { bundle, transform } from 'lightningcss';
import { describe, expect, it } from 'vitest';
import { brotliCompressSync, constants } from 'node:zlib';
import { CSS_TARGETS, optCss } from '../../../../scripts/postbuild.mjs';

/** Предел базы, Б br; сейчас ≈ 6,37 КБ (r3: −440 — cookie и лента чипов по месту, отклик — в site.css) */
const BASE_MAX = 6_450;
/** Инлайн T08 (60 §60.14) и запас на предохранитель дат и калибровку по сборке (+34…+77, ревью core r3 perf п. 1) */
const INLINE_MAX = 9 * 1024;
const T08_MARGIN = 100;
const FILES = ['reset', 'tokens', 'fonts', 'base', 'layout', 'utilities'];
const STYLES = new URL('../../../styles/', import.meta.url);

const minified = (name: string) =>
  transform({
    filename: `${name}.css`,
    code: readFileSync(new URL(`${name}.css`, STYLES)),
    minify: true,
    targets: CSS_TARGETS,
  }).code.toString();
/** CSS зоны с @import (как у Vite); нет файла — null (зона ещё не влита) */
const zoneCss = (path: string) => {
  const url = new URL(path, STYLES);
  return existsSync(url) ? bundle({ filename: url.pathname, minify: true, targets: CSS_TARGETS }).code.toString() : null;
};
const br = (s: string) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
const base = FILES.map(minified).join('');

describe('критическая база каркаса', () => {
  it(`≤ ${BASE_MAX} Б br`, () => {
    const size = br(base);
    expect(size).toBeGreaterThan(5_000); // файлы на месте
    expect(size).toBeLessThanOrEqual(BASE_MAX);
  });
  it('правила по месту (шапка над hero с ◀, служебный .site-hero, лента чипов, cookie) и отклик — не в базе', () => {
    expect(base).not.toMatch(/site-header--over|hero-passed \.hdr__cta|\.site-hero\{|\.chips\{|\.cookie\{/);
    expect(base).not.toMatch(/:hover|(?<!forced-colors):active|aria-expanded=|\.is-hidden/); // forced-colors:active — не отклик
  });
  // lot/critical — в ветке lot, plans — в main: до влития lot прогноз пропускается
  const lot = zoneCss('lot/critical/lot.css');
  const plan = zoneCss('plans/critical/plan.css');
  it.skipIf(lot === null || plan === null)(
    `прогноз T08: база + lot.css + plan.css ≤ ${INLINE_MAX} − ${T08_MARGIN}, с cookie — ≤ ${INLINE_MAX}`,
    () => {
      const t08 = base + lot + plan;
      expect(br(t08)).toBeLessThanOrEqual(INLINE_MAX - T08_MARGIN);
      expect(br(optCss('cookie.css') + t08)).toBeLessThanOrEqual(INLINE_MAX); // прод с PUBLIC_YM_ID (D42)
    },
  );
});
