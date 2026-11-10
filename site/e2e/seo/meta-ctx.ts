// Ожидаемые H1 эталонов (D120): meta(t, ctx) с контекстом из published() — путь (нормативный meta() core, фаза 1) и
// проекции data (заглушка) — так страницы зон обязаны звать meta().
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { lotView, planView, zhkView } from '../../src/lib/catalog/indexes.ts';
import { pubOf } from '../../src/lib/published.ts';
import { h1Text, meta, type MetaCtx } from '../../src/lib/seo.ts';
import type { ProjectId } from '../../src/types/catalog.ts';
import { loadTemplates } from '../../scripts/qa/templates.mjs';

export const SITE_DIR = fileURLToPath(new URL('../..', import.meta.url));
export const DIST = resolve(SITE_DIR, process.env.OUT_DIR ?? 'dist-audit');

/** Нормативные H1 шаблонов без данных (50 §50.8, T29) */
const FIXED: Record<string, string> = { T29e: 'Страница не найдена' };

/** Полный H1 страницы по meta(); null — страницы нет в published() */
export function expectedH1(path: string, t: string): string | null {
  if (FIXED[t]) return FIXED[t];
  const pub = pubOf(path);
  if (!pub) return null;
  const c = pub.ctx as { zhk?: ProjectId; lot?: string; plan?: string; offer?: string };
  // path — контекст нормативного meta(t, {path}) core (фаза 1); поля проекций — для заглушки D120
  const ctx: MetaCtx & { path: string } = { path, label: pub.label };
  if (c.zhk) {
    const z = zhkView(c.zhk);
    ctx.zhk = { name: z.name, developerName: z.developerName };
  }
  if (c.lot) {
    const l = lotView(c.lot);
    ctx.lot = { titleShort: l.titleShort, number: l.number, building: { n: l.building.n } };
  }
  if (c.plan) ctx.plan = { titleShort: planView(c.plan).titleShort };
  if (c.offer) {
    const o = getCatalog().offers.find((x) => x.id === c.offer);
    if (o) ctx.offer = { title: o.title, seoTitle: o.seoTitle };
  }
  return h1Text(meta(pub.t, ctx).h1);
}

/**
 * Файлы сборки (пути от корня через «/»). Сборки нет: при `playwright test --list` (known.test qa) — пусто, иначе ошибка —
 * неверный OUT_DIR не даёт тихо 0 тестов (ревью r2·10.11)
 */
export function distFiles(): string[] {
  if (!existsSync(DIST)) {
    if (process.argv.includes('--list')) return [];
    throw new Error(`e2e/seo: нет сборки ${DIST} (OUT_DIR) — соберите или задайте OUT_DIR`);
  }
  return readdirSync(DIST, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => relative(DIST, join(e.parentPath, e.name)).split(sep).join('/'));
}

/** Эталоны templates.json, чья страница есть в сборке; pending — только диагностика */
export function referencePages() {
  const files = new Set(distFiles());
  return loadTemplates().filter((e: { url: string }) => {
    const p = e.url.split(/[?#]/)[0];
    return files.has(p.endsWith('/') ? `${p.slice(1)}index.html` : p.slice(1));
  });
}
