#!/usr/bin/env node
// Посадочные T05, T05t, T16 по порогам D94 на эталонной эпохе 2026-11-01 → site/seo/landings.json (владелец файла — core,
// формат — 50 §50.4; по списку content пишет тексты). `--check` — сравнить с файлом в git. Вход scripts/seo/landings.mjs
// (core) — этот же расчёт: lib/catalog/indexes.ts → landings().
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { landings } from '../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';

const file = fileURLToPath(new URL('../../seo/landings.json', import.meta.url));
const { pages, near } = landings(loadCatalog(legendAt(ANCHOR)));
// строка на посадочную; prettier — тот же, что у репозитория, чтобы `--check` и `prettier --check` совпадали
const rows = (xs) => xs.map((x) => `    ${JSON.stringify(x)}`).join(',\n');
const raw = `{\n  "v": 1,\n  "epoch": "${ANCHOR}",\n  "pages": [\n${rows(pages)}\n  ],\n  "near": [\n${rows(near)}\n  ]\n}\n`;
const json = await format(raw, { ...(await resolveConfig(file)), parser: 'json' });

if (process.argv.includes('--check')) {
  if (!existsSync(file) || readFileSync(file, 'utf8') !== json) {
    console.error('[landings] seo/landings.json устарел — node scripts/catalog/landings.mjs');
    process.exit(1);
  }
  console.log(`[landings] ок: ${pages.length} посадочных, ${near.length} у порога`);
} else {
  writeFileSync(file, json);
  console.log(
    `[landings] seo/landings.json: ${pages.length} посадочных (T05 ${pages.filter((p) => p.t !== 'T16').length}, T16 ${pages.filter((p) => p.t === 'T16').length}), у порога ${near.length}`,
  );
}
