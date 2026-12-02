// CSS квиза по месту (интеграция r2, D129 «styles/<зона>/opt/<класс>.css»): opt/quiz.css — инлайн страниц с диалогом
// #quiz (class="dlg quiz", <Quiz />: T01, T15, T16), не site.css и не импорты в страницах complex и catalog.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OPT_CSS, injectOptCss, optCss } from '../../../scripts/postbuild.mjs';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const FILE = 'forms/opt/quiz.css';
const LAYERS = '@layer reset,tokens,base,layout,components,utilities;';
const page = (body: string) => `<html><head><style>${LAYERS}</style></head><body>${body}</body></html>`;

describe('квиз — CSS по месту (opt/quiz.css)', () => {
  it('модуль в OPT_CSS: ключ — класс диалога Quiz.astro, не элементы квиза и не B17 без диалога', () => {
    const o = OPT_CSS.find((x) => x.file === FILE);
    expect(o, FILE).toBeTruthy();
    const dialog = /<dialog class="[^"]*"[^>]*id="quiz"/.exec(src('../../components/quiz/Quiz.astro'))?.[0] ?? '';
    expect(dialog).toMatch(/class="dlg quiz"/);
    expect(o?.test(dialog)).toBe(true);
    expect(o?.test('<div class="quiz__in"><p class="quiz-block__q">')).toBe(false);
  });
  it('минификат — в слое components без своей строки порядка (вставка сразу за ней), правила B17, диалога и результата', () => {
    const css = optCss(FILE);
    expect(css).toMatch(/^@layer components\{\.quiz-block\{/);
    expect(css).not.toContain('@layer reset');
    expect(css).toMatch(/\.quiz-res[\w-]*\{/);
    expect(css).toMatch(/\.quiz-card[\w-]*\{/);
    const html = injectOptCss(page('<dialog class="dlg quiz" id="quiz"></dialog>'));
    expect(html).toContain(`${LAYERS}${css.slice(0, 40)}`);
    expect(injectOptCss(page('<p class="lead">'))).not.toContain('.quiz-block{');
  });
  it('site.css (forms/index.css) квиз не тянет; переходный forms/quiz.css — только строка порядка и импорт opt', () => {
    expect(src('./index.css')).not.toMatch(/@import\s+['"][^'"]*quiz/);
    const shim = src('./quiz.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(shim.trim().split(/\s*\n\s*/)).toEqual([
      '@layer reset, tokens, base, layout, components, utilities;',
      "@import './opt/quiz.css';",
    ]);
  });
});
