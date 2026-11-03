#!/usr/bin/env node
// Посадочные T05, T05t, T16 по порогам D94 → site/seo/landings.json (формат — 50 §50.4; по списку content пишет тексты).
// Эпоха файла — эпоха публикации: seo/epoch.lock (re-anchor, D7), без него — ANCHOR 2026-11-01 (D94).
//   node scripts/catalog/landings.mjs                     пересчитать на эпохе публикации
//   node scripts/catalog/landings.mjs --epoch YYYY-MM-DD  пересчитать на эпохе re-anchor (до записи epoch.lock)
//   node scripts/catalog/landings.mjs --check             prebuild: 1) файл = расчёт на эпохе публикации (воспроизводим);
//        2) на эпохе сборки (LEGEND_EPOCH; в open/prod — lock) пути посадочных те же, иначе ошибка «нужен re-anchor»
// Расчёт — lib/catalog/indexes.ts → landings(); scripts/seo/landings.mjs (core) читает тот же.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { ANCHOR, epoch } from '../../src/lib/legend.ts';
import { landingsAt, landingsDrift } from './landings-drift.ts';

const file = fileURLToPath(new URL('../../seo/landings.json', import.meta.url));
const lock = fileURLToPath(new URL('../../seo/epoch.lock', import.meta.url));
const argv = process.argv.slice(2);
const at = argv.includes('--epoch') ? argv[argv.indexOf('--epoch') + 1] : undefined;
if (at !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(at)) {
  console.error(`[landings] --epoch «${at ?? ''}» — не YYYY-MM-DD`);
  process.exit(2);
}
const base = at ?? (existsSync(lock) ? readFileSync(lock, 'utf8').trim() : ANCHOR);
const { pages, near } = landingsAt(base);
// строка на посадочную; prettier — тот же, что у репозитория, чтобы `--check` и `prettier --check` совпадали
const rows = (xs) => xs.map((x) => `    ${JSON.stringify(x)}`).join(',\n');
const raw = `{\n  "v": 1,\n  "epoch": "${base}",\n  "pages": [\n${rows(pages)}\n  ],\n  "near": [\n${rows(near)}\n  ]\n}\n`;
const json = await format(raw, { ...(await resolveConfig(file)), parser: 'json' });

if (argv.includes('--check')) {
  if (!existsSync(file) || readFileSync(file, 'utf8') !== json) {
    console.error(`[landings] seo/landings.json устарел (эпоха публикации ${base}) — node scripts/catalog/landings.mjs`);
    process.exit(1);
  }
  const build = epoch();
  const drift = build === base ? { added: [], removed: [] } : landingsDrift(pages, build);
  if (drift.added.length || drift.removed.length) {
    console.error(
      [
        `[landings] на эпохе сборки ${build} посадочные D94 не те, что опубликованы в seo/landings.json (${base}):`,
        ...drift.removed.map((p) => `  − ${p} — не проходит D94`),
        ...drift.added.map((p) => `  + ${p} — проходит, но не опубликована`),
        `нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch ${build}, scripts/seo/epoch.mjs --write ${build} --apply,`,
        '  seo-lock --write и тексты content — одним коммитом «re-anchor»',
      ].join('\n'),
    );
    process.exit(1);
  }
  console.log(`[landings] ок: ${pages.length} посадочных, ${near.length} у порога; эпоха ${base}, сборка ${build}`);
} else {
  writeFileSync(file, json);
  console.log(
    `[landings] seo/landings.json (${base}): ${pages.length} посадочных (T05 ${pages.filter((p) => p.t !== 'T16').length}, T16 ${pages.filter((p) => p.t === 'T16').length}), у порога ${near.length}`,
  );
}
