// Модель страницы выборщика T04, T05, T15, T16 (20 §20.8): область лотов, пресет посадочной, SSR-выдача (24; T15 без
// query — по 6 дешёвых из каждого ЖК по кругу, D91 п. 4), значения и счётчики фасетов, малый остаток (`sg`, `sl` —
// все лоты группами), очереди Dz и конфиг острова <lot-filter>. Фильтр SSR — тот же catalog.<hash>.json, что у клиента.
import raw from '~/.generated/catalog.json';
import jsonUrl from '~/.generated/catalog.json?url';
import { activeOffers, lotView } from '~/lib/catalog/indexes';
import { counts, options, type Counts, type Options } from '~/lib/catalog/facets';
import { compile, ordered, select, state, test, type FilterState, type Sort } from '~/lib/catalog/filter';
import { presetOf } from '~/lib/catalog/url-state';
import { decode, finishMask, type Item } from '~/lib/catalog/view';
import { FINISH_IDS, type ClientCatalog, type LotView, type ProjectId, type ZhkView } from '~/types/catalog';
import { facetLabel, ifPublished, pageCtx, pubOf, published } from '~/lib/published';
import { KV_FACET, url, type Tip } from '~/lib/routes';
import { ZHK_ORDER, queuesOf, zhkById } from '../layout/chrome-data';
import { pluralForm, FORMS, type PluralForms } from '~/lib/plural';
import { viewIcons } from './card';
import type { CardCfg } from './cards';
import type { Hrefs } from './slots';

export const CATALOG = raw as unknown as ClientCatalog;
export const ITEMS = decode(CATALOG);
export const PROMOS = CATALOG.dict.pm.map((p) => p[0]);
/** URL клиентского JSON (/_astro/catalog.<hash>.json): оболочка острова начинает запрос до движка без своего import */
export const CATALOG_URL = jsonUrl;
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
  /** Очереди SSR-выдачи пресета (с бронью) — Dz HeroUi строками и data-queue фактов hero */
  queues: string[];
  /** Таунхаусы области вне выдачи квартир (T15: «Ещё 2 таунхауса — в ЖК …») */
  houses: { n: number; zhk: ZhkView; href: string }[];
  /** Лид HeroUi — первый абзац текста content (pod-semeynuyu-ipoteku, 20 §20.8.1: «Квартиры до {X}…» → калькулятор) */
  heroLead: boolean;
  /** Опубликованные посадочные области: чипы блока 3, уход с пресета */
  landings: LandingLink[];
  /** Активные акции: подписи фильтра «Акция» (заголовок без чисел, D54) */
  promos: { id: string; title: string }[];
  /** Бейджи карточек, повторяющие пресет («Терраса», «Сад», «С отделкой»): не рисуем — и −2 узла на карточку (§6.1) */
  hideBadges: string[];
  /** Посадочная из lifecycle.below (50 §50.5): плашка «Квартир этого типа сейчас мало» и ссылка на родителя */
  below: { href: string; label: string } | null;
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

/** Порядок чипов подборок — KV_FACET core: студии → 1…4 → пентхаусы → признаки → сроки (ревью final spec P2-4) */
const facetRank = (f: string) => KV_FACET.indexOf((/^sdacha-\d{4}$/.test(f) ? 'sdacha-{yyyy}' : f) as (typeof KV_FACET)[number]) >>> 0; // вне списка — в конец
export const landingLinks = (t: 'T05' | 'T16', zhk?: ProjectId): LandingLink[] =>
  published()
    .filter((p) => p.t === t && (!zhk || p.ctx.zhk === zhk))
    .map((p) => ({ path: p.path, facet: String(p.ctx.facet), label: p.label, zhk: p.ctx.zhk }))
    .sort((a, b) => facetRank(a.facet) - facetRank(b.facet));

/** Очереди сайта в порядке Dz core (ZHK_ORDER → номер очереди): data-queues и строки Dz одинаковы везде */
const QUEUE_ORDER = ZHK_ORDER.flatMap((z) => queuesOf(z).map((q) => q.id));
export const queueOrder = (ids: Iterable<string>) => {
  const set = new Set(ids);
  return QUEUE_ORDER.filter((id) => set.has(id));
};

/**
 * Счётчик группы малого остатка в тех же единицах, что hero («13 в продаже» — свободные): «5 квартир в продаже · 2 в
 * брони» — карточек 7, и число не читается как их общее (ревью r3 spec P2-2, final design P2-6); только свободные —
 * «5 квартир», только бронь — «2 квартиры в брони»
 */
export function groupCount(lots: readonly Pick<LotView, 'status'>[], forms: PluralForms): string {
  const res = lots.filter((l) => l.status === 'reserved').length;
  const free = lots.length - res;
  if (!free) return `${res} ${pluralForm(res, forms)} в брони`;
  return `${free} ${pluralForm(free, forms)}${res ? ` в продаже · ${res} в брони` : ''}`;
}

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
      title: b === 0 ? 'Студии' : `${b} ${pluralForm(b, ['спальня', 'спальни', 'спален'])}`,
      count: groupCount(list, FORMS.apartment),
      lots: list,
    };
  });
  if (th.length)
    groups.push({
      id: 'taunhausy',
      title: 'Таунхаусы',
      count: groupCount(th, FORMS.townhouse),
      lots: th,
    });
  return groups;
}

/**
 * Отделка, которая ничего не сужает (у каждого значения счётчик = выдаче: чистовая — опция у всех лотов, T04 tz), —
 * группы нет (дух 20 §20.8.2 «пустые не выводим», ревью r3 design P2-11); выбранное значение группу держит. Срок и
 * корпус у лота одни — их значения выдачу делят всегда
 */
export function narrow(o: Options, k: Counts, s: FilterState, found: number): Options {
  const still = !s.finish.length && o.finish.every((f) => (k.by.finish.get(f) ?? 0) === found);
  return still ? { ...o, finish: [] } : o;
}

/** Шаблон ссылки на лот: url.lot() с числами-метками корпуса и номера → `{k}`, `{n}` */
const lotHref = (kind: 'apartment' | 'townhouse') =>
  url.lot({ zhk: '{z}', kind, korpus: 7071, number: 8081 }).replace('7071', '{k}').replace('8081', '{n}');
/** Шаблоны ссылок слотов клиента (slots.ts): url.* core с метками — объект url в клиент не едет */
export const HREFS: Hrefs = {
  a: lotHref('apartment'),
  t: lotHref('townhouse'),
  o: url.offer('{s}'),
  p: url.plan({ zhk: '{z}', slug: '{s}' }),
  ps: url.plans({ slug: '{z}' }),
};

/** Конфиг карточек клиента (cards.ts) по области: корпус → очередь, базовая отделка ЖК, иконки строки вида, ссылки */
export function cardConfig(scope: readonly Item[] = ITEMS): CardCfg {
  const buildings = [...new Set(scope.map((it) => it.b))];
  return {
    q: Object.fromEntries(buildings.map((b) => [CATALOG.dict.b[b]?.[0], viewOf((scope.find((x) => x.b === b) as Item).id).queue.id])),
    fb: Object.fromEntries([...new Set(scope.map((it) => it.zhk))].map((z) => [z, FINISH_IDS.indexOf(zhkById(z)?.finish ?? 'none')])),
    vi: viewIcons(),
    h: HREFS,
  };
}

/** Модель страницы; zhk — T04/T05, facet — T05/T16 */
export function catalogPage(t: CatalogT, o: { zhk?: ProjectId; facet?: string } = {}): CatalogModel {
  const zhk = o.zhk ? zhkById(o.zhk) : undefined;
  if ((t === 'T04' || t === 'T05') && !zhk) throw new Error(`[catalog] ${t} без ЖК`);
  const scope = zhk ? ITEMS.filter((it) => it.zhk === zhk.id) : ITEMS;
  const preset = o.facet ? presetOf(o.facet, CATALOG.fam) : {};
  // T15 без параметра — «По проектам» (круг ЖК, D139 п. 2); посадочные и выдачи ЖК — по цене (D91 п. 4)
  const sort: Sort = t === 'T15' ? 'proj' : 'price-asc';
  const s = state({ ...preset, sort });
  const found = select(scope, s, PROMOS);
  const saleTh = s.kind === 'townhouse' ? found : select(scope, { ...s, kind: 'townhouse' }, PROMOS);
  const flats = s.kind === 'flat' ? found : [];
  // T05t /zhk/{zhk}/taunhausy/ — свой маршрут, не TIP (§4.1)
  const zpath = (z: ZhkView) => (o.facet === 'taunhausy' ? url.townhouses(z) : o.facet ? url.tip(z, o.facet as Tip) : url.catalog(z));
  const path = zhk ? zpath(zhk) : o.facet ? url.facet(o.facet) : url.kvartiry();
  const round = sort === 'proj' ? ZHK_ROUND : null;
  const first = ordered(found, round, PAGE / ZHK_ROUND.length)
    .slice(0, PAGE)
    .map((it) => viewOf(it.id));
  // малый остаток (lotsInSale ≤ 24) — все лоты пресета, с бронью и ТХ: формы нет, отфильтровать их нечем
  const small = !!zhk && zhk.counts.free <= PAGE;
  const all = compile({ ...s, reserved: true }, PROMOS);
  const smallItems = small ? scope.filter((it) => test(it, all, o.facet ? undefined : 'kind')) : [];
  const landings = zhk ? landingLinks('T05', zhk.id) : landingLinks('T16');
  const parent = zhk ? url.catalog(zhk) : url.kvartiry();
  const hideBadges = [
    ...(preset.feat?.includes('terrace') ? ['Терраса'] : []),
    ...(preset.feat?.includes('garden') ? ['Сад'] : []),
    ...(preset.finish?.length ? ['С отделкой'] : []),
  ];
  const config = {
    t,
    z: zhk?.id ?? null,
    p: preset,
    s: sort,
    pa: parent,
    l: o.facet ? landings.map(({ path: p, facet }) => ({ path: p, p: presetOf(facet, CATALOG.fam) })) : [],
    ...cardConfig(scope),
    ...(hideBadges.length ? { nb: hideBadges } : {}),
    ...(s.finish.length ? { fm: finishMask(s.finish) } : {}),
    rr: round,
    j: CATALOG_URL,
    // порядок SSR-выдачи — «Показать ещё» без движка (more.ts)
    o: ordered(found, round, PAGE / ZHK_ROUND.length).map((it) => it.i),
  };
  const facetCounts = counts(scope, s, PROMOS);
  const withReserved = select(scope, { ...s, reserved: true }, PROMOS);
  // ТХ области, которых нет в выдаче квартир (kind в форме — резерв, 20 §20.8.2): посадочная таунхаусов ЖК (T05t), если
  // опубликована, иначе — выдача ЖК (там ТХ — группой малого остатка); без межстраничного якоря вне §7.3 Д
  const houses =
    s.kind === 'flat' && !small
      ? [...new Set(saleTh.map((it) => it.zhk))].flatMap((id) => {
          const zz = zhkById(id);
          const n = saleTh.filter((it) => it.zhk === id).length;
          return zz && n ? [{ n, zhk: zz, href: ifPublished(url.townhouses(zz)) ?? url.catalog(zz) }] : [];
        })
      : [];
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
    options: narrow(options(scope, PROMOS, ZHK_ROUND), facetCounts, s, found.length),
    counts: facetCounts,
    inSale: { flats: flats.length, townhouses: saleTh.length, min: found.length ? Math.min(...found.map((it) => it.price)) : null },
    queues: queueOrder(withReserved.map((it) => config.q[CATALOG.dict.b[it.b]?.[0] ?? ''] ?? '')),
    houses,
    heroLead: o.facet === 'pod-semeynuyu-ipoteku',
    landings,
    promos: activeOffers().map((x) => ({ id: x.id, title: x.title })),
    hideBadges,
    below:
      o.facet && pubOf(path)?.below ? { href: parent, label: zhk ? `Все квартиры в ЖК «${zhk.name}»` : 'Все квартиры в продаже' } : null,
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
