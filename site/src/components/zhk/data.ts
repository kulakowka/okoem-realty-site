// Данные витрин complex (T01, T02, T03) — адаптер над проекциями lib/catalog (data, §7.3 А2) и published() (core):
// порядок портфеля, паспорт вида ЖК по полосам, факты карточки, «Где мы строим», подборки (стройка — construction.ts). Компоненты zhk/**
// читают только отсюда и из каркаса (chrome-data); сырые Lot/Project — нет. ВЛ на сайте — vl-1 (D82).
import { finishLabel, getCatalog } from '~/lib/catalog/load';
import { andList, buildingsOf, chipOffers, getQueueLegal, lotStats, lotView, lotsOf, zhkFacts } from '~/lib/catalog/indexes';
import { isNature, promoChip, promoChips } from '~/lib/catalog/status';
import { areaRange, fromMln, km, NBSP, quarterText } from '~/lib/format';
import { FORMS, plural } from '~/lib/plural';
import { locationPins } from '~/lib/plan/location';
import { facetLabel, published, type Pub } from '~/lib/published';
import { match, url } from '~/lib/routes';
import { ZHK } from '../layout/chrome-data';
import type { Band, FinishId, LotView, ProjectId, SaleState, ViewId, ZhkView } from '~/types/catalog';

export type HorizonView = LotView['view'];

// ── Порядок портфеля (20 §20.5 блок 2, §20.6): presale → sale (класс ↓) → built (новее первым) ──

const STATE_RANK: Record<SaleState, number> = { presale: 0, sale: 1, built: 2, concept: 3 };
const CLASS_RANK: Record<ZhkView['class'], number> = { premium: 0, business_plus: 1, business: 2 };

/** Сортировка ЖК для T01 и T02; builtAt — дата ввода сданного ЖК (новее — раньше) */
export function portfolioOrder<T extends Pick<ZhkView, 'id' | 'saleState' | 'class'>>(
  list: readonly T[],
  builtAt: (id: ProjectId) => string = (id) => zhkFacts(id).builtDates.toSorted().at(-1) ?? '',
): T[] {
  return list.toSorted(
    (a, b) =>
      STATE_RANK[a.saleState] - STATE_RANK[b.saleState] ||
      (a.saleState === 'built' ? builtAt(b.id).localeCompare(builtAt(a.id)) : CLASS_RANK[a.class] - CLASS_RANK[b.class]) ||
      a.id.localeCompare(b.id),
  );
}

let portfolioMemo: ZhkView[] | undefined;
/** ЖК портфеля по порядку T01 (vl, tz, oy, sl, sg); concept-only ЖК нет */
export const portfolio = (): readonly ZhkView[] => (portfolioMemo ??= portfolioOrder(ZHK));

// ── Паспорт вида ЖК (B02, ZhkCard): главная природная сторона и её полосы (D48, D66, 10 §10.12) ──

const BAND_ORDER: readonly Band[] = ['low', 'mid', 'high', 'roof'];

export interface HorizonBand {
  band: Band;
  /** «1–2 эт.», «крыша» */
  floors: string;
  view: HorizonView;
}
export interface ZhkHorizon {
  side: ViewId;
  /** Вид полосы high (верхние этажи, не крыша) — число B02 и строка карточки */
  main: HorizonView;
  bands: HorizonBand[];
}

/** «1–2 эт.» · «4 эт.» · «крыша» */
export function floorsLabel(band: Band, floors: readonly number[]): string {
  if (band === 'roof') return 'крыша';
  const lo = Math.min(...floors);
  const hi = Math.max(...floors);
  return `${lo === hi ? lo : `${lo}–${hi}`}${NBSP}эт.`;
}

/** Строка полосы «1–2 эт. · 8 км»; при horizonKm < 1 — note («Сосны в 40 метрах») */
export const bandLine = (b: HorizonBand) => `${b.floors}${SEP}${b.view.horizonKm < 1 && b.view.note ? b.view.note : km(b.view.horizonKm)}`;

type ViewSample = Pick<LotView, 'floor' | 'view'>;

/**
 * Главная сторона — природная с наибольшим горизонтом полосы high (ТЗ — вода, ВЛ — долина); полосы — по порядку
 * low · mid · high · roof, вид полосы — лучший лот стороны; этажи — диапазон этажей лотов полосы.
 */
export function horizonOf(samples: readonly ViewSample[]): ZhkHorizon {
  const nature = samples.filter((s) => isNature(s.view.side));
  if (!nature.length) throw new Error('[zhk] нет лотов с природной стороной');
  const best = (xs: readonly ViewSample[]) => xs.reduce((a, b) => (b.view.horizonKm > a.view.horizonKm ? b : a));
  const top = (xs: readonly ViewSample[]) => xs.filter((s) => s.view.band === 'high');
  const sides = [...new Set(nature.map((s) => s.view.side))];
  const score = (side: ViewId) => {
    const xs = nature.filter((s) => s.view.side === side);
    return best(top(xs).length ? top(xs) : xs).view.horizonKm;
  };
  const side = sides.reduce((a, b) => (score(b) > score(a) ? b : a));
  const own = nature.filter((s) => s.view.side === side);
  const bands = BAND_ORDER.flatMap((band): HorizonBand[] => {
    const xs = own.filter((s) => s.view.band === band);
    return xs.length
      ? [
          {
            band,
            floors: floorsLabel(
              band,
              xs.map((s) => s.floor),
            ),
            view: best(xs).view,
          },
        ]
      : [];
  });
  const main = (bands.find((b) => b.band === 'high') ?? bands.at(-1))!.view;
  return { side, main, bands };
}

const horizonMemo = new Map<ProjectId, ZhkHorizon>();
/** Паспорт вида ЖК по лотам сайта (без concept, D82) */
export function zhkHorizon(zhk: ProjectId): ZhkHorizon {
  let h = horizonMemo.get(zhk);
  if (!h) {
    const views = lotsOf({ projectId: zhk, scope: 'all' })
      .map((u) => lotView(u))
      .filter((v) => v.queue.saleState !== 'concept');
    h = horizonOf(views);
    horizonMemo.set(zhk, h);
  }
  return h;
}

// ── Карточка ЖК (30 §30.9.1, 70 §70.7): факты, CTA, оговорки ──

export interface CardFact {
  /** Слова до цены вне [data-price] («Цена со старта продаж»): цена — одной строкой ([price-line] на 320) */
  lead?: string;
  text: string;
  /** [data-price]: цена «от», ₽ */
  price?: number;
  /** [data-count]: число в продаже или со старта */
  count?: number;
}
export interface CardModel {
  facts: CardFact[];
  cta: { label: string; href: string };
  /** Очереди блока — data-queue фактов и Dz (70 §70.3.6) */
  queues: string;
  /** Строка «1-я очередь · 2-я очередь» без concept; одна очередь — пусто */
  queuesLine?: string;
}

const nth = (n: string) => `${n.split('-').at(-1)}-я очередь`;

/**
 * Площади того, что в продаже (50 §50.13 «одна правда»): свободные лоты, как B03 и «N в продаже» рядом, — не все лоты
 * сайта (`ZhkView.area` с проданными); нет свободных — null
 */
export function saleArea(z: Pick<ZhkView, 'id'>): string | null {
  const s = lotStats(lotsOf({ projectId: z.id }));
  return s.Smin === null || s.Smax === null ? null : areaRange(s.Smin, s.Smax);
}

/** Факты, CTA и очереди карточки; числа — ZhkView (ВЛ = vl-1), площади — свободных лотов */
export function cardModel(z: ZhkView): CardModel {
  const queues = z.queues.join(' ');
  const queuesLine = z.queues.length > 1 || z.conceptQueues.length ? z.queues.map(nth).join(SEP) : undefined;
  if (z.saleState === 'presale') {
    const { units, townhouses } = z.counts;
    const total = units + townhouses;
    const what = townhouses
      ? `${plural(units, FORMS.apartment)} и${NBSP}${plural(townhouses, FORMS.townhouse)}`
      : plural(units, FORMS.apartment);
    return {
      queues,
      queuesLine,
      facts: [
        ...(z.priceFrom !== null ? [{ lead: 'Цена со старта продаж', text: fromMln(z.priceFrom), price: z.priceFrom }] : []),
        // D134 п. 6: «{n} квартир и {m} таунхаусов в 1-й очереди» (числа — vl-1, D82)
        { text: `${what} в${NBSP}1-й очереди`, count: total },
      ],
      cta: { label: 'Планировки и цены', href: url.plans(z) },
    };
  }
  const area = saleArea(z);
  const facts: CardFact[] = area ? [{ text: area }] : [];
  if (z.priceFrom !== null) facts.push({ text: fromMln(z.priceFrom), price: z.priceFrom });
  facts.push({ text: `${z.counts.free}${NBSP}в${NBSP}продаже`, count: z.counts.free });
  return { queues, queuesLine, facts, cta: { label: 'Выбрать квартиру', href: url.catalog(z) } };
}

/** Окончания предложного падежа: прилагательное («Высокий» → «Высоком»), затем существительное («луг» → «луге») */
const PREP_ADJ: readonly [RegExp, string][] = [
  [/[ыи]й$/u, 'ом'],
  [/ая$/u, 'ой'],
  [/яя$/u, 'ей'],
  [/[ыи]е$/u, 'ых'],
];
const PREP_NOUN: readonly [RegExp, string][] = [
  [/[ая]$/u, 'е'],
  [/[ыи]$/u, 'ах'],
  [/([бвгджзклмнпрстфхцчшщ])$/u, '$1е'],
];
/**
 * Имя ЖК в предложном падеже из данных — «Вид в «Высоком луге»» (20 §20.5 блок 3): «прилагательное + существительное»
 * (так названы все ЖК портфеля, 01 §2); другой шаблон — ошибка сборки, не молчаливая ошибка в тексте
 */
export function namePrep(name: string): string {
  const [adj, noun, ...more] = name.split(' ');
  const swap = (w: string, rules: readonly [RegExp, string][]) => {
    const r = rules.find(([re]) => re.test(w));
    if (!r) throw new Error(`[zhk] нет правила предложного падежа для «${w}» в «${name}»`);
    return w.replace(r[0], r[1]);
  };
  if (!adj || !noun || more.length) throw new Error(`[zhk] имя ЖК «${name}» — не «прилагательное существительное»`);
  return `${swap(adj, PREP_ADJ)} ${swap(noun, PREP_NOUN)}`;
}

/** «по Дмитровскому шоссе»: дательный падеж «{прилагательное}-ое шоссе» (так названы все шоссе портфеля); иное — ошибка сборки */
export function byHighway(highway: string): string {
  if (!/(?:ое|ее) шоссе$/u.test(highway)) throw new Error(`[zhk] нет правила дательного падежа для «${highway}»`);
  return `по${NBSP}${highway.replace(/ое шоссе$/u, 'ому шоссе').replace(/ее шоссе$/u, 'ему шоссе')}`;
}
/** «с предчистовой отделкой» · «без отделки» — творительный падеж из finishLabel («Предчистовая отделка») */
export function finishWith(f: FinishId): string {
  if (f === 'none') return 'без отделки';
  const m = /^(\S+)ая отделка$/u.exec(finishLabel(f));
  if (!m) throw new Error(`[zhk] нет правила творительного падежа для «${finishLabel(f)}»`);
  return `с${NBSP}${m[1]!.toLowerCase()}ой отделкой`;
}

/** Слоган карточки — первая «Фишка» ЖК (§2.2) */
export const slogan = (z: Pick<ZhkView, 'usp'>) => z.usp[0] ?? '';
/**
 * Разделитель «·» строк фактов — по правилу тире: U+00A0 перед точкой, перенос после неё; строка не начинается с «·»
 * (ревью r1 design 10.11: прежний « ·␣» давал 45 строк с «·» в начале на 360)
 */
export const SEP = `${NBSP}· `;
/** «Рублёво-Успенское шоссе · 14 км»: «14 км» неразрывно, перенос — только после «·» */
export const whereLine = (z: Pick<ZhkView, 'highway' | 'km'>) => `${z.highway}${SEP}${z.km}${NBSP}км`;

// ── «Где мы строим» (T01 блок 4, T02 блок 4; D64) ──

export interface GeoRow {
  zhk: ZhkView;
  /** Номер пина ЖК на схеме портфеля (`locationPins('portfolio')`, plans): строка и пин — одним номером, не только цветом
   *  (WCAG 1.4.1, ревью r3 spec P2-7) */
  n: number;
  where: string;
  am: number;
  /** Направление в Яндекс Картах (демо — шоссе и км, не точка) */
  maps: string;
}
export const mapsHref = (z: Pick<ZhkView, 'highway' | 'km'>) =>
  `https://yandex.ru/maps/?text=${encodeURIComponent(`${z.highway}, ${z.km} км`)}`;
export function geoRows(): GeoRow[] {
  const pins = new Map(locationPins('portfolio').flatMap((p) => (p.zhk && p.n !== null ? [[p.zhk, p.n] as const] : [])));
  // строки — по номеру пина (нумерованный список 1…5, а не 5 · 3 · 4 · 2 · 1 порядка портфеля; ревью final design P2-1)
  return portfolio()
    .map((z) => {
      const n = pins.get(z.id);
      if (n === undefined) throw new Error(`[geo] нет пина ЖК ${z.id} на схеме портфеля`);
      return { zhk: z, n, where: whereLine(z), am: z.minsToMkad.am, maps: mapsHref(z) };
    })
    .toSorted((a, b) => a.n - b.n);
}

// ── Подборки (T01 блок 5, hero-чипы): только опубликованные T16, без чисел ──

/** Чипы hero T01 — по комнатам (20 §20.5) */
export const HERO_FACETS = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye'] as const;
const HERO_LABEL: Record<(typeof HERO_FACETS)[number], string> = {
  studii: 'Студии',
  '1-komnatnye': '1-комн.',
  '2-komnatnye': '2-комн.',
  '3-komnatnye': '3-комн.',
};
/** Плитки блока «Подборки квартир»: порядок предпочтения, ≤ 6 опубликованных */
export const TILE_FACETS = ['s-terrasoy', 'pod-semeynuyu-ipoteku', 'gotovye', 'sdacha-', 's-patio', '4-komnatnye', 's-otdelkoy'] as const;
const TILE_NOTE: Record<string, string> = {
  's-terrasoy': 'Летняя комната под открытым небом',
  'pod-semeynuyu-ipoteku': 'По цене подходят под лимит программы',
  gotovye: 'Сданные дома, ключи сразу',
  's-patio': 'Свой сад на первом этаже',
  '4-komnatnye': 'Четыре комнаты и больше',
  's-otdelkoy': 'Можно въехать без ремонта',
};

export interface FacetLink {
  facet: string;
  href: string;
  label: string;
  note?: string;
}
const t16 = () => published().filter((p) => p.t === 'T16');
const facetOf = (p: Pick<Pub, 'ctx'>) => String(p.ctx.facet);

/**
 * `.rest` H1 T01: «бизнес- и премиум-класса» — висячий дефис U+2011 (postbuild делает из него span.nowrap «бизнес-»), за
 * ним обычный пробел — на переносе он схлопывается. С U+00A0 браузер переносил после дефиса, и вторая строка на 320
 * начиналась с пробела (ревью r2 design P2-5). «и» к слову справа привязывает tp(); текст = meta().h1 (гейты нормализуют U+2011)
 */
export const homeH1Rest = (rest: string) => rest.replace(/(\p{L})- (и|или) /gu, '$1\u2011 $2 ');

export const heroChips = (): FacetLink[] =>
  HERO_FACETS.flatMap((f) => {
    const p = t16().find((x) => facetOf(x) === f);
    return p ? [{ facet: f, href: p.path, label: HERO_LABEL[f] }] : [];
  });

export function tiles(max = 6): FacetLink[] {
  const pubs = t16();
  const out: FacetLink[] = [];
  for (const want of TILE_FACETS) {
    const p = pubs.find((x) => (want.endsWith('-') ? facetOf(x).startsWith(want) : facetOf(x) === want));
    if (p && out.length < max) {
      const facet = facetOf(p);
      const note = TILE_NOTE[facet] ?? (facet.startsWith('sdacha-') ? 'Срок ввода — по проектным декларациям' : undefined);
      out.push({ facet, href: p.path, label: facetLabel(facet), note });
    }
  }
  return out;
}

// ── Чип акции ЖК и даты предохранителя D83 страниц с карточками ──

/** Чип акции на кадре ЖК (70 §70.6.3–70.6.4): `after` — «до {end:date}»; у не начавшейся ещё и `before` — «с {start:date}» */
export interface ZhkChip {
  id: string;
  start: string;
  end: string;
  after: string;
  before?: string;
}
/**
 * Одна акция ЖК: идущая (раньше начавшаяся — первой), иначе ближайшая не начавшаяся — парой до/после старта
 * (`promoChips`, D83). Даты чипа (конец, старт) страница кладёт в Base dates — `offerEnds()`, `chipStarts()`
 */
export function zhkChip(zhk: ProjectId): ZhkChip | undefined {
  const on = getCatalog().asOf;
  const o = chipOffers()
    .filter((x) => x.appliesTo.projectIds.includes(zhk))
    .toSorted((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))[0];
  if (!o) return undefined;
  if (o.start <= on) return { id: o.id, start: o.start, end: o.end, after: promoChip(o.chip, o) };
  const { before, after } = promoChips(o);
  return { id: o.id, start: o.start, end: o.end, after, before };
}
const portfolioChips = () => portfolio().flatMap((z) => zhkChip(z.id) ?? []);
/** Концы акций чипов портфеля — Base dates.end (чип прячется после end) */
export const offerEnds = (): string[] => [...new Set(portfolioChips().map((c) => c.end))].sort();
/** Старты не начавшихся акций чипов портфеля — Base dates.start (пара «с …» / «до …») */
export const chipStarts = (): string[] => [...new Set(portfolioChips().flatMap((c) => (c.before ? [c.start] : [])))].sort();
/** Старты продаж presale-ЖК портфеля — Base dates.start (бейдж-ссылка hero, B14) */
export const salesStarts = (): string[] => portfolio().flatMap((z) => (z.saleState === 'presale' && z.salesStart ? [z.salesStart] : []));
/**
 * Шаблоны, чьи страницы кладут даты карточек ЖК в Base dates — `salesStarts()`, `chipStarts()`, `offerEnds()`: T01, T02,
 * T03. Там `ZhkCard` рисует бейдж «Старт продаж» парой D83 и чип акции (он прячется после end). На прочих страницах
 * (мега-меню каркаса, `compact` на T15, T22, `/o-kompanii/`) этих дат в `<html data-start/end>` нет, и пара или чип дали
 * бы `[fuse]` — бейдж одной версией, без чипа. Пропа `dated` нет (D138): когда `Base` положит даты на каждой странице
 * (D138, core), здесь — `true` для всех путей
 */
const DATED_T: ReadonlySet<string> = new Set(['T01', 'T02', 'T03']);
export const pageDated = (path: string): boolean => DATED_T.has(match(path)?.route.t ?? '');

// ── Срок ввода по очередям (70 §70.7: срок по проектной декларации — у очереди, ревью r2 spec P1-2) ──

/** Сроки ввода очередей в продаже (без concept), по номеру очереди */
export const queueReady = (z: Pick<ZhkView, 'queues'>): { n: number; quarter: string }[] =>
  z.queues
    .map((id) => getQueueLegal(id))
    .filter((q) => q.saleState !== 'built')
    .map((q) => ({ n: q.n, quarter: q.readyQuarter }))
    .toSorted((a, b) => a.n - b.n);

/** Кварталы словами: «II и IV кв. 2027», «IV кв. 2027 и III кв. 2028»; повторы — один раз */
export function quartersText(qs: readonly string[]): string {
  const years = new Map<string, string[]>();
  for (const q of [...new Set(qs)].toSorted()) {
    const [roman = '', , year = ''] = quarterText(q).split(NBSP);
    years.set(year, [...(years.get(year) ?? []), roman]);
  }
  const and = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} и${NBSP}${xs.at(-1)}` : (xs[0] ?? ''));
  return and([...years].map(([y, rs]) => `${years.size > 1 ? rs.join(', ') : and(rs)}${NBSP}кв.${NBSP}${y}`));
}

/** Срок ввода для паспорта и текстов: «II кв. 2027»; две очереди — «1-я очередь — II кв. 2027, 2-я — IV кв. 2027» */
export function readyByQueue(z: Pick<ZhkView, 'queues'>): string {
  const qs = queueReady(z);
  if (qs.length < 2) return qs[0] ? quarterText(qs[0].quarter) : '';
  return qs.map((q, i) => `${q.n}-я${i === 0 ? `${NBSP}очередь` : ''} — ${quarterText(q.quarter)}`).join(', ');
}

// ── «Паспорт» B01 (20 §20.3, 30 §30.13.2, D89 п. 3): 6 фактов + <dl> из 4 строк; цен и «в продаже» нет ──

export interface PassportFact {
  value: string;
  label: string;
}
export interface Passport {
  facts: PassportFact[];
  rows: { dt: string; dd: string }[];
}

export const CLASS_LABEL: Record<ZhkView['class'], string> = { business: 'бизнес', business_plus: 'бизнес+', premium: 'премиум' };
const HOUSE = ['дом', 'дома', 'домов'] as const;
/** Слово «корпус» или «дом» — по имени Building («Корпус 1» у СЛ, «Дом 1» у СГ), а не по формату ЖК (ревью r3 spec P2-9б):
 *  паспорт, генплан и «Концепция» говорят тем же словом, что список корпусов и T14 */
export function houseForms(zhk: ProjectId): readonly [string, string, string] {
  const first = buildingsOf(zhk).find((b) => b.kind === 'house')?.name ?? '';
  return /^Дом(?:\s|$)/u.test(first) ? HOUSE : FORMS.building;
}
const FLOOR = ['этаж', 'этажа', 'этажей'] as const;
const range = ([a, b]: readonly [number, number], f: (n: number) => string = String) => (a === b ? f(a) : `${f(a)}–${f(b)}`);
const dec = (n: number) => (Number.isInteger(n) ? `${n},0` : String(n).replace('.', ','));
/** Потолки «3,0–3,2 м» — паспорт B01 и сравнение T02 одной функцией */
export const ceilingText = (c: readonly [number, number]) => `${range(c, dec)}${NBSP}м`;
const word = (n: number, forms: readonly [string, string, string]) => plural(n, forms).replace(/^\S+\s/, '');

/** «II кв. 2027 по проектной декларации»; две очереди — «по проектной декларации: 1-я очередь — II кв. 2027, 2-я — …» */
function readyPassport(z: ZhkView): string {
  const by = readyByQueue(z);
  if (!by) return '—';
  return z.queues.length > 1 ? `по проектной декларации: ${by}` : `${by} по проектной декларации`;
}

/** «Набережная 900 м» → {value «900 м», label «набережная»}: природный факт §2.2 «Фишка» */
export function natureFact(usp: string): PassportFact {
  const m = /(\d[\d\s]*(?:,\d+)?)\s?(га|км|м)(?![\p{L}])/u.exec(usp);
  if (!m) return { value: usp, label: '' };
  const label = `${usp.slice(0, m.index)}${usp.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  return { value: `${m[1]!.trim()}${NBSP}${m[2]}`, label: label.charAt(0).toLowerCase() + label.slice(1) };
}

/** Годы ввода сданного ЖК: «2022 и 2024» (СГ: дома 1–8 — 2022, 9–… — 2024); не сдан — '' */
export const builtYears = (zhk: ProjectId) =>
  andList([
    ...new Set(
      zhkFacts(zhk)
        .builtDates.toSorted()
        .map((d) => d.slice(0, 4)),
    ),
  ]);

/** Паспорт ЖК: числа — zhkFacts() (ВЛ = vl-1, D82); ввод — «Сдан в {годы}» (все годы ввода, как T24; ревью r3 spec
 *  P2-5) или сроки очередей по декларации (не минимум: у ТЗ и ОЯ 2-я очередь — 62–65 % лотов, ревью r2 spec P1-2) */
export function passportOf(z: ZhkView): Passport {
  const f = zhkFacts(z.id);
  const forms = houseForms(z.id);
  const units = f.townhouses ? `${f.units} + ${f.townhouses}` : String(f.units);
  const nature = z.usp.map(natureFact).find((x) => x.label) ?? natureFact(z.usp[0] ?? '');
  const built = builtYears(z.id);
  return {
    facts: [
      { value: String(f.buildings), label: word(f.buildings, forms) },
      { value: range(f.floors), label: word(f.floors[1], FLOOR) },
      { value: units, label: f.townhouses ? 'квартир и таунхаусов' : word(f.units, FORMS.apartment) },
      { value: ceilingText(f.ceiling), label: 'потолки' },
      nature,
      { value: `${f.kmFromMkad}${NBSP}км`, label: 'от МКАД' },
    ],
    rows: [
      { dt: 'Класс', dd: CLASS_LABEL[z.class] },
      { dt: 'Отделка', dd: finishLabel(z.finish) },
      { dt: 'Ввод', dd: built ? `Сдан в ${built}` : readyPassport(z) },
      { dt: 'До МКАД', dd: `${f.minsToMkad.am}${NBSP}мин утром, ${f.minsToMkad.pm}${NBSP}— вечером` },
    ],
  };
}
