// Модель T03 «Обзор ЖК» (20 §20.7, 50 §50.13, 70 §70.3, §70.7): hero по стадии, фоны блоков, «Квартиры в продаже»
// (B03), генплан (B05), «Время в пути» (B06), документы (B10), «Другие проекты» (B12), FAQ ЖК (B13, 6 шаблонов), акции
// (B15). Только проекции data (lib/catalog) и published() core; ВЛ — vl-1 (D82). Тексты — 70, числа — данные.
import { finishLabel, getCatalog } from '~/lib/catalog/load';
import { zhkStage } from '~/lib/catalog/status';
import { buildingsOf, getQueueLegal, lotStats, lotsOf, plansOf, poiOf, publishedOffers } from '~/lib/catalog/indexes';
import { areaRange, dateLegal, dayMonth, fromMln, mln, NBSP, quarterText } from '~/lib/format';
import { FORMS, plural } from '~/lib/plural';
import { facetLabel, ifPublished } from '~/lib/published';
import { url, type Tip } from '~/lib/routes';
import { tp } from '~/lib/typograf';
import type { Poi, ProjectId, Promo, ViewId, ZhkView } from '~/types/catalog';
import { byHighway, finishWith, houseForms, portfolio, quartersText, queueReady, SEP, zhkHorizon } from './data';

/** Текст с ценами: строки — как есть, `{price}` — `<span data-price>` (D105, [price-attr]) */
export type Part = string | { price: number; text: string };
export const partsText = (ps: readonly Part[]) => ps.map((p) => (typeof p === 'string' ? p : p.text)).join('');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * Текст с ценами — HTML ответа для <Faq> content (как Parts.astro): строки — tp() с краевыми пробелами (движок их
 * срезает), цены — `<span data-price data-queue>` (D105, 70 §70.3.6) без пробелов внутри
 */
export function partsHtml(ps: readonly Part[], queue: string): string {
  return ps
    .map((p) => {
      if (typeof p !== 'string') return `<span data-price="${p.price}" data-queue="${esc(queue)}">${esc(p.text)}</span>`;
      const [, a = '', body = '', b = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(p) ?? [];
      return esc(`${a}${body ? tp(body) : ''}${b}`);
    })
    .join('');
}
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
  [z.locality, NATURE_NEAR[zhkHorizon(z.id).side], `${z.km}${NBSP}км от МКАД`].filter(Boolean).join(SEP);

export interface HeroFacts {
  parts: Part[];
  /** [data-count] «N в продаже» */
  count?: number;
}
/** Факты hero: sale — «от … · N в продаже»; built — «Сдан в {год} · ДКП · …»; presale — «Цена со старта продаж от …» */
/** `builtYears` — «2022 и 2024»: все годы ввода сданного ЖК (builtYears() data.ts) */
export function heroFacts(z: ZhkView, builtYears?: string): HeroFacts {
  if (z.saleState === 'presale') return { parts: z.priceFrom === null ? [] : [`Цена со старта продаж${NBSP}`, money(z.priceFrom)] };
  const head = z.saleState === 'built' && builtYears ? [`Сдан в ${builtYears}${SEP}ДКП${SEP}`] : [];
  return { parts: [...head, ...(z.priceFrom === null ? [] : [money(z.priceFrom), SEP])], count: z.counts.free };
}

/** Бейдж стадии hero: sale — «Ввод — {кварталы всех очередей}», built — «Сдан · ключи сразу», «Старт продаж {date}» —
 *  когда brand даёт `zhkStage()` (presale и 30 дней после старта, 30 §30.10), после старта — «Продажи 1-й очереди
 *  открыты» (70 §70.6.4 п. 2). Две очереди — оба квартала («Ввод — II и IV кв. 2027»), не минимум (ревью r2 spec P1-2) */
export function heroStage(z: ZhkView): { kind: 'neutral' | 'ok' | 'brand'; icon?: string; text: string; after?: string; date?: string } {
  if (z.saleState === 'built') return { kind: 'ok', icon: 'key-round', text: 'Сдан · ключи сразу' };
  if (zhkStage(z)?.kind === 'brand' && z.salesStart)
    return { kind: 'brand', text: `Старт продаж ${dayMonth(z.salesStart)}`, after: SALES_OPEN_SHORT, date: z.salesStart };
  const qs = queueReady(z).map((q) => q.quarter);
  return { kind: 'neutral', icon: 'hard-hat', text: qs.length ? `Ввод — ${quartersText(qs)}` : 'Строится' };
}

/**
 * Символов имени ЖК, что помещаются строкой плиты hero ≥ 64em: кегль H1 там — 14,5cqi, строка ≈ 6,9 em; замер SS4
 * (ревью r3 design P2-2): «Тихий затон» … «Старые липы» (11 знаков) — 6,2–6,6 em, «Сосновая гряда» (14) — 7,5 em
 */
export const H1_NAME_FIT = 12;
/**
 * H1 hero T03 «ЖК «Ольховый яр»» (ревью r3 design P2-2, Решение 30): перенос — после «ЖК» (обычный пробел), имя целиком
 * (U+00A0 внутри), если помещается строкой плиты ≥ 64em; длиннее — переносится между словами, но последнее слово ≤ 3
 * букв не уходит «сиротой». Ниже 64em имя помещается всегда — там его держит `white-space: nowrap` (hero.css).
 */
export function h1Zhk(main: string): { lead: string; name: string } | null {
  const m = /^(.*?)[\s\u00a0]*(«[^»]+»)\s*$/u.exec(main);
  if (!m?.[1]) return null;
  const words = m[2]!.slice(1, -1).split(/[\s\u00a0]+/u);
  const whole = words.join(' ').length <= H1_NAME_FIT;
  const name = words.map((w, i) => (i === 0 ? w : `${whole || [...w].length <= 3 ? NBSP : ' '}${w}`)).join('');
  return { lead: m[1], name: `«${name}»` };
}

// ── presale до и после старта продаж (D83, 70 §70.3.5, §70.6.4 п. 2): в SSR — обе версии, data-before / data-after ──

/** Текст после старта продаж — дословно 70 §70.6.4 п. 2 (+ [Перезвоните мне]) */
export const SALES_OPEN = 'Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж';
/** Бейдж и чип — первая часть той же фразы */
export const SALES_OPEN_SHORT = 'Продажи 1-й очереди открыты';

export interface Versions {
  before: string;
  after: string;
  /** Дата переключения — salesStart (L0: started-{yyyymmdd}) */
  date: string;
}
/** B14 (подпись зала D9, H2 до и после старта) — у LeadFinal convert */
export interface PresaleCopy {
  /** Лид B03 «Планировки» */
  plans: Versions;
}
/** Тексты presale с датой старта; без даты — null (до- и после-версий нет, текст нейтральный) */
export function presaleCopy(z: Pick<ZhkView, 'saleState' | 'salesStart'>): PresaleCopy | null {
  if (z.saleState !== 'presale' || !z.salesStart) return null;
  const date = z.salesStart;
  const on = dateLegal(date);
  const v = (before: string, after: string): Versions => ({ before, after, date });
  return {
    plans: v(
      `Цены со старта продаж. Квартиры начнём бронировать со старта — ${on}: оставьте номер, и мы сообщим первыми.`,
      `${SALES_OPEN}.`,
    ),
  };
}

/** Свободные лоты словами: таунхаусы — не «квартиры» (СГ: «11 квартир и 2 таунхауса»; 70 §70.7) */
export function lotsWhat(total: number, townhouses: number): string {
  const flats = total - townhouses;
  if (!townhouses) return plural(total, FORMS.apartment);
  return flats ? `${plural(flats, FORMS.apartment)} и${NBSP}${plural(townhouses, FORMS.townhouse)}` : plural(townhouses, FORMS.townhouse);
}
/** «11 квартир и 2 таунхауса» в продаже у ЖК (counts.free включает ТХ) */
export const freeWhat = (z: Pick<ZhkView, 'counts'>) => lotsWhat(z.counts.free, z.counts.freeTownhouses);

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

/** Посадочные T05 по признакам (терраса, патио, отделка, два уровня) — ссылками B03: T03 ведёт на все T05 ЖК
 *  (link-graph [must-link]); только опубликованные, без чисел (Dz не нужен) */
const FEATURE_TIPS: readonly Tip[] = ['s-terrasoy', 's-patio', 's-otdelkoy', 'dvuhurovnevye'];
export const featureLinks = (z: Pick<ZhkView, 'slug'>): { href: string; label: string }[] =>
  FEATURE_TIPS.flatMap((tip) => {
    const href = ifPublished(url.tip(z, tip));
    return href ? [{ href, label: facetLabel(tip) }] : [];
  });

/** Лид B03 цифрами (50 §50.13 «Квартиры в ЖК», без ипотеки): «236 квартир от … — 35,8–186,2 м²» */
export function aptLead(z: ZhkView): Part[] {
  const s = lotStats(lotsOf({ projectId: z.id }));
  if (!s.count || s.min === null || s.Smin === null || s.Smax === null)
    return ['Сейчас свободных квартир нет — перезвоним, когда появятся.'];
  const what = lotsWhat(s.count, z.counts.freeTownhouses);
  // тире — к цене (U+00A0): «— площадью» не начинает строку; площади — свободных лотов areaRange, как saleArea() ZhkCard
  // дата цен — в Dp рядом («Цены на … года, не оферта»): в лиде не повторяем (ревью r3 spec P2-4)
  return [`${what} в продаже `, money(s.min), `${NBSP}— площадью ${areaRange(s.Smin, s.Smax)}.`];
}

/** B03 presale: 6 планировок по возрастанию цены → T06 */
export const presalePlans = (z: ZhkView, n = 6) =>
  plansOf(z.id)
    .toSorted((a, b) => (a.priceFrom ?? Infinity) - (b.priceFrom ?? Infinity) || a.areaNominal - b.areaNominal)
    .slice(0, n);

/**
 * Масштаб миниатюры плитки B03 по площади — пороги PlanCard lot (ревью lot r1 P2-31: студия не рисуется размером евро-3):
 * ≤ 45 · ≤ 65 · ≤ 90 м² — `s1` · `s2` · `s3` (70 · 80 · 90 % бокса, opt/zhk-apt__plans.css), крупнее — во весь бокс
 */
export const planScale = (area: number): 's1' | 's2' | 's3' | null => (area <= 45 ? 's1' : area <= 65 ? 's2' : area <= 90 ? 's3' : null);

// ── B05 «Генплан»: корпуса → T10, шахматка корпуса ──

export interface HouseRow {
  /** «Корпус 4» · «Дома 1–8» · «Блоки Т1–Т6» */
  name: string;
  line: string;
  chess: string | null;
}
/** Голова диапазона: «Корпуса», «Дома», «Блоки» (по первому слову имени «Корпус 4», «Дом 1», «Блок Т2») */
const MANY: Record<string, string> = { Корпус: 'Корпуса', Дом: 'Дома', Блок: 'Блоки' };
type Building = ReturnType<typeof buildingsOf>[number];
/** Срок строки: «сдан в 2022» (диапазон — «сданы»), иначе «ввод IV кв. 2028» */
const readyOf = (b: Building, many: boolean) =>
  b.builtDate ? `${many ? 'сданы' : 'сдан'} в ${b.builtDate.slice(0, 4)}` : `ввод ${quarterText(b.readyQuarter)}`;
/**
 * Строки списка генплана: корпус с шахматкой — своей строкой; подряд идущие корпуса без шахматки с одной этажностью,
 * видом и сроком — одной строкой-диапазоном («Дома 1–8 · 4 этажа · сданы в 2022 · 3 в продаже»; у СГ 20 строк → 3).
 * Число ТХ и «в продаже» у диапазона — суммой по группе (не число одного блока)
 */
export function houseRows(z: ZhkView): HouseRow[] {
  const sale = isSale(z);
  const groups: { bs: Building[]; key: string; chess: string | null }[] = [];
  for (const b of buildingsOf(z.id)) {
    const key = [b.floors, b.kind, readyOf(b, false)].join('|');
    const chess = b.chess && ifPublished(b.chess) ? b.chess : null;
    const last = groups.at(-1);
    const word = b.name.split(' ')[0] ?? '';
    if (last && !chess && !last.chess && last.key === key && last.bs[0]?.name.startsWith(`${word} `)) last.bs.push(b);
    else groups.push({ bs: [b], key, chess });
  }
  return groups.map(({ bs, chess }) => {
    const [first] = bs;
    const end = bs.at(-1);
    if (!first || !end) throw new Error('[zhk] пустая группа корпусов');
    const many = bs.length > 1;
    const [word = '', num = ''] = first.name.split(' ');
    const name = many ? `${MANY[word] ?? word} ${num}–${end.name.split(' ')[1] ?? ''}` : first.name;
    const sum = (f: (b: Building) => number) => bs.reduce((n, b) => n + f(b), 0);
    const th =
      first.kind === 'townhouseBlock'
        ? plural(
            sum((b) => b.counts.total),
            FORMS.townhouse,
          )
        : undefined;
    const line = [plural(first.floors, FORMS.floor), th, readyOf(first, many)].filter(Boolean).join(SEP);
    const free = sum((b) => b.counts.free);
    return { name, line: sale && free ? `${line}${SEP}${free}${NBSP}в${NBSP}продаже` : line, chess };
  });
}

/**
 * Лид B05: «6 корпусов в 7–9 этажей, двор и благоустройство — на одной схеме.»; с таунхаусами — «14 домов в 4–5 этажей,
 * 9 блоков таунхаусов, …». Этажность — данные ЖК: у ТЗ и ОЯ по 6 корпусов, и лид без неё был общим текстом пары
 * (uniqueness, ревью final spec P0-1)
 */
export function genplanLede(z: ZhkView): string {
  const bs = buildingsOf(z.id);
  const hs = bs.filter((b) => b.kind === 'house');
  const blocks = bs.length - hs.length;
  const fl = hs.map((b) => b.floors);
  const [lo, hi] = [Math.min(...fl), Math.max(...fl)];
  const houses = hs.length
    ? `${plural(hs.length, houseForms(z.id))} в${NBSP}${lo === hi ? lo : `${lo}–${hi}`}${NBSP}${plural(hi, FORMS.floor).replace(/^\S+\s/, '')}`
    : '';
  const th = blocks ? plural(blocks, ['блок', 'блока', 'блоков']) + ' таунхаусов' : '';
  return `${[houses, th].filter(Boolean).join(', ')}, двор и благоустройство — на одной схеме.`;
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
  /** Время без способа: «15 мин» · «рядом» — во фразах, где способ уже назван («Пешком — сад (4 мин)») */
  dur: string;
  mins: number;
  walk: boolean;
}
export function poiRows(zhk: ProjectId): PoiRow[] {
  return poiOf(zhk).map((p) => {
    const walk = p.walkMin !== undefined;
    const mins = p.walkMin ?? p.driveMin ?? 0;
    const dur = walk && mins === 0 ? 'рядом' : `${mins}${NBSP}мин`;
    const time = walk ? (mins === 0 ? dur : `${dur} пешком`) : `${dur} на${NBSP}машине`;
    return { id: p.id, kind: p.kind, kindLabel: POI_LABEL[p.kind], name: p.name, time, dur, mins, walk };
  });
}
/** Источник оценок: дата и метод POI (одна на ЖК) */
export const poiSource = (zhk: ProjectId) => {
  const s = poiOf(zhk)[0]?.source;
  return s ? `${s.title}, ${s.method}, ${dateLegal(s.asOf)}` : '';
};
/** «Яндекс Карты, вт–чт, медиана 4 недель, 7:30 и 19:00 — оценка на 29 октября 2026, не гарантия» (B06, T12): дата — своя
 *  у оценки дороги (`minsToMkad.asOf`, 70 §70.7; ревью data r3), не дата POI */
export const roadNote = (z: Pick<ZhkView, 'minsToMkad'>) =>
  `${z.minsToMkad.method.replace(/\s*\(оценка\)$/u, '')}${NBSP}— оценка на ${dateLegal(z.minsToMkad.asOf)}, не гарантия`;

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
    const rves = qs.flatMap((q) => (q.rve ? [`№${NBSP}${q.rve.number} от ${dateLegal(q.rve.date)}`] : []));
    // «разрешение» — по числу разрешений (у СЛ одно на оба корпуса, ревью r3 spec P2-4)
    return `Дома уже введены в эксплуатацию (${rves.length > 1 ? 'разрешения' : 'разрешение'} ${rves.join(', ')}). Квартиры продаём по договору купли-продажи, ключи — сразу после сделки.`;
  }
  // без слов-связок между сроками (ревью final spec P0-1): у ТЗ и ОЯ сроки соседних очередей совпадают, и «2-я очередь —
  // ввод IV кв. 2027, передача ключей по ДДУ — …» давала одинаковые шинглы пары
  const many = qs.length > 1;
  const lines = qs.map(
    (q, i) =>
      `${many ? `${q.n}-я${i === 0 ? ' очередь' : ''} — ` : ''}${quarterText(q.readyQuarter)}${q.keysByDdu ? ` (ключи${i === 0 ? ' по ДДУ' : ''} — ${quarterText(q.keysByDdu)})` : ''}`,
  );
  const tail = z.saleState === 'presale' && z.salesStart ? ` Старт продаж — ${dateLegal(z.salesStart)}.` : '';
  const concept = z.conceptQueues.length ? ' 2-я очередь — на стадии проектирования, продажи не ведутся.' : '';
  return `Ввод по проектной декларации: ${lines.join('; ')}.${concept}${tail}`;
}

/** Офис ЖК в предложном падеже: «павильоне продаж «Тихий затон»» (FAQ: образцы отделки, бронь) */
const officeAt = (z: Pick<ZhkView, 'office' | 'name'>): string =>
  z.office.kind === 'showroom'
    ? `демонстрационном зале «${z.name}»`
    : z.office.kind === 'pavilion'
      ? `павильоне продаж «${z.name}»`
      : 'центральном офисе продаж';

function finishAnswer(z: ZhkView): string {
  const ups = z.finishUpgrades;
  const opt = ups.length
    ? ` За доплату — ${ups.map((u) => finishLabel(u).toLowerCase()).join(' или ')}: стоимость указана в карточке квартиры.`
    : '';
  return `Квартиры передаются ${finishWith(z.finish)}.${opt} Образцы — в ${officeAt(z)}.`;
}

function priceAnswer(z: ZhkView): Part[] {
  // FAQ попадает и в FAQPage (JSON-LD без версий до/после): presale — без будущего времени, дата — фактом (D83)
  if (z.saleState === 'presale') {
    const start = z.salesStart ? `Бронь — со старта продаж, ${dateLegal(z.salesStart)}.` : 'Бронь — со старта продаж.';
    return z.priceFrom === null
      ? [`Цены — со старта продаж. ${start}`]
      : [`Цены со старта продаж — `, money(z.priceFrom), ` на ${dateLegal(asOf())}. ${start} Цена одна при любом способе оплаты.`];
  }
  if (z.priceFrom === null || z.priceTo === null) return ['Сейчас свободных квартир нет. Перезвоним, когда появятся.'];
  return [
    `${freeWhat(z)} в продаже на ${dateLegal(asOf())}: `,
    money(z.priceFrom),
    ' до ',
    { price: z.priceTo, text: `${mln(z.priceTo)}${NBSP}млн${NBSP}₽` },
    // способы — в ответе «Как купить» и B07 (у сданных — без рассрочки, D50): здесь одна фраза на всех T03 (50 §50.13)
    '. Цена одна при любом способе оплаты.',
  ];
}

function buyAnswer(z: ZhkView): string {
  if (z.saleState === 'built')
    return `По договору купли-продажи: полной оплатой, в ипотеку или с обменом вашей квартиры. Бронь бесплатная — в ${officeAt(z)}, ключи — после сделки.`;
  if (z.saleState === 'presale')
    return `Бронь — со старта продаж${z.salesStart ? `, ${dateLegal(z.salesStart)}` : ''}; покупка — по ДДУ с оплатой через эскроу-счёт. В ${officeAt(z)} — макет, материалы и вид с участка: запишитесь на показ.`;
  // данные ЖК между фиксированными оборотами (сроки ввода, офис): шаблонный ответ давал ТЗ × ОЯ 23 общих шингла из 361
  // (ревью final spec P0-1); способы — короче, подробно — в B07 этой же страницы
  return `Деньги — на эскроу-счёте до ввода домов, ${quartersText(queueReady(z).map((q) => q.quarter))}; договор — ДДУ. Бронь бесплатная — в ${officeAt(z)}; там же оформим ипотеку, рассрочку от застройщика или обмен квартиры.`;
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
        `Утром около ${z.minsToMkad.am}${NBSP}мин, вечером — около ${z.minsToMkad.pm}: ${z.km}${NBSP}км ${byHighway(z.highway)}. Это оценка по Яндекс Картам на ${dateLegal(z.minsToMkad.asOf)}, не гарантия.`,
      ],
    },
    {
      q: `Какие школы и детские сады рядом с ${n}?`,
      a: [
        kids.length
          ? // строящиеся: оговорка о декларации — с именем ЖК (ревью final spec P0-1: одна фраза на ТЗ, ОЯ, ВЛ давала 16
            // общих шинглов пары); у сданных декларации нет ([built], 70)
            `${kids.join('; ').replace(/^./, (c) => c.toUpperCase())}. Это оценка, не замер${
              z.saleState === 'built' ? '.' : `; новые сады и школы ${n} — только из проектной декларации.`
            }`
          : 'Расстояния до школ и садов — на странице «Локация», с источником и датой оценки.',
      ],
    },
    { q: `Как купить квартиру в ${n}?`, a: [buyAnswer(z)] },
  ];
}

// ── B04 «Читать полностью» (T03 < 37.5em, D131): лид-абзац и остальное ──

/**
 * Делит HTML секции content/zhk на первый блок верхнего уровня (лид) и остальное — для `<details>` TextBlock `fold`.
 * Один блок — `null` (сворачивать нечего). Блоки — `<p>`, `<ul>`, `<ol>`, `<blockquote>` (рендер content — без вложенных
 * одноимённых тегов)
 */
export function foldHtml(html: string): { lead: string; rest: string } | null {
  const m = /^\s*<(p|ul|ol|blockquote)\b[^>]*>[\s\S]*?<\/\1>/.exec(html);
  if (!m) return null;
  const rest = html.slice(m[0].length).trim();
  return rest ? { lead: m[0].trim(), rest } : null;
}

// ── B04 «Архитектура»: «Класс в цифрах» (01 §5.4) — ZhkView.classSpec ──

export function classRows(z: Pick<ZhkView, 'classSpec'>): { dt: string; dd: string }[] {
  const s = z.classSpec;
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

/**
 * Кадры секций B04 по 90 §90.8 (есть в манифесте — решает страница; не больше 2 — их и показывает TextBlock): концепция ·
 * двор · архитектура · отделка · сервис. «Архитектура» — только `th`/`roof`/`det`: {z}-EXT — кадр hero, ZhkCard, OG и B09,
 * а не B04 (ревью r2 design P2-3: у ТЗ, ОЯ, СЛ тот же мастер, что hero, у СЛ — трижды); нет их — секция без кадра
 */
export function textFrames(
  zhk: ProjectId,
  has: (id: string) => boolean,
): Record<'concept' | 'yard' | 'architecture' | 'finish' | 'service', string[]> {
  const f = (...ids: string[]) => ids.filter(has).slice(0, 2);
  const fin = ['FIN-pre', 'FIN-final', 'FIN-shell'].map((s) => `${zhk}-${s}`).find(has);
  return {
    concept: f(`${zhk}-AER`, ...(zhk === 'tz' ? ['tz-PIER'] : [])),
    yard: f(`${zhk}-YARD`),
    architecture: f(`${zhk}-ROOF`, `${zhk}-DET`, `${zhk}-TH`),
    finish: f(`${zhk}-INT1`, ...(fin ? [fin] : [])),
    service: f(zhk === 'sl' ? 'sl-POOL' : `${zhk}-LOBBY`),
  };
}

/** Кадры блоков T03 — B04 (секции) и B02 (вид полосы high): GalleryStrip берёт их, только если иначе рубрика пуста */
export const pageFrames = (zhk: ProjectId, has: (id: string) => boolean): Set<string> =>
  new Set([...Object.values(textFrames(zhk, has)).flat(), `${zhk}-VIEW-${zhkHorizon(zhk).side}-high`]);
