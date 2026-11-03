#!/usr/bin/env node
// Площади из геометрии → src/data/plans/derived.json (D75, 10 §10.7) — зона plans; шаг prebuild 2 (60 §60.6).
//   node scripts/plans/derive.mjs           проверить все src/data/plans/{id}.json (plan.test) и записать derived.json
//   node scripts/plans/derive.mjs --check   derived.json = геометрии, иначе exit 1 (CI, prebuild)
// После записи — генератор каталога: node scripts/catalog/generate.mjs && node scripts/catalog/landings.mjs (data).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { LAYOUTS } from '../../src/data/catalog.config.ts';
import { checkPlan } from '../../src/lib/plan/check.ts';
import { deriveAll, serializeDerived } from '../../src/lib/plan/derive.ts';
import { DERIVED_FILE, planIds, readPlan } from '../../src/lib/plan/files.ts';

const check = process.argv.includes('--check');
const files = planIds().map((id) => readPlan(id));
const errors = files.flatMap((f) => (LAYOUTS[f.layoutId] ? checkPlan(f, LAYOUTS[f.layoutId]) : [`${f.layoutId}: нет в LAYOUTS`]));
if (errors.length) {
  console.error(`✗ геометрия планов (${errors.length}):\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
const text = serializeDerived(deriveAll(files, LAYOUTS));
const have = existsSync(DERIVED_FILE) ? readFileSync(DERIVED_FILE, 'utf8') : '';
if (check) {
  if (have !== text) {
    console.error('✗ src/data/plans/derived.json устарел — node scripts/plans/derive.mjs, затем генератор каталога');
    process.exit(1);
  }
  console.log(`✓ derive --check: ${files.length} планировок`);
} else {
  if (have !== text) writeFileSync(DERIVED_FILE, text);
  console.log(`${have === text ? '=' : '→'} src/data/plans/derived.json: ${files.map((f) => f.layoutId).join(', ')}`);
}
