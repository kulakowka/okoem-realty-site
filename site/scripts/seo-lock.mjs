#!/usr/bin/env node
// Реестр опубликованных URL site/seo/published-urls.lock (D7, D79, 50 §50.5): строка «путь<TAB>первая публикация».
// URL, попавший в lock, не исчезает: он либо в published() (200 навсегда, лот — тоже), либо источник 301 в lifecycle.json.
// usage:
//   node scripts/seo-lock.mjs --check [--dist dist-audit]      гейт [url-lock] (verify: только при seo/epoch.lock)
//   node scripts/seo-lock.mjs --write [--epoch 2026-11-01] [--dry-run]
//                                                             интегратор, фаза 2: дописывает новые URL с датой эпохи
// --write только на прибитой эпохе: --epoch или seo/epoch.lock, и published() посчитан на ней (LEGEND_EPOCH = эпоха).
// Из lock ничего не удаляется; дата первой публикации не меняется.
// Правила --check: [url-lock] формат, порядок, дата ≤ эпохи, путь в ROUTES; исчезнувший без 301 — ошибка; 301 на
// неопубликованное — ошибка; новый URL без строки в lock — предупреждение «seo-lock --write»; страница lock нет в dist.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { match } from '../src/lib/routes.ts';
import { Report, SITE_DIR, cliArgs, distMissing, finish, walkDist } from './seo-assert.mjs';

export const LOCK = join(SITE_DIR, 'seo/published-urls.lock');
export const EPOCH_LOCK = join(SITE_DIR, 'seo/epoch.lock');
export const HEADER = '# published-urls.lock v1 — путь<TAB>первая публикация (D79); пишет scripts/seo-lock.mjs --write';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Разбор lock: Map путь → дата, ошибки формата, порядок */
export function parseLock(text) {
  const entries = new Map();
  const errors = [];
  let prev = '';
  let sorted = true;
  text.split('\n').forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [path, date, ...rest] = line.split('\t');
    const at = `строка ${i + 1}`;
    if (rest.length || !path || !date) return errors.push(`${at}: не «путь<TAB>дата»: «${line.slice(0, 60)}»`);
    if (!DATE.test(date)) errors.push(`${at}: дата «${date}» не ГГГГ-ММ-ДД`);
    if (entries.has(path)) errors.push(`${at}: повтор ${path}`);
    if (path < prev) sorted = false;
    prev = path;
    entries.set(path, date);
  });
  return { entries, errors, sorted };
}

/** Lock текстом: заголовок, строки по алфавиту, перевод строки в конце */
export const formatLock = (entries) =>
  `${HEADER}\n${[...entries]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([p, d]) => `${p}\t${d}`)
    .join('\n')}\n`;

/** Слияние: старые строки как есть, новые пути — с датой эпохи */
export function mergeLock(entries, paths, epoch) {
  const out = new Map(entries);
  const added = [];
  for (const p of paths)
    if (!out.has(p)) {
      out.set(p, epoch);
      added.push(p);
    }
  return { entries: out, added };
}

/**
 * Гейт [url-lock]: lock против published(), lifecycle и (если есть) dist
 * @param {{ entries: Map<string, string>, errors: string[], sorted: boolean }} lock
 * @param {{ pubs: Set<string>, lifecycle: { below: {path: string}[], redirects: {from: string, to: string}[] }, epoch: string, distPages?: Set<string> }} o
 */
export function checkLock(lock, { pubs, lifecycle, epoch, distPages }) {
  const r = new Report();
  const at = 'seo/published-urls.lock';
  for (const e of lock.errors) r.add('url-lock', at, e);
  if (!lock.sorted) r.add('url-lock', at, 'строки не по алфавиту (seo-lock --write пересортирует)');
  const redir = new Map(lifecycle.redirects.map((x) => [x.from, x.to]));
  for (const [path, date] of lock.entries) {
    if (date > epoch) r.add('url-lock', path, `первая публикация ${date} позже эпохи ${epoch}`);
    if (path !== '/404.html' && !match(path, { withP1: true })) r.add('url-lock', path, 'путь вне ROUTES');
    if (pubs.has(path)) {
      if (distPages && !distPages.has(path)) r.add('url-lock', path, 'в lock и published(), нет в dist');
      continue;
    }
    const to = redir.get(path);
    if (!to) r.add('url-lock', path, 'исчез из published() без 301 в lifecycle.json (URL навсегда, 50 §50.5)');
    else if (!pubs.has(to)) r.add('url-lock', path, `301 на неопубликованное ${to}`);
  }
  const fresh = [...pubs].filter((p) => !lock.entries.has(p));
  if (fresh.length)
    r.warn(
      'url-lock',
      at,
      `новых URL ${fresh.length} без строки (${fresh.slice(0, 3).join(' ')}${fresh.length > 3 ? ' …' : ''}) — seo-lock --write`,
    );
  return r;
}

/** Прибитая эпоха: --epoch или seo/epoch.lock */
export function pinnedEpoch(arg, file = EPOCH_LOCK) {
  if (arg) return DATE.test(arg) ? arg : null;
  return existsSync(file) ? (/\d{4}-\d{2}-\d{2}/.exec(readFileSync(file, 'utf8'))?.[0] ?? null) : null;
}

if (import.meta.main) {
  const args = cliArgs(process.argv.slice(2));
  const epoch = pinnedEpoch(args.epoch ? String(args.epoch) : undefined);
  const { published } = await import('../src/lib/published.ts');
  const { getCatalog } = await import('../src/lib/catalog/load.ts');
  const asOf = getCatalog().asOf;
  const pubs = new Set(published().map((p) => p.path));
  const lifecycle = JSON.parse(readFileSync(join(SITE_DIR, 'seo/lifecycle.json'), 'utf8'));
  const lock = existsSync(LOCK) ? parseLock(readFileSync(LOCK, 'utf8')) : null;
  if (args.write) {
    if (!epoch) {
      console.log('✗ [url-lock] --write только на прибитой эпохе: --epoch ГГГГ-ММ-ДД или seo/epoch.lock (D79)');
      process.exit(1);
    }
    if (asOf !== epoch) {
      console.log(`✗ [url-lock] published() посчитан на ${asOf}, эпоха ${epoch}: запустите с LEGEND_EPOCH=${epoch}`);
      process.exit(1);
    }
    if (lock?.errors.length) {
      for (const e of lock.errors) console.log(`✗ [url-lock] ${e}`);
      process.exit(1);
    }
    const { entries, added } = mergeLock(lock?.entries ?? new Map(), pubs, epoch);
    const gone = [...entries.keys()].filter((p) => !pubs.has(p) && !lifecycle.redirects.some((x) => x.from === p));
    for (const p of gone) console.log(`△ [url-lock] ${p}: исчез из published() — нужен 301 в seo/lifecycle.json`);
    if (!args['dry-run']) writeFileSync(LOCK, formatLock(entries));
    console.log(`✓ seo-lock: ${args['dry-run'] ? 'без записи · ' : ''}строк ${entries.size}, новых ${added.length}, эпоха ${epoch}`);
    process.exit(0);
  }
  // --dist: абсолютный или от site/; нет сборки (опечатка) — ✗, а не молчаливый пропуск сверки с dist (ревью r1·10.11)
  const dist = args.dist ? resolve(SITE_DIR, String(args.dist)) : null;
  if (dist && distMissing('seo-lock', dist)) process.exit(1);
  if (!lock && !epoch) {
    console.log('– seo-lock: эпоха не прибита (seo/epoch.lock нет) — [url-lock] не нужен (D79)');
    process.exit(0);
  }
  if (!lock) {
    console.log(`✗ [url-lock] seo/published-urls.lock: нет файла при эпохе ${epoch} — seo-lock --write (фаза 2)`);
    process.exit(1);
  }
  const distPages = dist
    ? new Set(
        walkDist(dist)
          .filter((f) => f.endsWith('.html'))
          .map((f) => `/${f.replace(/(^|\/)index\.html$/, '$1')}`),
      )
    : undefined;
  const r = checkLock(lock, { pubs, lifecycle, epoch: epoch ?? asOf, distPages });
  process.exit(
    finish('seo-lock', { errors: r.errors, warnings: r.warnings }, args, `строк ${lock.entries.size}, опубликовано ${pubs.size}`),
  );
}
