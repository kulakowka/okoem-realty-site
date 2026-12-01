#!/usr/bin/env node
// Граф внутренних ссылок по dist (SPEC §6.3, 50 §50.12; порт link-graph «Сажени»). usage:
//   node scripts/link-graph.mjs [--dist dist-audit] [--mode open] [--site …] [--zone <z>] [--only код] [--json файл]
// Правила:
//  [href]        ссылка ведёт на страницу или файл dist, у страницы слэш на конце, не на 301 (lifecycle), без rel=nofollow,
//                без href="#" и javascript:
//  [param-href]  внутренних <a href> с «?» нет (внешние с ?text= — можно, 50 §50.2 п. 1)
//  [link-text]   анкор целиком не «Подробнее», «Здесь», «Тут», «Далее», «Читать», «Читать далее», «Узнать больше»,
//                «Смотреть», «Перейти», «Ещё»
//  [menu-footer] каждая ссылка #menu есть в футере той же страницы (§6.3)
//  [orphan]      у страницы ≥ 1 входящей SSR-ссылки с другой страницы (кроме /, /spasibo/, /404.html)
//  [depth]       клики от / по SSR-ссылкам без JS (без <template>): T03 ≤ 1, T05 и T09 ≤ 2, лот ≤ 4, прочие ≤ 3
//  [money-links] у новости и статьи ≥ 2 коммерческих ссылок в <main> (T03–T07, T15, T16, T18)
//  [must-link]   обязательные ссылки шаблонов (таблица 50 §50.12): каркас (с T27; T16 — 1–6), T01 (3 последние T22 по
//                date content — по frontmatter slug; нет даты у всех — по lastmod у всех), T03 (из <main>: все T03 того
//                же класса и всего ≥ 2 других, выдача или лоты ЖК — B07), T04, T05 (T07 типа, все T05 ЖК, T05 типа в других
//                ЖК, 24 лота типа), T07 (1–24 лота планировки, 4 похожих T07, ≥ 1 T05 типа — D140 п. 3), T08 (таблица «на других этажах» 1–8 лотов планировки — D90; 4 похожих того же рода вне таблицы),
//                T09/T09k (лоты корпуса; проданные — <span>; T09k корпусов с ≥ 1 свободной), T10, T15 и T16 (24 ячейки: при
//                > 8 лотах 9-я — квиз, лотов 23 — 30 §30.9.1, 80 §80.3; T16 — T05 фасета по ЖК и соседние T16), T17, T18
//  [karta]       /karta-sayta/ = все i из published(), кроме T21p; без лотов и T09k
// [orphan] и [depth] — ошибки после интеграции (все шаблоны сданы), до неё — предупреждения: ссылающихся шаблонов нет.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { match } from '../src/lib/routes.ts';
import {
  Report,
  baseContext,
  cliArgs,
  closest,
  distMissing,
  finish,
  gateOptions,
  internalPath,
  loadContext,
  loadSite,
  low,
  onlyGuard,
  pendingOf,
  relOf,
  siteFooter,
  exitFlushed,
} from './seo-assert.mjs';

export const BANNED = ['подробнее', 'здесь', 'тут', 'далее', 'читать', 'читать далее', 'узнать больше', 'смотреть', 'перейти', 'еще'];
const MONEY = new Set(['T03', 'T04', 'T05', 'T05t', 'T06', 'T07', 'T15', 'T16', 'T18']);
const MAX_DEPTH = { T03: 1, T05: 2, T05t: 2, T09: 2, T08: 4, T08t: 4 };
const NO_IN = new Set(['/', '/spasibo/', '/404.html']);
const CHROME = new Set(['header', 'nav', 'footer', 'menu']);
const tOf = (path) => (path === '/404.html' ? 'T29e' : (match(path)?.route.t ?? null));
/** Коды link-graph (--only сверяется с ними) */
export const CODES = ['href', 'param-href', 'link-text', 'menu-footer', 'orphan', 'depth', 'money-links', 'must-link', 'karta'];

/**
 * Внутренние ссылки страницы на страницы (не файлы): Set путей; areas — фильтр областей; withTemplate — и из <template>;
 * within — только ссылки внутри узла (таблица «на других этажах»)
 */
export function pageLinks(p, site, { areas, withTemplate = false, within = null, outside = null, hash = null } = {}) {
  const out = new Set();
  for (const a of p.anchors) {
    if (a.template && !withTemplate) continue;
    if (areas && !areas.has(a.area)) continue;
    if (within && !closest(a.node, within)) continue;
    if (outside && closest(a.node, outside)) continue;
    // якорь ссылки (50 §50.12: «…/semeynaya-ipoteka/#raschet») — точное совпадение
    if (hash !== null && (a.href.includes('#') ? a.href.slice(a.href.indexOf('#')) : '') !== hash) continue;
    const ip = internalPath(a.href, p.path, site);
    if (ip && !/\.[a-z0-9]+$/i.test(ip)) out.add(ip);
  }
  return out;
}

/** Обход в ширину от «/»: путь → клики */
export function depths(pages, site) {
  const out = new Map(pages.map((p) => [p.path, pageLinks(p, site)]));
  const d = new Map([['/', 0]]);
  const queue = ['/'];
  while (queue.length) {
    const cur = /** @type {string} */ (queue.shift());
    for (const t of out.get(cur) ?? [])
      if (!d.has(t)) {
        d.set(t, /** @type {number} */ (d.get(cur)) + 1);
        queue.push(t);
      }
  }
  return d;
}

/** Даты публикации новостей content рабочей копии root: слаг (frontmatter slug, иначе имя файла) → date; кэш на root */
const newsCache = new Map();
/** @param {string} root @returns {Map<string, string>} */
export function newsDates(root) {
  const hit = newsCache.get(root);
  if (hit) return hit;
  const out = new Map();
  const dir = root ? join(root, 'src/content/news') : '';
  if (dir && existsSync(dir))
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
      const fm = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(dir, f), 'utf8'))?.[1] ?? '';
      const slug = /^slug:\s*['"]?([^'"\s]+)/m.exec(fm)?.[1] ?? f.replace(/\.md$/, '');
      const date = /^date:\s*['"]?(\d{4}-\d{2}-\d{2})/m.exec(fm)?.[1];
      if (date) out.set(slug, date);
    }
  newsCache.set(root, out);
  return out;
}
/** Дата публикации новости по пути /novosti/{slug}/ — по frontmatter slug content (не по имени файла) или null */
export function newsDate(root, path) {
  const slug = /^\/novosti\/([^/]+)\/$/.exec(path)?.[1];
  return slug ? (newsDates(root).get(slug) ?? null) : null;
}

/** Корпус лота по пути T08 (`/zhk/{z}/kvartira/k{n}-…`) или null */
const korpusOf = (path) => {
  const m = /\/kvartira\/k(\d+)-/.exec(path);
  return m ? Number(m[1]) : null;
};

/**
 * Число похожих B20 лота по similar() data (≤ 4; D137 п. 3: меньше — сколько нашлось, 0 — блока нет); нет данных — undefined
 * @param {any} data — ctx.data (seo-assert loadData: idx, cat)
 * @returns {((lot: string) => number | null) | undefined}
 */
function similarCounter(data) {
  if (!data?.idx?.similar || !data.idx.lotsOf) return undefined;
  /** @type {Map<string, any> | null} */
  let units = null;
  return (lot) => {
    try {
      units ??= new Map(data.idx.lotsOf({ scope: 'all' }, data.cat).map((u) => [u.id, u]));
      const u = units.get(lot);
      return u ? Math.min(4, data.idx.similar(u, 4, data.cat).length) : null;
    } catch {
      return null;
    }
  };
}

/**
 * Обязательные цели шаблона (50 §50.12) по published(): [{what, paths, min?}]
 * @param {any} p — страница
 * @param {Map<string, any> | null} pubs
 * @param {{ builtZhk?: (slug: string) => boolean, lotPaths?: (q: object) => string[] | null,
 *   planTip?: (id: string) => string | null, zhkClass?: (slug: string) => string | null,
 *   newsDate?: (path: string) => string | null, similarCount?: (lot: string) => number | null }} [o] — данные data:
 *   сданный ЖК (у T04 — все лоты, а не 24), лоты выдачи, тип планировки, класс ЖК, число похожих B20 (≤ 4, D137 п. 3);
 *   дата новости (content)
 */
export function mustLinks(p, pubs, o = {}) {
  if (!pubs) return [];
  const list = [...pubs.values()];
  const of = (t, pred = () => true) => list.filter((x) => x.t === t && pred(x)).map((x) => x.path);
  const z = p.params.zhk;
  const inZhk = (x) => !!z && x.path.startsWith(`/zhk/${z}/`);
  /** лоты планировки: T08/T08t, чей canonical — эта планировка */
  const lotsOfPlan = (plan) => list.filter((x) => (x.t === 'T08' || x.t === 'T08t') && x.canonical === plan).map((x) => x.path);
  const all = (what, paths) => ({ what, paths, min: paths.length });
  const some = (what, paths, n) => ({ what, paths, min: Math.min(n, paths.length) });
  const MAIN = new Set(['main']);
  /** лоты выдачи страницы (lotsOf data) среди опубликованных; facet вне данных — [] */
  const lotsBy = (q) => (o.lotPaths?.(q) ?? []).filter((x) => pubs.has(x));
  /**
   * SSR-выдача: 24 ячейки, на T15/T16 при > 8 лотах 9-я — квиз (30 §30.9.1, 80 §80.3) — лотов 23; при ≤ 8 лотах квиза нет,
   * но и min(23, n) = n — условие «> 8» на число не влияет (мутант «≥ 8» был эквивалентным)
   */
  const cells = (n, quiz) => Math.min(quiz ? 23 : 24, n);
  const zid = (slug) => list.find((x) => x.t === 'T03' && x.path === `/zhk/${slug}/`)?.ctx?.zhk;
  const rules = [];
  switch (p.t) {
    case 'T01': {
      rules.push(all('5 × T03', of('T03')), all('T15', of('T15')), some('≥ 4 T16', of('T16'), 4), all('T17', of('T17')));
      rules.push(all('T19', of('T19')), all('T24', of('T24')));
      // 3 последние T22 — по дате публикации (content date); равные третьей — любые из них. Шкала одна: даты content у
      // всех новостей, иначе lastmod published() у всех (lastmod — со сдвигом легенды, с датой content не смешивается)
      const dated = of('T22').map((path) => ({ path, c: o.newsDate?.(path) ?? null }));
      const byContent = dated.length > 0 && dated.every((x) => x.c);
      const news = dated.map(({ path, c }) => ({ path, d: (byContent ? c : pubs.get(path)?.lastmod) ?? '' }));
      news.sort((a, b) => b.d.localeCompare(a.d) || a.path.localeCompare(b.path));
      const third = news[Math.min(2, news.length - 1)]?.d ?? '';
      rules.push(
        all(
          '3 последние T22 (новее третьей)',
          news.filter((x) => x.d > third).map((x) => x.path),
        ),
      );
      rules.push(
        some(
          '3 последние T22',
          news.filter((x) => x.d >= third).map((x) => x.path),
          3,
        ),
      );
      break;
    }
    case 'T03': {
      for (const t of ['T04', 'T06', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14']) rules.push(all(`подменю ${t}`, of(t, inZhk)));
      rules.push(all('T05 ЖК', [...of('T05', inZhk), ...of('T05t', inZhk)]));
      rules.push(
        all(
          'T18 семейная и рассрочка',
          ['/kak-kupit/semeynaya-ipoteka/', '/kak-kupit/rassrochka/'].filter((x) => pubs.has(x)),
        ),
      );
      // B12 «Другие проекты»: 2–3 T03 — сначала того же класса (из <main>, каркас ведёт на все пять)
      const others = of('T03', (x) => x.path !== p.path);
      const cls = o.zhkClass?.(z);
      if (cls)
        rules.push({
          ...all(
            'T03 того же класса',
            others.filter((x) => o.zhkClass?.(x.split('/')[2]) === cls),
          ),
          areas: MAIN,
        });
      rules.push({ ...some('2–3 других T03', others, 2), areas: MAIN });
      // B07 «Как купить» → лоты (D85 п. 4): выдача ЖК или лот из <main>
      rules.push({ ...some('лоты ЖК (B07, D85 п. 4)', [...of('T04', inZhk), ...of('T08', inZhk), ...of('T08t', inZhk)], 1), areas: MAIN });
      break;
    }
    case 'T04': {
      rules.push(all('T05 ЖК', [...of('T05', inZhk), ...of('T05t', inZhk)]), all('T06', of('T06', inZhk)), all('T09', of('T09', inZhk)));
      const lots = [...of('T08', inZhk), ...of('T08t', inZhk)];
      // СГ, СЛ (сданные) — все лоты, прочие — 24 (50 §50.12)
      rules.push(all('T10', of('T10', inZhk)), o.builtZhk?.(z) ? all('все лоты сданного ЖК', lots) : some('24 лота', lots, 24));
      break;
    }
    case 'T05':
    case 'T05t': {
      const facet = p.params.tip ?? 'taunhausy';
      rules.push(
        all('T04', of('T04', inZhk)),
        all(
          'T16 фасета',
          of('T16', (x) => x.ctx?.facet === facet),
        ),
      );
      // T07 типа (≥ 1: блок планировок — по лотам первой страницы выдачи), соседние T05 ЖК, T05 типа в других ЖК
      if (o.planTip)
        rules.push(
          some(
            'T07 типа',
            of('T07', (x) => inZhk(x) && !!x.ctx?.plan && o.planTip?.(String(x.ctx.plan)) === facet),
            1,
          ),
        );
      rules.push(
        all(
          'соседние T05',
          [...of('T05', inZhk), ...of('T05t', inZhk)].filter((x) => x !== p.path),
        ),
      );
      rules.push(
        all(
          'T05 типа в других ЖК',
          [...of('T05'), ...of('T05t')].filter((x) => !x.startsWith(`/zhk/${z}/`) && x.endsWith(`/${facet}/`)),
        ),
      );
      const id = zid(z);
      if (id) {
        const lots = lotsBy(p.t === 'T05t' ? { projectId: id, kind: 'townhouse' } : { projectId: id, facet });
        rules.push(some('24 лота типа', lots, cells(lots.length, false)));
      }
      break;
    }
    case 'T06':
      rules.push(all('все T07', of('T07', inZhk)));
      break;
    case 'T07': {
      rules.push(all('T06', of('T06', inZhk)), all('T09', of('T09', inZhk)));
      const lots = lotsOfPlan(p.path);
      rules.push({ what: 'свободные лоты планировки (≤ 24)', paths: lots, min: Math.min(1, lots.length), max: 24 });
      // похожие — того же рода: таунхаус к таунхаусам, квартира к квартирам (пул меньше 4 — все из пула)
      // T05 типа (50 §50.12 «T06 · T07 · T08») — обязательна, ≥ 1 (D140 п. 3; было △ до буквы ядра)
      const tip = o.planTip && pubs.get(p.path)?.ctx?.plan ? o.planTip(String(pubs.get(p.path).ctx.plan)) : null;
      if (tip)
        rules.push(
          some(
            'T05 типа',
            of('T05', (x) => inZhk(x) && x.ctx?.facet === tip),
            1,
          ),
        );
      const th = (x) => /\/planirovki\/taunhaus-/.test(x);
      rules.push(
        some(
          '4 похожих T07',
          of('T07', (x) => x.path !== p.path && th(x.path) === th(p.path)),
          4,
        ),
      );
      break;
    }
    case 'T08':
    case 'T08t': {
      const plan = pubs.get(p.path)?.canonical;
      rules.push(all('T03', of('T03', inZhk)), all('T14', of('T14', inZhk)), all('T10', of('T10', inZhk)), all('T09', of('T09', inZhk)));
      // B20 «Похожие» — 4 лота в продаже того же рода (квартира или таунхаус), вне таблицы «на других этажах»
      const th = (x) => /\/taunhaus\//.test(x);
      const pool = lotsBy({}).filter((x) => x !== p.path && th(x) === th(p.path));
      // D137 п. 3: меньше 4 — сколько нашла similar() data, 0 — блока нет; без данных — 4
      const lot = pubs.get(p.path)?.ctx?.lot;
      const want = (lot && o.similarCount?.(String(lot))) ?? 4;
      rules.push({ ...some('4 похожих', pool, want), outside: (x) => x.tag === 'table' });
      if (plan && plan !== p.path) {
        rules.push(all('планировка', [plan]));
        // «Эта планировка на других этажах» — <table> ≤ 8 строк (D90 п. 3); похожие B20 — вне таблицы
        const lots = lotsOfPlan(plan).filter((x) => x !== p.path);
        rules.push({
          what: '«на других этажах» (D90)',
          paths: lots,
          min: Math.min(1, lots.length),
          max: 8,
          within: (x) => x.tag === 'table',
        });
      }
      break;
    }
    case 'T09':
    case 'T09k': {
      rules.push(all('T10', of('T10', inZhk)), all('T03', of('T03', inZhk)));
      // свободные и забронированные (страницы T08 есть только у них) — ссылками; проданные — <span> ([href] на 404)
      const own = pubs.get(p.path)?.ctx?.korpus;
      const split = new Set(list.filter((x) => x.t === 'T09k' && inZhk(x)).map((x) => Number(x.ctx?.korpus)));
      const lots = of('T08', inZhk).filter((x) => (p.t === 'T09k' ? korpusOf(x) === Number(own) : !split.has(korpusOf(x) ?? -1)));
      rules.push(all(p.t === 'T09k' ? `лоты корпуса ${own}` : 'лоты корпусов шахматки', lots));
      // корпуса с ≥ 1 свободной (50 §50.12): T09k корпусов, где есть лот в продаже (lotsOf data), кроме своего
      const id = zid(z);
      if (id && o.lotPaths) {
        const free = new Set(lotsBy({ projectId: id }).map((x) => korpusOf(x)));
        rules.push(
          all(
            'корпуса с ≥ 1 свободной (T09k)',
            list.filter((x) => x.t === 'T09k' && inZhk(x) && x.path !== p.path && free.has(Number(x.ctx?.korpus))).map((x) => x.path),
          ),
        );
      }
      break;
    }
    case 'T10':
      rules.push(all('T09', of('T09', inZhk)), all('корпуса → T09k', of('T09k', inZhk)));
      break;
    case 'T15': {
      rules.push(all('все T16', of('T16')), all('T04 каждого ЖК', of('T04')));
      const lots = lotsBy({});
      rules.push(some('24 ячейки выдачи (лоты)', lots, cells(lots.length, true)));
      break;
    }
    case 'T16': {
      const facet = pubs.get(p.path)?.ctx?.facet ?? p.path.split('/')[2];
      const lots = lotsBy({ facet });
      rules.push(some('24 ячейки выдачи (лоты)', lots, cells(lots.length, true)));
      rules.push(
        all(
          'T05 фасета по ЖК',
          of('T05', (x) => x.ctx?.facet === facet),
        ),
      );
      rules.push(
        all(
          'соседние T16',
          of('T16', (x) => x.path !== p.path),
        ),
      );
      // лид подборки → калькулятор семейной (20 §20.8.1, 50 §50.12): путь и якорь #raschet
      if (p.path === '/kvartiry/pod-semeynuyu-ipoteku/')
        rules.push({
          ...all(
            'семейная ипотека #raschet',
            ['/kak-kupit/semeynaya-ipoteka/'].filter((x) => pubs.has(x)),
          ),
          hash: '#raschet',
        });
      break;
    }
    case 'T17':
      rules.push(all('все T18', of('T18')));
      break;
    case 'T18':
      rules.push(all('T17', of('T17')), all('T15', of('T15')));
      if (p.path === '/kak-kupit/semeynaya-ipoteka/')
        rules.push(
          all(
            'под семейную ипотеку',
            ['/kvartiry/pod-semeynuyu-ipoteku/'].filter((x) => pubs.has(x)),
          ),
        );
      break;
  }
  return rules.filter((x) => x.paths.length);
}

/** Причина △ правила T07 → «T05 типа»: 50 §50.12 требует, 20 §20.9 блока не даёт (ревью r2·10.11, inbox core) */

/** Каркас (шапка, меню, футер, #menu): 50 §50.12, строка 1 */
export function chromeLinks(pubs) {
  if (!pubs) return [];
  const list = [...pubs.values()];
  const of = (t) => list.filter((x) => x.t === t).map((x) => x.path);
  const one = (path) => (pubs.has(path) ? [path] : []);
  return [
    { what: 'T02', paths: of('T02') },
    { what: '5 × T03', paths: of('T03') },
    { what: 'T15', paths: of('T15') },
    // «≤ 6 T16» (50 §50.12): хотя бы одна; больше шести — отдельной проверкой
    { what: 'T16 (1–6)', paths: of('T16'), min: 1 },
    { what: 'T17', paths: of('T17') },
    { what: '7 × T18', paths: of('T18') },
    { what: 'T19', paths: of('T19') },
    { what: 'T24–T26', paths: [...of('T24'), ...of('T25'), ...of('T26')] },
    // T27: «Связь» и «О компании ▾» футера (20 §20.2.8); запись на показ — кнопка диалога #lead, не ссылка каркаса
    { what: 'T27', paths: of('T27').filter((x) => x !== '/zapis-na-prosmotr/' && x !== '/karta-sayta/') },
    { what: 'T28', paths: of('T28') },
    { what: 'карта сайта', paths: one('/karta-sayta/') },
  ].filter((x) => x.paths.length);
}

export function run(ctx, only = []) {
  const r = new Report(only);
  const site = loadSite(ctx.dist);
  const { pages, files, byPath } = site;
  const fileSet = new Set(files);
  const redir = new Set(ctx.lifecycle.redirects.map((x) => x.from));
  const integrated = ctx.integrated ?? true;
  /** pending страницы (D112) — по её пути, не по шаблону: T27 и T29 делят несколько зон */
  const pendP = (path) => pendingOf(ctx, tOf(path), path);
  const exists = (path) => (path.endsWith('/') ? fileSet.has(relOf(path)) : fileSet.has(path.slice(1)) || path === '/404.html');
  const bad = new Map(); // одна ошибка со многих страниц — одной строкой
  const note = (rule, key, from, pending) => {
    const k = `${rule}\u0000${key}\u0000${pending ?? ''}`;
    bad.set(k, [...(bad.get(k) ?? []), from]);
  };

  for (const p of pages) {
    const pend = pendP(p.path);
    for (const a of p.anchors) {
      const h = a.href.trim();
      if (h === '' || h === '#') {
        note('href', `href="${h}"`, p.path, pend);
        continue;
      }
      if (/^javascript:/i.test(h)) {
        note('href', `javascript: ${h.slice(0, 30)}`, p.path, pend);
        continue;
      }
      // [link-text]
      const txt = low(a.text || a.label || '');
      if (BANNED.includes(txt.replace(/[.…!→›»\s]+$/u, ''))) note('link-text', `анкор «${a.text || a.label}»`, p.path, pend);
      let url;
      try {
        url = new URL(h, ctx.site + p.path);
      } catch {
        note('href', `не разбирается: ${h}`, p.path, pend);
        continue;
      }
      if (!/^https?:$/.test(url.protocol) || url.origin !== new URL(ctx.site).origin) continue; // внешняя
      const path = decodeURIComponent(url.pathname);
      if (url.search) note('param-href', `ссылка с «?»: ${h}`, p.path, pend);
      if (/(?:^|\s)nofollow(?:\s|$)/i.test(a.rel)) note('href', `rel=nofollow на внутренней: ${h}`, p.path, pend);
      const isFile = /\.[a-z0-9]+$/i.test(path);
      if (!isFile && !path.endsWith('/')) note('href', `нет слэша на конце: ${h}`, p.path, pend);
      if (redir.has(path)) note('href', `ссылка на 301: ${path}`, p.path, pend);
      if (!exists(isFile || path.endsWith('/') ? path : `${path}/`)) {
        const target = path.endsWith('/') ? path : `${path}/`;
        note('href', `цель нет в dist (404): ${path}`, p.path, pend ?? (!isFile && tOf(target) ? pendP(target) : null));
      }
    }
    // [menu-footer]
    const menu = pageLinks(p, ctx.site, { areas: new Set(['menu']), withTemplate: true });
    const footer = pageLinks(p, ctx.site, { areas: new Set(['footer']) });
    for (const m of menu) if (!footer.has(m)) note('menu-footer', `ссылки #menu нет в футере: ${m}`, p.path, pend);
  }
  for (const [k, from] of bad) {
    const [rule, msg, pending] = k.split('\u0000');
    const uniq = [...new Set(from)];
    r.add(rule, uniq.slice(0, 3).join(' ') + (uniq.length > 3 ? ` и ещё ${uniq.length - 3}` : ''), msg, pending || null);
  }

  // [orphan] [depth]
  const inbound = new Map();
  for (const p of pages) for (const t of pageLinks(p, ctx.site)) if (t !== p.path) inbound.set(t, (inbound.get(t) ?? 0) + 1);
  const d = depths(pages, ctx.site);
  for (const p of pages) {
    if (NO_IN.has(p.path)) continue;
    const pend = pendP(p.path) ?? (integrated ? null : 'интеграция не закончена: ссылающиеся шаблоны не сданы');
    if (!inbound.get(p.path)) r.add('orphan', p.path, 'ни одной входящей SSR-ссылки', pend);
    const depth = d.get(p.path);
    const max = MAX_DEPTH[p.t ?? ''] ?? 3;
    if (depth === undefined) r.add('depth', p.path, 'недостижима от / по SSR-ссылкам', pend);
    else if (depth > max) r.add('depth', p.path, `${depth} клика от / (> ${max})`, pend);
  }

  // [money-links]
  for (const p of pages) {
    if (p.t !== 'T22' && p.t !== 'T23a') continue;
    const money = [...pageLinks(p, ctx.site, { areas: new Set(['main']) })].filter((x) => MONEY.has(tOf(x) ?? ''));
    if (money.length < 2) r.add('money-links', p.path, `коммерческих ссылок ${money.length} < 2`, pendP(p.path));
  }

  // [must-link]: каркас и шаблоны
  const chrome = chromeLinks(ctx.pubs);
  const builtZhk = (slug) => ctx.data?.zhk(slug)?.saleState === 'built';
  // данные data для [must-link] (лоты выдачи, тип планировки, класс ЖК) и дата новости из content
  const dataLinks = {
    lotPaths: ctx.data?.lotPaths,
    planTip: ctx.data?.planTip,
    zhkClass: ctx.data?.zhkClass,
    similarCount: similarCounter(ctx.data),
    newsDate: (path) => newsDate(ctx.root ?? '', path),
  };
  for (const p of pages) {
    const pend = pendP(p.path);
    const all = pageLinks(p, ctx.site, { withTemplate: true });
    if (p.t !== 'T29e' && siteFooter(p.body)) {
      const ch = pageLinks(p, ctx.site, { areas: CHROME, withTemplate: true });
      for (const rule of chrome) {
        const miss = rule.paths.filter((x) => !ch.has(x));
        if (rule.min !== undefined) {
          if (rule.paths.length - miss.length < rule.min) r.add('must-link', p.path, `каркас без ${rule.what}`, pend);
        } else if (miss.length)
          r.add('must-link', p.path, `каркас без ${rule.what}: ${miss.slice(0, 3).join(' ')}${miss.length > 3 ? ' …' : ''}`, pend);
      }
      const t16 = [...ch].filter((x) => tOf(x) === 'T16').length;
      if (t16 > 6) r.add('must-link', p.path, `в каркасе T16: ${t16} > 6`, pend);
    }
    for (const rule of mustLinks(p, ctx.pubs, { builtZhk, ...dataLinks })) {
      const set =
        rule.within || rule.areas || rule.outside || rule.hash
          ? pageLinks(p, ctx.site, { withTemplate: true, within: rule.within, areas: rule.areas, outside: rule.outside, hash: rule.hash })
          : all;
      const have = rule.paths.filter((x) => set.has(x)).length;
      const wait = pend;
      if (rule.max !== undefined && have > rule.max) r.add('must-link', p.path, `${rule.what}: ${have} > ${rule.max}`, wait);
      if (have < rule.min) {
        const miss = rule.paths.filter((x) => !set.has(x));
        r.add(
          'must-link',
          p.path,
          `${rule.what}: ${have} из ${rule.min} (${miss.slice(0, 3).join(' ')}${miss.length > 3 ? ' …' : ''})`,
          wait,
        );
      }
    }
  }

  // [karta]
  const karta = byPath.get('/karta-sayta/');
  if (karta && ctx.pubs) {
    const pend = pendP('/karta-sayta/');
    const have = pageLinks(karta, ctx.site, { areas: new Set(['main']) });
    const below = new Set(ctx.lifecycle.below.map((x) => x.path));
    const want = [...ctx.pubs.values()].filter((x) => x.ix === 'i' && x.t !== 'T21p' && !below.has(x.path) && x.path !== '/karta-sayta/');
    const miss = want.filter((x) => !have.has(x.path)).map((x) => x.path);
    // нет ссылки на несданную чужую страницу — предупреждение (её шаблон), на сданную — ошибка
    const groups = Map.groupBy(miss, (x) => pend ?? pendP(x) ?? '');
    for (const [why, list] of groups)
      r.add(
        'karta',
        '/karta-sayta/',
        `нет ${list.length} i-страниц: ${list.slice(0, 4).join(' ')}${list.length > 4 ? ' …' : ''}`,
        why || null,
      );
    for (const x of have) {
      const t = tOf(x);
      if (t === 'T08' || t === 'T08t' || t === 'T09k') r.add('karta', '/karta-sayta/', `ссылка на ${t}: ${x}`, pend);
    }
  }
  const maxDepth = Math.max(0, ...[...d.values()]);
  return { pages: pages.length, errors: r.errors, warnings: r.warnings, maxDepth };
}

export { baseContext };

/** CLI: без top-level await — иначе динамический import() модулей гейтов (pdf-check, lint-content) ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('link-graph', o.only, CODES);
  if (distMissing('link-graph', o.dist) || !existsSync(join(o.dist))) return 1;
  const ctx = await loadContext(o); // данные — состояние ЖК (сданный — все лоты на T04)
  const res = run(ctx, o.only);
  return finish('link-graph', res, args, `${res.pages} страниц, глубина ≤ ${res.maxDepth}`);
}

if (import.meta.main) main().then(exitFlushed);
