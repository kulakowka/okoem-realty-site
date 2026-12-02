// Подбор квиза (80 §80.10.2–80.10.3, 09 §5.3, D52, D103 — пишем заново): корзины бюджета, отбор, оценка, порядок,
// ослабление, VIP и программа для калькулятора. Чистые функции без DOM: строки каталога остров квиза раскладывает
// в MatchLot из catalog.<hash>.json (decode() catalog), признаки ЖК (паркинг, школа) — из SSR `data-zhk`.
import type { QuizAnswers } from './storage';

export interface MatchLot {
  id: string;
  zhk: string;
  /** FloorPlan.id `{zhk}-{slug}` — не больше двух лотов на планировку */
  plan: string;
  price: number;
  /** ₽/м² — второй ключ для `invest` */
  ppm: number;
  bedrooms: number;
  free: boolean;
  /** Очередь сдана */
  built: boolean;
  /** Ввод по декларации `YYYY-Qn`; у сданных — null */
  ready: string | null;
  floor: number;
  floors: number;
  views: readonly string[];
  features: readonly string[];
  finish: string;
}
export interface ZhkInfo {
  premium: boolean;
  parking: boolean;
  /** Школа ≤ 1 500 м */
  school: boolean;
}
export interface MatchInput<L extends MatchLot = MatchLot> {
  answers: QuizAnswers;
  lots: readonly L[];
  zhk: Readonly<Record<string, ZhkInfo>>;
  /** ЖК контекста (QuizCard с одним ЖК) */
  context?: string;
  vipFrom: number;
}
export type Relax = 'budget' | 'ready' | 'bed' | 'want';
export interface MatchResult<L extends MatchLot = MatchLot> {
  lots: L[];
  /** Всего подходящих (до среза 6) */
  count: number;
  vip: boolean;
  relaxed: Relax[];
}

const MLN = 1e6;
const PREMIUM_SLUG = /^(penthaus|dom-na-kryshe|taunhaus|siti-villa)/;

/** Премиальный формат: пентхаус, дом на крыше, таунхаус, сити-вилла или признак `penthouse` */
export const kindOf = (l: Pick<MatchLot, 'plan' | 'zhk' | 'features'>): 'premium' | 'flat' =>
  PREMIUM_SLUG.test(l.plan.slice(l.zhk.length + 1)) || l.features.includes('penthouse') ? 'premium' : 'flat';

/** «2027-Q4» → номер квартала */
const qn = (q: string) => Number(q.slice(0, 4)) * 4 + Number(q.slice(-1)) - 1;

/**
 * Допуски подбора (80 §80.10.3): [обычный, при ослаблении] — цена до k × max, ввод до + кварталов после IV кв. года
 * ответа, спальни ±. Подписи чипов ослабления (result.ts) — от значения при ослаблении: «Бюджет +21 %», а не «+10 %»
 * при k = 1,21 (ревью сайта r1 business 5)
 */
export const TOL = { budget: [1.1, 1.21], ready: [2, 4], bed: [1, 2] } as const;
/** Чипы ослабления (result.ts) — допуск при ослаблении от ответа; тест сверяет с TOL */
export const RELAX: Readonly<Record<Relax, string>> = {
  budget: 'Бюджет +21\u00a0%',
  ready: 'Срок сдачи +4 квартала',
  bed: 'Спальни ±2',
  want: 'Без\u00a0«Что важно»',
};

/** Ввод: built → сдан; {yyyy} → не позже IV кв. года (+ до q кварталов — 0,5); any — всё */
function readyScore(l: MatchLot, ready: string | undefined, q: number): number {
  if (!ready || ready === 'any') return 1;
  if (ready === 'built') return l.built ? 1 : 0;
  if (l.built) return 1;
  if (!l.ready) return 0;
  const lim = Number(ready) * 4 + 3;
  const d = qn(l.ready) - lim;
  return d <= 0 ? 1 : d <= q ? 0.5 : 0;
}

function bedScore(l: MatchLot, a: QuizAnswers, tol: number): number {
  const bed = a.bed ?? 'any';
  if (bed === 'premium') return kindOf(l) === 'premium' ? 1 : 0;
  if (bed === 'any') return a.who === 'family' && l.bedrooms < 2 ? 0 : 1;
  const want = Number(bed);
  if (want === 4) return l.bedrooms >= 4 ? 1 : l.bedrooms >= 3 - (tol - 1) ? 0.4 : 0;
  const d = Math.abs(l.bedrooms - want);
  return d === 0 ? 1 : d <= tol ? 0.4 : 0;
}

/** Совпадения «Что важно» лота: ключи бейджей (вид — water/forest, терраса — terrace/garden, прочие — как в ответе) */
export function wantHits(l: MatchLot, want: readonly string[], z: ZhkInfo | undefined): string[] {
  const out: string[] = [];
  for (const w of want) {
    if (w === 'view') out.push(...['water', 'forest'].filter((v) => l.views.includes(v)).slice(0, 1));
    else if (w === 'terrace') out.push(...['terrace', 'garden'].filter((f) => l.features.includes(f)).slice(0, 1));
    else if (
      (w === 'high' && l.floor >= Math.ceil((2 / 3) * l.floors)) ||
      (w === 'master' && l.features.includes('masterBedroom')) ||
      (w === 'finish' && (l.finish === 'final' || l.finish === 'design')) ||
      (w === 'parking' && z?.parking) ||
      (w === 'school' && z?.school)
    )
      out.push(w);
  }
  return out;
}

/** Совпавшие «Что важно» / выбранные; ничего не выбрано — 1 */
const wantScore = (l: MatchLot, want: readonly string[], z: ZhkInfo | undefined) =>
  want.length ? wantHits(l, want, z).length / want.length : 1;

function budgetScore(price: number, [min, max]: [number, number | null], k: number): number {
  if (max === null) return price >= min ? 1 : 0.6;
  if (price < min) return 0.6;
  if (price <= max) return 1;
  return price <= k * max ? Math.max(0, 1 - (price - max) / (0.1 * max)) : -1;
}

/** VIP (D52): бюджет от порога, «Пентхаус, дом на крыше или таунхаус» или ЖК контекста класса premium */
export const isVip = (i: Pick<MatchInput, 'answers' | 'vipFrom' | 'zhk' | 'context'>) =>
  i.answers.bed === 'premium' || (i.answers.budget?.[0] ?? 0) >= i.vipFrom || (!!i.context && !!i.zhk[i.context]?.premium);

const STEPS: Relax[] = ['budget', 'ready', 'bed', 'want'];

/** Подбор: ≤ 6 лотов, ослабление при < 3 (бюджет × 1,21 → срок + 4 кв. → спальни ± 2 → без «Что важно»; TOL) */
export function match<L extends MatchLot>(i: MatchInput<L>): MatchResult<L> {
  const vip = isVip(i);
  const budget = i.answers.budget ?? [0, null];
  const run = (relaxed: Relax[]) => {
    const r = new Set(relaxed);
    const t = (x: keyof typeof TOL): number => TOL[x][r.has(x) ? 1 : 0];
    const k = t('budget');
    const tol = t('bed');
    const rq = t('ready');
    const want = r.has('want') ? [] : (i.answers.want ?? []);
    const scored: { l: L; s: number }[] = [];
    for (const l of i.lots) {
      if (!l.free) continue;
      const B = budgetScore(l.price, budget, k);
      const R = bedScore(l, i.answers, tol);
      const D = readyScore(l, i.answers.ready, rq);
      if (B < 0 || R === 0 || D === 0) continue;
      const F = wantScore(l, want, i.zhk[l.zhk]);
      const Z = i.context ? (l.zhk === i.context ? 1 : 0.5) : 0.5;
      scored.push({ l, s: 0.35 * B + 0.25 * R + 0.15 * D + 0.15 * F + 0.1 * Z });
    }
    const invest = i.answers.who === 'invest';
    scored.sort(
      (a, b) => b.s - a.s || (invest ? a.l.ppm - b.l.ppm : 0) || a.l.price - b.l.price || (a.l.id < b.l.id ? -1 : a.l.id > b.l.id ? 1 : 0),
    );
    return scored;
  };
  let relaxed: Relax[] = [];
  let scored = run(relaxed);
  for (const step of STEPS) {
    if (scored.length >= 3) break;
    relaxed = [...relaxed, step];
    scored = run(relaxed);
  }
  // ≤ 2 на планировку
  const perPlan = new Map<string, number>();
  const pool = scored.filter(({ l }) => {
    const n = (perPlan.get(l.plan) ?? 0) + 1;
    perPlan.set(l.plan, n);
    return n <= 2;
  });
  const top = pool.slice(0, 6);
  // не VIP: 6 из одного ЖК → шестой заменяет лучший лот другого ЖК со score ≥ 0,6
  if (!vip && top.length === 6 && top.every((x) => x.l.zhk === top[0]!.l.zhk)) {
    const other = pool.slice(6).find((x) => x.l.zhk !== top[0]!.l.zhk && x.s >= 0.6);
    if (other) top[5] = other;
  }
  return { lots: top.map((x) => x.l), count: pool.length, vip, relaxed };
}

const TOWNHOUSE = /^(taunhaus|siti-villa)/;

/**
 * Query каталога для [Ещё N в каталоге] (80 §80.10.4; ревью сайта r1 functional 9): ответы — ЖК контекста, спальни,
 * бюджет, срок («Сдача в {yyyy}» — сданные и годы ввода до yyyy, как считает match()), расширенные до показанных лотов
 * (±1 спальня, бюджет × 1,1, ввод + 2 кв.). Каталог по ссылке содержит всю подборку: «Подобрали n из N», «Ещё N − n» и
 * «Найдено N» каталога — одна выборка. Ключи — в порядке QUERY_KEYS lib/query.ts, списки — по возрастанию (normalize())
 */
export function catalogQuery(a: QuizAnswers, lots: readonly MatchLot[], shown: readonly MatchLot[], zhk?: string): Record<string, string> {
  const q: Record<string, string> = {};
  if (zhk) q.zhk = zhk;
  // спальни ответа («Пока не знаю» семье — от двух, как bedScore())
  const beds = /^[1-4]$/.test(a.bed ?? '') ? [Number(a.bed)] : a.bed === 'any' && a.who === 'family' ? [2, 3, 4] : null;
  if (beds) q.bedrooms = [...new Set([...beds, ...shown.map((l) => Math.min(l.bedrooms, 4))])].sort().join(',');
  if (a.budget) {
    const [min, max] = a.budget;
    const ps = shown.map((l) => l.price);
    // млн с шагом 0,1 (шаг цены каталога): нижняя граница — вниз, верхняя — вверх
    const m = (x: number, up?: boolean) => (up ? Math.ceil : Math.floor)(x / 1e5) / 10;
    q.price = `${min ? m(Math.min(min, ...ps)) : ''}-${max === null ? '' : m(Math.max(max, ...ps), true)}`; // корзина не «0–∞»
  }
  if (a.ready && a.ready !== 'any') {
    // у сданных ready — null
    const key = (l: MatchLot) => l.ready?.slice(0, 4) ?? 'built';
    const r = new Set(['built', ...shown.map(key)]);
    if (a.ready !== 'built') for (const l of lots) if (key(l) <= a.ready) r.add(key(l));
    q.ready = [...r].sort().join(',');
  }
  return q;
}

/**
 * Сколько квартир покажет каталог по query квиза (catalogQuery(): zhk, bedrooms, price, ready) — как выдача по
 * умолчанию: свободные, квартиры (не таунхаусы), спальни «4» — 4 и больше, цена в млн включительно, срок — «built»
 * или год ввода
 */
export function inCatalog(lots: readonly MatchLot[], q: Readonly<Record<string, string>>): number {
  const [lo = '', hi = ''] = (q.price ?? '').split('-');
  const beds = q.bedrooms?.split(',').map(Number);
  const ready = q.ready?.split(',');
  return lots.filter(
    (l) =>
      l.free &&
      !TOWNHOUSE.test(l.plan.slice(l.zhk.length + 1)) &&
      (!q.zhk || q.zhk.split(',').includes(l.zhk)) &&
      (!beds || beds.includes(Math.min(l.bedrooms, 4))) &&
      (!lo || l.price >= Number(lo) * MLN) &&
      (!hi || l.price <= Number(hi) * MLN) &&
      (!ready || ready.includes(l.built ? 'built' : (l.ready ?? '').slice(0, 4))),
  ).length;
}

/** Программа для калькулятора (D52): under7 — только здесь, в память; в quiz.v1 и заявку не пишется */
export function quizProgram(a: QuizAnswers, under7?: boolean): { prog: 'family' | 'market'; children?: number } | null {
  if (a.pay === 'family') return under7 ? { prog: 'family', children: a.kids ?? 1 } : { prog: 'market' };
  return a.pay === 'mortgage' ? { prog: 'market' } : null;
}

/** Ответы в заявку `quiz` (80 §80.10.2): «who:family», «budget:15-19» (млн) … без under7 и числа детей (D87) */
export function quizTokens(a: QuizAnswers): string[] {
  const out: string[] = [];
  for (const k of ['who', 'bed', 'pay', 'ready'] as const) if (a[k]) out.push(`${k}:${a[k]}`);
  if (a.budget) out.push(`budget:${a.budget[0] / MLN}-${a.budget[1] === null ? '' : a.budget[1] / MLN}`);
  for (const w of a.want ?? []) out.push(`want:${w}`);
  return out.slice(0, 16);
}
