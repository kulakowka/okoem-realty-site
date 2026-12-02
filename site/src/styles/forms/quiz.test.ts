// D144 (SPEC 1.5): quiz.css — страничный CSS T01, T15, T16: инлайн шаблонов с #quiz (complex t01.css, catalog
// critical/quiz.css), не site.css и не opt-модуль по классу (иначе правила квиза на этих страницах — дважды).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OPT_CSS } from '../../../scripts/postbuild.mjs';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const IMPORT = /@import\s+['"]\.\.\/\.\.\/forms\/quiz\.css['"]/;

describe('квиз — страничный CSS (D144)', () => {
  it('site.css (forms/index.css) квиз не тянет', () => {
    expect(src('./index.css')).not.toMatch(/@import\s+['"][^'"]*quiz/);
  });
  it('не opt-модуль: postbuild не вставляет квиз по классу', () => {
    expect(existsSync(new URL('./opt/quiz.css', import.meta.url))).toBe(false);
    expect(OPT_CSS.some((o) => /quiz/.test(o.file))).toBe(false);
  });
  it('инлайн шаблонов с #quiz: T01 (complex) и T15, T16 (catalog)', () => {
    expect(src('../zhk/critical/t01.css')).toMatch(IMPORT);
    expect(src('../catalog/critical/quiz.css')).toMatch(IMPORT);
  });
  it('первая строка — порядок слоёв (импорт страницы может встать в инлайн раньше reset.css)', () => {
    const css = src('./quiz.css')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim();
    expect(css.split('\n')[0]).toBe('@layer reset, tokens, base, layout, components, utilities;');
  });
});
