// Модель страницы лота T08, T08t (20 §20.10, D65, D90, 80 §80.1): вкладки, характеристики, экспликация площадей
// лота, та же планировка на других этажах, похожие (B20), паркинг и кладовые очереди, документы, расчёт и контекст
// формы — из проекций data (lotView, planView, zhkView, buildingView, getQueueLegal). Сырые Lot/Project не читаем,
// кроме азимута корпуса для розы плана (TODO(data) ниже).
import {
  activeOffers,
  buildingView,
  documentsOf,
  getQueueLegal,
  lotView,
  lotsOf,
  parking,
  planView,
  storage,
  zhkView,
} from '../../lib/catalog/indexes.ts';
import { finishLabel, getCatalog } from '../../lib/catalog/load.ts';
import { area, dateText, formatNumber, quarterText } from '../../lib/format.ts';
import { plural } from '../../lib/plural.ts';
import { roseAngle } from '../../lib/plan/index.ts';
import type { DocumentItem, FinishId, LotView, PlanView, Rumb, ZhkView } from '../../types/catalog.ts';
import type { LeadContext } from '../../types/contracts.ts';
import { explicationOf, type Explication } from './explication.ts';

/** Строк «Эта планировка на других этажах» (D90 п. 3: ≤ 8; 6 — длина страницы на 360, 20 §20.10.2) и похожих B20 */
export const OTHERS_MAX = 6;
export const SIMILAR_N = 4;
/** FAQ лота (20 §20.10.2 блок 9) */
export const LOT_FAQ = [3, 4, 12, 23] as const;

export type LotTabId = 'plan' | 'floor' | 'plot' | 'genplan' | 'view';
export interface LotTab {
  id: LotTabId;
  label: string;
}
/** Строка «Характеристик»: `view` — место для HorizonMeter scale (#gorizont) */
export interface Spec {
  k: string;
  v: string;
  view?: true;
}
type Agg = ReturnType<typeof parking>;

export interface LotPage {
  lot: LotView;
  zhk: ZhkView;
  plan: PlanView;
  th: boolean;
  status: 'free' | 'reserved';
  built: boolean;
  levels: number[];
  /** Угол розы «С» (roseAngle); нет азимута — без розы */
  north: number | undefined;
  tabs: LotTab[];
  /** Кадр вида `{zhk}-VIEW-{side}-{band}`, если он есть в манифесте (D65) */
  viewFrame: string | null;
  /** Файл генплана с подсвеченным корпусом (D65), если plans его отдаёт */
  genplan: string | null;
  specs: Spec[];
  expl: Explication | null;
  /** Та же планировка в других квартирах (≤ OTHERS_MAX, по этажу); корпус — колонкой, если их несколько */
  others: LotView[];
  othersMulti: boolean;
  similar: LotView[];
  /** Паркинг и кладовые очереди (D25); нет ни того, ни другого — null */
  addons: { parking: Agg | null; storage: Agg | null } | null;
  docs: DocumentItem[];
  raschet: { price: number; queue: string; built: boolean };
  lead: LeadContext;
  /** «С чистовой отделкой — {total}» (20 §20.4, 20 §20.10.1): первая опция отделки дороже цены */
  upgrade: { text: string; total: number } | null;
  /** Участок ТХ в сотках («3,1») */
  plot: string | null;
  /** Концы акций чипов страницы (лот, B20, ZhkCard ЖК) — Base dates.end: предохранитель D83 прячет чип после end */
  ends: string[];
}

export interface LotPageDeps {
  /** Есть ли кадр в манифесте media (lib/images.manifest) — снаружи: модуль кадров тянет astro:assets */
  hasFrame: (id: string) => boolean;
  /** Опубликован ли файл генплана корпуса (plans); до генплана plans — нет */
  hasGenplan?: (file: string) => boolean;
}

const RUMB_WORD: Readonly<Record<Rumb, string>> = {
  С: 'север',
  СВ: 'северо-восток',
  В: 'восток',
  ЮВ: 'юго-восток',
  Ю: 'юг',
  ЮЗ: 'юго-запад',
  З: 'запад',
  СЗ: 'северо-запад',
};
const OUTDOOR: Readonly<Record<LotView['outdoor'][number]['type'], string>> = {
  loggia: 'Лоджия',
  balcony: 'Балкон',
  terrace: 'Терраса',
  garden: 'Сад',
};
/** Типы документов блока 8: строится — декларация, РНС, типовой ДДУ; сдан — разрешение на ввод, ДКП */
const DOC_TYPES = {
  ddu: ['declaration', 'rns', 'ddu-sample'],
  dkp: ['rve', 'dkp-sample'],
} as const satisfies Record<string, readonly DocumentItem['type'][]>;

const WITH_FINISH: Readonly<Record<FinishId, string>> = {
  none: 'Без отделки',
  prefinish: 'С предчистовой отделкой',
  final: 'С чистовой отделкой',
  design: 'С дизайнерской отделкой',
};
const LEVEL_FORMS = ['уровень', 'уровня', 'уровней'] as const;
/** «3 уровня» */
export const levelsText = (n: number) => plural(n, LEVEL_FORMS);
const dec = (n: number) => formatNumber(n);
/** Сотки участка до десятых — как в H1 и description core (50 §50.8): 308 м² → «3,1» */
export const sotki = (m2: number) => formatNumber(Math.round(m2 / 10) / 10);
const byPrice = (a: LotView, b: LotView) => a.price - b.price || (a.id < b.id ? -1 : 1);

/** Азимут фасада T корпуса. TODO(data): поле проекции (LotView.plan.north или BuildingView.azimuthDeg) вместо сырого */
function azimuthOf(buildingId: string): number | undefined {
  const cat = getCatalog();
  const b = cat.buildings.find((x) => x.id === buildingId);
  const p = b && cat.projects.find((x) => x.id === b.projectId);
  return b?.azimuthDeg ?? p?.views.azimuthDeg;
}

/** Характеристики (20 §20.10.2 блок 2): площади, комнаты, санузлы, потолок, наружное, окна, отделка, вид, место, сроки */
export function specsOf(v: LotView, o: { contract: 'ddu' | 'dkp'; developer: string; builtDate: string | null }): Spec[] {
  const th = v.kind === 'townhouse';
  const rows: Spec[] = [
    { k: 'Общая площадь', v: area(v.area) },
    { k: 'Жилая площадь', v: area(v.areaLiving) },
  ];
  if (v.areaKitchen !== null) rows.push({ k: v.euro && !v.studio ? 'Кухня-гостиная' : 'Кухня', v: area(v.areaKitchen) });
  if (v.studio) rows.push({ k: 'Формат', v: 'Студия' });
  else if (v.roomsLegal !== null)
    rows.push({
      k: o.contract === 'ddu' ? 'Комнат по ДДУ' : 'Комнат по договору',
      v: v.euro ? `${v.roomsLegal} · евро-${v.roomsLegal + 1}, кухня-гостиная` : String(v.roomsLegal),
    });
  if (v.bedrooms > 0) rows.push({ k: 'Спальни', v: String(v.bedrooms) });
  rows.push({ k: 'Санузлы', v: String(v.bathrooms) });
  rows.push({ k: 'Потолок', v: `${dec(v.ceiling)} м` });
  for (const x of v.outdoor) rows.push({ k: OUTDOOR[x.type], v: `${area(x.area)}, коэфф. ${dec(x.k)}` });
  if (th && v.plotArea !== null) rows.push({ k: 'Участок', v: `${sotki(v.plotArea)} сот.` });
  if (v.orientation.length) rows.push({ k: 'Окна на', v: v.orientation.map((r) => RUMB_WORD[r]).join(', ') });
  const opts = v.upgrades.map((u) => u.label.toLowerCase());
  rows.push({ k: 'Отделка', v: opts.length ? `${finishLabel(v.finish)}; опция — ${opts.join(', ')}` : finishLabel(v.finish) });
  rows.push({ k: 'Вид из окон', v: '', view: true });
  rows.push(
    th
      ? { k: 'Блок', v: `${v.building.name} · ${levelsText(v.levels)}` }
      : { k: 'Корпус, секция, этаж', v: `Корпус ${v.building.n} · секция ${v.section} · ${v.floor}-й этаж из ${v.floors}` },
  );
  rows.push(
    o.builtDate
      ? { k: 'Ввод и ключи', v: `Сдан ${dateText(o.builtDate)}, ключи сразу, ДКП` }
      : {
          k: 'Ввод и ключи',
          v: `Ввод — ${quarterText(v.readyQuarter)}${v.keysByDdu ? `, ключи по ДДУ — ${quarterText(v.keysByDdu)}` : ''}`,
        },
  );
  rows.push({
    k: 'Договор',
    v: o.contract === 'ddu' ? 'ДДУ по 214-ФЗ, оплата через эскроу-счёт' : 'Договор купли-продажи',
  });
  rows.push({ k: 'Застройщик', v: o.developer });
  return rows;
}

/** B20 (20 §20.3): в продаже, тот же вид лота; тот же ЖК, площадь ± 15 %, цена ± 20 %; меньше n — добор тем же
 *  roomsLegal из других ЖК, затем любые из своего ЖК (ТХ мало); внутри ступени — ближе по цене. У сданного ЖК
 *  добор — только из сданных: на странице сданного дома нет проектных деклараций и эскроу (70 §70.3.6, [built]) */
export function similarLots(v: LotView, n = SIMILAR_N): LotView[] {
  const near = (u: LotView) => Math.abs(u.price - v.price);
  const states = new Map<string, boolean>(); // zhkView() на каждого кандидата — дорого: 670 страниц × пул
  const built = (z: LotView['zhk']['id']) => {
    let b = states.get(z);
    if (b === undefined) states.set(z, (b = zhkView(z).saleState === 'built'));
    return b;
  };
  const onlyBuilt = built(v.zhk.id);
  const pool = lotsOf()
    .map((u) => lotView(u))
    .filter((u) => u.id !== v.id && (!onlyBuilt || u.zhk.id === v.zhk.id || built(u.zhk.id)));
  const own = (u: LotView) => u.zhk.id === v.zhk.id && u.kind === v.kind;
  const tier = (u: LotView) =>
    own(u) && Math.abs(u.area / v.area - 1) <= 0.15 && Math.abs(u.price / v.price - 1) <= 0.2
      ? 0
      : u.zhk.id !== v.zhk.id && u.kind === v.kind && u.roomsLegal === v.roomsLegal && u.studio === v.studio
        ? 1
        : own(u)
          ? 2
          : 3;
  return pool
    .filter((u) => tier(u) < 3)
    .sort((a, b) => tier(a) - tier(b) || near(a) - near(b) || byPrice(a, b))
    .slice(0, n);
}

/** «Эта планировка на других этажах» (D90 п. 3): та же FloorPlan со страницей; сначала свой корпус и ближние этажи,
 *  в таблице — по корпусу и этажу */
export function otherFloors(v: LotView, n = OTHERS_MAX): LotView[] {
  const dist = (u: LotView) => (u.building.id === v.building.id ? 0 : 1000) + Math.abs(u.floor - v.floor);
  return lotsOf({ floorPlanId: v.plan.floorPlanId, scope: 'pages' })
    .map((u) => lotView(u))
    .filter((u) => u.id !== v.id)
    .sort((a, b) => dist(a) - dist(b) || a.number - b.number)
    .slice(0, n)
    .sort((a, b) => a.building.n - b.building.n || a.floor - b.floor || a.number - b.number);
}

/** Модель T08/T08t по id лота (`tz-k4-118`) */
export function lotPage(id: string, deps: LotPageDeps): LotPage {
  const lot = lotView(id);
  if (lot.status !== 'free' && lot.status !== 'reserved')
    throw new Error(`lotPage: ${id} — ${lot.status}, страница только free/reserved (D6)`);
  const zhk = zhkView(lot.zhk.id);
  const plan = planView(lot.plan.floorPlanId);
  const building = buildingView(lot.building.id);
  const legal = getQueueLegal(lot.queue.id);
  const th = lot.kind === 'townhouse';
  const built = lot.queue.saleState === 'built';
  const az = azimuthOf(lot.building.id);
  const viewId = `${zhk.id}-VIEW-${lot.view.side}-${lot.view.band}`;
  const viewFrame = deps.hasFrame(viewId) ? viewId : null;
  const genplan = building.genplanFile && deps.hasGenplan?.(building.genplanFile) ? building.genplanFile : null;
  const tabs: LotTab[] = [
    { id: 'plan', label: 'План' },
    th ? { id: 'plot', label: 'Участок' } : { id: 'floor', label: 'Этаж' },
    { id: 'genplan', label: 'Генплан' },
    ...(viewFrame ? [{ id: 'view', label: 'Вид' } as const] : []),
  ];
  const p = parking({ phaseId: lot.queue.id });
  const s = storage({ phaseId: lot.queue.id });
  const addons = p.free || s.free ? { parking: p.free ? p : null, storage: s.free ? s : null } : null;
  const others = otherFloors(lot);
  const similar = similarLots(lot);
  const opt = lot.finishOptions.find((f) => f.total > lot.price);
  const ends = [
    ...activeOffers()
      .filter((o) => o.appliesTo.projectIds.includes(zhk.id))
      .map((o) => o.end),
    ...[lot, ...similar].flatMap((v) => (v.promo ? [v.promo.end] : [])),
  ];
  return {
    lot,
    zhk,
    plan,
    th,
    status: lot.status,
    built,
    levels: Array.from({ length: lot.levels }, (_, i) => i + 1),
    north: az === undefined ? undefined : roseAngle(az, lot.plan.rotationDeg, lot.plan.mirrored),
    tabs,
    viewFrame,
    genplan,
    specs: specsOf(lot, { contract: legal.contract, developer: legal.developerName, builtDate: building.builtDate }),
    expl: explicationOf(
      { layoutId: lot.plan.layoutId, explication: lot.explication, outdoor: lot.outdoor, areaNominal: lot.area },
      lot.plan.mirrored,
    ),
    others,
    othersMulti: new Set([lot.building.id, ...others.map((u) => u.building.id)]).size > 1,
    similar,
    addons,
    docs: DOC_TYPES[legal.contract].flatMap((t) => documentsOf({ phaseId: lot.queue.id, types: [t] }).slice(0, 1)),
    raschet: { price: lot.price, queue: lot.queue.id, built },
    lead: { zhk: zhk.id, korpus: String(lot.building.n), lotId: lot.id, lotPrice: lot.price, lotStatus: lot.status },
    upgrade: opt ? { text: WITH_FINISH[opt.id], total: opt.total } : null,
    plot: lot.plotArea === null ? null : sotki(lot.plotArea),
    ends: [...new Set(ends)].sort(),
  };
}
