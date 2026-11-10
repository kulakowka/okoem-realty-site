// Модель страницы планировки T07 (20 §20.9, D86 п. 2, D90): сводка, свободные квартиры, корпуса со шахматкой,
// расчёт, похожие — из проекций data (planView, lotView, zhkView). Сырые Lot и Project страница не читает.
// Похожие — свои (plans.ts: добор до 4 ближайшими, таунхаусы с таунхаусами), не similarPlans() data: у него нет добора.
// Квартиры — из своего ЖК; таунхаусы — из всех ЖК (50 §50.12: пул того же рода, в ЖК их по 2), сначала свой ЖК.
import { lotView, lotsOf, planView, plansOf, zhkView } from '../../lib/catalog/indexes.ts';
import { ifPublished } from '../../lib/published.ts';
import { url } from '../../lib/routes.ts';
import { PROJECT_IDS, type LotView, type PlanView, type ZhkView } from '../../types/catalog.ts';
import { planFeatures, similarPlans, sortPlans, type PlanFeature } from './plans.ts';

/** Строк в «Свободных квартирах» (20 §20.9 блок 2): больше — первые 24 по цене + шахматки корпусов */
export const LOTS_MAX = 24;
/** Похожих планировок и квартир (блок 6, B20) */
export const SIMILAR_N = 4;

export interface PlanPage {
  plan: PlanView;
  zhk: ZhkView;
  /** Свободные и в брони (со страницей): свободные по цене, затем бронь */
  lots: LotView[];
  shown: LotView[];
  /** Корпуса с шахматкой — путь дальше, когда квартир больше LOTS_MAX */
  chess: { n: number; href: string }[];
  free: number;
  /** «от … до …» по свободным; presale — цены со старта продаж */
  price: { min: number; max: number } | null;
  floors: { from: number; to: number } | null;
  /** Очереди лотов планировки (без concept) — для Dz */
  queues: string[];
  /** installment — рассрочка только в продаже (70 §70.3.1: presale — нет; built — «по ДКП у менеджера», это buy) */
  raschet: { price: number; queue: string; built: boolean; installment: boolean } | null;
  mirrored: boolean;
  levels: number[];
  features: PlanFeature[];
  /** Похожие планировки; у таунхаусов — и других ЖК (сначала свой ЖК) */
  similar: PlanView[];
  /** B20 у soldout: похожие квартиры в продаже */
  similarLots: LotView[];
}

const byPrice = (a: LotView, b: LotView) => a.price - b.price || (a.id < b.id ? -1 : 1);

/** Модель T07 по id планировки `{zhk}-{slug}` */
export function planPage(fpId: string): PlanPage {
  const plan = planView(fpId);
  const zhk = zhkView(plan.zhk.id);
  // все квартиры планировки на сайте: очереди не concept (D82)
  const all = lotsOf({ floorPlanId: fpId, scope: 'all' })
    .map((u) => lotView(u))
    .filter((v) => v.queue.saleState !== 'concept');
  const lots = [...all.filter((v) => v.inSale).sort(byPrice), ...all.filter((v) => v.hasPage && v.status === 'reserved').sort(byPrice)];
  const free = lots.filter((v) => v.inSale);
  // presale — «цена со старта продаж»: свободные будущей продажи (как planView.priceFrom)
  const priced = plan.state === 'presale' ? all.filter((v) => v.status === 'free') : free;
  const shown = lots.slice(0, LOTS_MAX);
  // путь дальше — шахматки корпусов со свободными (planView.buildings), только опубликованные (D44)
  const chess =
    lots.length > shown.length
      ? plan.buildings.flatMap(({ n }) => {
          const href = ifPublished(url.chess(zhk, n));
          return href ? [{ n, href }] : [];
        })
      : [];
  const cheapest = [...priced].sort(byPrice)[0];
  const th = plan.format === 'townhouse';
  const siblings = th ? PROJECT_IDS.flatMap((z) => plansOf(z)).filter((p) => p.format === 'townhouse') : plansOf(zhk.id);
  const own = (p: PlanView) => Number(p.zhk.id !== zhk.id);
  return {
    plan,
    zhk,
    lots,
    shown,
    chess,
    free: free.length,
    // «одна правда» (50 §50.8): цена, этажи и очереди — те же поля planView, что у меты и фидов
    price: plan.priceFrom !== null && plan.priceTo !== null ? { min: plan.priceFrom, max: plan.priceTo } : null,
    floors: plan.floors && { from: plan.floors[0], to: plan.floors[1] },
    queues: plan.queues,
    raschet:
      plan.state !== 'soldout' && cheapest
        ? {
            price: cheapest.price,
            queue: cheapest.queue.id,
            built: cheapest.queue.saleState === 'built',
            installment: cheapest.queue.saleState === 'sale',
          }
        : null,
    mirrored: all.some((v) => v.plan.mirrored),
    levels: Array.from({ length: plan.levels }, (_, i) => i + 1),
    features: planFeatures(plan),
    similar: [...sortPlans(similarPlans(plan, siblings, SIMILAR_N))].sort((a, b) => own(a) - own(b)),
    similarLots: plan.state === 'soldout' ? similarLotsOf(plan) : [],
  };
}

/** B20 для распроданной планировки (20 §20.3): тот же ЖК и площадь ±15 % → тот же roomsLegal в других ЖК → тот же
 *  ЖК → любые; внутри ступени — ближе по площади. Только в продаже */
export function similarLotsOf(plan: PlanView, n = SIMILAR_N): LotView[] {
  const near = (v: LotView) => Math.abs(v.area / plan.areaNominal - 1);
  const own = (v: LotView) => v.zhk.id === plan.zhk.id;
  const tier = (v: LotView) =>
    own(v) && near(v) <= 0.15 ? 0 : !own(v) && v.roomsLegal === plan.roomsLegal && v.studio === plan.studio ? 1 : own(v) ? 2 : 3;
  return lotsOf({ kind: plan.format === 'townhouse' ? 'townhouse' : 'apartment' })
    .map((u) => lotView(u))
    .sort((a, b) => tier(a) - tier(b) || near(a) - near(b) || byPrice(a, b))
    .slice(0, n);
}
