// Трафик страницы (SPEC §6.1, D46, D76, 60 §60.14): бюджеты по шаблону, сводка запросов CDP, вердикт — чистые функции.
// Замер — qa/transfer.mjs (412 × 823 DPR 1,75 и 1440 × 900, холодный кеш): старт — JS без ввода до тишины сети
// (3 с после load), намерение — прирост JS одного сценария e2e/scenarios.ts, трафик — прокрутка до футера.
// Заход с `?` (T15q, D46): бюджеты шаблона без суффикса; JS сверх каркаса до тишины сети — намерение `query`, старт — каркас.
import { DEFAULT_BUDGET, OVER, PAGE_BUDGET } from '../budget.mjs';
import { base } from './templates.mjs';

const KB = 1024;
/** JS «старт» и «по намерению», КБ br (60 §60.14); прочие шаблоны — 6 / 6 */
export const JS_BUDGET = {
  T01: [9, 15],
  T03: [9, 15],
  T04: [11, 8],
  T15: [11, 8],
  T05: [11, 8],
  T05t: [11, 8],
  T16: [11, 8],
  T09: [11, 7], // D128: на касании chess-grid по visible
  T09k: [11, 7],
  T07: [9, 6],
  T08: [9, 6],
  T08t: [9, 6],
  T29: [14, 6], // D127: избранное и сравнение с отметками — вид списка на старте (пустой T29 ≈ 4)
};
export const JS_DEFAULT = [6, 6];
/** D127: намерения с собственным пределом (не ниже бюджета шаблона): заход с `?` T15q, форма (открыть + ввод, в т. ч. #lead) */
export const INTENT_BY_ID = { query: 16, form: 8 };
/** На любой странице: старт ≤ 15, сумма намерений ≤ 30; JSON ≤ 16; шрифты ≤ 70; CLS ≤ 0,01 */
export const START_ANY = 15;
export const INTENT_SUM = 30;
export const JSON_MAX = 16;
export const FONTS_MAX = 70;
export const CLS_MAX = 0.01;
/** Первый визит до футера без видео, КБ */
export const TRAFFIC_MAX = { mobile: 0.9 * KB, desktop: 1.5 * KB };

/** Бюджет JS шаблона; `T15q` — по `T15` (ревью qa r1 P1-2) @param {string | null} t */
export const jsBudget = (t) => (t && JS_BUDGET[/** @type {keyof typeof JS_BUDGET} */ (base(t))]) || JS_DEFAULT;
/** Бюджет DOM шаблона; `T15q` — по `T15` @param {string | null} t */
export const domBudget = (t) => (t && PAGE_BUDGET[/** @type {keyof typeof PAGE_BUDGET} */ (base(t))]?.[1]) || DEFAULT_BUDGET[1];
/** Заход с `?` — шаблон `…q` (T15q): JS движка по query — сценарий намерения (D46) */
export const isQuery = (/** @type {string | null} */ t) => !!t && /q$/.test(t);

/**
 * Старт захода с `?` (D46): каркас (инлайн L0/L1 + граф L2) — старт, остальной JS до тишины сети — намерение `query`
 * @param {ReturnType<typeof summarize>} sum
 * @param {number} frameKb — каркас, КБ
 * @returns {{ sum: ReturnType<typeof summarize>, intent: { id: string, js: number, json: number } }}
 */
export function splitQuery(sum, frameKb) {
  const frame = Math.min(sum.startJs, frameKb);
  return {
    sum: { ...sum, startJs: frame, startJson: 0 },
    intent: { id: 'query', js: sum.startJs - frame, json: sum.startJson },
  };
}

/**
 * @typedef {{ url: string, type: string, mime: string, bytes: number, phase: 'start' | 'scroll' | 'intent' }} Req
 * bytes — encodedDataLength (по проводу, br), type — тип ресурса CDP (Script, Font, Fetch…)
 */

/** Тип запроса для сводки: js · json · font · img · css · html · video · other */
export function kindOf(/** @type {Req} */ r) {
  const path = new URL(r.url).pathname;
  if (r.type === 'Script' || /\.m?js$/.test(path)) return 'js';
  if (r.type === 'Font' || /\.woff2$/.test(path)) return 'font';
  if (/\/video\//.test(path) || r.type === 'Media' || r.mime.startsWith('video/')) return 'video';
  if (r.mime === 'application/json' || /\.json$/.test(path)) return 'json';
  if (r.type === 'Image' || r.mime.startsWith('image/')) return 'img';
  if (r.type === 'Stylesheet' || r.mime === 'text/css') return 'css';
  if (r.type === 'Document') return 'html';
  return 'other';
}

/**
 * Сводка запросов страницы, КБ; сторонние хосты — всё, что не origin страницы (кроме data:/blob:)
 * @param {Req[]} reqs
 * @param {string} origin
 * @param {number} inlineJs — br инлайн-скриптов (L0, L1), байт: входят в «старт» (D46: каркас ≤ 6)
 */
export function summarize(reqs, origin, inlineJs = 0) {
  const sum = (/** @type {(r: Req) => boolean} */ f) => reqs.filter(f).reduce((s, r) => s + r.bytes, 0) / KB;
  const third = [
    ...new Set(reqs.filter((r) => /^https?:/.test(r.url) && new URL(r.url).origin !== origin).map((r) => new URL(r.url).host)),
  ];
  return {
    startJs: sum((r) => r.phase === 'start' && kindOf(r) === 'js') + inlineJs / KB,
    startJson: sum((r) => r.phase === 'start' && kindOf(r) === 'json'),
    fonts: sum((r) => kindOf(r) === 'font'),
    traffic: sum((r) => r.phase !== 'intent' && kindOf(r) !== 'video'),
    third,
    byKind: Object.fromEntries(
      ['html', 'css', 'js', 'json', 'font', 'img', 'video', 'other'].map((k) => [
        k,
        +sum((r) => r.phase !== 'intent' && kindOf(r) === k).toFixed(1),
      ]),
    ),
  };
}

/** Прирост сценария: JS и JSON фазы intent, КБ; files — JS по пути (байт) для суммы намерений без повторов */
export function intentOf(/** @type {Req[]} */ reqs) {
  // только новые URL: файл, уже скачанный до намерения (старт, предусловия) или раньше в нём же, — повтор после
  // навигации при выключенном кеше замера (show-n посадочной: смена пресета — `location.replace`, весь граф заново;
  // ревью catalog r2 perf, интеграция r1 — ложные 22,2 КБ), у человека он из кеша
  const seen = new Set(reqs.filter((r) => r.phase !== 'intent').map((r) => r.url));
  const fresh = reqs.filter((r) => r.phase === 'intent' && !seen.has(r.url) && (seen.add(r.url), true));
  const of = (/** @type {string} */ k) => fresh.filter((r) => kindOf(r) === k);
  const s = (/** @type {string} */ k) => of(k).reduce((a, r) => a + r.bytes, 0) / KB;
  const files = Object.fromEntries(of('js').map((r) => [new URL(r.url).pathname, r.bytes]));
  return { js: s('js'), json: s('json'), files };
}

/**
 * Сумма намерений страницы (D46 ≤ 30): каждый сценарий меряется с холодного кеша, поэтому общий движок входит во все —
 * считаем объединение файлов; сценарий без списка файлов (query) — целиком
 * @param {{ js: number, files?: Record<string, number> }[]} intents
 */
export function intentTotal(intents) {
  const union = new Map();
  let loose = 0;
  for (const i of intents)
    if (i.files) for (const [p, b] of Object.entries(i.files)) union.set(p, b);
    else loose += i.js;
  return [...union.values()].reduce((a, b) => a + b, 0) / KB + loose;
}

/**
 * Вердикт страницы × формы
 * @param {{ t: string | null, form: 'mobile' | 'desktop', dom: number, cls: number, sum: ReturnType<typeof summarize>,
 *           intents: { id: string, js: number, json: number, files?: Record<string, number> }[] }} r
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function judge({ t, form, dom, cls, sum, intents }) {
  const errors = [];
  const warnings = [];
  const [start, intent] = jsBudget(t);
  const f = (/** @type {number} */ v) => v.toFixed(1);
  if (sum.startJs > Math.min(start, START_ANY)) errors.push(`[js-start] ${f(sum.startJs)} КБ > ${Math.min(start, START_ANY)}`);
  if (sum.startJson > JSON_MAX) errors.push(`[json] старт ${f(sum.startJson)} КБ > ${JSON_MAX}`);
  if (sum.fonts > FONTS_MAX) errors.push(`[fonts] ${f(sum.fonts)} КБ > ${FONTS_MAX}`);
  if (sum.traffic > TRAFFIC_MAX[form]) errors.push(`[traffic] до футера ${f(sum.traffic)} КБ > ${TRAFFIC_MAX[form]} (без видео)`);
  for (const h of sum.third) errors.push(`[third-party] запрос на ${h}`);
  if (cls > CLS_MAX) errors.push(`[cls] ${cls.toFixed(3)} > ${CLS_MAX} (загрузка и прокрутка до футера)`);
  const db = domBudget(t);
  if (form === 'mobile') {
    if (dom >= db * OVER) errors.push(`[dom] ${dom} узлов ≥ ${Math.round(db * OVER)} (бюджет ${db} + 15 %)`);
    else if (dom > db) warnings.push(`[dom] ${dom} узлов > ${db}`);
  }
  for (const i of intents) {
    const lim = Math.max(intent, INTENT_BY_ID[/** @type {keyof typeof INTENT_BY_ID} */ (i.id)] ?? 0);
    if (i.js > lim) errors.push(`[js-intent] ${i.id}: ${f(i.js)} КБ > ${lim}`);
    if (i.json > JSON_MAX) errors.push(`[json] ${i.id}: ${f(i.json)} КБ > ${JSON_MAX}`);
  }
  const total = intentTotal(intents);
  if (total > INTENT_SUM) errors.push(`[js-intent] сумма намерений ${f(total)} КБ > ${INTENT_SUM} (без повторов файлов)`);
  return { errors, warnings };
}

/**
 * CLS по окнам сессии (web.dev: разрыв ≥ 1 с или окно > 5 с — новое окно), максимум окна
 * @param {{ value: number, time: number, input: boolean }[]} shifts — time, мс
 */
export function clsOf(shifts) {
  let best = 0;
  let cur = 0;
  let first = 0;
  let prev = -Infinity;
  for (const s of shifts) {
    if (s.input) continue;
    if (s.time - prev >= 1000 || s.time - first > 5000) {
      cur = 0;
      first = s.time;
    }
    cur += s.value;
    prev = s.time;
    best = Math.max(best, cur);
  }
  return best;
}
