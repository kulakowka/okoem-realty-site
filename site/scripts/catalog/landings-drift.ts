// Посадочные на эпохе (D94 × D7). seo/landings.json считается на эпохе публикации: seo/epoch.lock (re-anchor) или
// ANCHOR. Сборка на другой эпохе (LEGEND_EPOCH, deploy-demo --closed) сдвигает кварталы на round(Δ/91) — годы sdacha-*
// уезжают, и опубликованная подборка перестаёт проходить D94. landingsDrift() это видит, landingsGate() решает:
// в публикационной сборке (open/prod вне audit) — ошибка «нужен re-anchor», в verify, зонах и closed — предупреждение.
import { landings, type Landing, type NearLanding } from '../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';
import { epoch, legendAt } from '../../src/lib/legend.ts';

type Env = Record<string, string | undefined>;

/** Посадочные D94 на заданной эпохе */
export const landingsAt = (epoch: string): { pages: Landing[]; near: NearLanding[] } => landings(loadCatalog(legendAt(epoch)));

export interface LandingsDrift {
  /** проходят D94 на эпохе, но не опубликованы (нет в landings.json) */
  added: string[];
  /** опубликованы, но на эпохе D94 не проходят */
  removed: string[];
}

/** Расхождение путей опубликованных посадочных с расчётом D94 на эпохе; пусто — эпоха совместима с файлом */
export function landingsDrift(published: readonly Pick<Landing, 'path'>[], epoch: string): LandingsDrift {
  const want = new Set(landingsAt(epoch).pages.map((p) => p.path));
  const have = new Set(published.map((p) => p.path));
  return {
    added: [...want].filter((p) => !have.has(p)).sort(),
    removed: [...have].filter((p) => !want.has(p)).sort(),
  };
}

/**
 * Эпохи одного каталога site/ — одной функцией `epoch()` (lock ищется в `site`, не в cwd):
 * `base` — эпоха публикации (lock, иначе ANCHOR), `build` — эпоха сборки (LEGEND_EPOCH; в open/prod — lock).
 */
export function siteEpochs(site: string, env: Env): { base: string; build: string } {
  return {
    base: epoch({ INDEXING_MODE: 'open', OKOEM_SITE_DIR: site }),
    build: epoch({ ...env, OKOEM_SITE_DIR: site }),
  };
}

/** Публикационная сборка (D7, как проверка lock в astro.config): open/prod вне профиля audit — эпоха обязана быть lock */
export const isPublication = (env: Env): boolean =>
  (env.INDEXING_MODE === 'open' || env.INDEXING_MODE === 'prod') && env.PUBLIC_SITE_ENV !== 'audit';

export interface LandingsGate {
  level: 'ok' | 'warn' | 'error';
  lines: string[];
}

/**
 * Вердикт prebuild по расхождению: пусто — ok; в публикационной сборке — error (опубликованная подборка не проходит
 * D94 на эпохе сборки, нужен re-anchor); иначе — warn (verify и зоны всегда на ANCHOR, closed — на сегодня: страницы
 * посадочных — по файлу эпохи публикации, D94 на эпохе сборки не гейт).
 */
export function landingsGate(o: { base: string; build: string; drift: LandingsDrift; publication: boolean }): LandingsGate {
  const { base, build, drift, publication } = o;
  if (!drift.added.length && !drift.removed.length) return { level: 'ok', lines: [] };
  const list = [
    ...drift.removed.map((p) => `  − ${p} — не проходит D94`),
    ...drift.added.map((p) => `  + ${p} — проходит, но не опубликована`),
  ];
  const head = `[landings] на эпохе сборки ${build} посадочные D94 не те, что опубликованы в seo/landings.json (${base}):`;
  if (publication) {
    return {
      level: 'error',
      lines: [
        head,
        ...list,
        `нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch ${build}, scripts/seo/epoch.mjs --write ${build} --apply,`,
        '  seo-lock --write и тексты content — одним коммитом «re-anchor»',
      ],
    };
  }
  return {
    level: 'warn',
    lines: [
      `${head.replace('[landings]', '[landings] предупреждение:')}`,
      ...list,
      `  сборка не публикационная (verify, зона, closed) — посадочные по файлу эпохи ${base}; публикация на ${build} — только после re-anchor (D7)`,
    ],
  };
}
