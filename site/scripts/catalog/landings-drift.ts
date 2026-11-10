// Посадочные на эпохе (D94 × D7). seo/landings.json считается на эпохе публикации: seo/epoch.lock (re-anchor) или
// ANCHOR. Сборка на другой эпохе (LEGEND_EPOCH, deploy-demo --closed) сдвигает кварталы на round(Δ/91) — годы sdacha-*
// уезжают, и опубликованная подборка перестаёт проходить D94. landingsDrift() это видит: prebuild падает «нужен re-anchor».
import { landings, type Landing, type NearLanding } from '../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';
import { legendAt } from '../../src/lib/legend.ts';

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
