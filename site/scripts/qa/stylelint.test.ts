// Конфиг stylelint проекта (.stylelintrc.json, SPEC §6.3): нарочно сломанный CSS ловится, принятый в проекте стиль — нет.
import { readFileSync } from 'node:fs';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vitest';

const config = JSON.parse(readFileSync(new URL('../../.stylelintrc.json', import.meta.url), 'utf8'));
const rules = async (code: string) => {
  const r = await stylelint.lint({ code, config, codeFilename: 'src/styles/x.css' });
  return r.results[0].warnings.map((w) => w.rule);
};

describe('stylelint: .stylelintrc.json', () => {
  it('стиль проекта проходит: BEM, @layer, :has, переменные, string-@import, -webkit-text-size-adjust', async () => {
    const ok = `@import './ui.css';
@layer components {
  .hdr__item--wide { color: var(--ink-900); }
  .zhk-card--menu .zhk-card__name { transition: color var(--dur-2) var(--ease-out), translate var(--dur-3); }
  html:has(dialog[open]:modal) .mobile-bar { translate: 0 100%; }
  .hero { block-size: 88svh; inline-size: 100%; fill: currentColor; }
  html { -webkit-text-size-adjust: 100%; }
}`;
    expect(await rules(ok)).toEqual([]);
  });
  it('нарочно сломанный CSS: каждое правило 30 §30.18 и BEM', async () => {
    const bad = `.HeroTitle { color: red; }
.a { backdrop-filter: blur(4px); }
.b { will-change: transform; }
.c { filter: blur(2px); }
.d { transition: all .2s; }
.e { transition: height .2s, top .2s; }
.f { width: 100vw; }
.g { min-height: 100vh; }
.h { mix-blend-mode: multiply; }
.i { color: red; }
.i { margin: 0; }`;
    const count = (await rules(bad)).reduce<Record<string, number>>((m, r) => ((m[r] = (m[r] ?? 0) + 1), m), {});
    expect(count).toEqual({
      'selector-class-pattern': 1, // .HeroTitle
      'property-disallowed-list': 3, // backdrop-filter, will-change, mix-blend-mode
      'declaration-property-value-disallowed-list': 5, // blur, transition: all, height/top, 100vw, 100vh
      'no-duplicate-selectors': 1,
    });
  });
});
