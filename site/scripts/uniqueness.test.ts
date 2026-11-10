// uniqueness: шинглы по группам 06 §3.4, объём [words], [kw-stuff] и тексты посадочных [facet-text] (50 §50.13, D94).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { goodFiles, goodPubs, page, prose, writeSite } from '../seo/fixtures/mini-site.mjs';
import { baseContext, parsePage } from './seo-assert.mjs';
import { COPY_MAX, SHINGLE, facetTextWords, handwrittenWords, mainText, phraseCount, run, shingles, textFileOf } from './uniqueness.mjs';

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
      '[text] /zhk/kopiya/: ЖК: копия /zhk/tihiy-zaton/ — сырой текст совпал на 100 % (уникальность 0.00)',
      '[text] /zhk/tihiy-zaton/: ЖК: копия /zhk/kopiya/ — сырой текст совпал на 99 % (уникальность 0.01)',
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
      '[words] /zhk/tihiy-zaton/: рукописных 1 < 500 (src/content/zhk/tihiy-zaton.md, 50 §50.13)',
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
      '[text] /zhk/vysokiy-lug/planirovki/3e-64m/: планировки: копия /zhk/vysokiy-lug/planirovki/3e-82m/ — сырой текст совпал на 99 % (уникальность 0.01)',
      '[text] /zhk/vysokiy-lug/planirovki/3e-82m/: планировки: копия /zhk/vysokiy-lug/planirovki/3e-64m/ — сырой текст совпал на 99 % (уникальность 0.01)',
    ]);
  });
});

describe('uniqueness: ревью r2 — массовые дубли, шаблон подгруппы, рукописные минимумы', () => {
  const SLUGS = Array.from({ length: 13 }, (_, i) => `${(i % 5) + 2}e-${40 + i}m`);
  const plan = (zhk: string, slug: string, body: string) =>
    page({
      path: `/zhk/${zhk}/planirovki/${slug}/`,
      title: `Планировка ${slug} · демо`,
      h1: `Планировка ${slug} ${zhk}`,
      main: `<p>${body}</p>`,
    });
  /** 13 T07 «Тихого затона» (copies — одинаковых) + 4 T07 «Ольхового яра» */
  const site = (copies: number) => (f: Files) => {
    SLUGS.forEach(
      (s, i) => (f[`zhk/tihiy-zaton/planirovki/${s}/index.html`] = plan('tihiy-zaton', s, prose(150, i < copies ? 500 : 600 + i))),
    );
    ['2e-50m', '3e-70m', '4e-90m', '5e-110m'].forEach(
      (s, i) => (f[`zhk/olhovyy-yar/planirovki/${s}/index.html`] = plan('olhovyy-yar', s, prose(150, 700 + i))),
    );
  };
  const copiesFlagged = (copies: number) =>
    new Set(
      gate(site(copies))
        .errors.filter((e) => /планировки: копия/.test(e))
        .map((e) => e.split(':')[0]),
    ).size;
  it.each([13, 10, 4])('%i из 13 одинаковых T07 — каждая копия ✗ (фильтр шаблона дубль не прячет)', (n) => {
    expect(copiesFlagged(n)).toBe(n);
  });
  it('разные T07 — чисто; минимум отчёта у копий — их сырая уникальность, не 1,00 пустого множества', () => {
    expect(gate(site(0)).errors.filter((e) => e.startsWith('[text]'))).toEqual([]);
    expect(gate(site(13)).min.u).toBeLessThan(0.1);
  });
  it('шаблон подгруппы — только шингл, общий с T07 другого ЖК; своих шинглов < 30 % — △', () => {
    const shared = prose(120, 900); // блок на всех T07 обоих ЖК — шаблон
    const r = gate((f) => {
      ['2e-50m', '3e-70m', '4e-90m', '5e-110m'].forEach((s, i) => {
        f[`zhk/tihiy-zaton/planirovki/${s}/index.html`] = plan('tihiy-zaton', s, `${prose(30, 800 + i)} ${shared}`);
        f[`zhk/olhovyy-yar/planirovki/${s}/index.html`] = plan('olhovyy-yar', s, `${prose(140, 850 + i)} ${shared}`);
      });
    });
    expect(r.errors.filter((e) => e.startsWith('[text]'))).toEqual([]);
    expect(r.warnings.filter((w) => w.startsWith('[text]')).map((w) => w.replace(/\d+ %/, 'N %'))).toEqual(
      ['2e-50m', '3e-70m', '4e-90m', '5e-110m'].map(
        (s) => `[text] /zhk/tihiy-zaton/planirovki/${s}/: планировки: своих шинглов N % < 30 % — текст почти весь из блоков шаблона`,
      ),
    );
  });
  it('[words] рукописные: T03 ≥ 500 (zhk/{slug}.md), T15 ≥ 150 (pages/kvartiry/index.md); файл чужой зоны до интеграции — △', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-hw-'));
    dirs.push(dir);
    writeSite(
      {
        // комментарий со «>» внутри: снятый только как тег, он оставил бы 40 слов хвоста — и 521 ≥ 500
        'zhk/tihiy-zaton.md': `---\ntitle: x\nfaq: [a]\n---\n<!-- черновик -> ${prose(40, 9)} -->\n${prose(480, 1)} {{d 2026-11-14}}\n`,
        'pages/kvartiry/index.md': `---\ntitle: x\n---\n${prose(160, 2)}\n`,
      },
      dir,
    );
    expect(handwrittenWords(join(dir, 'zhk/tihiy-zaton.md'))).toBe(481);
    const r = gate(undefined, {}, { contentDir: dir });
    expect(r.errors.filter((e) => e.includes('рукописн'))).toEqual([
      '[words] /zhk/tihiy-zaton/: рукописных 481 < 500 (src/content/zhk/tihiy-zaton.md, 50 §50.13)',
    ]);
    const owner = (rel: string) => (rel.startsWith('src/content/') ? 'content' : null);
    const early = gate(undefined, { integrated: false, zone: 'complex', ownerOfFile: owner }, { contentDir: dir });
    expect(early.errors.filter((e) => e.includes('рукописн'))).toEqual([]);
    expect(early.warnings.filter((e) => e.includes('рукописн'))).toEqual([
      '[words] /zhk/tihiy-zaton/: рукописных 481 < 500 (src/content/zhk/tihiy-zaton.md, 50 §50.13) (content ещё не сдала src/content/zhk/tihiy-zaton.md)',
    ]);
    // своя зона (content) — ✗ и до интеграции
    expect(
      gate(undefined, { integrated: false, zone: 'content', ownerOfFile: owner }, { contentDir: dir }).errors.filter((e) =>
        e.includes('рукописн'),
      ),
    ).toHaveLength(1);
    writeSite({ 'zhk/tihiy-zaton.md': `---\ntitle: x\n---\n${prose(520, 1)}\n` }, dir);
    expect(gate(undefined, {}, { contentDir: dir }).errors.filter((e) => e.includes('рукописн'))).toEqual([]);
  });
});

describe('uniqueness: границы 50 §50.13 (мутанты r2)', () => {
  it('шингл — 5 слов: из 5 слов — один, из 6 — два', () => {
    expect(shingles('раз два три четыре пять').size).toBe(1);
    expect(shingles('раз два три четыре пять шесть').size).toBe(2);
    expect(SHINGLE).toBe(5);
  });
  it('[words] T16 ≥ 400: 400 — можно, 399 — нет', () => {
    const t16 = (n: number) =>
      gate((f) => {
        f['kvartiry/studii/index.html'] = page({
          path: '/kvartiry/studii/',
          title: 'Студии · демо',
          h1: 'Студии',
          main: `<p>${prose(n - 1, 4)}</p>`,
        });
      }).errors.filter((e) => e.startsWith('[words] /kvartiry/studii/'));
    expect(t16(400)).toEqual([]);
    expect(t16(399)).toEqual(['[words] /kvartiry/studii/: слов 399 < 400']);
  });
  it('[words] рукописные T03: 500 — можно, 499 — нет', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-hw500-'));
    dirs.push(dir);
    const hw = (n: number) => {
      writeSite({ 'zhk/tihiy-zaton.md': `---\ntitle: x\n---\n${prose(n, 1)}\n` }, dir);
      return gate(undefined, {}, { contentDir: dir }).errors.filter((e) => e.includes('рукописн'));
    };
    expect(hw(500)).toEqual([]);
    expect(hw(499)).toEqual(['[words] /zhk/tihiy-zaton/: рукописных 499 < 500 (src/content/zhk/tihiy-zaton.md, 50 §50.13)']);
  });
});

describe('uniqueness: границы правил r2 (живые мутанты прогона)', () => {
  const plan = (zhk: string, slug: string, body: string) =>
    page({
      path: `/zhk/${zhk}/planirovki/${slug}/`,
      title: `Планировка ${slug} · демо`,
      h1: `Планировка ${slug} ${zhk}`,
      main: `<p>${body}</p>`,
    });
  const SL = ['2e-50m', '3e-70m', '4e-90m', '5e-110m'];
  const t07 = (r: ReturnType<typeof gate>) => r.errors.filter((e) => e.startsWith('[text]'));
  it('T07 ≥ 0,4: пара с общим блоком на ½ страниц ЖК — уникальность ≈ 0,35 → ✗ (не копия: сырых общих < 90 %)', () => {
    const r = gate((f) => {
      SL.forEach((s, i) => {
        const shared = i < 2 ? prose(130, 950) : prose(130, 960 + i); // блок только у первых двух — не шаблон (< 75 %)
        f[`zhk/tihiy-zaton/planirovki/${s}/index.html`] = plan('tihiy-zaton', s, `${prose(70, 900 + i)} ${shared}`);
        f[`zhk/olhovyy-yar/planirovki/${s}/index.html`] = plan('olhovyy-yar', s, prose(200, 980 + i));
      });
    });
    expect(t07(r)).toEqual([
      expect.stringMatching(
        /^\[text\] \/zhk\/tihiy-zaton\/planirovki\/2e-50m\/: планировки: уникальность против \/zhk\/tihiy-zaton\/planirovki\/3e-70m\/ 0\.3\d < 0\.4$/,
      ),
      expect.stringMatching(
        /^\[text\] \/zhk\/tihiy-zaton\/planirovki\/3e-70m\/: планировки: уникальность против \/zhk\/tihiy-zaton\/planirovki\/2e-50m\/ 0\.3\d < 0\.4$/,
      ),
    ]);
  });
  it('шаблон группы — ≥ 75 %: блок у 3 из 5 подборок (60 %) — не шаблон, уникальность падает', () => {
    const facets = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye'];
    const r = gate((f) => {
      facets.forEach((x, i) => {
        const block = i < 2 ? prose(300, 700) : prose(300, 710 + i);
        f[`kvartiry/${x}/index.html`] = page({
          path: `/kvartiry/${x}/`,
          title: `${x} · демо`,
          h1: `Подборка ${x}`,
          main: `<p>${prose(120, 720 + i)} ${block}</p>`,
        });
      });
      f['kvartiry/index.html'] = page({
        path: '/kvartiry/',
        title: 'Квартиры · демо',
        h1: 'Квартиры',
        main: `<p>${prose(300, 730)} ${prose(300, 700)}</p>`,
      });
    });
    // блок на 3 из 5 страниц группы (2 подборки + T15): < ⌈5 × 0,75⌉ = 4 — в сравнение идёт
    expect(r.errors.filter((e) => /^\[text\] \/kvartiry\/(studii|1-komnatnye)\/: подборки/.test(e)).length).toBeGreaterThan(0);
  });
  it('шаблон подгруппы ЖК (T07) — только шингл, общий с T07 другого ЖК: блок одного ЖК на 4 из 4 — в сравнении', () => {
    const r = gate((f) => {
      SL.forEach((s, i) => {
        f[`zhk/tihiy-zaton/planirovki/${s}/index.html`] = plan('tihiy-zaton', s, `${prose(45, 1000 + i)} ${prose(120, 1100)}`);
        f[`zhk/olhovyy-yar/planirovki/${s}/index.html`] = plan('olhovyy-yar', s, prose(200, 1200 + i));
      });
    });
    expect(t07(r).filter((e) => e.includes('/zhk/tihiy-zaton/')).length).toBe(12); // 4 × 3 пары < 0,4
  });
  it('[words] рукописные T15 ≥ 150 (pages/kvartiry/index.md): 150 — можно, 149 — нет', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-hw150-'));
    dirs.push(dir);
    const hw = (n: number) => {
      writeSite(
        { 'pages/kvartiry/index.md': `---\ntitle: x\n---\n${prose(n, 2)}\n`, 'zhk/tihiy-zaton.md': `---\n---\n${prose(520, 1)}\n` },
        dir,
      );
      return gate(
        (f) =>
          (f['kvartiry/index.html'] = page({
            path: '/kvartiry/',
            title: 'Квартиры · демо',
            h1: 'Квартиры',
            main: `<p>${prose(320, 5)}</p>`,
          })),
        {},
        { contentDir: dir },
      ).errors.filter((e) => e.includes('рукописн'));
    };
    expect(hw(150)).toEqual([]);
    expect(hw(149)).toEqual(['[words] /kvartiry/: рукописных 149 < 150 (src/content/pages/kvartiry/index.md, 50 §50.13)']);
  });
});

describe('uniqueness: ревью r1 (10.11) — pending текста content, границы копии и шаблона', () => {
  const owner = (rel: string) => (rel.startsWith('src/content/') ? 'content' : null);
  const short = (f: Files) => (f['zhk/tihiy-zaton/index.html'] = zhk('tihiy-zaton', 1).replace(prose(950, 1), prose(300, 1)));
  const twin = (f: Files) => (f['zhk/kopiya/index.html'] = zhk('kopiya', 1));
  const codes = (xs: string[], code: string) => xs.filter((x) => x.startsWith(`[${code}]`));
  it('textFileOf: T03 и T05 — zhk/{slug}.md, T15 — index.md, T16 — {facet}.md (sdacha-YYYY — sdacha.md), прочие — null', () => {
    expect(textFileOf({ t: 'T03', path: '/zhk/tihiy-zaton/' })).toBe('zhk/tihiy-zaton.md');
    expect(textFileOf({ t: 'T15', path: '/kvartiry/' })).toBe('pages/kvartiry/index.md');
    expect(textFileOf({ t: 'T16', path: '/kvartiry/studii/' })).toBe('pages/kvartiry/studii.md');
    expect(textFileOf({ t: 'T16', path: '/kvartiry/sdacha-2027/' })).toBe('pages/kvartiry/sdacha.md');
    expect(textFileOf({ t: 'T05', path: '/zhk/tihiy-zaton/kvartiry/studii/' })).toBe('zhk/tihiy-zaton.md'); // landings.{tip}
    expect(textFileOf({ t: 'T07', path: '/zhk/tihiy-zaton/planirovki/3e-72m/' })).toBeNull();
  });
  it('T03 без src/content: [words] и [text] — △ «content ещё не сдала тексты»; сборка content (--zone content) — ✗', () => {
    const noContent = gate(
      (f) => {
        short(f);
        twin(f);
      },
      { ready: { content: false }, integrated: false, zone: 'complex', ownerOfFile: owner },
    );
    expect(codes(noContent.errors, 'words')).toEqual([]);
    expect(codes(noContent.errors, 'text')).toEqual([]);
    expect(codes(noContent.warnings, 'words')).toEqual(['[words] /zhk/tihiy-zaton/: слов 303 < 900 (content ещё не сдала тексты)']);
    expect(codes(noContent.warnings, 'text')).toEqual([
      expect.stringMatching(/^\[text\] \/zhk\/kopiya\/: ЖК: уникальность .* \(content ещё не сдала тексты\)$/),
      expect.stringMatching(/^\[text\] \/zhk\/tihiy-zaton\/: ЖК: копия .* \(content ещё не сдала тексты\)$/),
    ]);
    // тексты content есть, файл чужой зоны до интеграции — △ с именем файла
    const early = gate(short, { integrated: false, zone: 'complex', ownerOfFile: owner });
    expect(codes(early.warnings, 'words')).toEqual([
      '[words] /zhk/tihiy-zaton/: слов 303 < 900 (content ещё не сдала src/content/zhk/tihiy-zaton.md)',
    ]);
    // сборка самой content и интеграция — ✗
    const own = gate(
      (f) => {
        short(f);
        twin(f);
      },
      { integrated: false, zone: 'content', ownerOfFile: owner },
    );
    expect(codes(own.errors, 'words')).toEqual(['[words] /zhk/tihiy-zaton/: слов 303 < 900']);
    expect(codes(own.errors, 'text')).toHaveLength(2);
    expect(codes(gate(short, { ownerOfFile: owner, zone: 'complex' }).errors, 'words')).toHaveLength(1);
  });
  it('T16 и T05 без src/content — △; страница без файла content (T07) — ✗ как была', () => {
    const r = gate(
      (f) => {
        f['kvartiry/studii/index.html'] = page({
          path: '/kvartiry/studii/',
          title: 'Студии · демо',
          h1: 'Студии',
          main: `<p>${prose(99, 4)}</p>`,
        });
        f['zhk/tihiy-zaton/kvartiry/studii/index.html'] = page({
          path: '/zhk/tihiy-zaton/kvartiry/studii/',
          title: 'Студии в ЖК · демо',
          h1: 'Студии в ЖК «Тихий затон»',
          main: `<p>${prose(99, 5)}</p>`,
        });
        f['zhk/tihiy-zaton/planirovki/3e-72m/index.html'] = page({
          path: '/zhk/tihiy-zaton/planirovki/3e-72m/',
          title: 'Планировка · демо',
          h1: 'Планировка 72 м²',
          main: `<p>${prose(60, 6)}</p>`,
        });
      },
      { ready: { content: false } },
    );
    expect(codes(r.warnings, 'words')).toEqual([
      '[words] /kvartiry/studii/: слов 100 < 400 (content ещё не сдала тексты)',
      '[words] /zhk/tihiy-zaton/kvartiry/studii/: слов 104 < 250 (content ещё не сдала тексты)',
    ]);
    expect(codes(r.errors, 'words')).toEqual(['[words] /zhk/tihiy-zaton/planirovki/3e-72m/: слов 63 < 120']);
  });
  it(`копия — сырая уникальность < ${COPY_MAX}: 0,07 — копия, 0,15 — уже не копия (обычная уникальность < 0,8)`, () => {
    const w = prose(950, 1).split(' ');
    const near = (m: number) =>
      codes(
        gate(
          (f) => (f['zhk/pochti/index.html'] = zhk('pochti', 1).replace(prose(950, 1), `${w.slice(0, m).join(' ')} ${prose(950 - m, 77)}`)),
        ).errors,
        'text',
      );
    expect(COPY_MAX).toBe(0.1);
    expect(near(880)).toEqual([
      '[text] /zhk/pochti/: ЖК: копия /zhk/tihiy-zaton/ — сырой текст совпал на 92 % (уникальность 0.08)',
      '[text] /zhk/tihiy-zaton/: ЖК: копия /zhk/pochti/ — сырой текст совпал на 92 % (уникальность 0.08)',
    ]);
    expect(near(808)).toEqual([
      '[text] /zhk/pochti/: ЖК: уникальность против /zhk/tihiy-zaton/ 0.15 < 0.8',
      '[text] /zhk/tihiy-zaton/: ЖК: уникальность против /zhk/pochti/ 0.16 < 0.8',
    ]);
  });
  it('шаблон группы — только от 4 страниц: общий блок у 3 из 3 ЖК не фильтруется — уникальность < 0,8', () => {
    const block = prose(400, 600);
    const r = gate((f) => {
      // ещё 4 i-страницы: блок на 3 из 9 < половины сайта — его отсекает только правило группы
      ['o-kompanii', 'kontakty', 'dokumenty', 'ipoteka'].forEach((x, i) => {
        f[`${x}/index.html`] = page({ path: `/${x}/`, title: `${x} · демо`, h1: x, main: `<p>${prose(200, 40 + i)}</p>` });
      });
      f['zhk/tihiy-zaton/index.html'] = zhk('tihiy-zaton', 1).replace(prose(950, 1), `${prose(600, 1)} ${block}`);
      f['zhk/vtoroy/index.html'] = zhk('vtoroy', 2).replace(prose(950, 2), `${prose(600, 2)} ${block}`);
      f['zhk/tretiy/index.html'] = zhk('tretiy', 3).replace(prose(950, 3), `${prose(600, 3)} ${block}`);
    });
    const t = codes(r.errors, 'text');
    expect(t).toHaveLength(6); // 3 × 2 пары
    expect(t.every((e) => /уникальность против .* 0\.[3-7]\d < 0\.8$/.test(e))).toBe(true);
  });
  it('handwrittenWords: адрес ссылки [текст](url) и комментарий — не слова', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-hwurl-'));
    dirs.push(dir);
    const links = ' [первый](/zhk/tihiy-zaton/kvartiry/studii/ploshchad/) и [второй](/kvartiry/sdacha-2027/raz/dva/tri/)';
    writeSite({ 'a.md': `---\ntitle: x\n---\n${prose(10, 1)}${links}\n<!-- раз > два три -->\n` }, dir);
    expect(handwrittenWords(join(dir, 'a.md'))).toBe(13);
  });
});
