// link-graph: образцовый граф чист; битые, параметрические, «Подробнее», сироты, глубина, обязательные ссылки (50 §50.12).
import { rmSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { goodFiles, goodPubs, page, prose, SITE, writeSite } from '../seo/fixtures/mini-site.mjs';
import { baseContext } from './seo-assert.mjs';
import { BANNED, mustLinks, run } from './link-graph.mjs';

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
