import { describe, expect, it } from 'vitest';
import { classOwner, lintAstroTemplate, lintCss, lintCssImports, lintSinks, mediaAllowed, splitAstro } from './lint-styles.mjs';
import { loadZones } from './zone-guard.mjs';

describe('[no-style] и шаблон .astro', () => {
  it('<style> и style= — ошибка, классы и data-* — нет', () => {
    const t = '<div class="a" data-x="1">\n<style>p{}</style>\n<p style="color:red">x</p>\n<svg><text style={s}>1</text></svg></div>';
    expect(lintAstroTemplate(t)).toEqual(['[no-style] 2: <style>', '[no-style] 3: style=', '[no-style] 4: style=']);
    expect(lintAstroTemplate('<p class="style-guide" data-style="x">style=</p>')).toEqual([]);
  });
  it('on…= — [no-sink]; HEX в атрибуте — [no-hex]; media= — по белому списку', () => {
    expect(lintAstroTemplate('<button onclick="x()">')).toEqual(['[no-sink] 1: onclick=']);
    expect(lintAstroTemplate('<meta name="theme-color" content="#F6F4EE" />')).toEqual([
      '[no-hex] 1: <meta name="theme-color" content="#F6F4EE" />',
    ]);
    expect(lintAstroTemplate('<a href="#raschet">&#8203;</a>')).toEqual([]);
    expect(lintAstroTemplate('<link media="(min-width: 64em)"><source media="(min-width: 50em)">')).toEqual([
      '[media] 1: media="(min-width: 50em)"',
    ]);
  });
  it('frontmatter отделяется', () => {
    const { front, template } = splitAstro('---\nconst style = 1;\n---\n<p>x</p>');
    expect(front).toContain('const style');
    expect(template).toBe('<p>x</p>');
  });
});

describe('lintCss', () => {
  it('медиазапросы 30 §30.2', () => {
    for (const ok of [
      '(width >= 64em)',
      '(min-width:37.5em)',
      '(width < 24.375em)',
      '(max-height: 30em)',
      'print',
      '(hover: hover) and (pointer: fine)',
      '(prefers-reduced-motion: no-preference)',
      '(forced-colors: active)',
      '(width >= 64em), (max-height: 30em)',
    ])
      expect(mediaAllowed(ok), ok).toBe(true);
    for (const bad of ['(width >= 48em)', '(min-width: 768px)', '(orientation: landscape)']) expect(mediaAllowed(bad), bad).toBe(false);
  });
  it('!important — только в reduced motion; HEX, backdrop-filter, #id, внешний @import', () => {
    const css = [
      "@import './ui.css';",
      "@import url('https://fonts.example/x.css');",
      '.a{color:#fff;margin:0 !important}',
      '@media (prefers-reduced-motion: reduce){*{animation:none !important}}',
      '#napisat{backdrop-filter:blur(4px)}',
      '.b[data-x="#fff"]{color:var(--ink)}',
      '@keyframes k{0%{opacity:0}to{opacity:1}}',
    ].join('\n');
    const { errors, classes } = lintCss(css);
    expect(errors).toEqual([
      '[css-rule] 2: внешний @import',
      '[no-hex] 3: color:#fff;',
      '[important] 3: margin:0 !important',
      '[css-rule] 5: #id в селекторе «#napisat»',
      '[css-rule] 5: backdrop-filter',
    ]);
    expect(classes.map((c) => c.name)).toEqual(['a', 'b']);
    expect(lintCss(':root{--chalk-50:#f6f4ee}', { tokens: true }).errors).toEqual([]);
  });
});

describe('[css-owner]', () => {
  const zones = loadZones();
  it.each([
    ['lot-card__price', 'catalog', 'lot-card'],
    ['lot__h1', 'lot', 'lot'],
    ['plan-card', 'lot', 'plan-card'],
    ['plan-label', 'plans', 'plan'],
    ['hdr__nav', 'core', 'hdr'],
    ['demo-bar', 'core', 'demo-bar'],
    ['ad-psk', 'buy', 'ad'],
  ])('.%s → %s («%s»)', (cls, zone, p) => expect(classOwner(cls, zones)).toEqual({ zone, p }));
  it('без границы префикса — не совпадает', () => {
    expect(classOwner('lotus', zones)).toBeNull();
    expect(classOwner('upload', zones)).toBeNull();
  });
});

describe('[no-sink] и [css-import]', () => {
  it('опасные вставки', () => {
    const code =
      'el.innerHTML = x;\nel.textContent = y;\nel.insertAdjacentHTML("beforeend", s);\neval("1");\nconst f = new Function("a");\nobj.evaluate();';
    expect(lintSinks(code)).toEqual([
      '[no-sink] 1: .innerHTML =',
      '[no-sink] 3: .insertAdjacentHTML(',
      '[no-sink] 4: eval(',
      '[no-sink] 5: new Function(',
    ]);
  });
  it('CSS импортируют pages/ и layouts/: каркас и critical/; ?url — три файла', () => {
    expect(lintCssImports('src/layouts/Base.astro', "import '~/styles/reset.css';\nimport s from '~/styles/site.css?url';")).toEqual([]);
    expect(
      lintCssImports(
        'src/pages/zhk/[zhk]/kvartira/[lot].astro',
        "import '~/styles/lot/critical/lot.css';\nimport c from '~/styles/catalog/catalog.css?url';",
      ),
    ).toEqual([]);
    expect(lintCssImports('src/components/lot/LotCard.astro', "import '~/styles/lot/critical/lot.css';")).toEqual([
      '[css-import] 1: CSS импортируют только pages/ и layouts/ — «~/styles/lot/critical/lot.css»',
    ]);
    expect(lintCssImports('src/pages/index.astro', "import '~/styles/zhk/index.css';\nimport u from '~/styles/zhk/hero.css?url';")).toEqual(
      [
        '[css-import] 1: только critical/ и каркас — «~/styles/zhk/index.css»',
        '[css-import] 2: ?url только у site.css, catalog.css, buy.css — «~/styles/zhk/hero.css?url»',
      ],
    );
  });
});

describe('AST вместо регэкспов: обходы ревью qa r1 P2-27 (10 из 10)', () => {
  it('шаблон: style= и on…= после `>` в выражении, <STYLE>, spread, вложенный JSX', () => {
    const t = [
      '<div data-x={a > b} style="color:red">1</div>',
      '<p data-y={a > b} onclick="x()">2</p>',
      '<STYLE>p{}</STYLE>',
      '<p {...{ style: "x" }}>3</p>',
      '<p {...{ onclick: "y()" }}>4</p>',
      '{ok && <b style="z">5</b>}',
      '<Card onlyMobile title="без ложных on…" />',
    ].join('\n');
    expect(lintAstroTemplate(t)).toEqual([
      '[no-style] 1: style=',
      '[no-sink] 2: onclick=',
      '[no-style] 3: <style>',
      '[no-style] 4: {...{style}}',
      '[no-sink] 5: {...{onclick}}',
      '[no-style] 6: style=',
    ]);
  });
  it('код: el["innerHTML"]=, setHTMLUnsafe, parseHTMLUnsafe, createContextualFragment, таймер строкой, Function', () => {
    const code = [
      'el["innerHTML"] = s;',
      'el[`outerHTML`] += s;',
      'el.setHTMLUnsafe(s);',
      'Document.parseHTMLUnsafe(s);',
      'range.createContextualFragment(s);',
      'setTimeout("go()", 10);',
      'setTimeout(() => go(), 10);',
      'const f = Function("a");',
      'document.writeln("x");',
      'const t: string = `ok`;',
    ].join('\n');
    expect(lintSinks(code)).toEqual([
      '[no-sink] 1: .innerHTML =',
      '[no-sink] 2: .outerHTML +=',
      '[no-sink] 3: .setHTMLUnsafe(',
      '[no-sink] 4: .parseHTMLUnsafe(',
      '[no-sink] 5: .createContextualFragment(',
      '[no-sink] 6: setTimeout(строка)',
      '[no-sink] 8: Function(',
      '[no-sink] 9: document.writeln(',
    ]);
  });
  it('<script> шаблона — по AST', () => {
    expect(lintAstroTemplate('<p>x</p>\n<script>\n  el["innerHTML"] = 1;\n</script>')).toEqual(['[no-sink] 3: .innerHTML =']);
  });
});
