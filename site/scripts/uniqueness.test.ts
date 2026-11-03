// uniqueness: шинглы по группам 06 §3.4, объём [words], [kw-stuff] и тексты посадочных [facet-text] (50 §50.13, D94).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { goodFiles, goodPubs, page, prose, writeSite } from '../seo/fixtures/mini-site.mjs';
import { baseContext, parsePage } from './seo-assert.mjs';
import { facetTextWords, mainText, phraseCount, run } from './uniqueness.mjs';

type Files = Record<string, string | Buffer>;
type Opts = Parameters<typeof baseContext>[0];
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
function gate(mut?: (f: Files) => void, o: Opts = {}, extra = {}) {
  const files = goodFiles();
  mut?.(files);
  const dist = writeSite(files);
  dirs.push(dist);
  return run(baseContext({ dist, pubs: goodPubs(), zhkSlugs: ['tihiy-zaton'], ...o }), [], extra);
}
const zhk = (slug: string, seed: number, extra = '') =>
  page({
    path: `/zhk/${slug}/`,
    title: `ЖК «${slug}» — сайт застройщика · демо`,
    h1: `ЖК «${slug}»`,
    main: `<p>${prose(950, seed)}</p>${extra}`,
  });

describe('uniqueness', () => {
  it('образцовый сайт чист', () => {
    const r = gate();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('[text] два ЖК с одним текстом — ниже 0,8; разные тексты проходят', () => {
    const same = gate((f) => (f['zhk/kopiya/index.html'] = zhk('kopiya', 1)));
    expect(same.errors.filter((e) => e.startsWith('[text]'))).toEqual([
      '[text] /zhk/kopiya/: ЖК: уникальность против /zhk/tihiy-zaton/ 0.00 < 0.8',
      '[text] /zhk/tihiy-zaton/: ЖК: уникальность против /zhk/kopiya/ 0.01 < 0.8',
    ]);
    const diff = gate((f) => (f['zhk/drugoy/index.html'] = zhk('drugoy', 2)));
    expect(diff.errors).toEqual([]);
    expect(diff.min.u).toBeGreaterThan(0.8);
  });
  it('[words] T03 короче 900 — ошибка; шаблон из данных (T12) — предупреждение', () => {
    const r = gate((f) => {
      f['zhk/tihiy-zaton/index.html'] = zhk('tihiy-zaton', 1).replace(prose(950, 1), prose(300, 1));
      f['zhk/tihiy-zaton/lokaciya/index.html'] = page({
        path: '/zhk/tihiy-zaton/lokaciya/',
        title: 'x',
        h1: 'Расположение',
        main: `<p>${prose(50)}</p>`,
      });
    });
    expect(r.errors).toEqual(['[words] /zhk/tihiy-zaton/: слов 303 < 900']);
    expect(r.warnings).toEqual(['[words] /zhk/tihiy-zaton/lokaciya/: слов 51 < 200 (D94 п. 5)']);
  });
  it('[words] выше максимума — предупреждение; <details> на T03 не считается', () => {
    const r = gate((f) => (f['zhk/tihiy-zaton/index.html'] = zhk('tihiy-zaton', 1, `<p>${prose(700, 3)}</p>`)));
    expect(r.warnings).toEqual(['[words] /zhk/tihiy-zaton/: слов 1653 > 1500']);
    const d = gate(
      (f) => (f['zhk/tihiy-zaton/index.html'] = zhk('tihiy-zaton', 1, `<details><summary>FAQ</summary><p>${prose(700, 3)}</p></details>`)),
    );
    expect(d.warnings).toEqual([]);
  });
  it('[kw-stuff] фраза H1 трижды в тексте и дважды в H2', () => {
    const h1 = '2-комнатные квартиры в ЖК «Тихий затон»';
    const r = gate((f) => {
      f['zhk/tihiy-zaton/kvartiry/2-komnatnye/index.html'] = page({
        path: '/zhk/tihiy-zaton/kvartiry/2-komnatnye/',
        title: 'x',
        h1,
        main: `<h2>${h1}: цены</h2><h2>Ещё ${h1}</h2><p>${prose(300, 5)} ${h1}. ${h1}. ${h1}.</p>`,
      });
    });
    expect(r.errors.filter((e) => e.startsWith('[kw-stuff]'))).toEqual([
      `[kw-stuff] /zhk/tihiy-zaton/kvartiry/2-komnatnye/: фраза H1 «${h1}» в тексте 3 раза (≤ 2)`,
      '[kw-stuff] /zhk/tihiy-zaton/kvartiry/2-komnatnye/: фраза H1 в H2 2 раза (≤ 1)',
    ]);
  });
  it('[facet-text] тексты посадочных в content: есть, короткий, нет; без content — предупреждение', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-content-'));
    dirs.push(dir);
    writeSite(
      {
        'zhk/tihiy-zaton.md': `---\nlandings:\n  2-komnatnye: "${prose(90, 1)}"\n  3-komnatnye: "${prose(20, 2)}"\n---\nТекст.\n`,
        'pages/kvartiry/sdacha.md': `---\ntitle: x\n---\n${prose(160, 3)}\n`,
      },
      dir,
    );
    const landings = [
      { path: '/zhk/tihiy-zaton/kvartiry/2-komnatnye/', t: 'T05' as const, zhk: 'tz', facet: '2-komnatnye', count: 9, share: 0.1 },
      { path: '/zhk/tihiy-zaton/kvartiry/3-komnatnye/', t: 'T05' as const, zhk: 'tz', facet: '3-komnatnye', count: 9, share: 0.1 },
      { path: '/kvartiry/sdacha-2027/', t: 'T16' as const, facet: 'sdacha-2027', count: 20, share: 0.1 },
      { path: '/kvartiry/penthausy/', t: 'T16' as const, facet: 'penthausy', count: 20, share: 0.1 },
    ];
    const slugOf = (id: string) => (id === 'tz' ? 'tihiy-zaton' : undefined);
    const r = gate(undefined, { landings }, { contentDir: dir, slugOf });
    expect(r.errors).toEqual([
      '[facet-text] /zhk/tihiy-zaton/kvartiry/3-komnatnye/: текст 20 слов < 80',
      '[facet-text] /kvartiry/penthausy/: нет текста (pages/kvartiry/penthausy.md)',
    ]);
    const early = gate(undefined, { landings, ready: { content: false } }, { contentDir: dir, slugOf });
    expect(early.errors).toEqual([]);
    expect(facetTextWords(landings[2], slugOf, dir)).toBe(160);
  });
  it('mainText: без навигации, форм, карточек и крошек; phraseCount по словам', () => {
    const p = parsePage(
      '<html><body><main><h1>Заголовок</h1><nav class="crumbs"><a href="/">Главная</a></nav><p>Текст страницы</p><form><label>Имя</label></form><article class="lot-card"><p>Квартира</p></article></main></body></html>',
      '/x/',
    );
    expect(mainText(p)).toBe('Заголовок Текст страницы');
    expect(phraseCount('Квартиры в ЖК «А». Квартиры в ЖК «А»!', 'квартиры в жк а')).toBe(2);
  });
});

describe('uniqueness: ревью r1', () => {
  it('[words]: H1 в <header> статьи и концовка в <footer> статьи — текст; шапка и футер сайта — нет', () => {
    const p = parsePage(
      '<body><header class="site-header"><p>шапка сайта</p></header><main><article><header><h1>Заголовок статьи</h1></header><p>текст</p><footer><p>концовка новости</p></footer></article></main><footer class="ftr"><p>футер</p></footer></body>',
      '/novosti/x/',
    );
    expect(mainText(p)).toBe('Заголовок статьи текст концовка новости');
  });
  it('[text] T07: блоки ЖК (≥ 75 % страниц своего ЖК) и оговорки — шаблон подгруппы, не копия', () => {
    const plan = (zhk: string, slug: string, seed: number, block: string, legal = '') =>
      page({
        path: `/zhk/${zhk}/planirovki/${slug}/`,
        title: `Планировка ${slug} в ЖК «${zhk}» · демо`,
        h1: `Планировка ${slug} ${zhk}`,
        main: `<p>${prose(140, seed)}</p><section>${block}</section>${legal}`,
      });
    const add = (dz: boolean) => (f: Files) => {
      ['3e-64m', '3e-82m', '4e-108m', '4e-126m'].forEach((s, i) => {
        const legal = dz ? `<p class="disclaimer" data-disclaimer="zhk" data-queues="vl-1">${prose(60, 77)}</p>` : '';
        f[`zhk/vysokiy-lug/planirovki/${s}/index.html`] = plan('vysokiy-lug', s, 30 + i, prose(120, 99), legal);
        f[`zhk/tihiy-zaton/planirovki/${s}/index.html`] = plan('tihiy-zaton', s, 40 + i, prose(120, 98));
      });
    };
    const r = gate(add(true));
    expect(r.errors.filter((e) => e.startsWith('[text]'))).toEqual([]);
    expect(r.warnings.filter((e) => e.startsWith('[text]'))).toEqual([]);
    // копия текста внутри ЖК по-прежнему видна
    const copy = gate((f) => {
      add(false)(f);
      f['zhk/vysokiy-lug/planirovki/3e-82m/index.html'] = plan('vysokiy-lug', '3e-82m', 30, prose(120, 99));
    });
    expect(copy.errors.filter((e) => e.startsWith('[text]'))).toEqual([
      '[text] /zhk/vysokiy-lug/planirovki/3e-64m/: планировки: уникальность против /zhk/vysokiy-lug/planirovki/3e-82m/ 0.02 < 0.4',
      '[text] /zhk/vysokiy-lug/planirovki/3e-82m/: планировки: уникальность против /zhk/vysokiy-lug/planirovki/3e-64m/ 0.02 < 0.4',
    ]);
  });
});
