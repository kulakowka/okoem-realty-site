// link-graph: образцовый граф чист; битые, параметрические, «Подробнее», сироты, глубина, обязательные ссылки (50 §50.12).
import { rmSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { goodFiles, goodPubs, page, prose, SITE, writeSite } from '../seo/fixtures/mini-site.mjs';
import { baseContext } from './seo-assert.mjs';
import { BANNED, chromeLinks, mustLinks, run } from './link-graph.mjs';

type Files = Record<string, string | Buffer>;
type Opts = Parameters<typeof baseContext>[0];
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
function gate(mut?: (f: Files) => void, o: Opts = {}) {
  const files = goodFiles();
  mut?.(files);
  const dist = writeSite(files);
  dirs.push(dist);
  return run(baseContext({ dist, pubs: goodPubs(), zhkSlugs: ['tihiy-zaton'], ...o }));
}
const ZHK = 'zhk/index.html';
const pub = (path: string, t: string, ix = 'i') => ({ path, t, ix, canonical: path, label: path, ctx: {} });

describe('link-graph', () => {
  it('образцовый граф: ошибок и предупреждений нет', () => {
    const r = gate();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.maxDepth).toBe(1);
  });
  it('[href] 404, без слэша, rel=nofollow, href="#"; [param-href] «?»', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK]).replace(
          '</main>',
          '<a href="/net/">Раздел, которого нет</a><a href="/zhk">ЖК без слэша</a><a href="/zhk/" rel="nofollow">ЖК закрыто</a><a href="#">пусто</a><a href="/zhk/?rooms=2">Двушки</a><a href="https://max.ru/?text=1">MAX</a></main>',
        )),
    );
    expect(r.errors).toEqual([
      '[href] /zhk/: цель нет в dist (404): /net/',
      '[href] /zhk/: нет слэша на конце: /zhk',
      '[href] /zhk/: rel=nofollow на внутренней: /zhk/',
      '[href] /zhk/: href="#"',
      '[param-href] /zhk/: ссылка с «?»: /zhk/?rooms=2',
    ]);
  });
  it('[href] ссылка на источник 301', () => {
    const lifecycle = { v: 1, below: [], redirects: [{ from: '/zhk/', to: '/' }] };
    expect(gate(undefined, { lifecycle }).errors).toEqual(['[href] /404.html / /zhk/ и ещё 1: ссылка на 301: /zhk/']);
  });
  it('[link-text] «Подробнее» и «Читать далее…» целиком', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK]).replace(
          '</main>',
          '<a href="/">Подробнее</a><a href="/zhk/tihiy-zaton/">Читать далее…</a><a href="/">Подробнее о ЖК</a></main>',
        )),
    );
    expect(r.errors).toEqual(['[link-text] /zhk/: анкор «Подробнее»', '[link-text] /zhk/: анкор «Читать далее…»']);
    expect(BANNED).toContain('еще');
  });
  it('[menu-footer] ссылка #menu, которой нет в футере', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK]).replace(
          '<dialog id="menu">',
          '<dialog id="menu"><a href="/zhk/tihiy-zaton/">ЖК</a><a href="/kvartiry/">Квартиры</a>',
        )),
    );
    expect(r.errors).toContain('[menu-footer] /zhk/: ссылки #menu нет в футере: /kvartiry/');
  });
  it('[orphan] [depth]: несвязанная страница; до интеграции — предупреждения', () => {
    const pubs = goodPubs().set('/kak-kupit/', pub('/kak-kupit/', 'T17'));
    const add = (f: Files) =>
      (f['kak-kupit/index.html'] = page({
        path: '/kak-kupit/',
        title: 'Как купить квартиру у застройщика | Окоём · демо',
        h1: 'Как купить квартиру',
      }));
    const r = gate(add, { pubs });
    expect(r.errors).toContain('[orphan] /kak-kupit/: ни одной входящей SSR-ссылки');
    expect(r.errors).toContain('[depth] /kak-kupit/: недостижима от / по SSR-ссылкам');
    const early = gate(add, { pubs, integrated: false });
    expect(early.errors.filter((e) => /^\[(orphan|depth)\]/.test(e))).toEqual([]);
    expect(early.warnings.some((w) => w.startsWith('[orphan] /kak-kupit/'))).toBe(true);
  });
  it('[depth] T03 глубже 1 клика; ссылка только в <template> — не SSR', () => {
    const r = gate((f) => {
      for (const rel of ['index.html', ZHK, 'zhk/tihiy-zaton/index.html', '404.html'])
        f[rel] = String(f[rel]).replace(
          /<footer class="ftr">[\s\S]*?<\/footer>/,
          '<footer class="ftr"><a href="/zhk/">Жилые комплексы</a></footer>',
        );
      f['index.html'] = String(f['index.html']).replace(
        '<p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон» у водохранилища</a></p>',
        '<template><a href="/zhk/tihiy-zaton/">ЖК</a></template>',
      );
    });
    expect(r.errors).toContain('[depth] /zhk/tihiy-zaton/: 2 клика от / (> 1)');
  });
  it('[money-links] у новости одна коммерческая ссылка', () => {
    const pubs = goodPubs().set('/novosti/start-prodazh/', pub('/novosti/start-prodazh/', 'T22'));
    const r = gate(
      (f) => {
        f['novosti/start-prodazh/index.html'] = page({
          path: '/novosti/start-prodazh/',
          title: 'x',
          h1: 'Старт продаж',
          main: `<p>${prose(50)}</p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a><a href="/">Главная</a>`,
        });
        f['index.html'] = String(f['index.html']).replace(
          '</main>',
          '<a href="/novosti/start-prodazh/">Старт продаж «Тихого затона»</a></main>',
        );
      },
      { pubs },
    );
    expect(r.errors).toEqual(['[money-links] /novosti/start-prodazh/: коммерческих ссылок 1 < 2']);
  });
  it('[must-link] каркас без T03; T01 без всех ЖК', () => {
    const r = gate((f) => {
      f['index.html'] = String(f['index.html'])
        .replace('<a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a></footer>', '</footer>')
        .replace('<p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон» у водохранилища</a></p>', '');
    });
    expect(r.errors).toEqual([
      '[depth] /zhk/tihiy-zaton/: 2 клика от / (> 1)',
      '[must-link] /: каркас без 5 × T03: /zhk/tihiy-zaton/',
      '[must-link] /: 5 × T03: 0 из 1 (/zhk/tihiy-zaton/)',
    ]);
  });
  it('mustLinks: T08 — планировка, T03, T14; только опубликованное', () => {
    const pubs = new Map([
      ['/zhk/tz/', pub('/zhk/tz/', 'T03')],
      ['/zhk/tz/dokumenty/', pub('/zhk/tz/dokumenty/', 'T14')],
      ['/zhk/tz/kvartira/k1-1/', { ...pub('/zhk/tz/kvartira/k1-1/', 'T08', 'c'), canonical: '/zhk/tz/planirovki/2e-44m/' }],
    ]);
    const rules = mustLinks({ t: 'T08', path: '/zhk/tz/kvartira/k1-1/', params: { zhk: 'tz' } } as never, pubs);
    expect(rules.map((x) => [x.what, x.paths])).toEqual([
      ['T03', ['/zhk/tz/']],
      ['T14', ['/zhk/tz/dokumenty/']],
      ['планировка', ['/zhk/tz/planirovki/2e-44m/']],
    ]);
  });
  it('mustLinks (r2): T04 сданного ЖК — все лоты; T07 — лоты планировки и 4 похожих того же рода; T09k — лоты корпуса; T10 — корпуса', () => {
    const lots = Array.from({ length: 30 }, (_, i) => `/zhk/tz/kvartira/k${(i % 2) + 1}-${i + 1}/`);
    const pubs = new Map<string, ReturnType<typeof pub>>([
      ...lots.map((x) => [x, { ...pub(x, 'T08', 'c'), canonical: '/zhk/tz/planirovki/2e-44m/' }] as const),
      ...['2e-44m', '3e-62m', '3e-70m', '4e-90m', '5e-110m', 'taunhaus-172m', 'taunhaus-196m'].map(
        (x) => [`/zhk/tz/planirovki/${x}/`, pub(`/zhk/tz/planirovki/${x}/`, 'T07')] as const,
      ),
      ['/zhk/tz/shahmatka/', pub('/zhk/tz/shahmatka/', 'T09')],
      ['/zhk/tz/shahmatka/k2/', { ...pub('/zhk/tz/shahmatka/k2/', 'T09k', 'n'), ctx: { korpus: 2 } }],
      ['/zhk/tz/genplan/', pub('/zhk/tz/genplan/', 'T10')],
    ]);
    const rule = (t: string, path: string, o = {}) =>
      Object.fromEntries(mustLinks({ t, path, params: { zhk: 'tz' } } as never, pubs as never, o).map((x) => [x.what, x]));
    expect(rule('T04', '/zhk/tz/kvartiry/')['24 лота'].min).toBe(24);
    expect(rule('T04', '/zhk/tz/kvartiry/', { builtZhk: () => true })['все лоты сданного ЖК'].min).toBe(30);
    const t07 = rule('T07', '/zhk/tz/planirovki/2e-44m/');
    expect([t07['свободные лоты планировки (≤ 24)'].min, t07['свободные лоты планировки (≤ 24)'].max]).toEqual([1, 24]);
    expect(t07['4 похожих T07'].paths).toEqual([
      '/zhk/tz/planirovki/3e-62m/',
      '/zhk/tz/planirovki/3e-70m/',
      '/zhk/tz/planirovki/4e-90m/',
      '/zhk/tz/planirovki/5e-110m/',
    ]);
    expect(t07['4 похожих T07'].min).toBe(4);
    expect(rule('T07', '/zhk/tz/planirovki/taunhaus-172m/')['4 похожих T07']).toMatchObject({
      paths: ['/zhk/tz/planirovki/taunhaus-196m/'],
      min: 1,
    });
    const t08 = rule('T08', lots[0]);
    expect([
      t08['«на других этажах» (D90)'].min,
      t08['«на других этажах» (D90)'].max,
      t08['«на других этажах» (D90)'].paths.length,
    ]).toEqual([1, 8, 29]);
    expect(rule('T09k', '/zhk/tz/shahmatka/k2/')['лоты корпуса 2'].paths).toHaveLength(15);
    expect(rule('T09', '/zhk/tz/shahmatka/')['лоты корпусов шахматки'].paths.every((x: string) => /\/k1-/.test(x))).toBe(true);
    expect(rule('T10', '/zhk/tz/genplan/')['корпуса → T09k'].paths).toEqual(['/zhk/tz/shahmatka/k2/']);
  });
  it('chromeLinks (r2): каркас — T24–T28 с T27 (кроме записи на показ — кнопка #lead — и карты сайта отдельной строкой)', () => {
    const pubs = new Map(['/kontakty/', '/faq/', '/zapis-na-prosmotr/', '/karta-sayta/'].map((x) => [x, pub(x, 'T27')]));
    expect(chromeLinks(pubs as never).map((x: { what: string; paths: string[] }) => [x.what, x.paths])).toEqual([
      ['T27', ['/kontakty/', '/faq/']],
      ['карта сайта', ['/karta-sayta/']],
    ]);
  });
  it('[must-link] (r2): таблица «на других этажах» лота — 1–8 ссылок внутри <table>; похожие вне таблицы не в счёт', () => {
    const PLAN = '/zhk/tihiy-zaton/planirovki/3e-72m/';
    const LOT = '/zhk/tihiy-zaton/kvartira/k4-101/';
    const sib = Array.from({ length: 10 }, (_, i) => `/zhk/tihiy-zaton/kvartira/k4-${110 + i}/`);
    const pubs = goodPubs({ lots: true });
    for (const x of sib) pubs.set(x, { path: x, t: 'T08', ix: 'c', canonical: PLAN, label: x, ctx: {} });
    const lotPage = (inner: string) =>
      page({ path: LOT, title: 'Студия № 101 · демо', h1: 'Студия № 101', main: `<p><a href="${PLAN}">Планировка</a></p>${inner}` });
    const run1 = (inner: string) =>
      gate((f) => (f['zhk/tihiy-zaton/kvartira/k4-101/index.html'] = lotPage(inner)), { pubs }).errors.filter((e) =>
        e.startsWith('[must-link]'),
      );
    const rows = (n: number) =>
      `<table>${sib
        .slice(0, n)
        .map((x) => `<tr><td><a href="${x}">Кв.</a></td></tr>`)
        .join('')}</table>`;
    expect(run1(rows(6))).toEqual([]);
    expect(run1(rows(9))).toEqual([`[must-link] ${LOT}: «на других этажах» (D90): 9 > 8`]);
    expect(
      run1(
        `<ul>${sib
          .slice(0, 4)
          .map((x) => `<li><a href="${x}">Похожая</a></li>`)
          .join('')}</ul>`,
      ),
    ).toEqual([expect.stringMatching(/^\[must-link\] .*: «на других этажах» \(D90\): 0 из 1/)]);
  });
  it('[karta] карта сайта без i-страницы и со ссылкой на лот', () => {
    const pubs = goodPubs().set('/karta-sayta/', pub('/karta-sayta/', 'T27'));
    const r = gate(
      (f) => {
        f['karta-sayta/index.html'] = page({
          path: '/karta-sayta/',
          title: 'x',
          h1: 'Карта сайта',
          main: `<a href="/">Главная</a><a href="/zhk/">Жилые комплексы</a><a href="/zhk/tihiy-zaton/kvartira/k1-1/">Кв. 1</a>`,
        });
        f['index.html'] = String(f['index.html']).replace('</footer>', '<a href="/karta-sayta/">Карта сайта</a></footer>');
      },
      { pubs },
    );
    expect(r.errors.filter((e) => e.startsWith('[karta]'))).toEqual([
      '[karta] /karta-sayta/: нет 1 i-страниц: /zhk/tihiy-zaton/',
      '[karta] /karta-sayta/: ссылка на T08: /zhk/tihiy-zaton/kvartira/k1-1/',
    ]);
    void SITE;
  });
});

describe('link-graph: pending по странице (D112, ревью r1 P0)', () => {
  it('ссылка каркаса на несданную чужую страницу общего шаблона — предупреждение, на сданную — ошибка', () => {
    // T27 делят зоны: /kontakty/ — convert (сдан), /faq/ — content (не сдан); прогон --zone convert
    const delivered = (t: string | null, path?: string) => !(t === 'T27' && path === '/faq/');
    const r = gate(
      (f) => (f[ZHK] = String(f[ZHK]).replace('</footer>', '<a href="/faq/">Вопросы</a><a href="/kontakty/">Контакты</a></footer>')),
      { delivered },
    );
    expect(r.errors).toEqual(['[href] /zhk/: цель нет в dist (404): /kontakty/']);
    expect(r.warnings).toEqual(['[href] /zhk/: цель нет в dist (404): /faq/ (шаблон T27 не сдан)']);
  });
  it('[karta] нет ссылки на несданную чужую страницу — предупреждение; на сданную — ошибка', () => {
    const pubs = goodPubs().set('/karta-sayta/', pub('/karta-sayta/', 'T27')).set('/faq/', pub('/faq/', 'T27'));
    const delivered = (_t: string | null, path?: string) => path !== '/faq/';
    const r = gate(
      (f) => {
        f['karta-sayta/index.html'] = page({
          path: '/karta-sayta/',
          title: 'Карта сайта · демо',
          h1: 'Карта сайта',
          main: '<ul><li><a href="/">Главная</a></li><li><a href="/zhk/">ЖК</a></li></ul>',
        });
        f['index.html'] = String(f['index.html']).replace('</footer>', '<a href="/karta-sayta/">Карта сайта</a></footer>');
      },
      { pubs, delivered },
    );
    expect(r.errors.filter((e) => e.startsWith('[karta]'))).toEqual(['[karta] /karta-sayta/: нет 1 i-страниц: /zhk/tihiy-zaton/']);
    expect(r.warnings.filter((e) => e.startsWith('[karta]'))).toEqual([
      '[karta] /karta-sayta/: нет 1 i-страниц: /faq/ (шаблон T27 не сдан)',
    ]);
  });
  it('ссылки статьи в её <footer> — область main, не каркас: [menu-footer] видит пропуск в футере сайта', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK])
          .replace('<a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a></footer>', '</footer>')
          .replace('</main>', '<article><p>Текст</p><footer><a href="/zhk/tihiy-zaton/">ЖК</a></footer></article></main>')
          .replace('<dialog id="menu">', '<dialog id="menu"><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a>')),
    );
    expect(r.errors).toEqual(['[menu-footer] /zhk/: ссылки #menu нет в футере: /zhk/tihiy-zaton/']);
  });
});

describe('link-graph: подправила каркаса', () => {
  it('[must-link] в каркасе T16 > 6', () => {
    const facets = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye', '4-komnatnye', 's-terrasoy', 'gotovye'];
    const pubs = goodPubs();
    for (const x of facets) pubs.set(`/kvartiry/${x}/`, pub(`/kvartiry/${x}/`, 'T16'));
    const links = facets.map((x) => `<a href="/kvartiry/${x}/">${x}</a>`).join('');
    const r = gate(
      (f) => {
        for (const x of facets) f[`kvartiry/${x}/index.html`] = page({ path: `/kvartiry/${x}/`, title: x, h1: x });
        f[ZHK] = String(f[ZHK]).replace('</footer>', `${links}</footer>`);
      },
      { pubs },
    );
    expect(r.errors.filter((e) => e.startsWith('[must-link] /zhk/:'))).toEqual(['[must-link] /zhk/: в каркасе T16: 7 > 6']);
  });
});

describe('link-graph: границы глубины 50 §50.12 (мутанты r2)', () => {
  /** Цепочка страниц от главной: / → /zhk/ → … → цель; depth — клики до цели */
  const chain = (target: string, depth: number) => (f: Files) => {
    const hops = Array.from({ length: depth - 1 }, (_, i) => `/kak-kupit/shag-${i + 1}/`);
    const path = ['/', ...hops, target];
    for (let i = 1; i < path.length - 1; i++)
      f[`${path[i].slice(1)}index.html`] = page({
        path: path[i],
        title: `Шаг ${i} · демо`,
        h1: `Шаг ${i}`,
        main: `<p><a href="${path[i + 1]}">Дальше по шагу ${i + 1}</a></p>`,
      });
    f[`${target.slice(1)}index.html`] = page({ path: target, title: 'Цель · демо', h1: 'Цель' });
    f['index.html'] = String(f['index.html']).replace('</main>', `<p><a href="${path[1]}">Первый шаг</a></p></main>`);
  };
  const depthErr = (target: string, d: number) => gate(chain(target, d)).errors.filter((e) => e.startsWith(`[depth] ${target}`));
  it('T09 ≤ 2 клика: 2 — можно, 3 — нет', () => {
    const T = '/zhk/tihiy-zaton/shahmatka/';
    expect(depthErr(T, 2)).toEqual([]);
    expect(depthErr(T, 3)).toEqual([`[depth] ${T}: 3 клика от / (> 2)`]);
  });
  it('лот ≤ 4 клика: 4 — можно, 5 — нет', () => {
    const T = '/zhk/tihiy-zaton/kvartira/k4-101/';
    expect(depthErr(T, 4)).toEqual([]);
    expect(depthErr(T, 5)).toEqual([`[depth] ${T}: 5 клика от / (> 4)`]);
  });
});
