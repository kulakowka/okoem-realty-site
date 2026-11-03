// Модель T03 «Обзор ЖК» (20 §20.7, 50 §50.13, 70 §70.3, §70.7): hero по стадии, фоны блоков, «Квартиры в продаже»
// (B03), генплан (B05), «Время в пути» (B06), документы (B10), «Другие проекты» (B12), FAQ ЖК (B13, 6 шаблонов), акции
// (B15). Только проекции data (lib/catalog) и published() core; ВЛ — vl-1 (D82). Тексты — 70, числа — данные.
import { finishLabel, getCatalog } from '~/lib/catalog/load';
import { buildingsOf, documentsOf, getQueueLegal, lotStats, lotsOf, plansOf, poiOf, publishedOffers } from '~/lib/catalog/indexes';
import { dateText, dayMonth, fromMln, mln, NBSP, quarterText } from '~/lib/format';
import { expand } from '~/lib/legend';
import { FORMS, plural } from '~/lib/plural';
import { facetLabel, ifPublished } from '~/lib/published';
import { url, type Tip } from '~/lib/routes';
import type { DocumentItem, Poi, ProjectId, Promo, ViewId, ZhkView } from '~/types/catalog';
import { portfolio, zhkHorizon } from './data';

/** Текст с ценами: строки — как есть, `{price}` — `<span data-price>` (D105, [price-attr]) */
export type Part = string | { price: number; text: string };
export const partsText = (ps: readonly Part[]) => ps.map((p) => (typeof p === 'string' ? p : p.text)).join('');
const money = (n: number): Part => ({ price: n, text: fromMln(n) });

const Z = (z: Pick<ZhkView, 'name'>) => `ЖК «${z.name}»`;
const asOf = () => getCatalog().asOf;
const isSale = (z: Pick<ZhkView, 'saleState'>) => z.saleState === 'sale' || z.saleState === 'built';

// ── Фоны блоков (20 §20.0, §20.7): выпавший блок — base/alt чередуются заново, tint и dark стоят на месте ──

export type Surface = 'base' | 'alt' | 'tint' | 'dark';
/** Блоки T03 по порядку DOM: id → фон по таблице (B15 без акций и B08/B09 у presale выпадают) */
export const T03_BLOCKS = [
  ['B01', 'tint'],
  ['B03', 'base'],
  ['B02', 'tint'],
  ['concept', 'base'],
  ['B05', 'alt'],
  ['yard', 'base'],
  ['B21', 'alt'],
  ['B06', 'base'],
  ['architecture', 'alt'],
  ['finish', 'base'],
  ['service', 'alt'],
  ['B07', 'base'],
  ['B15', 'alt'],
  ['B08', 'base'],
  ['B10', 'alt'],
  ['B12', 'base'],
  ['B13', 'alt'],
  ['B14', 'dark'],
] as const satisfies readonly (readonly [string, Surface])[];
export type T03Block = (typeof T03_BLOCKS)[number][0];

/** Фоны присутствующих блоков: tint/dark — свои; прочие — base после tint/dark или alt, alt — после base */
export function surfaces(present: ReadonlySet<T03Block>): Map<T03Block, Surface> {
  const out = new Map<T03Block, Surface>();
  let prev: Surface | undefined;
  for (const [id, s] of T03_BLOCKS) {
    if (!present.has(id)) continue;
    prev = s === 'tint' || s === 'dark' ? s : prev === 'base' ? 'alt' : 'base';
    out.set(id, prev);
  }
  return out;
}

// ── Hero (20 §20.7 таблица стадий) ──

/** Природа рядом коротко: «у воды» (20 §20.7: «{locality} · {вода/лес} · {km} км от МКАД») */
const NATURE_NEAR: Partial<Record<ViewId, string>> = {
  water: 'у воды',
  forest: 'у леса',
  park: 'в парке',
  ravine: 'у оврага',
  meadow: 'у луга',
  valley: 'у реки',
};
export const whereHero = (z: ZhkView) =>
  [z.locality, NATURE_NEAR[zhkHorizon(z.id).side], `${z.km}${NBSP}км от МКАД`].filter(Boolean).join(' · ');

export interface HeroFacts {
  parts: Part[];
  /** [data-count] «N в продаже» */
  count?: number;
}
/** Факты hero: sale — «от … · N в продаже»; built — «Сдан в {год} · ДКП · …»; presale — «Цена со старта продаж от …» */
export function heroFacts(z: ZhkView, builtYear?: string): HeroFacts {
  if (z.saleState === 'presale') return { parts: z.priceFrom === null ? [] : [`Цена со старта продаж${NBSP}`, money(z.priceFrom)] };
  const head = z.saleState === 'built' && builtYear ? [`Сдан в ${builtYear} · ДКП · `] : [];
  return { parts: [...head, ...(z.priceFrom === null ? [] : [money(z.priceFrom), ' · '])], count: z.counts.free };
}

/** Бейдж стадии hero: sale — «Ввод — {quarter}», built — «Сдан · ключи сразу», presale — «Старт продаж {date}» */
export function heroStage(z: ZhkView): { kind: 'neutral' | 'ok' | 'brand'; icon?: string; text: string; after?: string; date?: string } {
  if (z.saleState === 'built') return { kind: 'ok', icon: 'key-round', text: 'Сдан · ключи сразу' };
  if (z.saleState === 'presale' && z.salesStart)
    return { kind: 'brand', text: `Старт продаж ${dayMonth(z.salesStart)}`, after: 'Продажи открыты', date: z.salesStart };
  return { kind: 'neutral', icon: 'hard-hat', text: z.readyQuarter ? `Ввод — ${quarterText(z.readyQuarter)}` : 'Строится' };
}

// ── B03 «Квартиры в продаже» (sale/built): по типам → T05 (нет посадочной — T04) ──

export interface AptRow {
  label: string;
  count: number;
  /** «41 квартира» · «3 таунхауса» */
  countText: string;
  min: number;
  href: string;
}
const ROW_TIPS: readonly Tip[] = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye', '4-komnatnye', 'penthausy'];
const ROW_LABEL: Partial<Record<Tip, string>> = { studii: 'Студии' };

/** Строки по типам: число и «от» по свободным; ТХ — строкой «Таунхаусы» (СГ) */
export function aptRows(z: ZhkView): AptRow[] {
  const rows = ROW_TIPS.flatMap((tip): AptRow[] => {
    const s = lotStats(lotsOf({ projectId: z.id, tip }));
    if (!s.count || s.min === null) return [];
    const label = ROW_LABEL[tip] ?? facetLabel(tip).replace(/ квартиры$/, '');
    return [
      {
        label,
        count: s.count,
        countText: plural(s.count, FORMS.apartment),
        min: s.min,
        href: ifPublished(url.tip(z, tip)) ?? url.catalog(z),
      },
    ];
  });
  const th = lotStats(lotsOf({ projectId: z.id, kind: 'townhouse' }));
  if (th.count && th.min !== null)
    rows.push({
      label: 'Таунхаусы',
      count: th.count,
      countText: plural(th.count, FORMS.townhouse),
      min: th.min,
      href: ifPublished(url.townhouses(z)) ?? url.catalog(z),
    });
  return rows;
}

/** Лид B03 цифрами (50 §50.13 «Квартиры в ЖК», без ипотеки): «236 квартир от … — 35,8–186,2 м²» */
export function aptLead(z: ZhkView): Part[] {
  const s = lotStats(lotsOf({ projectId: z.id }));
  if (!s.count || s.min === null || s.Smin === null || s.Smax === null)
    return ['Сейчас свободных квартир нет — перезвоним, когда появятся.'];
  const flats = s.count - z.counts.freeTownhouses;
  const what = z.counts.freeTownhouses
    ? `${plural(flats, FORMS.apartment)} и ${plural(z.counts.freeTownhouses, FORMS.townhouse)}`
    : plural(flats, FORMS.apartment);
  const area = (n: number) => String(n).replace('.', ',');
  return [`${what} в продаже `, money(s.min), ` — площадью ${area(s.Smin)}–${area(s.Smax)}${NBSP}м². Цены на ${dateText(s.asOf)}.`];
}

/** B03 presale: 6 планировок по возрастанию цены → T06 */
export const presalePlans = (z: ZhkView, n = 6) =>
  plansOf(z.id)
    .toSorted((a, b) => (a.priceFrom ?? Infinity) - (b.priceFrom ?? Infinity) || a.areaNominal - b.areaNominal)
    .slice(0, n);

// ── B05 «Генплан»: корпуса → T10, шахматка корпуса ──

export interface HouseRow {
  /** «Корпус 4» · «Дома 1–8» · «Блоки Т1–Т6» */
  name: string;
  line: string;
  chess: string | null;
}
const HOUSE_FORMS = ['дом', 'дома', 'домов'] as const;
/** Голова диапазона: «Корпуса», «Дома», «Блоки» (по первому слову имени «Корпус 4», «Дом 1», «Блок Т2») */
const MANY: Record<string, string> = { Корпус: 'Корпуса', Дом: 'Дома', Блок: 'Блоки' };
/**
 * Строки списка генплана: корпус с шахматкой — своей строкой; подряд идущие корпуса без шахматки с одной этажностью,
 * числом ТХ и сроком — одной строкой-диапазоном («Дома 1–8 · 4 этажа · сдан в 2022 · 3 в продаже»; у СГ 20 строк → 3)
 */
export function houseRows(z: ZhkView): HouseRow[] {
  const sale = isSale(z);
  const groups: { bs: ReturnType<typeof buildingsOf>; key: string; chess: string | null }[] = [];
  for (const b of buildingsOf(z.id)) {
    const ready = b.builtDate ? `сдан в ${b.builtDate.slice(0, 4)}` : `ввод ${quarterText(b.readyQuarter)}`;
    const key = [plural(b.floors, FORMS.floor), b.kind === 'townhouseBlock' ? plural(b.counts.total, FORMS.townhouse) : undefined, ready]
      .filter(Boolean)
      .join(' · ');
    const chess = b.chess && ifPublished(b.chess) ? b.chess : null;
    const last = groups.at(-1);
    const word = b.name.split(' ')[0] ?? '';
    if (last && !chess && !last.chess && last.key === key && last.bs[0]?.name.startsWith(`${word} `)) last.bs.push(b);
    else groups.push({ bs: [b], key, chess });
  }
  return groups.map(({ bs, key, chess }) => {
    const [first] = bs;
    const end = bs.at(-1);
    if (!first || !end) throw new Error('[zhk] пустая группа корпусов');
    const [word = '', num = ''] = first.name.split(' ');
    const name = bs.length > 1 ? `${MANY[word] ?? word} ${num}–${end.name.split(' ')[1] ?? ''}` : first.name;
    const free = bs.reduce((n, b) => n + b.counts.free, 0);
    return { name, line: sale && free ? `${key} · ${free}${NBSP}в${NBSP}продаже` : key, chess };
  });
}
/** «6 корпусов» / «3 дома и 3 блока таунхаусов» — подпись генплана */
export function housesText(z: ZhkView): string {
  const bs = buildingsOf(z.id);
  const houses = bs.filter((b) => b.kind === 'house').length;
  const blocks = bs.length - houses;
  const h = plural(houses, z.format === 'club' ? HOUSE_FORMS : FORMS.building);
  return blocks ? `${h} и ${plural(blocks, ['блок', 'блока', 'блоков'])} таунхаусов` : h;
}

// ── B06 «Время в пути» и T12: МКАД утром/вечером + точки POI (D64; 8 точек — просьба data) ──

const POI_LABEL: Record<Poi['kind'], string> = {
  school: 'Школа',
  kindergarten: 'Детский сад',
  clinic: 'Поликлиника',
  shop: 'Магазины',
  park: 'Природа',
  water: 'Вода',
  sport: 'Спорт',
  transport: 'Транспорт',
};
export interface PoiRow {
  id: string;
  kind: Poi['kind'];
  kindLabel: string;
  name: string;
  /** «15 мин пешком» · «12 мин на машине» · «рядом» */
  time: string;
  mins: number;
  walk: boolean;
}
export function poiRows(zhk: ProjectId): PoiRow[] {
  return poiOf(zhk).map((p) => {
    const walk = p.walkMin !== undefined;
    const mins = p.walkMin ?? p.driveMin ?? 0;
    const time = walk ? (mins === 0 ? 'рядом' : `${mins}${NBSP}мин пешком`) : `${mins}${NBSP}мин на${NBSP}машине`;
    return { id: p.id, kind: p.kind, kindLabel: POI_LABEL[p.kind], name: p.name, time, mins, walk };
  });
}
/** Источник оценок: дата и метод POI (одна на ЖК) */
export const poiSource = (zhk: ProjectId) => {
  const s = poiOf(zhk)[0]?.source;
  return s ? `${s.title}, ${s.method}, ${dateText(s.asOf)}` : '';
};
/** Метод замера дороги (Project.minsToMkad.method — проекции нет, просьба data) */
// TODO(data): minsToMkad.method в ZhkView (§7.3 А2 — сырой Project компонентам нельзя; просьба в .builds/inbox/data.md)
export const roadMethod = (zhk: ProjectId) => getCatalog().projects.find((p) => p.id === zhk)?.minsToMkad.method ?? '';

// ── B10 «Документы»: 4 главных документа очередей сайта (ВЛ — vl-1) ──

const DOC_ORDER: readonly DocumentItem['type'][] = ['rns', 'declaration', 'zos', 'rve', 'land', 'expertise', 'ddu-sample', 'dkp-sample'];
export interface DocRow {
  id: string;
  title: string;
  /** «№ 50-00-000001-2024 от 18 марта 2024» */
  meta: string;
  pages: number;
  file: string;
  external: string;
}
export function docRows(z: ZhkView, n = 4): DocRow[] {
  const site = new Set(z.queues);
  return documentsOf({ projectId: z.id })
    .filter((d) => d.phaseIds.some((p) => site.has(p)) && DOC_ORDER.includes(d.type))
    .toSorted((a, b) => DOC_ORDER.indexOf(a.type) - DOC_ORDER.indexOf(b.type))
    .slice(0, n)
    .map((d) => ({
      id: d.id,
      title: expand(d.title),
      meta: `№${NBSP}${d.number} от ${dateText(d.date)}`,
      pages: d.pages,
      file: d.file,
      external: d.eisgsUrl,
    }));
}

// ── B12 «Другие проекты»: 2–3 ЖК, сначала того же класса (50 §50.12) ──

export function othersOf(z: Pick<ZhkView, 'id' | 'class'>, n = 3): ZhkView[] {
  const rest = portfolio().filter((x) => x.id !== z.id);
  return [...rest.filter((x) => x.class === z.class), ...rest.filter((x) => x.class !== z.class)].slice(0, n);
}

// ── B15 «Особые условия»: акции ЖК — идут, затем скоро (D54, D83) ──

export const offersOf = (z: Pick<ZhkView, 'id'>): Promo[] => {
  const on = asOf();
  return publishedOffers()
    .filter((o) => o.appliesTo.projectIds.includes(z.id) && o.end >= on)
    .toSorted((a, b) => Number(a.start > on) - Number(b.start > on) || a.end.localeCompare(b.end));
};

// ── B13 FAQ ЖК (50 §50.13): 6 шаблонов complex, видимый текст = FAQPage ──

export interface FaqQa {
  q: string;
  a: Part[];
}
const near = (zhk: ProjectId, kinds: readonly Poi['kind'][]) =>
  poiRows(zhk)
    .filter((r) => kinds.includes(r.kind))
    .map((r) => `${r.name.charAt(0).toLowerCase()}${r.name.slice(1)} — ${r.time}`);

function readyAnswer(z: ZhkView): string {
  const qs = z.queues.map((id) => getQueueLegal(id));
  if (z.saleState === 'built') {
    const rves = qs.flatMap((q) => (q.rve ? [`№${NBSP}${q.rve.number} от ${dateText(q.rve.date)}`] : []));
    return `Дома уже введены в эксплуатацию (разрешения ${rves.join(', ')}). Квартиры продаём по договору купли-продажи, ключи — сразу после сделки.`;
  }
  const many = qs.length > 1;
  const lines = qs.map(
    (q) =>
      `${many ? `${q.n}-я очередь — ` : ''}ввод ${quarterText(q.readyQuarter)}${q.keysByDdu ? `, передача ключей по ДДУ — ${quarterText(q.keysByDdu)}` : ''}`,
  );
  const tail = z.saleState === 'presale' && z.salesStart ? ` Старт продаж — ${dateText(z.salesStart)}.` : '';
  const concept = z.conceptQueues.length ? ' 2-я очередь — на стадии проектирования, продажи не ведутся.' : '';
  return `Срок ввода — по проектной декларации: ${lines.join('; ')}.${concept}${tail}`;
}

function finishAnswer(z: ZhkView): string {
  const ups = getCatalog().projects.find((p) => p.id === z.id)?.finish.upgrades ?? []; // TODO(data): finishUpgrades в ZhkView
  const base = finishLabel(z.finish).toLowerCase();
  const opt = ups.length
    ? ` За доплату — ${ups.map((u) => finishLabel(u.id).toLowerCase()).join(' или ')}: стоимость указана в карточке квартиры.`
    : '';
  return `Квартиры передаются ${z.finish === 'none' ? 'без отделки' : `с отделкой: ${base}`}.${opt} Образцы — в ${
    z.office.kind === 'showroom' ? 'демонстрационном зале' : z.office.kind === 'pavilion' ? 'павильоне продаж' : 'офисе продаж'
  }.`;
}

function priceAnswer(z: ZhkView): Part[] {
  if (z.saleState === 'presale')
    return z.priceFrom === null
      ? ['Цены объявим со старта продаж.']
      : [
          `Цены со старта продаж — `,
          money(z.priceFrom),
          ` на ${dateText(asOf())}. Квартиры начнём бронировать со старта продаж${z.salesStart ? ` — ${dateText(z.salesStart)}` : ''}. Цена одна при любом способе оплаты.`,
        ];
  if (z.priceFrom === null || z.priceTo === null) return ['Сейчас свободных квартир нет. Перезвоним, когда появятся.'];
  return [
    `${plural(z.counts.free, FORMS.apartment)} в продаже на ${dateText(asOf())}: `,
    money(z.priceFrom),
    ' до ',
    { price: z.priceTo, text: `${mln(z.priceTo)}${NBSP}млн${NBSP}₽` },
    '. Цена одна при любом способе оплаты — сразу, в ипотеку или в рассрочку.',
  ];
}

function buyAnswer(z: ZhkView): string {
  if (z.saleState === 'built')
    return 'По договору купли-продажи: полной оплатой, в ипотеку или с обменом вашей квартиры. Бронь бесплатная, ключи — после сделки.';
  if (z.saleState === 'presale')
    return `Бронировать квартиры начнём со старта продаж${z.salesStart ? ` — ${dateText(z.salesStart)}` : ''}. Сейчас можно записаться в демонстрационный зал и оставить номер: сообщим о старте первыми. Покупка — по ДДУ с оплатой через эскроу-счёт.`;
  return 'По договору участия в долевом строительстве, оплата — через эскроу-счёт в банке. Способы — полная оплата, ипотека, рассрочка от застройщика и обмен квартиры; их можно сочетать. Бронь бесплатная.';
}

/** 6 вопросов ЖК (50 §50.13): сдача · цены · отделка · дорога · школы и сады · как купить */
export function zhkFaq(z: ZhkView): FaqQa[] {
  const n = Z(z);
  const kids = near(z.id, ['kindergarten', 'school']);
  return [
    { q: `Когда сдача ${n}?`, a: [readyAnswer(z)] },
    { q: `Сколько стоят квартиры в ${n}?`, a: priceAnswer(z) },
    { q: `Какая отделка в ${n}?`, a: [finishAnswer(z)] },
    {
      q: `Сколько ехать от ${n} до МКАД?`,
      a: [
        `${z.km}${NBSP}км по направлению ${z.highway}: утром около ${z.minsToMkad.am}${NBSP}мин, вечером — около ${z.minsToMkad.pm}. Это оценка по Яндекс Картам, не гарантия.`,
      ],
    },
    {
      q: `Какие школы и детские сады рядом с ${n}?`,
      a: [
        kids.length
          ? `${kids.join('; ').replace(/^./, (c) => c.toUpperCase())}. Это оценка, не замер${
              z.saleState === 'built' ? '.' : '; новые сады и школы называем, только если они есть в проектной декларации.'
            }`
          : 'Расстояния до школ и садов — на странице «Локация», с источником и датой оценки.',
      ],
    },
    { q: `Как купить квартиру в ${n}?`, a: [buyAnswer(z)] },
  ];
}

// ── B04 «Архитектура»: «Класс в цифрах» (01 §5.4) — Project.classSpec (проекции нет, просьба data) ──

export function classRows(zhk: ProjectId): { dt: string; dd: string }[] {
  const s = getCatalog().projects.find((p) => p.id === zhk)?.classSpec; // TODO(data): classSpec в ZhkView
  if (!s) return [];
  const row = (dt: string, v: unknown, unit = '') => (v === undefined || v === '' ? [] : [{ dt, dd: `${String(v)}${unit}` }]);
  return [
    ...row('Потолки', s.ceilings),
    ...row('Высота окон', s.windows),
    ...row('Квартир на этаже', s.unitsPerFloor),
    ...row('Лифтов в подъезде', s.lifts),
    ...row('Звукоизоляция стен', s.rw, `${NBSP}дБ`),
    ...row('Вентиляция', s.ventilation),
  ];
}

/** Кадры секций B04 по 90 §90.8.2 (есть в манифесте — решает страница): концепция · двор · архитектура · отделка · сервис */
export function textFrames(
  zhk: ProjectId,
  has: (id: string) => boolean,
): Record<'concept' | 'yard' | 'architecture' | 'finish' | 'service', string[]> {
  const f = (...ids: string[]) => ids.filter(has);
  const fin = ['FIN-pre', 'FIN-final', 'FIN-shell'].map((s) => `${zhk}-${s}`).find(has);
  return {
    concept: f(`${zhk}-AER`, ...(zhk === 'tz' ? ['tz-PIER'] : [])),
    yard: f(`${zhk}-YARD`),
    architecture: zhk === 'vl' ? f('vl-ROOF', 'vl-DET') : zhk === 'sg' ? f('sg-TH') : f(`${zhk}-EXT`),
    finish: f(`${zhk}-INT1`, ...(fin ? [fin] : [])),
    service: f(zhk === 'sl' ? 'sl-POOL' : `${zhk}-LOBBY`),
  };
}
