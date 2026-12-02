// Стройка complex — B08 (T01, T03, T24), T11, T24 (20 §20.3, §20.13; D47, D95 п. 6): проекция data constructionOf()
// + корпуса buildingsOf() + очереди queuesOf(). Проценты и стадии — только progress, этапы — STAGE_TEXT data (им же
// пишет отчёт застройщика в PDF). Кадр месяца — только при записи манифеста (90 §90.15.6): `has(id)` передаёт страница.
import { buildingsOf, constructionOf, housesText, queuesOf, queuesText } from '~/lib/catalog/indexes';
import { STAGE_TEXT } from '~/lib/catalog/status';
import { monthText, NBSP, NDASH, pct, quarterText } from '~/lib/format';
import type { ConstructionView, ProjectId, ZhkView } from '~/types/catalog';
import { builtYears, SEP } from './data';

/** Есть ли кадр в манифесте media (страница передаёт `(id) => id in manifest`) */
export type HasFrame = (id: string) => boolean;

export interface BuildRow {
  /** «К1» */
  short: string;
  name: string;
  pct: number;
  /** «каркас 9/9», «инженерные системы» */
  stage: string;
  queue: string;
}
export interface BuildMonth {
  zhk: ProjectId;
  id: string;
  date: string;
  /** «2026-10» после сдвига эпохи */
  month: string;
  /** «Октябрь 2026» */
  title: string;
  text: string;
  /** Кадр месяца; нет записи в манифесте — null (секция только с процентами) */
  media: string | null;
  rows: BuildRow[];
}
/** Строка «корпус · этап · %» T11: подряд идущие корпуса одной очереди с тем же этапом — одной строкой */
export interface BuildGroup {
  /** «Корпуса 1–3», «Корпус 4» */
  houses: string;
  stage: string;
  /** «74 %», «71–78 %» (pctRange) */
  pct: string;
}
export interface QueueBuild {
  id: string;
  n: number;
  /** «1-я очередь · корпуса 1–3» */
  title: string;
  /** «II кв. 2027» — срок ввода по проектной декларации */
  ready: string;
  rows: BuildRow[];
}

const upper1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** «каркас 9/9» — этажи только у каркаса и только при floorsDone */
const stageOf = (x: ConstructionView['progress'][number], floors: number | undefined) =>
  x.stage === 'frame' && x.floorsDone !== null && floors !== undefined
    ? `${STAGE_TEXT.frame} ${x.floorsDone}/${floors}`
    : STAGE_TEXT[x.stage];

function monthOf(zhk: ProjectId, c: ConstructionView, has: HasFrame): BuildMonth {
  const bs = new Map(buildingsOf(zhk).map((b) => [b.id, b]));
  const rows = c.progress.flatMap((x): BuildRow[] => {
    const b = bs.get(x.building.id);
    // корпуса concept-очереди (ВЛ vl-2) на сайте не показываем (D82)
    if (!b) return [];
    return [{ short: `К${x.building.n}`, name: x.building.name, pct: x.pct, stage: stageOf(x, b.floors), queue: b.queue.id }];
  });
  const media = c.media.find(has) ?? null;
  return { zhk, id: c.id, date: c.date, month: c.month, title: upper1(monthText(c.month)), text: c.text, media, rows };
}

/** Месяцы стройки ЖК, новые сверху (T11 — 4 секции, D47) */
export const monthsOf = (zhk: ProjectId, has: HasFrame): BuildMonth[] => constructionOf(zhk).map((c) => monthOf(zhk, c, has));

/** Последний месяц стройки ЖК (B08): нет стройки (сданные, presale) — null */
export const lastBuild = (zhk: ProjectId, has: HasFrame): BuildMonth | null => monthsOf(zhk, has)[0] ?? null;

/**
 * Корпуса подряд одной очереди с тем же этапом — одной строкой, готовность — диапазоном (имена — housesText data:
 * «Корпуса 1–3 · инженерные системы · 71–78 %»). У каждого корпуса свой процент (data, ревью сайта r1 бизнес P2-16):
 * склейка только по равному проценту дала бы 6 строк на очередь из 3 + 3 корпусов
 */
export function groupRows(rows: readonly BuildRow[]): BuildGroup[] {
  const out: { rows: BuildRow[] }[] = [];
  for (const r of rows) {
    const last = out.at(-1)?.rows.at(-1);
    if (last && last.stage === r.stage && last.queue === r.queue) out.at(-1)!.rows.push(r);
    else out.push({ rows: [r] });
  }
  return out.map((g) => ({ houses: upper1(housesText(g.rows)), stage: g.rows[0]!.stage, pct: pctRange(g.rows) }));
}
export const groupLine = (g: BuildGroup) => [g.houses, g.stage, g.pct].join(SEP);

/** Готовность по очередям (T11 блок 1): корпуса очереди и срок ввода по декларации */
export function queuesBuild(zhk: ProjectId, month: BuildMonth): QueueBuild[] {
  const houses = buildingsOf(zhk);
  return queuesOf(zhk).flatMap((q): QueueBuild[] => {
    const rows = month.rows.filter((r) => r.queue === q.id);
    if (!rows.length) return [];
    const hs = housesText(houses.filter((b) => b.queue.id === q.id));
    return [{ id: q.id, n: q.n, title: [queuesText([q.n]), hs].join(SEP), ready: quarterText(q.readyQuarter), rows }];
  });
}

/** «ввод по декларации — II кв. 2027»; две очереди — «1-я очередь — II кв. 2027, 2-я — IV кв. 2027» */
export function readyLine(qs: readonly Pick<QueueBuild, 'n' | 'ready'>[]): string {
  if (qs.length === 1) return `ввод по декларации — ${qs[0]!.ready}`;
  return `ввод по декларации: ${qs.map((q, i) => `${q.n}-я${i === 0 ? ' очередь' : ''} — ${q.ready}`).join(', ')}`;
}

/** Диапазон готовности корпусов: «74 %», «53–74 %» */
export function pctRange(rows: readonly Pick<BuildRow, 'pct'>[]): string {
  const ps = rows.map((r) => r.pct);
  const [lo, hi] = [Math.min(...ps), Math.max(...ps)];
  return lo === hi ? pct(lo) : `${lo}${NDASH}${hi}${NBSP}%`;
}

// ── T24: табло хаба — строка на ЖК (порядок портфеля), ведёт к секции страницы ──

export interface HubRow {
  zhk: ZhkView;
  state: 'building' | 'presale' | 'built';
  /** «готовность 53–74 %» · «ввод — IV кв. 2028 по декларации» · «сдан в 2022 и 2024» */
  line: string;
  /** «ввод по декларации — II и IV кв. 2027» у строящихся */
  sub?: string;
}

export function hubRow(z: ZhkView, has: HasFrame): HubRow {
  // «Сдан» — в колонке стадии; строка — только год ввода (без «Сдан · сдан в …»)
  if (z.saleState === 'built') return { zhk: z, state: 'built', line: `ввод — ${builtYears(z.id)}` };
  const last = lastBuild(z.id, has);
  if (!last || z.saleState === 'presale') {
    const q = z.readyQuarter ? quarterText(z.readyQuarter) : '';
    return { zhk: z, state: 'presale', line: q ? `ввод — ${q} по декларации` : 'стройка не началась' };
  }
  return {
    zhk: z,
    state: 'building',
    line: `готовность ${pctRange(last.rows)}`,
    sub: readyLine(queuesBuild(z.id, last)),
  };
}
