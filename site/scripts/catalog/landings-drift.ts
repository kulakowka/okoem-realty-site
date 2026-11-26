// Посадочные на эпохе (D94 × D7). seo/landings.json считается на эпохе публикации: seo/epoch.lock (re-anchor) или
// ANCHOR. Сборка на другой эпохе (LEGEND_EPOCH, deploy-demo --closed, verify и зоны на ANCHOR после re-anchor) сдвигает
// кварталы на round(Δ/91) — годы sdacha-* уезжают, и опубликованная подборка перестаёт проходить D94. landingsDrift()
// это видит, landingsGate() решает (D136): в публикационной сборке (open/prod вне audit) — ошибка; в verify, зонах,
// closed и preview — предупреждение: строку с лотами меньше порога D94 (и без лотов) на эпохе сборки не публикует
// published() (core, гейт landing на asOf, 50 §50.3).
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANDING_RULES, landings, lotsOf, type Landing, type NearLanding } from '../../src/lib/catalog/indexes.ts';
import { loadCatalog, type Catalog } from '../../src/lib/catalog/load.ts';
import { ANCHOR, epoch, legendAt } from '../../src/lib/legend.ts';
import type { Tip } from '../../src/lib/routes.ts';

type Env = Record<string, string | undefined>;
type Published = Pick<Landing, 'path' | 't' | 'zhk' | 'facet'>;

const atEpoch = (e: string) => loadCatalog(legendAt(e));

/** Посадочные D94 на заданной эпохе */
export const landingsAt = (e: string): { pages: Landing[]; near: NearLanding[] } => landings(atEpoch(e));

const HOME = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Текст seo/landings.json на эпохе (формат 50 §50.4): строка на посадочную, prettier — конфиг репозитория, и для копии
 * seo/ в OKOEM_SITE_DIR (`--check` = `prettier --check`). Пишут landings.mjs и копии seo/ в тестах — одна функция.
 */
export async function landingsJson(e: string, at: { pages: Landing[]; near: NearLanding[] } = landingsAt(e)): Promise<string> {
  const rows = (xs: readonly object[]) => xs.map((x) => `    ${JSON.stringify(x)}`).join(',\n');
  const raw = `{\n  "v": 1,\n  "epoch": "${e}",\n  "pages": [\n${rows(at.pages)}\n  ],\n  "near": [\n${rows(at.near)}\n  ]\n}\n`;
  const { format, resolveConfig } = await import('prettier'); // только писателям файла: epoch.mjs (core) берёт landingsAt
  // плагины (astro) JSON не нужны, а prettier ищет их от cwd — из чужого каталога запуск падал бы
  const style = { ...(await resolveConfig(join(HOME, 'seo', 'landings.json'))), plugins: [] };
  return format(raw, { ...style, parser: 'json' });
}

/** Опубликованная посадочная, которая на эпохе не проходит D94 */
export interface DriftOut {
  path: string;
  /** свободных лотов подборки на эпохе и порог D94 (T05/T05t — tipMin, T16 — facetMin) */
  count: number;
  min: number;
  /** причины, как у near: count, parentShare, zhks, share, zhkShare, buildings */
  fail: string[];
}
export interface LandingsDrift {
  /** проходят D94 на эпохе, но не опубликованы (нет в landings.json) */
  added: string[];
  /** опубликованы, но на эпохе D94 не проходят */
  removed: DriftOut[];
}

/** Свободные лоты опубликованной посадочной на каталоге эпохи — те же выборки, что у landings() */
function countAt(row: Published, cat: Catalog): number {
  if (row.t === 'T16') return lotsOf({ facet: row.facet }, cat).length;
  const projectId = row.zhk;
  if (!projectId) throw new Error(`[landings] у ${row.path} (${row.t}) нет ЖК`);
  return lotsOf(row.t === 'T05t' ? { projectId, kind: 'townhouse' } : { projectId, tip: row.facet as Tip }, cat).length;
}

/** Расхождение путей опубликованных посадочных с расчётом D94 на эпохе; пусто — эпоха совместима с файлом */
export function landingsDrift(published: readonly Published[], e: string): LandingsDrift {
  const cat = atEpoch(e);
  const now = landings(cat);
  const want = new Set(now.pages.map((p) => p.path));
  const have = new Set(published.map((p) => p.path));
  const removed = published
    .filter((p) => !want.has(p.path))
    .map((p): DriftOut => {
      const count = countAt(p, cat);
      const min = p.t === 'T16' ? LANDING_RULES.facetMin : LANDING_RULES.tipMin;
      // near — подборки ≥ nearMin лотов; нет в near — лотов меньше nearMin, то есть меньше порога
      const fail = now.near.find((n) => n.path === p.path)?.fail ?? ['count'];
      return { path: p.path, count, min, fail };
    })
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  return { added: [...want].filter((p) => !have.has(p)).sort(), removed };
}

/**
 * Эпохи одного каталога site/ — одной функцией `epoch()` (lock ищется в `site`, не в cwd):
 * `base` — эпоха публикации (lock, иначе ANCHOR), `build` — эпоха сборки (LEGEND_EPOCH; в open/prod — lock).
 * Пустой lock — ANCHOR, как у astro.config и `epoch.mjs --print`. Кривая дата — исключение `epoch()`.
 */
export function siteEpochs(site: string, env: Env): { base: string; build: string } {
  return {
    base: epoch({ INDEXING_MODE: 'open', OKOEM_SITE_DIR: site }) || ANCHOR,
    build: epoch({ ...env, OKOEM_SITE_DIR: site }) || ANCHOR,
  };
}

/** Публикационная сборка (D7, как проверка lock в astro.config): open/prod вне профиля audit — эпоха обязана быть lock */
export const isPublication = (env: Env): boolean =>
  (env.INDEXING_MODE === 'open' || env.INDEXING_MODE === 'prod') && env.PUBLIC_SITE_ENV !== 'audit';

export interface LandingsGate {
  level: 'ok' | 'warn' | 'error';
  lines: string[];
}

const why = (r: DriftOut) => r.fail.map((f) => (f === 'count' ? `лотов ${r.count} < ${r.min}` : f)).join(', ');

/**
 * Вердикт prebuild по расхождению; пусто — ok. D136:
 * - Публикационная сборка (open/prod, эпоха — lock): любое расхождение — error.
 * - verify, зоны, closed, preview — warn, в том числе посадочная с лотами меньше порога D94 и без лотов: такую строку
 *   на эпохе сборки не публикует published() (core, D136 «D94 × D7»); доли, `zhks`, корпуса — тоже warn.
 * Подсказка — по направлению. Сборка позже эпохи файла (closed, новая дата публикации) — re-anchor на неё. Раньше
 * (verify и зоны на ANCHOR после re-anchor) re-anchor назад — откат демо: такой подсказки нет, ничего делать не нужно.
 */
export function landingsGate(o: { base: string; build: string; drift: LandingsDrift; publication: boolean }): LandingsGate {
  const { base, build, drift, publication } = o;
  if (!drift.added.length && !drift.removed.length) return { level: 'ok', lines: [] };
  const list = [
    ...drift.removed.map((r) => `  − ${r.path} — не проходит D94: ${why(r)}`),
    ...drift.added.map((p) => `  + ${p} — проходит, но не опубликована`),
  ];
  const head = `на эпохе сборки ${build} посадочные D94 не те, что опубликованы в seo/landings.json (${base}):`;
  const behind = build < base; // verify и зоны на ANCHOR, файл — на lock впереди
  const reanchor = [
    `нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch ${build}, scripts/seo/epoch.mjs --write ${build} --apply,`,
    '  seo-lock --write и тексты content — одним коммитом «re-anchor»',
  ];
  const back = `сборка ${build} раньше эпохи публикации ${base} (verify, зоны на ANCHOR после re-anchor): re-anchor назад — откат демо`;
  if (publication) {
    const fix = behind ? [`${back}; публикация — на lock ${base} (D7), без LEGEND_EPOCH`] : reanchor;
    return { level: 'error', lines: [`[landings] ${head}`, ...list, ...fix] };
  }
  const gone = drift.removed.filter((r) => r.count === 0).map((r) => r.path);
  const thin = drift.removed.filter((r) => r.fail.includes('count') && r.count > 0);
  return {
    level: 'warn',
    lines: [
      `[landings] предупреждение: ${head}`,
      ...list,
      ...(gone.length
        ? [`  без лотов (${gone.join(', ')}) — не публикуется: published() снимает посадочную без лотов на эпохе сборки (50 §50.3)`]
        : []),
      ...(thin.length
        ? [
            `  лотов меньше порога D94 (${thin.map((r) => `${r.path} — ${r.count}`).join(', ')}) — не публикуется:` +
              ' published() снимает тонкую строку на эпохе сборки (D136); в публикации — ошибка',
          ]
        : []),
      behind
        ? `  ${back}; посадочные — по файлу ${base}, ничего делать не нужно`
        : `  сборка не публикационная (verify, зона, closed) — посадочные по файлу эпохи ${base}; публикация на ${build} — только после re-anchor (D7)`,
    ],
  };
}
