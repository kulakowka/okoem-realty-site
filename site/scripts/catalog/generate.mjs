#!/usr/bin/env node
// Генерация каталога (10 §10.10): src/data/catalog/{sg,sl,tz,oy,vl}.json + manifest.json — в git.
// `--check` — сравнить с файлами в git побайтно (prebuild, CI), ничего не писать.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { generate } from './generator.ts';
import { CATALOG_DIR, loadInputs } from './inputs.ts';

const check = process.argv.includes('--check');
const { files, manifest } = generate(loadInputs());

if (check) {
  const stale = Object.keys(files).filter((f) => !existsSync(CATALOG_DIR + f) || readFileSync(CATALOG_DIR + f, 'utf8') !== files[f]);
  if (stale.length) {
    console.error(`[catalog] каталог устарел: ${stale.join(', ')} — запустите node scripts/catalog/generate.mjs`);
    process.exit(1);
  }
  console.log(`[catalog] ок: ${Object.keys(files).length} файлов совпадают с генерацией`);
} else {
  mkdirSync(CATALOG_DIR, { recursive: true });
  for (const [f, s] of Object.entries(files)) writeFileSync(CATALOG_DIR + f, s);
  const lots = Object.values(manifest.counts).reduce((s, c) => s + c.total, 0);
  console.log(`[catalog] записано: ${Object.keys(files).join(', ')} · лотов ${lots}`);
}
