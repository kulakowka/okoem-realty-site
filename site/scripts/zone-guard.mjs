#!/usr/bin/env node
// Сверка изменений зоны с её глобами (SPEC §7.1, 60 §60.18 п. 4). usage:
//   node scripts/zone-guard.mjs <zone> [--base main] [--head HEAD]   — git diff --raw <base>...<head> ⊂ глобы зоны
//     ∪ docs/zones/<zone>.md; --head zone/lot — проверка ветки зоны без checkout (интегратор перед merge)
//   node scripts/zone-guard.mjs --self-test            — у каждого файла репозитория ровно один владелец, порты и зоны целы
//   флаг --json <file> — итог машиночитаемо (для verify).
// Пути в zones.json — от site/, «../» — от корня realty-site/; «!глоб» — исключение внутри зоны.
// Тест x.test.* без своего глоба принадлежит владельцу x.*; ../docs/zones/<z>.md и src/dev/<z>.astro — зоне z.
// Смена типа файла (симлинк вместо файла) и симлинки в диффе — ошибка: worktree зон держат медиа симлинками на main.
// Генерируемые выходы `$generated` (D108: derived.json, catalog/**, seo/landings.json) может менять любая зона — их
// побайтную воспроизводимость проверяет prebuild (derive --check, catalog/check, landings --check); в отчёте — [gen].
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import picomatch from 'picomatch';

const SITE = fileURLToPath(new URL('..', import.meta.url));
export const ZONES_FILE = fileURLToPath(new URL('zones.json', import.meta.url));
export const ZONE_NAMES = ['core', 'data', 'plans', 'catalog', 'lot', 'complex', 'buy', 'convert', 'content', 'media', 'qa', 'qa-gates'];

/** @typedef {{ port: number, own: string[], css: string[], templates: string[] }} ZoneSpec */
/** @typedef {ZoneSpec & { test: (path: string) => boolean }} Zone */
/** @typedef {{ status: string, path: string, srcMode: string, dstMode: string }} DiffEntry */

/**
 * zones.json → { name: { port, own, css, templates, test(path) } }
 * @param {Record<string, ZoneSpec | string>} [raw]
 * @returns {Record<string, Zone>}
 */
export function loadZones(raw = JSON.parse(readFileSync(ZONES_FILE, 'utf8'))) {
  /** @type {Record<string, Zone>} */
  const zones = {};
  for (const [name, z] of Object.entries(raw)) {
    if (name.startsWith('$') || typeof z === 'string') continue;
    const pos = z.own.filter((g) => !g.startsWith('!'));
    const neg = z.own.filter((g) => g.startsWith('!')).map((g) => g.slice(1));
    const yes = picomatch(pos, { dot: true });
    const no = neg.length ? picomatch(neg, { dot: true }) : () => false;
    zones[name] = { ...z, test: (p) => yes(p) && !no(p) };
  }
  return zones;
}

/** `$generated` из zones.json → проверка пути (от site/) */
export function loadGenerated(raw = JSON.parse(readFileSync(ZONES_FILE, 'utf8'))) {
  const globs = raw.$generated?.globs ?? [];
  return globs.length ? picomatch(globs, { dot: true }) : () => false;
}

/** Путь от корня репозитория → путь от site/ (как в zones.json) */
export const fromRepo = (/** @type {string} */ p) => (p.startsWith('site/') ? p.slice(5) : `../${p}`);

/**
 * Владельцы пути (от site/): прямые глобы → служебные файлы зоны → правило теста
 * @param {string} path
 * @param {Record<string, Zone>} zones
 * @returns {string[]}
 */
export function ownersOf(path, zones) {
  const direct = Object.keys(zones).filter((n) => zones[n].test(path));
  if (direct.length) return direct;
  const doc = /^\.\.\/docs\/zones\/([a-z-]+)\.md$/.exec(path) ?? /^src\/dev\/([a-z-]+)\.astro$/.exec(path);
  if (doc && zones[doc[1]]) return [doc[1]];
  const t = /^(.+)\.test\.(?:ts|mjs|js)$/.exec(path);
  if (t) {
    const set = new Set(['ts', 'mjs', 'js', 'astro', 'json'].flatMap((ext) => ownersOf(`${t[1]}.${ext}`, zones)));
    return [...set];
  }
  return [];
}

/**
 * Строки `git diff --raw` → [{status, path, srcMode, dstMode}] (с --no-renames пути одиночные)
 * @param {string} text
 * @returns {DiffEntry[]}
 */
export function parseRaw(text) {
  return text
    .split('\n')
    .filter((l) => l.startsWith(':'))
    .map((l) => {
      const [meta, path] = l.split('\t');
      const [srcMode, dstMode, , , status] = meta.slice(1).split(' ');
      return { status: status[0], path, srcMode, dstMode };
    });
}

/**
 * Проверка диффа зоны
 * @param {string} zone
 * @param {DiffEntry[]} entries
 * @param {Record<string, Zone>} zones
 * @param {(path: string) => boolean} [generated] — генерируемые выходы (D108): чужие можно, если воспроизводимы
 * @returns {{ errors: string[], files: string[], generated: string[] }}
 */
export function checkDiff(zone, entries, zones, generated = () => false) {
  if (!zones[zone]) throw new Error(`zone-guard: нет зоны «${zone}» (${Object.keys(zones).join(', ')})`);
  const errors = [];
  const gen = [];
  for (const e of entries) {
    const p = fromRepo(e.path);
    const owners = ownersOf(p, zones);
    if (e.status === 'T') errors.push(`[type] ${e.path}: смена типа файла (${e.srcMode} → ${e.dstMode})`);
    else if (e.dstMode === '120000') errors.push(`[type] ${e.path}: симлинк в диффе`);
    if (owners.includes(zone)) continue;
    if (generated(p) && e.status !== 'D') gen.push(e.path);
    else errors.push(`[own] ${e.path}: ${owners.length ? `владелец — ${owners.join(', ')}` : 'владельца нет'} (статус ${e.status})`);
  }
  return { errors, files: entries.map((e) => e.path), generated: gen };
}

/**
 * Самопроверка: зоны и порты по ядру, у каждого файла репозитория ровно один владелец
 * @param {string[]} files — пути от корня репозитория
 * @param {Record<string, Zone>} zones
 * @returns {{ errors: string[], files: number }}
 */
export function selfTest(files, zones) {
  const errors = [];
  const names = Object.keys(zones);
  const missing = ZONE_NAMES.filter((n) => !names.includes(n));
  const extra = names.filter((n) => !ZONE_NAMES.includes(n));
  if (missing.length || extra.length) errors.push(`[zones] нет: ${missing.join(', ') || '—'}; лишние: ${extra.join(', ') || '—'}`);
  const ports = names.map((n) => zones[n].port);
  if (new Set(ports).size !== ports.length || ports.some((p) => p < 4401 || p > 4412)) errors.push(`[port] порты ${ports.join(', ')}`);
  for (const f of files) {
    if (f.startsWith('docs/') && !f.startsWith('docs/zones/')) continue; // спека и ревью — ядро, не зоны
    const owners = ownersOf(fromRepo(f), zones);
    if (owners.length !== 1) errors.push(`[owner] ${f}: ${owners.length ? owners.join(' + ') : 'владельца нет'}`);
  }
  return { errors, files: files.length };
}

const git = (args) => execFileSync('git', args, { cwd: SITE, encoding: 'utf8', maxBuffer: 64 << 20 });

/** Метка заглушки §7.4 «TODO» + «(зона)» — собрана из частей, чтобы гейт «0 меток» не ловил сам скрипт */
const TODO = ['TODO', '('].join('');

/** Сколько меток «TODO + (зона)» ждут зону в чужих файлах и сколько меток в её изменённых */
function todos(zone, head, files) {
  const count = (args) => {
    try {
      return git(['grep', '-c', ...args])
        .split('\n')
        .filter(Boolean)
        .reduce((s, l) => s + Number(l.split(':').pop()), 0);
    } catch {
      return 0; // git grep без совпадений — код 1
    }
  };
  const mine = files.length ? count(['-F', TODO, head, '--', ...files.map((f) => `:/${f}`)]) : 0;
  return { waiting: count(['-F', `${TODO}${zone})`, head, '--', ':/site']), mine };
}

function main(argv) {
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i < 0 ? undefined : argv.splice(i, 2)[1];
  };
  const json = opt('--json');
  const base = opt('--base') ?? 'main';
  const head = opt('--head') ?? 'HEAD';
  const self = argv.includes('--self-test');
  const zone = argv.find((a) => !a.startsWith('--'));
  const zones = loadZones();
  let out;
  if (self) {
    const files = git(['ls-files', '--full-name', ':/']).split('\n').filter(Boolean);
    out = { mode: 'self-test', ...selfTest(files, zones) };
    console.log(`zone-guard --self-test: файлов ${out.files}, зон ${Object.keys(zones).length}`);
  } else if (zone) {
    const raw = git(['diff', '--raw', '--no-renames', '--no-abbrev', `${base}...${head}`]);
    const res = checkDiff(zone, parseRaw(raw), zones, loadGenerated());
    out = { mode: 'zone', zone, base, head, ...res, todo: todos(zone, head, res.files) };
    console.log(
      `zone-guard ${zone}: ${base}...${head} — файлов ${res.files.length}; меток TODO в своих ${out.todo.mine}; ждут зону ${out.todo.waiting}`,
    );
    for (const g of res.generated) console.log(`  · [gen] ${g}: генерируемое (D108) — воспроизводимость проверит prebuild`);
  } else {
    console.error('usage: node scripts/zone-guard.mjs <zone> [--base main] [--head HEAD] | --self-test [--json file]');
    return 2;
  }
  for (const e of out.errors) console.log(`  ✗ ${e}`);
  console.log(out.errors.length ? `✗ нарушений: ${out.errors.length}` : '✓ чисто');
  if (json) writeFileSync(json, JSON.stringify(out, null, 2));
  return out.errors.length ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
