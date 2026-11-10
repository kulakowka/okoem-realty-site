// Фиды (50 §50.10, 10 §10.25, D92, D93; маппинг — 02 §11): YRL «Яндекс Недвижимость» профиль realty и YML «Квартиры
// в ЖК» — чистые функции каталога. Офферы — свободные квартиры и ТХ sale/built (627); бронь, presale, concept,
// коммерция, паркинг — нет. Описание = факты + feedDescription() (ч. 7 ст. 28) ≤ 1 000 знаков, простой текст.
// Картинки ЖК (JPEG ≈ 1440w) и реестр опубликованного передаёт эндпоинт: здесь нет astro:assets и lib/published.
import { dateText, fromMln } from '../../../lib/format.ts';
import { facetForms } from '../../../lib/morph.ts';
import { FORMS, pluralForm, type PluralForms } from '../../../lib/plural.ts';
import { url, type Tip } from '../../../lib/routes.ts';
import {
  byId,
  feedDescription,
  feedTailDated,
  lotStats,
  lotView,
  lotsOf,
  plainText,
  planView,
  plansOf,
  zhkView,
} from '../../../lib/catalog/indexes.ts';
import { finishLabel, type Catalog, type Unit } from '../../../lib/catalog/load.ts';
import { feedBuildingState, feedStamp, viewLine, yrlDates } from '../../../lib/catalog/status.ts';
import { PROJECT_IDS, type FinishId, type Project, type ProjectId } from '../../../types/catalog.ts';
import { DESCRIPTION_MAX, YML_CATEGORIES, YRL_NS } from './spec.ts';
import { child, kids, parse, serialize, text, x, type XNode } from './xml.ts';

export interface FeedCtx {
  cat: Catalog;
  /** PUBLIC_SITE_URL без завершающего слэша */
  site: string;
  /** site.demo: «Демо-проект: компания вымышленная.» в описаниях, без координат */
  demo: boolean;
  /** Кадры ЖК (пути от корня или https): YRL — первые 3 после плана, оффер ЖК в YML — ≥ 4 */
  pictures: Partial<Record<ProjectId, readonly string[]>>;
  /** Страница опубликована (lib/published): T05 и T07 в YML — только опубликованные */
  isPublished: (path: string) => boolean;
  /** Первая дата URL в seo/published-urls.lock (D93); нет lock — undefined */
  firstSeen?: (path: string) => string | undefined;
}

const abs = (ctx: FeedCtx, path: string) => (/^https:\/\//.test(path) ? path : `${ctx.site}${path}`);
/** Дата фида — эпоха 00:05 МСК (50 §50.10); даты офферов — yrlDates() (status.ts, общая с feeds-assert) */
export const feedDate = (cat: Catalog) => feedStamp(cat.asOf);
const num = (n: number) => String(Math.round(n * 100) / 100);
const clip = (s: string) => {
  const t = plainText(s).replace(/\s+/g, ' ').trim();
  if (t.length > DESCRIPTION_MAX) throw new Error(`[feeds] описание ${t.length} > ${DESCRIPTION_MAX}: ${t.slice(0, 60)}…`);
  return t;
};
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const phoneDigits = (p: string) => `+${p.replace(/\D/g, '')}`;
const need = <T>(v: T | null | undefined, what: string): T => {
  if (v === null || v === undefined) throw new Error(`[feeds] нет ${what}`);
  return v;
};
/** Сайтовые ЖК фидов: очередь sale/built и есть свободные (распроданный ЖК из фидов уходит, D92) */
export const feedProjects = (cat: Catalog): Project[] =>
  PROJECT_IDS.map((id) => need(byId(cat).project.get(id), `ЖК ${id}`)).filter(
    (p) => ['sale', 'built'].includes(zhkView(p.id, cat).saleState) && lotsOf({ projectId: p.id }, cat).length > 0,
  );
/** «13 квартир и 2 таунхауса» — счётчик с существительным (обычные пробелы) */
export function unitsText(units: readonly Pick<Unit, 'kind'>[]): string {
  const n = (k: Unit['kind'], f: PluralForms) => {
    const c = units.filter((u) => u.kind === k).length;
    return c ? [`${c} ${pluralForm(c, f)}`] : [];
  };
  return [...n('apartment', FORMS.apartment), ...n('townhouse', FORMS.townhouse)].join(' и ');
}

// ── YRL realty ──

/** Отделка YRL (02 §11) */
const RENOVATION: Readonly<Record<FinishId, string>> = {
  none: 'без отделки',
  prefinish: 'предчистовая',
  final: 'чистовая',
  design: 'под ключ',
};

/**
 * locality-name — населённый пункт: `Project.feed.locality` (у СГ, СЛ, ТЗ в `locality` только округ), иначе хвост
 * `locality` («Наро-Фоминский г. о., Апрелевка» → «Апрелевка»). Округ — в `<district>`; «г. о.» здесь — ошибка данных
 */
export function settlement(p: Pick<Project, 'id' | 'locality' | 'feed'>): string {
  const s = p.feed.locality ?? p.locality.split(', ').at(-1) ?? p.locality;
  if (/г\. ?о\./.test(s)) throw new Error(`[feeds] у ЖК ${p.id} нет населённого пункта: «${s}» — округ (feed.locality)`);
  return s;
}

/** Описание оффера-лота: факты + концовка ч. 7 */
function lotDescription(u: Unit, ctx: FeedCtx): string {
  const v = lotView(u, ctx.cat);
  const where =
    v.kind === 'townhouse'
      ? `участок ${num((v.plotArea ?? 0) / 100).replace('.', ',')} сот., ${lc(v.building.name)}`
      : `${v.floor}-й этаж из ${v.floors}, ${lc(v.building.name)}`;
  const facts = `${v.title.replace(' · ', ', ')}, ${where}, ЖК «${v.zhk.name}». ${viewLine(v.view)}. ${finishLabel(v.finish)}.`;
  return clip(`${facts} ${feedDescription(u, { demo: ctx.demo }, ctx.cat)}`);
}

function yrlOffer(u: Unit, ctx: FeedCtx): XNode {
  const { cat } = ctx;
  const v = lotView(u, cat);
  const ph = need(byId(cat).phase.get(u.phaseId), `очереди ${u.phaseId}`);
  const p = need(byId(cat).project.get(u.projectId), `ЖК ${u.projectId}`);
  const b = need(byId(cat).building.get(u.buildingId), `корпуса ${u.buildingId}`);
  const state = feedBuildingState(ph.state, ph.readyQuarter, cat.asOf);
  const dates = yrlDates({
    asOf: cat.asOf,
    statusDate: u.statusDate,
    updatedAt: v.updatedAt,
    salesStart: ph.salesStart,
    firstSeen: ctx.firstSeen?.(v.url),
  });
  // год постройки: сданный — год РВЭ, строящийся (и hand-over без РВЭ) — год квартала ввода
  const builtYear = state === 'hand-over' && ph.rve ? ph.rve.date.slice(0, 4) : ph.readyQuarter.slice(0, 4);
  const apartment = v.kind === 'apartment';
  const space = (tag: string, value: number | null) =>
    value !== null && x(tag, null, x('value', null, num(value)), x('unit', null, 'кв. м'));
  return x(
    'offer',
    { 'internal-id': v.id },
    x('type', null, 'продажа'),
    x('property-type', null, 'жилая'),
    x('category', null, apartment ? 'квартира' : 'таунхаус'),
    x('url', null, abs(ctx, v.url)),
    x('creation-date', null, dates.creation),
    x('last-update-date', null, dates.lastUpdate),
    x(
      'location',
      null,
      x('country', null, 'Россия'),
      x('region', null, 'Московская область'),
      x('district', null, p.seo.okrug),
      x('locality-name', null, settlement(p)),
      x('address', null, plainText(p.address)),
    ),
    x(
      'sales-agent',
      null,
      x('phone', null, phoneDigits(cat.company.phone)),
      x('category', null, 'застройщик'),
      x('organization', null, ph.developerName),
      x('url', null, `${ctx.site}/`),
    ),
    x('deal-status', null, ph.contract === 'dkp' ? 'продажа от застройщика' : '214ФЗ'),
    x('price', null, x('value', null, v.price), x('currency', null, 'RUB')),
    x('area', null, x('value', null, num(v.area)), x('unit', null, 'кв. м')),
    space('living-space', v.areaLiving),
    space('kitchen-space', v.areaKitchen),
    !apartment && x('lot-area', null, x('value', null, num((v.plotArea ?? 0) / 100)), x('unit', null, 'сотка')),
    x('image', { tag: 'plan' }, abs(ctx, v.plan.png)),
    (ctx.pictures[p.id] ?? []).slice(0, 3).map((src) => x('image', null, abs(ctx, src))),
    x('renovation', null, RENOVATION[v.finish]),
    x('description', null, lotDescription(u, ctx)),
    apartment && x('new-flat', null, 'да'),
    v.studio || v.roomsLegal === null ? x('studio', null, 'да') : x('rooms', null, v.roomsLegal),
    apartment && x('floor', null, v.floor),
    x('floors-total', null, apartment ? v.floors : v.levels),
    x('ceiling-height', null, num(v.ceiling)),
    x('building-name', null, p.name),
    x('building-section', null, b.name),
    x('yandex-building-id', null, p.feed.yandexBuildingId),
    x('yandex-house-id', null, b.feed.yandexHouseId),
    x('building-state', null, state),
    x('built-year', null, builtYear),
    state === 'unfinished' && x('ready-quarter', null, ph.readyQuarter.slice(-1)),
  );
}

/** `/feeds/yrl-realty.xml`: оффер на каждый свободный лот sale/built */
export function yrl(ctx: FeedCtx): string {
  const offers = lotsOf({}, ctx.cat).map((u) => yrlOffer(u, ctx));
  return serialize(x('realty-feed', { xmlns: YRL_NS }, x('generation-date', null, feedDate(ctx.cat)), offers));
}

// ── YML «Квартиры в ЖК» ──

/** Строки-группы — только комнатные типы (D92) */
const ROOM_TIPS = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye', '4-komnatnye'] as const satisfies readonly Tip[];
const CATEGORY: Readonly<Record<(typeof ROOM_TIPS)[number], number>> = {
  studii: 10,
  '1-komnatnye': 11,
  '2-komnatnye': 12,
  '3-komnatnye': 13,
  '4-komnatnye': 14,
};
/** «Число комнат» группы — целое, студия 0 (справка Вебмастера, D21: по roomsLegal) */
const ROOMS_PARAM: Readonly<Record<(typeof ROOM_TIPS)[number], number>> = {
  studii: 0,
  '1-komnatnye': 1,
  '2-komnatnye': 2,
  '3-komnatnye': 3,
  '4-komnatnye': 4,
};
/** Порог строк-групп: у ЖК < 20 свободных — только строки-планировки (D92) */
export const GROUP_MIN_FREE = 20;
const CLASS: Readonly<Record<Project['class'], string>> = { business: 'Бизнес', business_plus: 'Бизнес', premium: 'Премиум' };
/** Значения param — по справке Вебмастера (`seo/fixtures/yml-sample.xml`): конверсия — число, тип — «Продажа» */
const CONVERSION = 1;
const OFFER_TYPE = 'Продажа';
const MARKET = 'Первичный';
/** Отделка YML — только «Черновая · Чистовая · Под ключ»: предчистовой в справке нет, не завышаем — «Черновая» */
const YML_FINISH: Readonly<Record<FinishId, string>> = { none: 'Черновая', prefinish: 'Черновая', final: 'Чистовая', design: 'Под ключ' };
const LEVELS: PluralForms = ['уровень', 'уровня', 'уровней'];
const param = (name: string, value: string | number) => x('param', { name }, plainText(String(value)));
const range = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);
const mlnText = (n: number) => plainText(fromMln(n));
/**
 * « на 1 ноября 2026» после цены «от» в фактах описания — только если концовки с датой нет: у строящихся дату цен
 * даёт концовка D92 «Цена на {asOf}, не оферта.», у сданных её нет (ревью data r3: дата дважды у 12 из 26)
 */
const priceAsOf = (p: Project, cat: Catalog) => (feedTailDated(p.id, cat) ? '' : ` на ${plainText(dateText(cat.asOf))}`);

function ymlZhkOffer(p: Project, ctx: FeedCtx): XNode {
  const z = zhkView(p.id, ctx.cat);
  const houses = ctx.cat.buildings.filter((b) => b.projectId === p.id && b.kind === 'house' && z.queues.includes(b.phaseId));
  const pics = ctx.pictures[p.id] ?? [];
  if (pics.length < 4) throw new Error(`[feeds] у ЖК ${p.id} ${pics.length} кадров, нужно ≥ 4 (50 §50.10)`);
  const free = unitsText(lotsOf({ projectId: p.id }, ctx.cat));
  const priceFrom = need(z.priceFrom, `цены «от» ЖК ${p.id}`);
  // место — одно из seo.place (как у core в lib/seo.ts): prep и text вместе повторяют город («в Апрелевке — … в Апрелевке»)
  const facts = `ЖК «${p.name}» ${p.seo.place.text}. ${free} в продаже ${mlnText(priceFrom)}${priceAsOf(p, ctx.cat)}.`;
  return x(
    'offer',
    { id: `zhk-${p.id}` },
    x('name', null, `ЖК «${p.name}»`),
    x('url', null, abs(ctx, z.url)),
    x('price', { from: 'true' }, priceFrom),
    x('currencyId', null, 'RUR'),
    x('categoryId', null, 101),
    x('set-ids', null, 'zhk'),
    pics.map((src) => x('picture', null, abs(ctx, src))),
    x('description', null, clip(`${facts} ${feedDescription(p.id, { demo: ctx.demo }, ctx.cat)}`)),
    param('Конверсия', CONVERSION),
    param('Тип предложения', OFFER_TYPE),
    param('Рынок жилья', MARKET),
    param('Класс жилья', CLASS[p.class]),
    param('Адрес', `Московская область, ${p.seo.okrug}, ${p.address}`),
    param('Число этажей', Math.max(...houses.map((b) => b.floors))),
    param('Сайт застройщика', `${ctx.site}/`),
    param('Отделка', YML_FINISH[p.finish.base]),
  );
}

function ymlGroup(p: Project, tip: (typeof ROOM_TIPS)[number], set: Unit[], ctx: FeedCtx): XNode {
  const s = lotStats(set, ctx.cat);
  const cheapest = [...set].sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1))[0]!;
  // H1 комнатного T05 — формула core (50 §50.8, D21: евро-хвост, если в выдаче есть евроформат)
  const h1 = facetForms(tip, { euro: set.some((u) => u.euro) }).h1;
  const area = `${num(s.Smin ?? 0)}–${num(s.Smax ?? 0)}`.replace(/\./g, ',');
  const plans = `${s.plans} ${pluralForm(s.plans, FORMS.layout)}`;
  const facts = `${h1} в ЖК «${p.name}»: ${unitsText(set)} в продаже, ${area} м², ${plans}, ${mlnText(s.min ?? 0)}${priceAsOf(p, ctx.cat)}.`;
  return x(
    'offer',
    { id: `${p.id}-${tip}` },
    x('name', null, `${h1} в ЖК «${p.name}»`),
    x('url', null, abs(ctx, url.tip(p, tip))),
    x('price', { from: 'true' }, s.min ?? 0),
    x('currencyId', null, 'RUR'),
    x('categoryId', null, CATEGORY[tip]),
    x('set-ids', null, p.id),
    x('picture', null, abs(ctx, `/plans/${p.id}-${cheapest.planSlug}.png`)),
    x('description', null, clip(`${facts} ${feedDescription(p.id, { demo: ctx.demo }, ctx.cat)}`)),
    param('Конверсия', CONVERSION),
    param('Тип предложения', OFFER_TYPE),
    param('Рынок жилья', MARKET),
    param('Число комнат', ROOMS_PARAM[tip]),
    param('Площадь', num(s.Smin ?? 0)),
    param('Число объявлений', s.count),
  );
}

function ymlPlan(p: Project, fpId: string, ctx: FeedCtx): XNode {
  const v = planView(fpId, ctx.cat);
  const free = lotsOf({ projectId: p.id, floorPlanId: fpId }, ctx.cat);
  const th = v.format === 'townhouse';
  const category = th ? 2 : v.studio || v.roomsLegal === null ? 10 : 10 + Math.min(4, v.roomsLegal);
  const name = `${v.title.replace(' · ', ', ')} в ЖК «${p.name}»`;
  // «Этажи» — этажи, которые занимают свободные лоты: нижний этаж — верхний этаж + уровни − 1 (ТХ в 3 уровня — «1–3»)
  const floors = range(Math.min(...free.map((u) => u.floor)), Math.max(...free.map((u) => u.floor + u.levels - 1)));
  const where = th ? `${v.levels} ${pluralForm(v.levels, LEVELS)}` : floors.includes('–') ? `этажи ${floors}` : `${floors}-й этаж`;
  const facts = `${name}: ${unitsText(free)} в продаже, ${where}, ${mlnText(v.priceFrom ?? 0)}${priceAsOf(p, ctx.cat)}.`;
  return x(
    'offer',
    { id: v.id },
    x('name', null, plainText(name)),
    x('url', null, abs(ctx, v.url)),
    x('price', { from: 'true' }, v.priceFrom ?? 0),
    x('currencyId', null, 'RUR'),
    x('categoryId', null, category),
    x('set-ids', null, p.id),
    x('picture', null, abs(ctx, v.png)),
    x('description', null, clip(`${facts} ${feedDescription(p.id, { demo: ctx.demo }, ctx.cat)}`)),
    param('Конверсия', CONVERSION),
    param('Тип предложения', OFFER_TYPE),
    param('Рынок жилья', MARKET),
    param('Площадь', num(v.areaNominal)),
    param('Число комнат', v.studio || v.roomsLegal === null ? 0 : v.roomsLegal),
    param('Этажи', floors),
    param('Число объявлений', free.length),
  );
}

/** Строки ЖК: группы по опубликованным комнатным T05 (≥ 20 свободных), остальное — строки-планировки */
function ymlRows(p: Project, ctx: FeedCtx): XNode[] {
  const free = lotsOf({ projectId: p.id }, ctx.cat);
  const groups = free.length >= GROUP_MIN_FREE ? ROOM_TIPS.filter((t) => ctx.isPublished(url.tip(p, t))) : [];
  const rows: XNode[] = [];
  const covered = new Set<string>();
  for (const tip of groups) {
    const set = lotsOf({ projectId: p.id, tip }, ctx.cat);
    if (set.length < 3) continue; // у типа < 3 — строки-планировки (D92)
    set.forEach((u) => covered.add(u.id));
    rows.push(ymlGroup(p, tip, set, ctx));
  }
  const rest = new Set(free.filter((u) => !covered.has(u.id)).map((u) => u.floorPlanId));
  for (const v of plansOf(p.id, ctx.cat)) if (rest.has(v.id) && v.freeCount > 0 && ctx.isPublished(v.url)) rows.push(ymlPlan(p, v.id, ctx));
  return rows;
}

/** `/feeds/yml-realty.xml`: сет `zhk` (офферы ЖК) + сет на ЖК sale/built со свободными (группы и планировки) */
export function yml(ctx: FeedCtx): string {
  const { cat } = ctx;
  const projects = feedProjects(cat);
  const shop = x(
    'shop',
    null,
    x('name', null, cat.company.brand),
    x('company', null, cat.company.legal.name),
    x('url', null, `${ctx.site}/`),
    x('currencies', null, x('currency', { id: 'RUR', rate: 1 })),
    x(
      'categories',
      null,
      YML_CATEGORIES.map((c) => x('category', { id: c.id, parentId: 'parentId' in c ? c.parentId : undefined }, c.name)),
    ),
    x(
      'sets',
      null,
      x('set', { id: 'zhk' }, x('name', null, `Жилые комплексы «${cat.company.brand}»`), x('url', null, abs(ctx, url.zhkList()))),
      projects.map((p) => x('set', { id: p.id }, x('name', null, `ЖК «${p.name}»`), x('url', null, abs(ctx, url.zhk(p))))),
    ),
    x(
      'offers',
      null,
      projects.map((p) => ymlZhkOffer(p, ctx)),
      projects.flatMap((p) => ymlRows(p, ctx)),
    ),
  );
  return serialize(x('yml_catalog', { date: feedDate(cat) }, shop));
}

/**
 * Полнота YML (эндпоинт роняет сборку): Σ «Число объявлений» строк ЖК = свободных лотов ЖК (lotsOf). Иначе лоты
 * молча выпали — чаще всего T07 не опубликована (`isPublished`); тогда в ошибке — эти планировки.
 */
export function ymlCoverage(xml: string, ctx: FeedCtx): string[] {
  const shop = child(parse(xml), 'shop');
  const offersEl = shop && child(shop, 'offers');
  const offers = offersEl ? kids(offersEl, 'offer') : [];
  const sum = new Map<string, number>();
  for (const o of offers) {
    if (o.attrs.id?.startsWith('zhk-')) continue;
    const count = kids(o, 'param').find((p) => p.attrs.name === 'Число объявлений');
    const set = text(child(o, 'set-ids')) ?? '';
    sum.set(set, (sum.get(set) ?? 0) + Number(text(count) ?? 0));
  }
  const e: string[] = [];
  for (const p of feedProjects(ctx.cat)) {
    const want = lotsOf({ projectId: p.id }, ctx.cat).length;
    const got = sum.get(p.id) ?? 0;
    if (got === want) continue;
    const lost = plansOf(p.id, ctx.cat)
      .filter((v) => v.freeCount > 0 && !ctx.isPublished(v.url))
      .map((v) => v.id);
    e.push(
      `ЖК ${p.id}: в строках YML ${got} объявлений из ${want} свободных${lost.length ? `; T07 не опубликованы: ${lost.join(', ')}` : ''}`,
    );
  }
  return e;
}

/** Кадры ЖК для фидов по порядку (id шот-листа `{zhk}-{kind}`, 90): фасад, вид сверху, двор, интерьер */
export const FEED_FRAMES = ['EXT', 'AER', 'YARD', 'INT1'] as const;

/** Чего нет в YML (50 §50.10): URL лотов T08/T08t и признаковых T05 (терраса, патио, отделка, пентхаусы…) */
export function forbiddenInYml(site: string): (u: string) => boolean {
  const rooms = new Set<string>(ROOM_TIPS);
  return (u) => {
    const path = u.startsWith(site) ? u.slice(site.length) : u;
    if (/\/(kvartira|taunhaus)\/[kt]\d+-\d+\/$/.test(path)) return true;
    const tip = /^\/zhk\/[a-z-]+\/kvartiry\/([a-z0-9-]+)\/$/.exec(path)?.[1];
    return !!tip && !rooms.has(tip);
  };
}
