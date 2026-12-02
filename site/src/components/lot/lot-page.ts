// Модель страницы лота T08, T08t (20 §20.10, D65, D90, 80 §80.1): вкладки, характеристики, экспликация площадей
// лота, та же планировка на других этажах, похожие (B20), паркинг и кладовые очереди, документы, расчёт и контекст
// формы — из проекций data (lotView, planView, zhkView, buildingView, getQueueLegal); сырые Lot/Project не читаем.
import {
  activeOffers,
  buildingView,
  documentsOf,
  getQueueLegal,
  lotView,
  lotsOf,
  parking,
  planView,
  sameLayoutOtherFloors,
  similar as similarTo,
  storage,
  zhkView,
} from '../../lib/catalog/indexes.ts';
import { finishLabel, type Unit } from '../../lib/catalog/load.ts';
import { area, dateText, formatNumber, quarterText } from '../../lib/format.ts';
import { plural } from '../../lib/plural.ts';
import { roseAngle } from '../../lib/plan/index.ts';
import type { DocumentItem, FinishId, LotView, PlanView, Rumb, ZhkView } from '../../types/catalog.ts';
import type { LeadContext } from '../../types/contracts.ts';
import { explicationOf, type Explication } from './explication.ts';

/** Строк «Эта планировка на других этажах» (D90 п. 3, sameLayoutOtherFloors data — ≤ 8) и похожих B20 (D90 п. 3 — 4) */
export const OTHERS_MAX = 8;
export const SIMILAR_N = 4;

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
  /** Угол розы «С» (roseAngle по азимуту корпуса из проекции) */
  north: number;
  tabs: LotTab[];
  /** Кадр вида `{zhk}-VIEW-{side}-{band}`, если он есть в манифесте (D65) */
  viewFrame: string | null;
  /** Файл генплана с подсвеченным корпусом (D65), если plans его отдаёт */
  genplan: string | null;
  specs: Spec[];
  expl: Explication | null;
  /** Та же планировка на других этажах (sameLayoutOtherFloors data: ≤ OTHERS_MAX, по этажу); корпус — в номере, если их несколько */
  others: LotView[];
  othersMulti: boolean;
  /** Заголовок таблицы: «на других этажах»; планировка только на одном этаже (1-й, ТХ) — другие секции, корпуса, блоки */
  othersWhere: OthersWhere;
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
  // коэфф. 0 (сад) — «не входит в общую площадь», а не «в общей площади 0 м²» (ревью r1 business P1-4)
  for (const x of v.outdoor)
    rows.push({
      k: OUTDOOR[x.type],
      v: x.k ? `${area(x.area)}, в общей площади ${area(x.part)} (коэфф. ${dec(x.k)})` : `${area(x.area)}, в общую площадь не входит`,
    });
  if (th && v.plotArea !== null) rows.push({ k: 'Участок', v: `${sotki(v.plotArea)} сот.` });
  if (v.orientation.length) rows.push({ k: 'Окна на', v: v.orientation.map((r) => RUMB_WORD[r]).join(', ') });
  const opts = v.upgrades.map((u) => u.label.toLowerCase());
  rows.push({ k: 'Отделка', v: opts.length ? `${finishLabel(v.finish)}; опция — ${opts.join(', ')}` : finishLabel(v.finish) });
  rows.push({ k: 'Вид из окон', v: '', view: true });
  rows.push(
    th
      ? { k: 'Блок', v: `${v.building.name} · ${levelsText(v.levels)}` }
      : { k: 'Корпус, секция, этаж', v: `Корпус ${v.building.n} · секция ${v.section} · ${v.floor}-й\u00A0этаж из\u00A0${v.floors}` },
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

export type OthersWhere = 'floors' | 'sections' | 'houses' | 'both';
/**
 * Та же планировка, когда на других этажах её нет (1-й этаж с садом, ТХ — этаж один; sameLayoutOtherFloors data пуст):
 * другие секции, корпуса и блоки — по корпусу и номеру, ≤ 8 (D90 п. 3; [must-link] link-graph: строка есть, если есть
 * такие лоты). Без него у 37 лотов таблицы не было вовсе (ревью lot r2 spec P2-1 после перехода на data)
 */
export function sameLayoutElsewhere(u: Unit): Unit[] {
  return lotsOf({ floorPlanId: u.floorPlanId, scope: 'pages' })
    .filter((x) => x.id !== u.id)
    .sort((a, b) => Number(a.buildingId !== u.buildingId) - Number(b.buildingId !== u.buildingId) || a.number - b.number)
    .slice(0, OTHERS_MAX);
}
const othersWhere = (v: LotView, xs: readonly LotView[]): OthersWhere => {
  const own = xs.filter((x) => x.building.id === v.building.id).length;
  return own === xs.length ? 'sections' : own ? 'both' : 'houses';
};

/**
 * D137 п. 3: «тот же вид во всех ступенях» (квартира ↔ квартира, ТХ ↔ ТХ), < 4 — сколько нашлось. В similar() data
 * (main 72a0bbc) условия вида ещё нет — фильтр поверх её порядка; после правки data он ничего не меняет ([must-link]
 * link-graph «4 похожих того же рода»: у 5-комн. СЛ в B20 был ТХ СГ)
 */
export const sameKind = (u: Pick<Unit, 'kind'>, xs: readonly Unit[], n = SIMILAR_N): Unit[] =>
  xs.filter((x) => x.kind === u.kind).slice(0, n);

/** Сырой лот (Unit) по проекции — для функций выдачи data (similar, sameLayoutOtherFloors берут Unit) */
const unitOf = (v: LotView): Unit => {
  const u = lotsOf({ floorPlanId: v.plan.floorPlanId, scope: 'all' }).find((x) => x.id === v.id);
  if (!u) throw new Error(`lotPage: нет лота ${v.id} в выдаче data`);
  return u;
};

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
  const viewId = `${zhk.id}-VIEW-${lot.view.side}-${lot.view.band}`;
  const viewFrame = deps.hasFrame(viewId) ? viewId : null;
  // генплан корпуса или блока ТХ (/plans/genplan-{zhk}-{k|t}{n}.svg, D141 п. 4): вкладка — только если файл есть у plans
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
  // B20 и «на других этажах» — только функции data (10 §10.26 «только отсюда», D137 п. 3; ревью lot r2 spec P2-1, P2-2)
  const unit = unitOf(lot);
  const floors = sameLayoutOtherFloors(unit);
  const others = (floors.length ? floors : sameLayoutElsewhere(unit)).map((u) => lotView(u));
  // B20 — одна карточка своей планировки (первая в порядке similar() data, D137 п. 3), дальше другие планировки, своя —
  // добором: её лоты уже в таблице «на других этажах», «Похожие» из 4 клонов ничего не добавляли (ревью r1 desktop
  // P2-20). Своя — первой: у брони (B20 в hero) это ближайшая замена, и снимок ♡ core (planOf: первый план /plans/ в
  // <main>) берёт планировку лота, а не чужой карточки (fav.spec; письмо core — сначала крошки). Без добора у 15 лотов
  // (СЛ, ТХ, ТЗ 1-го этажа) блок пустел бы при ненулевом similar() ([must-link] link-graph)
  const cand = similarTo(unit, Infinity);
  const own = (x: Unit) => x.floorPlanId === unit.floorPlanId;
  const mine = cand.filter(own);
  const similar = sameKind(unit, [...mine.slice(0, 1), ...cand.filter((x) => !own(x)), ...mine.slice(1)]).map((u) => lotView(u));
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
    north: roseAngle(lot.building.azimuthDeg, lot.plan.rotationDeg, lot.plan.mirrored),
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
    othersWhere: floors.length ? 'floors' : othersWhere(lot, others),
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
