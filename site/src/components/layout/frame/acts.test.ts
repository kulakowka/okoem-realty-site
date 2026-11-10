// Снимок ♡ (80 §80.12): {id, t, p, l, fp} по разметке карточки, превью ячейки и лота T08 (htmlparser2 + css-select —
// минимальный DOM для closest / querySelector / getAttribute / textContent)
import { is, selectAll, selectOne } from 'css-select';
import type { Element as DomEl } from 'domhandler';
import { textContent } from 'domutils';
import { parseDocument } from 'htmlparser2';
import { describe, expect, it } from 'vitest';
import { ZHK } from '../chrome-data';
import { ZHK_NAMES, lotLine, planOf, snap } from './acts';

interface Node {
  getAttribute(a: string): string | null;
  readonly textContent: string;
  querySelector(s: string): Node | null;
  querySelectorAll(s: string): Node[];
  closest(s: string): Node | null;
}
const wrap = (n: DomEl): Node => ({
  getAttribute: (a) => n.attribs[a] ?? null,
  get textContent() {
    return textContent(n);
  },
  querySelector: (s) => {
    const r = selectOne(s, n.children) as DomEl | null;
    return r ? wrap(r) : null;
  },
  querySelectorAll: (s) => (selectAll(s, n.children) as DomEl[]).map(wrap),
  closest: (s) => {
    for (let p: DomEl | null = n; p; p = p.parent?.type === 'tag' ? (p.parent as DomEl) : null) if (is(p, s)) return wrap(p);
    return null;
  },
});
/** Кнопка ♡ лота в разметке */
const fav = (html: string, id: string) => {
  const b = selectOne(`[data-act="fav"][data-lot="${id}"]`, parseDocument(html).children) as DomEl | null;
  if (!b) throw new Error(`нет ♡ ${id}`);
  return wrap(b) as unknown as Element;
};

// T08 (сборка lot, /zhk/tihiy-zaton/kvartira/k1-14/, сокращено): ссылка на T07 — в крошках, файл генплана во вкладке
// «Генплан» — раньше цены и единственный /plans/ в <main>
const T08 = `<body><header><a href="/izbrannoe/"><span class="hdr__n hdr__n--fav"></span></a></header>
<main id="main"><section class="lot-top"><nav class="crumbs"><ol>
<li><a href="/zhk/tihiy-zaton/planirovki/">Планировки</a></li>
<li><a href="/zhk/tihiy-zaton/planirovki/4e-86m/"><span><span class="nowrap">Евро-4</span> 86 м²</span></a></li></ol></nav>
<header class="lot-top__head"><div class="lot-meta__acts">
<button class="btn btn--icon lot-act" type="button" data-act="fav" data-lot="tz-k1-14" aria-pressed="false">♡</button></div></header>
<div class="tabs__panel"><img src="/plans/genplan-tz-k1.svg" width="600" height="400" alt="" loading="lazy"></div>
<p class="lot-price"><span data-price data-queue="tz-1"> 27 737 110 ₽ </span></p></section>
<section class="similar"><article><a href="/zhk/tihiy-zaton/kvartira/k2-7/">Кв. 7</a></article></section></main></body>`;

describe('acts: снимок ♡', () => {
  it('лот T08: fp — своя T07, не файл генплана; l и цена', () => {
    expect(snap(fav(T08, 'tz-k1-14'), 'tz-k1-14', 7)).toEqual({
      id: 'tz-k1-14',
      t: 7,
      p: 27_737_110,
      l: 'Кв. 14, корп. 1 · Тихий затон',
      fp: 'tz-4e-86m',
    });
  });
  it('карточка выдачи: план из src (зеркальная -m — та же планировка) или <use>', () => {
    const card = (plan: string) =>
      `<ol><li><article class="lot-card">${plan}<p data-price>24 512 000 ₽</p>
       <button data-act="fav" data-lot="oy-k4-118">♡</button></article></li></ol>`;
    expect(snap(fav(card('<img src="/plans/oy-2e-64m-m.svg" alt="">'), 'oy-k4-118'), 'oy-k4-118', 1)).toMatchObject({
      p: 24_512_000,
      l: 'Кв. 118, корп. 4 · Ольховый яр',
      fp: 'oy-2e-64m',
    });
    expect(snap(fav(card('<svg><use href="/plans/oy-1k-38m.svg#plan"></use></svg>'), 'oy-k4-118'), 'oy-k4-118', 1).fp).toBe('oy-1k-38m');
  });
  it('превью ячейки шахматки (popover) — свой план, не план страницы', () => {
    const html = `<main><img src="/plans/sg-3k-90m.svg" alt=""><section id="cell-preview" popover="manual">
      <img src="/plans/sg-1k-41m.svg" alt=""><p data-price>9 100 000 ₽</p>
      <button data-act="fav" data-lot="sg-k3-12">♡</button></section></main>`;
    expect(snap(fav(html, 'sg-k3-12'), 'sg-k3-12', 2)).toMatchObject({ fp: 'sg-1k-41m', p: 9_100_000 });
  });
  it('генплан, локация, чужой ЖК и не-планировка — fp нет; нет цены и плана — только id, t, l', () => {
    const html = `<article><img src="/plans/genplan-tz-k1.svg"><img src="/plans/lokaciya-tz.svg">
      <img src="/plans/oy-2e-64m.svg"><img src="/plans/tz-k1-e5.svg"><a href="/zhk/tihiy-zaton/planirovki/">Все</a>
      <button data-act="fav" data-lot="tz-k1-3">♡</button></article>`;
    expect(snap(fav(html, 'tz-k1-3'), 'tz-k1-3', 3)).toEqual({ id: 'tz-k1-3', t: 3, l: 'Кв. 3, корп. 1 · Тихий затон' });
    expect(planOf(null, 'tz')).toBeUndefined();
    expect(snap({ closest: () => null } as unknown as Element, 'x', 4)).toEqual({ id: 'x', t: 4 });
  });
  it('l — как lotLabel catalog; таунхаус — блок; ЖК — по префиксу', () => {
    expect(lotLine('sg-t2-1')).toBe('Таунхаус 1, блок 2 · Сосновая гряда');
    expect(lotLine('zz-k1-2')).toBe('Кв. 2, корп. 1');
    expect(lotLine('tz-p-12')).toBeUndefined();
  });
  it('ZHK_NAMES = имена ЖК каркаса (chrome-data)', () => {
    for (const z of ZHK) expect(ZHK_NAMES[z.id]).toBe(z.name);
  });
});
