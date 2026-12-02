// Модель генплана T10 `/zhk/{zhk}/genplan/` (20 §20.12, 30 §30.14.2, 40 §40.7.4, D10, D29, D44, D77, D82, D94):
// HTML-дубль схемы — список корпусов и блоков ТХ; переход — шахматка (tz, oy), `#k{n}` → этажи → `#k{n}-e{m}` (sg, sl)
// или планировки дома (vl, presale). Ссылки строк = ссылки корпусов в <GenplanSvg full> (подсветка <genplan-map> по href);
// дома ТХ — строками на лоты (free и бронь, как ссылки схемы), у presale — на планировки ТХ блока (T07).
import { buildingsOf, lotsOf, lotView, planView, zhkFacts, zhkView } from '../../lib/catalog/indexes.ts';
import { finishLabel, getCatalog, type Catalog } from '../../lib/catalog/load.ts';
import { dateText, formatNumber, mln, quarterText } from '../../lib/format.ts';
import { FORMS, plural, pluralForm, type PluralForms } from '../../lib/plural.ts';
import type { BuildingView, LotView, PlanView, ProjectId, ZhkView } from '../../types/catalog.ts';
import { shortName } from '../../lib/plan/genplan.ts';
import { cellType, typeLong } from '../chess/cell.ts';
import { cellMln } from '../chess/chess.ts';
import { FREE_FORMS, dotNb, type Para } from './plans.ts';

const NBSP = ' ';
const { f: FREE_F, m: FREE_M } = FREE_FORMS;
const RES_F = ['забронирована', 'забронированы', 'забронировано'] as const satisfies PluralForms;
const RES_M = ['забронирован', 'забронированы', 'забронировано'] as const satisfies PluralForms;
const HOUSE = ['дом', 'дома', 'домов'] as const satisfies PluralForms;
const BLOCK = ['блок таунхаусов', 'блока таунхаусов', 'блоков таунхаусов'] as const satisfies PluralForms;
const SECTION = ['секция', 'секции', 'секций'] as const satisfies PluralForms;
const LEVEL = ['уровень', 'уровня', 'уровней'] as const satisfies PluralForms;

/** tz, oy — шахматки; sg, sl — этажи на странице; vl — планировки дома до старта продаж */
export type GpMode = 'chess' | 'floors' | 'presale';

/** Строка лота: «Кв. 12 · 2-комн. · 64,2 м²» + цена «18,4 млн ₽»; планировка ТХ presale — без цены (D9) */
export interface GpLotRow {
  href: string;
  text: string;
  price: string | null;
}
export interface GpFloor {
  /** якорь `k{n}-e{m}` (D29) */
  id: string;
  label: string;
  lots: GpLotRow[];
}
export interface GpRow {
  id: string;
  n: number;
  /** «К4», «Д3», «Т2» — как подписи генплана plans */
  short: string;
  name: string;
  kind: BuildingView['kind'];
  /** reserved — свободных нет, есть бронь (не «продан», как схема plans) */
  state: 'sale' | 'reserved' | 'sold' | 'presale';
  queue: string;
  /** Ссылка строки = ссылка корпуса на схеме: шахматка, `#k{n}` (бронь — только шахматка); продан и блок ТХ — нет */
  href: string | null;
  /** «К2 · 9 этажей · 22 свободны», «Д3 · 4 этажа», «Т3 · 1 забронирован», «К5 · 9 этажей · продан» */
  text: string;
  /** «от 11,8 млн ₽» у корпуса в продаже */
  from: string | null;
  /** Блок ТХ: дома со страницей (свободные и бронь) — ссылки на лоты; presale — планировки ТХ блока */
  units: GpLotRow[];
}
/** Раскрытие `#k{n}` (sg, sl — этажи; vl — планировки дома) */
export interface GpPanel {
  id: string;
  title: string;
  queue: string;
  floors: GpFloor[];
  plans: PlanView[];
}
export interface GenplanPage {
  zhk: ZhkView;
  mode: GpMode;
  /** «6 корпусов · » + счётчик в продаже (presale — без счётчика) */
  summary: string;
  free: number;
  rows: GpRow[];
  panels: GpPanel[];
  /** vl-2 (D10, D82): строка без цифр и ссылок */
  concept: boolean;
  text: Para[];
}

/** «Корпус 4» → «К4», «Дом 3» → «Д3», «Блок Т2» → «Т2» — подписи схемы plans */
export { shortName };

const m2 = (x: number) => `${formatNumber(x, { decimals: x % 1 ? 1 : 0 })}${NBSP}м²`;
/** Цены списков — с «,0» (cellMln, как в ячейках шахматки): правый край колонки ровный — «22,0» рядом с «22,1» (ревью
 *  lot r2 design P2-4) */
const price = (x: number) => `${cellMln(x)}${NBSP}млн${NBSP}₽`;
/** Квартира «Кв. 12 · 2-комн. · 64,2 м²»; дом ТХ — «Т2-1 · 236 м² · 6,5 сот.» (20 §20.12, как aria схемы plans) */
const lotRow = (v: LotView, short = ''): GpLotRow => {
  const text =
    v.kind === 'townhouse'
      ? `${short}-${v.number} · ${m2(v.area)} · ${formatNumber(Math.round((v.plotArea ?? 0) / 10) / 10)}${NBSP}сот.` +
        (v.status === 'reserved' ? ' · бронь' : '')
      : `Кв.${NBSP}${v.number} · ${typeLong(cellType(v.roomsLegal))} · ${m2(v.area)}`;
  return { href: v.url, text: dotNb(text), price: price(v.price) };
};
/** Планировка ТХ до старта продаж: «Таунхаус 196 м² · 2 уровня» → T07 (страниц лотов нет, D6) */
const planRow = (p: PlanView): GpLotRow => ({
  href: p.url,
  text: `Таунхаус ${m2(p.areaNominal)}${NBSP}· ${plural(p.levels, LEVEL)}`,
  price: null,
});

function rowOf(b: BuildingView, mode: GpMode, cat: Catalog): GpRow {
  const short = shortName(b.name, b.n);
  const th = b.kind === 'townhouseBlock';
  const { free, reserved } = b.counts;
  const presale = b.queue.saleState === 'presale';
  const state: GpRow['state'] = presale ? 'presale' : free > 0 ? 'sale' : reserved > 0 ? 'reserved' : 'sold';
  const floors = plural(b.floors, FORMS.floor);
  const head = th ? short : `${short} · ${floors}`;
  const text = {
    presale: `${short} · ${floors}`,
    sale: `${head} · ${free}${NBSP}${pluralForm(free, th ? FREE_M : FREE_F)}`,
    reserved: `${head} · ${reserved}${NBSP}${pluralForm(reserved, th ? RES_M : RES_F)}`,
    sold: `${head} · продан`,
  }[state];
  // бронь без свободных — только шахматка: раскрытие `#k{n}` показывает лишь свободные (как схема plans)
  const href = th || state === 'sold' ? null : state === 'reserved' || mode === 'chess' ? b.chess : `#k${b.n}`;
  const units = !th
    ? []
    : presale
      ? [...new Set(lotsOf({ buildingId: b.id, scope: 'all' }, cat).map((u) => u.floorPlanId))]
          .map((id) => planView(id, cat))
          .sort((a, z) => a.areaNominal - z.areaNominal)
          .map(planRow)
      : lotsOf({ buildingId: b.id, scope: 'pages' }, cat)
          .map((u) => lotView(u, cat))
          .sort((a, z) => a.number - z.number)
          .map((v) => lotRow(v, short));
  return {
    id: b.id,
    n: b.n,
    short,
    name: b.name,
    kind: b.kind,
    state,
    queue: b.queue.id,
    href,
    text: dotNb(text),
    // одна свободная — её цена, без «от» (ревью lot r1 P2-32)
    // у блока ТХ с одним свободным цена — в строке его дома: в строке блока она повторялась (ревью lot r2 design P2-11)
    // «от 10 млн ₽», не «от 10,0»: «,0» — только у колонок цен (ячейки, списки этажей), как mln T03 (ревью r1 functional P2-5)
    from:
      state === 'sale' && b.priceFrom !== null && !(th && free === 1)
        ? `${free === 1 ? '' : `от${NBSP}`}${mln(b.priceFrom)}${NBSP}млн${NBSP}₽`
        : null,
    units,
  };
}

/** Проданные строкой (ревью lot r1 P2-32): «Проданы: Д1, Д3–Д6, Д12, Т1» — подряд идущие номера диапазоном */
export function soldLine(rows: readonly Pick<GpRow, 'short' | 'state'>[]): string | null {
  const sold = rows.filter((r) => r.state === 'sold').map((r) => /^(\D*)(\d+)$/.exec(r.short) ?? [r.short, r.short, '']);
  if (!sold.length) return null;
  const out: string[] = [];
  for (let i = 0; i < sold.length;) {
    const [, p = '', a = ''] = sold[i]!;
    let j = i;
    while (j + 1 < sold.length && sold[j + 1]![1] === p && Number(sold[j + 1]![2]) === Number(sold[j]![2]) + 1) j++;
    out.push(
      j - i >= 2
        ? `${p}${a}–${p}${sold[j]![2]}`
        : sold
            .slice(i, j + 1)
            .map((m) => m[0])
            .join(', '),
    );
    i = j + 1;
  }
  return `${sold.length > 1 ? 'Проданы' : 'Продан'}: ${out.join(', ')}`;
}

/** Раскрытие дома sg/sl: этажи со свободными квартирами → списки `#k{n}-e{m}` */
function floorsPanel(b: BuildingView, cat: Catalog): GpPanel {
  const lots = lotsOf({ buildingId: b.id }, cat).map((u) => lotView(u, cat));
  const floors = [...new Set(lots.map((v) => v.floor))].sort((a, z) => a - z);
  return {
    id: `k${b.n}`,
    title: `${b.name} · ${plural(b.floors, FORMS.floor)}`,
    queue: b.queue.id,
    floors: floors.map((f) => {
      const here = lots.filter((v) => v.floor === f).sort((a, z) => a.number - z.number);
      return {
        id: `k${b.n}-e${f}`,
        label: `Этаж ${f}${NBSP}· ${here.length}${NBSP}${pluralForm(here.length, FREE_F)}`,
        lots: here.map((v) => lotRow(v)),
      };
    }),
    plans: [],
  };
}

/** Раскрытие дома vl: планировки его квартир (цены со старта продаж, D9) */
function plansPanel(b: BuildingView, cat: Catalog): GpPanel {
  const ids = [...new Set(lotsOf({ buildingId: b.id, scope: 'all' }, cat).map((u) => u.floorPlanId))];
  const plans = ids.map((id) => planView(id, cat)).sort((a, z) => a.areaNominal - z.areaNominal || (a.id < z.id ? -1 : 1));
  return { id: `k${b.n}`, title: `${b.name} · ${plural(b.floors, FORMS.floor)}`, queue: b.queue.id, floors: [], plans };
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const queueNo = (id: string) => Number(/-(\d+)$/.exec(id)?.[1] ?? 0);

/** Текст T10 из данных (D94 п. 5, 50 §50.13: ≥ 120 слов) */
export function genplanText(z: ZhkView, rows: readonly GpRow[], mode: GpMode, cat: Catalog = getCatalog()): Para[] {
  const f = zhkFacts(z.id, cat);
  const houses = rows.filter((r) => r.kind === 'house');
  const blocks = rows.length - houses.length;
  const home = houses.every((r) => r.short.startsWith('Д')) ? HOUSE : FORMS.building;
  const sections = buildingsOf(z.id, cat).reduce((s, b) => s + b.sections.length, 0);
  const [f1, f2] = f.floors;
  const out: Para[] = [];
  out.push([
    `На генплане ЖК «${z.name}» — ${plural(houses.length, home)}${blocks ? ` и ${plural(blocks, BLOCK)}` : ''}: ` +
      `${f1 === f2 ? plural(f1, FORMS.floor) : `от ${f1} до ${plural(f2, FORMS.floor)}`}, ${plural(sections, SECTION)}. ` +
      'Север на схеме — вверху, линейка внизу — 50 метров; дома подписаны номерами, как в списке.',
  ]);
  const byQueue = new Map<string, GpRow[]>();
  for (const r of houses) byQueue.set(r.queue, [...(byQueue.get(r.queue) ?? []), r]);
  const queues = [...byQueue].map(([q, rs]) => {
    const ph = cat.phases.find((p) => p.id === q);
    const nums = rs.map((r) => r.n).join(', ');
    const dom = rs.every((r) => r.short.startsWith('Д'));
    const what = rs.length > 1 ? (dom ? 'дома' : 'корпуса') : dom ? 'дом' : 'корпус';
    const when =
      ph?.saleState === 'built'
        ? `введена в эксплуатацию${ph.rve ? ` ${dateText(ph.rve.date)}` : ''}`
        : `ввод — ${quarterText(ph?.readyQuarter ?? '')}`;
    return `${queueNo(q)}-я очередь (${what} ${nums}): ${when}`;
  });
  out.push([`${queues.join('; ')}.`]);
  const [c1, c2] = z.ceiling;
  const dec = (x: number) => formatNumber(Math.round(x * 100) / 100); // 3,15 — не «3,1» (SPEC §2.2 Б)
  out.push([
    `${z.finish === 'none' ? 'Квартиры — без отделки' : `${cap(finishLabel(z.finish))} — в цене квартиры`}; потолки — ` +
      `${c1 === c2 ? `${dec(c1)} м` : `от ${dec(c1)} до ${dec(c2)} м`}. До МКАД — ${formatNumber(z.km)} км (${z.highway}). ` +
      'Дворы, проезды и входы на схеме показаны условно; точное расположение — в проектной документации.',
  ]);
  if (mode === 'presale')
    // срок старта — парой до / после (D83, 70 §70.3.5): после даты — «открыты», как hero и B14
    out.push([
      ...(z.salesStart
        ? [
            {
              before:
                `Продажи 1-й очереди стартуют ${dateText(z.salesStart)}: до старта открыты планировки с ценами со старта ` +
                'продаж и запись в демонстрационный зал.',
              after:
                'Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж; в демонстрационном зале — макет, ' +
                'материалы отделки и вид с участка.',
              date: z.salesStart,
            },
            ' ',
          ]
        : []),
      'Дом в списке раскрывает его планировки — у каждой своя страница с планом, экспликацией и ценой со старта ' +
        'продаж. 2-я очередь показана на схеме условно: проект на стадии проектирования, продажи не ведутся.',
    ]);
  else {
    const th = z.counts.freeTownhouses;
    const flats = z.counts.free - th;
    const what = [flats ? plural(flats, FORMS.apartment) : '', th ? plural(th, FORMS.townhouse) : ''].filter(Boolean).join(' и ');
    out.push([
      `В продаже — ${what || 'нет свободных квартир'} на ${dateText(cat.asOf)}` + (z.priceFrom !== null ? ', от ' : '.'),
      ...(z.priceFrom !== null ? [{ price: `${mln(z.priceFrom)}${NBSP}млн${NBSP}₽` }, '.'] : []),
    ]);
    out.push([
      mode === 'chess'
        ? 'Корпус на схеме и в списке ведёт на его шахматку: там все квартиры по этажам и стоякам, свободные — со ссылкой ' +
          'на страницу квартиры с планом, ценой и формой записи на показ. Проданные корпуса показаны серым и без ссылки.'
        : 'Дом на схеме и в списке раскрывает этажи со свободными квартирами, этаж — список квартир с площадью и ценой; ' +
          'каждая ведёт на свою страницу с планом и формой записи на показ. Проданные дома показаны серым и без ссылки.' +
          (blocks ? ' Таунхаусы в продаже на схеме — отдельными ссылками.' : ''),
    ]);
  }
  return out;
}

/** Модель страницы генплана ЖК */
export function genplanPage(zhkId: ProjectId, cat: Catalog = getCatalog()): GenplanPage {
  const zhk = zhkView(zhkId, cat);
  const mode: GpMode = zhk.saleState === 'presale' ? 'presale' : zhk.gates.chess ? 'chess' : 'floors';
  const bs = buildingsOf(zhkId, cat);
  const rows = bs.map((b) => rowOf(b, mode, cat));
  const panels =
    mode === 'chess'
      ? []
      : bs
          .filter((b) => b.kind === 'house' && (mode === 'presale' || b.counts.free > 0))
          .map((b) => (mode === 'presale' ? plansPanel(b, cat) : floorsPanel(b, cat)));
  const houses = rows.filter((r) => r.kind === 'house').length;
  const blocks = rows.length - houses;
  const home = rows.filter((r) => r.kind === 'house').every((r) => r.short.startsWith('Д')) ? HOUSE : FORMS.building;
  return {
    zhk,
    mode,
    summary: [plural(houses, home), ...(blocks ? [plural(blocks, BLOCK)] : [])].join(' · '),
    free: zhk.counts.free,
    rows,
    panels,
    concept: zhk.conceptQueues.length > 0,
    text: genplanText(zhk, rows, mode, cat),
  };
}
