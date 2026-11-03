// Модель страницы выборщика T04, T05, T15, T16 (20 §20.8): область лотов, пресет посадочной, SSR-выдача (24; T15 без
// query — по 6 дешёвых из каждого ЖК по кругу, D91 п. 4), значения и счётчики фасетов, малый остаток (`sg`, `sl` —
// все лоты группами), очереди Dz и конфиг острова <lot-filter>. Фильтр SSR — тот же catalog.<hash>.json, что у клиента.
import raw from '~/.generated/catalog.json';
import { activeOffers, lotView } from '~/lib/catalog/indexes';
import { counts, options, type Counts, type Options } from '~/lib/catalog/facets';
import { compile, ordered, select, state, test, type FilterState, type Sort } from '~/lib/catalog/filter';
import { presetOf } from '~/lib/catalog/url-state';
import { decode, type Item } from '~/lib/catalog/view';
import { FINISH_IDS, type ClientCatalog, type LotView, type ProjectId, type ZhkView } from '~/types/catalog';
import { facetLabel, pageCtx, published } from '~/lib/published';
import { url, type Tip } from '~/lib/routes';
import { zhkById } from '../layout/chrome-data';
import { viewIcons } from './card';
import type { CardCfg } from './cards';

export const CATALOG = raw as unknown as ClientCatalog;
export const ITEMS = decode(CATALOG);
export const PROMOS = CATALOG.dict.pm.map((p) => p[0]);
/** Конец активных акций чипов карточек — Base dates.end (предохранитель дат D83, 70 §70.6.4) */
export const PROMOS_END = [...new Set(CATALOG.dict.pm.map((p) => p[2]))];
/** Круг T15 и порядок ЖК в фильтре «Проект» (D91 п. 4) */
export const ZHK_ROUND: readonly ProjectId[] = ['tz', 'oy', 'sg', 'sl'];
/** Карточек за раз: SSR и «Показать ещё 24» */
export const PAGE = 24;

export type CatalogT = 'T04' | 'T05' | 'T15' | 'T16';

export interface LandingLink {
  path: string;
  facet: string;
  label: string;
  zhk?: ProjectId;
}

export interface SmallGroup {
  id: string;
  title: string;
  count: string;
  lots: LotView[];
}

export interface CatalogModel {
  t: CatalogT;
  path: string;
  zhk?: ZhkView;
  facet?: string;
  preset: Partial<FilterState>;
  sort: Sort;
  /** Область страницы: все лоты со страницей (free и reserved) */
  scope: Item[];
  /** SSR-состояние: пресет поверх умолчаний */
  state: FilterState;
  /** Найдено при SSR-состоянии */
  found: number;
  /** Первые 24 карточки выдачи */
  first: LotView[];
  /** Малый остаток: все лоты без фильтра группами по спальням (20 §20.8.5) */
  small: SmallGroup[] | null;
  options: Options;
  counts: Counts;
  /** Свободные области с пресетом: «{n} в продаже», «от X» */
  inSale: { flats: number; townhouses: number; min: number | null };
  /** Очереди области — data-queue счётчика (Dz — data-queues) */
  queues: string[];
  /** Опубликованные посадочные области: чипы блока 3, уход с пресета */
  landings: LandingLink[];
  /** Активные акции: подписи фильтра «Акция» (заголовок без чисел, D54) */
  promos: { id: string; title: string }[];
  /** data-json острова */
  config: string;
}

const views = new Map<string, LotView>();
/** LotView по id с мемо: одна проекция на сборку */
export const viewOf = (id: string): LotView => {
  let v = views.get(id);
  if (!v) views.set(id, (v = lotView(id)));
  return v;
};

const landingLinks = (t: 'T05' | 'T16', zhk?: ProjectId): LandingLink[] =>
  published()
    .filter((p) => p.t === t && (!zhk || p.ctx.zhk === zhk))
    .map((p) => ({ path: p.path, facet: String(p.ctx.facet), label: p.label, zhk: p.ctx.zhk }));

const plural3 = (n: number, f: readonly [string, string, string]) => {
  const a = n % 10;
  const b = n % 100;
  return f[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2];
};

/** Малый остаток: группы по спальням (студии первыми), таунхаусы — последней группой; внутри — планировка, цена */
function smallGroups(items: readonly Item[]): SmallGroup[] {
  const lots = items.map((it) => viewOf(it.id));
  const byPlan = (a: LotView, b: LotView) =>
    a.status !== b.status ? (a.status === 'reserved' ? 1 : -1) : a.plan.floorPlanId.localeCompare(b.plan.floorPlanId) || a.price - b.price;
  const flats = lots.filter((l) => l.kind === 'apartment');
  const th = lots.filter((l) => l.kind === 'townhouse').sort(byPlan);
  const bedsOf = (l: LotView) => (l.studio ? 0 : l.bedrooms);
  const beds = [...new Set(flats.map(bedsOf))].sort((a, b) => a - b);
  const groups: SmallGroup[] = beds.map((b) => {
    const list = flats.filter((l) => bedsOf(l) === b).sort(byPlan);
    return {
      id: `spalni-${b}`,
      title: b === 0 ? 'Студии' : `${b} ${plural3(b, ['спальня', 'спальни', 'спален'])}`,
      count: `${list.length} ${plural3(list.length, ['квартира', 'квартиры', 'квартир'])}`,
      lots: list,
    };
  });
  if (th.length)
    groups.push({
      id: 'taunhausy',
      title: 'Таунхаусы',
      count: `${th.length} ${plural3(th.length, ['таунхаус', 'таунхауса', 'таунхаусов'])}`,
      lots: th,
    });
  return groups;
}

/** Конфиг карточек клиента (cards.ts) по области: корпус → очередь, базовая отделка ЖК, иконки строки вида */
export function cardConfig(scope: readonly Item[] = ITEMS): CardCfg {
  const buildings = [...new Set(scope.map((it) => it.b))];
  return {
    q: Object.fromEntries(buildings.map((b) => [CATALOG.dict.b[b]?.[0], viewOf((scope.find((x) => x.b === b) as Item).id).queue.id])),
    fb: Object.fromEntries([...new Set(scope.map((it) => it.zhk))].map((z) => [z, FINISH_IDS.indexOf(zhkById(z)?.finish ?? 'none')])),
    vi: viewIcons(),
  };
}

/** Модель страницы; zhk — T04/T05, facet — T05/T16 */
export function catalogPage(t: CatalogT, o: { zhk?: ProjectId; facet?: string } = {}): CatalogModel {
  const zhk = o.zhk ? zhkById(o.zhk) : undefined;
  if ((t === 'T04' || t === 'T05') && !zhk) throw new Error(`[catalog] ${t} без ЖК`);
  const scope = zhk ? ITEMS.filter((it) => it.zhk === zhk.id) : ITEMS;
  const preset = o.facet ? presetOf(o.facet, CATALOG.fam) : {};
  const sort: Sort = 'price-asc';
  const s = state({ ...preset, sort });
  const found = select(scope, s, PROMOS);
  const saleTh = s.kind === 'townhouse' ? found : select(scope, { ...s, kind: 'townhouse' }, PROMOS);
  const flats = s.kind === 'flat' ? found : [];
  // T05t /zhk/{zhk}/taunhausy/ — свой маршрут, не TIP (§4.1)
  const zpath = (z: ZhkView) => (o.facet === 'taunhausy' ? url.townhouses(z) : o.facet ? url.tip(z, o.facet as Tip) : url.catalog(z));
  const path = zhk ? zpath(zhk) : o.facet ? url.facet(o.facet) : url.kvartiry();
  const round = t === 'T15' ? ZHK_ROUND : null;
  const first = ordered(found, round, PAGE / ZHK_ROUND.length)
    .slice(0, PAGE)
    .map((it) => viewOf(it.id));
  // малый остаток (lotsInSale ≤ 24) — все лоты пресета, с бронью и ТХ: формы нет, отфильтровать их нечем
  const small = !!zhk && zhk.counts.free <= PAGE;
  const all = compile({ ...s, reserved: true }, PROMOS);
  const smallItems = small ? scope.filter((it) => test(it, all, o.facet ? undefined : 'kind')) : [];
  const landings = zhk ? landingLinks('T05', zhk.id) : landingLinks('T16');
  const parent = zhk ? url.catalog(zhk) : url.kvartiry();
  const config = {
    t,
    z: zhk?.id ?? null,
    p: preset,
    s: sort,
    pa: parent,
    l: o.facet ? landings.map(({ path: p, facet }) => ({ path: p, facet })) : [],
    ...cardConfig(scope),
    rr: round,
    zk: !zhk,
  };
  return {
    t,
    path,
    zhk,
    facet: o.facet,
    preset,
    sort,
    scope,
    state: s,
    found: found.length,
    first,
    small: small ? smallGroups(smallItems) : null,
    options: options(scope, PROMOS, ZHK_ROUND),
    counts: counts(scope, s, PROMOS),
    inSale: { flats: flats.length, townhouses: saleTh.length, min: found.length ? Math.min(...found.map((it) => it.price)) : null },
    queues: [...new Set(Object.values(config.q))].sort(),
    landings,
    promos: activeOffers().map((x) => ({ id: x.id, title: x.title })),
    config: JSON.stringify(config),
  };
}

/**
 * Факты HeroUi «{n} в продаже · от X» (20 §20.8.1) — сводка выдачи страницы pageCtx(path) core: те же count, min и
 * таунхаусы, что description и AggregateOffer («одна правда», [price-sync], [count-sync]).
 */
export function heroFacts(m: Pick<CatalogModel, 'path'>): { flats: number; townhouses: number; count: number; min: number | null } {
  const c = pageCtx(m.path);
  const count = c.stats?.count ?? 0;
  const townhouses = c.townhouses ?? 0;
  return { flats: count - townhouses, townhouses, count, min: c.stats?.min ?? null };
}

/** Крошка посадочной: подпись без слова «квартиры» (50 §50.12) */
export function crumbLabel(facet: string): string {
  const l = facetLabel(facet)
    .replace(/\s*квартиры\s*/iu, ' ')
    .trim();
  return l.charAt(0).toUpperCase() + l.slice(1);
}
