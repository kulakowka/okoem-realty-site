import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classOwner,
  lintAstroTemplate,
  lintCss,
  lintCssImports,
  lintSinks,
  mediaAllowed,
  motionCss,
  motionCssDist,
  splitAstro,
  tokenDecls,
} from './lint-styles.mjs';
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
  it('CSS импортируют pages/ и layouts/: каркас и critical/; ?url — четыре файла (D129: lot.css)', () => {
    expect(lintCssImports('src/layouts/Base.astro', "import '~/styles/reset.css';\nimport s from '~/styles/site.css?url';")).toEqual([]);
    expect(
      lintCssImports(
        'src/pages/zhk/[zhk]/kvartira/[lot].astro',
        "import '~/styles/lot/critical/lot.css';\nimport c from '~/styles/catalog/catalog.css?url';",
      ),
    ).toEqual([]);
    // D129: lot.css — четвёртый файл ?url (T06–T10: LotPage, genplan, planirovki), в т. ч. относительным путём
    expect(
      lintCssImports(
        'src/pages/zhk/[zhk]/planirovki/index.astro',
        "import l from '~/styles/lot/lot.css?url';\nimport b from '../../styles/buy/buy.css?url';",
      ),
    ).toEqual([]);
    expect(
      lintCssImports('src/pages/genplan.astro', "import x from '~/styles/lot/plan-card.css?url';\nimport y from '~/styles/lot.css?url';"),
    ).toEqual([
      '[css-import] 1: ?url только у site.css, catalog.css, lot.css, buy.css — «~/styles/lot/plan-card.css?url»',
      '[css-import] 2: ?url только у site.css, catalog.css, lot.css, buy.css — «~/styles/lot.css?url»',
    ]);
    // кит core вне site.css (D115): страница импортирует партиал сама; компонент — нет; чужой каталог components/ — нет
    expect(
      lintCssImports(
        'src/pages/novosti/index.astro',
        "import '~/components/ui/kit/pager.css';\nimport '../../components/ui/kit/data-table.css';",
      ),
    ).toEqual([]);
    expect(lintCssImports('src/components/content/News.astro', "import '~/components/ui/kit/pager.css';")).toEqual([
      '[css-import] 1: CSS импортируют только pages/ и layouts/ — «~/components/ui/kit/pager.css»',
    ]);
    expect(
      lintCssImports('src/pages/faq.astro', "import '~/components/ui/kits/pager.css';\nimport '~/components/ui/kit/x/y.css';"),
    ).toEqual([
      '[css-import] 1: только critical/, каркас и кит core — «~/components/ui/kits/pager.css»',
      '[css-import] 2: только critical/, каркас и кит core — «~/components/ui/kit/x/y.css»',
    ]);
    expect(lintCssImports('src/components/lot/LotCard.astro', "import '~/styles/lot/critical/lot.css';")).toEqual([
      '[css-import] 1: CSS импортируют только pages/ и layouts/ — «~/styles/lot/critical/lot.css»',
    ]);
    expect(lintCssImports('src/pages/index.astro', "import '~/styles/zhk/index.css';\nimport u from '~/styles/zhk/hero.css?url';")).toEqual(
      [
        '[css-import] 1: только critical/, каркас и кит core — «~/styles/zhk/index.css»',
        '[css-import] 2: ?url только у site.css, catalog.css, lot.css, buy.css — «~/styles/zhk/hero.css?url»',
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

describe('[motion-css] (40 §40.12 п. 1, §40.11.2; 30 §30.18): по нарушению на правило', () => {
  const zones = loadZones();
  const tokens = tokenDecls(':root{--dur-2:200ms;--dur-3:320ms;--ease-out:cubic-bezier(.22,.61,.36,1)}');
  const NP = (css: string) => `@media (prefers-reduced-motion: no-preference){${css}}`;
  const run = (css: string, o: { inline?: boolean } = {}) =>
    motionCss(css, { where: o.inline ? 'inline' : '/_astro/site.X.css', inline: o.inline, tokens, zones }).map((e) =>
      e.replace(/^\[motion-css\] \S+ /, ''),
    );
  it('чистое — без ошибок: переходы по токенам, сдвиг в no-preference (и вложенный @media), цвета', () => {
    const css = [
      '.btn{transition:background-color var(--dur-2) var(--ease-out),color var(--dur-2)}',
      NP('.sheet{transition:translate var(--dur-3) var(--ease-out),opacity var(--dur-3)}'),
      '.chip{&:hover{@media (prefers-reduced-motion: no-preference){transition:scale var(--dur-2)}}}',
      '.dlg{transition:display var(--dur-2) allow-discrete,overlay var(--dur-2) allow-discrete,opacity var(--dur-2)}',
      '.tip{transition:visibility 0s linear var(--dur-2)}',
      'details::details-content{transition:block-size var(--dur-3)}',
      '.x{transition:none}',
    ].join('\n');
    expect(run(css)).toEqual([]);
  });
  it('transition: all — явный и неявный (только длительность)', () => {
    expect(run('.a{transition:all var(--dur-2)}')).toEqual(['«.a»: transition: all (40 §40.1) (core)']);
    expect(run('.cat-a{transition:var(--dur-2)}')).toEqual([]); // всё в var() — свойство не разобрать, не «all»
    expect(run('.flt-a{transition:opacity var(--dur-2), 0s linear}')).toEqual(['«.flt-a»: transition: all (40 §40.1) (catalog)']);
  });
  it('свойства вне §40.11.2: top, width, box-shadow; block-size вне ::details-content; кадры', () => {
    expect(run('.hdr{transition:top var(--dur-3),width var(--dur-3)}')).toEqual([
      '«.hdr»: transition top — вне 40 §40.11.2 (core)',
      '«.hdr»: transition width — вне 40 §40.11.2 (core)',
    ]);
    expect(run('.lot-gp__a{transition-property:box-shadow}')).toEqual(['«.lot-gp__a»: transition box-shadow — вне 40 §40.11.2 (lot)']);
    expect(run('.fold{transition:block-size var(--dur-3)}')).toEqual(['«.fold»: transition block-size — вне 40 §40.11.2 (core)']);
    expect(run('@keyframes grow{to{height:10px;opacity:1}}')).toEqual(['@keyframes grow: height — вне 40 §40.11.2']);
  });
  it('сдвиг, масштаб, поворот вне no-preference — переход и анимация; spin и lead-spin — можно', () => {
    expect(run('.fam__q.is-on:not(:first-of-type){transition:opacity var(--dur-3),translate var(--dur-3)}')).toEqual([
      '«.fam__q.is-on:not(:first-of-type)»: transition translate вне @media (prefers-reduced-motion: no-preference) (buy)',
    ]);
    expect(run('@media (prefers-reduced-motion: reduce){.a{transition:scale var(--dur-2)}}')).toEqual([
      '«.a»: transition scale вне @media (prefers-reduced-motion: no-preference) (core)',
    ]);
    expect(run('@media not all and (prefers-reduced-motion: no-preference){.a{transition:rotate var(--dur-2)}}')).toHaveLength(1);
    const kf = '@keyframes up{to{translate:0 -8px}}@keyframes spin{to{rotate:1turn}}@keyframes lead-spin{to{rotate:1turn}}';
    expect(
      run(
        `${kf}.zhk-a{animation:up var(--dur-3) both}.sk{animation:spin 800ms linear infinite}.lead__b{animation:.8s linear infinite lead-spin}`,
      ),
    ).toEqual(['«.zhk-a»: animation up (сдвиг, масштаб, поворот) вне @media (prefers-reduced-motion: no-preference) (complex)']);
    expect(run(`${kf}${NP('.zhk-a{animation-name:up}')}`)).toEqual([]);
  });
  it('will-change, backdrop-filter, filter: blur, mix-blend-mode (30 §30.18)', () => {
    expect(
      run('.a{will-change:transform}.b{backdrop-filter:blur(4px)}._c{filter:blur(2px)}.d{filter:grayscale(1)}.e{mix-blend-mode:multiply}'),
    ).toEqual([
      '«.a»: will-change (статический — 40 §40.1, 30 §30.18) (core)',
      '«.b»: backdrop-filter (30 §30.18) (core)',
      '«._c»: filter: blur (30 §30.18) (core)',
      '«.e»: mix-blend-mode (30 §30.18) (core)',
    ]);
  });
  it('литералы ms, s, cubic-bezier( — только tokens.css; 0s, .01ms и 150ms в reduce, 800ms у spin — можно', () => {
    expect(run('.cat-x{animation:fade 300ms}@keyframes fade{to{opacity:1}}')).toEqual([
      '«.cat-x»: литерал 300ms в animation — вне tokens.css (40 §40.2) (catalog)',
    ]);
    expect(run('.a{transition:opacity .2s cubic-bezier(.1,.2,.3,.4)}')).toEqual([
      '«.a»: литерал 200ms в transition — вне tokens.css (40 §40.2) (core)',
      '«.a»: литерал cubic-bezier( в transition — вне tokens.css (40 §40.2) (core)',
    ]);
    expect(run('.a{transition-timing-function:cubic-bezier(.1,.2,.3,.4)}')).toEqual([
      '«.a»: литерал cubic-bezier( в transition-timing-function — вне tokens.css (40 §40.2) (core)',
    ]);
    expect(run('.a{transition:opacity 0s;transition-delay:0s}')).toEqual([]);
    expect(
      run('@media (prefers-reduced-motion: reduce){*{animation-duration:.01ms!important}.dlg{transition:opacity 150ms linear}}'),
    ).toEqual([]);
    expect(run('.dlg{transition:opacity 150ms linear}')).toEqual(['«.dlg»: литерал 150ms в transition — вне tokens.css (40 §40.2) (core)']);
    // токен ядра — можно (в сборке .32s = 320ms), тот же токен с другим значением или новый — нет
    expect(run(':root{--dur-3:.32s;--ease-out:cubic-bezier(.22,.61,.36,1)}')).toEqual([]);
    expect(run(':root{--dur-3:300ms}.cat{--my-dur:250ms}')).toEqual([
      '«:root»: литерал 300ms в --dur-3 — вне tokens.css (40 §40.2) (core)',
      '«.cat»: литерал 250ms в --my-dur — вне tokens.css (40 §40.2) (catalog)',
    ]);
  });
  it('@view-transition и ::view-transition-* — только инлайн и только в no-preference', () => {
    const vt = '@view-transition{navigation:auto}::view-transition-group(*){animation-duration:var(--dur-3)}';
    expect(run(NP(vt), { inline: true })).toEqual([]);
    expect(run(NP(vt))).toEqual([
      '@view-transition: только в инлайн-критическом CSS (40 §40.8.1)',
      '«::view-transition-group(*)»: ::view-transition-* — только в инлайн-критическом CSS (40 §40.8.1) (core)',
    ]);
    expect(run(vt, { inline: true })).toEqual(['@view-transition: вне @media (prefers-reduced-motion: no-preference)']);
  });
  it('дискретные — только allow-discrete или 0s', () => {
    expect(run('.flt-sum{transition:visibility var(--dur-2)}')).toEqual([
      '«.flt-sum»: transition visibility без allow-discrete или 0s (catalog)',
    ]);
    expect(run('.flt-sum{transition:visibility var(--dur-2);transition-behavior:allow-discrete}')).toEqual([]);
  });
  it('100vw в ширинах (left: -100vw — можно), vh у hero и шторок, LCP: content-visibility и CSS-фон', () => {
    expect(run('.a{width:100vw;max-inline-size:calc(100vw - 32px)}.hz{left:-100vw;inline-size:300vw}')).toEqual([
      '«.a»: 100vw в width (30 §30.18: overflow) (core)',
      '«.a»: 100vw в max-inline-size (30 §30.18: overflow) (core)',
    ]);
    expect(
      run('.hero__media{min-height:100vh}.sheet__body{max-block-size:90vh}.sheet{max-height:90dvh}.hero-passed .hdr{height:100vh}'),
    ).toEqual([
      '«.hero__media»: vh в min-height у hero/шторки — svh/dvh (30 §30.18) (complex)',
      '«.sheet__body»: vh в max-block-size у hero/шторки — svh/dvh (30 §30.18) (core)',
    ]);
    expect(run('.hero{content-visibility:auto;background:url(/a.jpg)}.zhk-sec{content-visibility:auto}')).toEqual([
      '«.hero»: content-visibility у LCP и в 1Э (30 §30.18) (complex)',
      '«.hero»: CSS-фон у LCP (30 §30.18) (complex)',
    ]);
  });
  it('сборка: файлы _astro и инлайн <style> без повторов, кадры из другого файла, токены ядра', () => {
    const dist = mkdtempSync(join(tmpdir(), 'motion-css-'));
    try {
      mkdirSync(join(dist, '_astro'));
      mkdirSync(join(dist, 'a'));
      writeFileSync(join(dist, '_astro', 'site.H1.css'), '@keyframes up{to{translate:0 8px}}.chip{will-change:transform}');
      const page = `<html><head><style>:root{--dur-3:.32s}.zhk-x{animation:up var(--dur-3)}</style></head><body></body></html>`;
      writeFileSync(join(dist, 'index.html'), page);
      writeFileSync(join(dist, 'a', 'index.html'), page);
      expect(motionCssDist(dist, { tokensCss: ':root{--dur-3:320ms}', zones }).sort()).toEqual([
        '[motion-css] /_astro/site.H1.css «.chip»: will-change (статический — 40 §40.1, 30 §30.18) (core)',
        '[motion-css] inline «.zhk-x»: animation up (сдвиг, масштаб, поворот) вне @media (prefers-reduced-motion: no-preference) (complex)',
      ]);
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });
});
