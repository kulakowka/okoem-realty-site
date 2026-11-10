#!/usr/bin/env node
// Посадочные T05, T05t, T16 по порогам D94 → site/seo/landings.json (формат — 50 §50.4; по списку content пишет тексты).
// Эпоха файла — эпоха публикации: seo/epoch.lock (re-anchor, D7), без него — ANCHOR 2026-11-01 (D94).
//   node scripts/catalog/landings.mjs                     пересчитать на эпохе публикации
//   node scripts/catalog/landings.mjs --epoch YYYY-MM-DD  пересчитать на эпохе re-anchor (до записи epoch.lock)
//   node scripts/catalog/landings.mjs --check             prebuild: 1) файл = расчёт на эпохе публикации (воспроизводим);
//        2) пути посадочных на эпохе сборки (LEGEND_EPOCH; в open/prod — lock) = файлу: опубликованная посадочная
//        с лотами меньше порога D94 — ошибка в любой сборке; прочее расхождение в публикационной сборке (open/prod
//        вне audit) — ошибка «нужен re-anchor», в verify, зонах и closed — предупреждение
// Коды выхода: 0 — ок, 1 — файл устарел или гейт, 2 — кривой вход (аргумент, LEGEND_EPOCH, lock), одной строкой.
// Каталог site/ — OKOEM_SITE_DIR, иначе от файла скрипта; файл, lock и эпоха сборки читаются из одного места.
// Расчёт — lib/catalog/indexes.ts → landings(); scripts/seo/landings.mjs (core) читает тот же.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { isPublication, landingsAt, landingsDrift, landingsGate, siteEpochs } from './landings-drift.ts';

const HOME = fileURLToPath(new URL('../..', import.meta.url));
const SITE = process.env.OKOEM_SITE_DIR ?? HOME;
const file = join(SITE, 'seo', 'landings.json');

/** Кривой вход (аргумент, LEGEND_EPOCH, lock) — exit 2 одной строкой, файл не тронут */
const fail = (msg) => {
  console.error(`[landings] ${msg}`);
  process.exit(2);
};
/** Исключение расчёта (epoch(), legendAt() — «нет такой даты», «не ISO-дата») — тоже exit 2, без стека */
const guard = (f) => {
  try {
    return f();
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
};
const argv = process.argv.slice(2);
const known = new Set(['--check', '--epoch']);
for (const [i, a] of argv.entries()) if (!known.has(a) && argv[i - 1] !== '--epoch') fail(`неизвестный аргумент «${a}»`);
const at = argv.includes('--epoch') ? (argv[argv.indexOf('--epoch') + 1] ?? '') : undefined;
// дата — настоящая: 2026-02-30 V8 молча читает как 02.03
const isDay = (s) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN;
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(s);
};
if (at !== undefined && !isDay(at)) fail(`--epoch «${at}» — не дата YYYY-MM-DD`);

const { base: lockOrAnchor, build } = guard(() => siteEpochs(SITE, process.env));
const base = at ?? lockOrAnchor;
if (!isDay(base)) fail(`эпоха публикации «${base}» (seo/epoch.lock) — не дата YYYY-MM-DD`);
if (!isDay(build)) fail(`эпоха сборки «${build}» — не дата YYYY-MM-DD`);
const { pages, near } = guard(() => landingsAt(base));
// строка на посадочную; prettier — конфиг репозитория (и для копии seo/ в OKOEM_SITE_DIR), `--check` = `prettier --check`
const rows = (xs) => xs.map((x) => `    ${JSON.stringify(x)}`).join(',\n');
const raw = `{\n  "v": 1,\n  "epoch": "${base}",\n  "pages": [\n${rows(pages)}\n  ],\n  "near": [\n${rows(near)}\n  ]\n}\n`;
// плагины (astro) JSON не нужны, а prettier ищет их от cwd — из чужого каталога запуск падал бы
const { plugins: _plugins, ...style } = (await resolveConfig(join(HOME, 'seo', 'landings.json'))) ?? {};
const json = await format(raw, { ...style, parser: 'json' });

if (argv.includes('--check')) {
  if (!existsSync(file) || readFileSync(file, 'utf8') !== json) {
    console.error(`[landings] seo/landings.json устарел (эпоха публикации ${base}) — node scripts/catalog/landings.mjs`);
    process.exit(1);
  }
  const drift = build === base ? { added: [], removed: [] } : guard(() => landingsDrift(pages, build));
  const gate = landingsGate({ base, build, drift, publication: isPublication(process.env) });
  if (gate.level === 'error') {
    console.error(gate.lines.join('\n'));
    process.exit(1);
  }
  if (gate.level === 'warn') console.warn(gate.lines.join('\n'));
  console.log(`[landings] ок: ${pages.length} посадочных, ${near.length} у порога; эпоха ${base}, сборка ${build}`);
} else {
  writeFileSync(file, json);
  console.log(
    `[landings] seo/landings.json (${base}): ${pages.length} посадочных (T05 ${pages.filter((p) => p.t !== 'T16').length}, T16 ${pages.filter((p) => p.t === 'T16').length}), у порога ${near.length}`,
  );
}
