#!/usr/bin/env node
// Эпоха легенды для open/prod (D7, §7.3 А7, 50 §50.5): site/seo/epoch.lock — одна строка YYYY-MM-DD. Пишет её только
// интегратор коммитом «re-anchor» (фаза 2) вместе с published-urls.lock (qa-gates, seo-lock --write) и 301 для
// исчезнувших подборок sdacha-* в seo/lifecycle.json. lib/legend.ts читает lock в open/prod без LEGEND_EPOCH.
//   node scripts/seo/epoch.mjs --check                  lock (если есть) — ISO-дата ≥ ANCHOR и ≤ сегодня по МСК
//   node scripts/seo/epoch.mjs --print                  эпоха open/prod: lock или ANCHOR
//   node scripts/seo/epoch.mjs --write YYYY-MM-DD [--apply]
//        пишет lock; T16 sdacha-*, которых на новой эпохе нет, — в отчёт, с --apply — в lifecycle.json (301 → /kvartiry/)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
export const LOCK = `${SITE}seo/epoch.lock`;
const LIFECYCLE = `${SITE}seo/lifecycle.json`;
export const ANCHOR = '2026-11-01';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Сегодня по Москве (UTC+3, без перехода на летнее время) */
export const todayMsk = (now = Date.now()) => new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);

/** Ошибки значения эпохи: формат, реальная дата, не раньше ANCHOR, не в будущем */
export function epochErrors(v, today = todayMsk()) {
  if (!ISO.test(v)) return [`[epoch] «${v}» — не YYYY-MM-DD`];
  if (new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v) return [`[epoch] ${v} — нет такой даты`];
  return [
    ...(v < ANCHOR ? [`[epoch] ${v} раньше ANCHOR ${ANCHOR}`] : []),
    ...(v > today ? [`[epoch] ${v} в будущем (сегодня ${today})`] : []),
  ];
}

const LANDING = ['T05', 'T05t', 'T16'];

/**
 * Пути published() на эпохе — отдельным процессом: каталог и реестр мемоизируются на эпоху сборки. `fresh` — посадочные
 * не из seo/landings.json (он посчитан на старой эпохе), а расчётом D94 на этой (landingsAt data): после re-anchor
 * landings.mjs перепишет файл именно так
 */
export function pathsAt(epoch, { fresh = false } = {}) {
  const at = (f) => JSON.stringify(`${SITE}${f}`);
  const code = `const { published } = await import(${at('src/lib/published.ts')});
    let out = published().map((p) => [p.path, p.t]);
    if (${fresh}) {
      const { landingsAt } = await import(${at('scripts/catalog/landings-drift.ts')});
      const L = new Set(${JSON.stringify(LANDING)});
      out = [...out.filter(([, t]) => !L.has(t)), ...landingsAt(${JSON.stringify(epoch)}).pages.map((p) => [p.path, p.t])];
    }
    console.log(JSON.stringify(out));`;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: SITE,
    env: { ...process.env, LEGEND_EPOCH: epoch, INDEXING_MODE: 'open', OKOEM_SITE_DIR: SITE },
    encoding: 'utf8',
  });
  return new Map(JSON.parse(out.trim().split('\n').at(-1)));
}

/** 301 для T16 sdacha-*, которые есть на старой эпохе и пропали на новой (50 §50.5, «Re-anchor эпохи») */
export function sdachaRedirects(before, after, since) {
  return [...before]
    .filter(([p, t]) => t === 'T16' && /\/sdacha-20\d{2}\/$/.test(p) && !after.has(p))
    .map(([from]) => ({ from, to: '/kvartiry/', since, why: 're-anchor' }));
}

/** Re-anchor from → to: «до» — опубликованное (файл посадочных на from), «после» — D94 на to */
export const reanchorRedirects = (from, to) => sdachaRedirects(pathsAt(from), pathsAt(to, { fresh: true }), to);

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const lock = existsSync(LOCK) ? readFileSync(LOCK, 'utf8').trim() : '';
  if (argv.includes('--print')) console.log(lock || ANCHOR);
  else if (argv.includes('--check')) {
    const errors = lock ? epochErrors(lock) : [];
    for (const e of errors) console.log(`✗ ${e}`);
    console.log(errors.length ? '' : lock ? `[epoch] ✓ ${lock}` : '[epoch] lock нет — эпоха не прибита (open/prod — ANCHOR)');
    process.exitCode = errors.length ? 1 : 0;
  } else if (argv.includes('--write')) {
    const v = argv[argv.indexOf('--write') + 1] ?? '';
    const errors = epochErrors(v);
    if (errors.length) {
      for (const e of errors) console.log(`✗ ${e}`);
      process.exit(1);
    }
    const redirects = reanchorRedirects(lock || ANCHOR, v);
    for (const r of redirects) console.log(`301 ${r.from} → ${r.to}`);
    if (redirects.length && argv.includes('--apply')) {
      const life = JSON.parse(readFileSync(LIFECYCLE, 'utf8'));
      const have = new Set(life.redirects.map((r) => r.from));
      life.redirects.push(...redirects.filter((r) => !have.has(r.from)));
      writeFileSync(LIFECYCLE, `${JSON.stringify(life, null, 2)}\n`);
    }
    writeFileSync(LOCK, `${v}\n`);
    console.log(`[epoch] seo/epoch.lock = ${v}; дальше — seo-lock --write и один коммит «re-anchor» (D7)`);
  } else {
    console.log(
      readFileSync(fileURLToPath(import.meta.url), 'utf8')
        .split('\n')
        .slice(1, 8)
        .join('\n'),
    );
    process.exitCode = 2;
  }
}
