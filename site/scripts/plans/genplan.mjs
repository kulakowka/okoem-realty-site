#!/usr/bin/env node
// Генпланы и схемы локации (10 §10.24) — зона plans: исходники src/lib/plan/{genplan,location}-src.ts → JSON.
//   node scripts/plans/genplan.mjs             записать src/data/genplan/{zk}.json и src/data/location/{id}.json
//   node scripts/plans/genplan.mjs --check     файлы = исходникам (иначе exit 1)
//   node scripts/plans/genplan.mjs --preview   ещё PNG файлов /plans/genplan-*.svg, /plans/lokaciya-*.svg и инлайна
//                                              в .cache/plans/preview/ (глазами, 30 §30.14.2–30.14.3)
// Формат JSON — prettier (lint), сравнение --check — по содержимому.
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { format } from 'prettier';
import { GENPLAN_DIR, LOCATION_DIR } from '../../src/lib/plan/files.ts';
import { buildAll } from '../../src/lib/plan/genplan-src.ts';
import { buildLocations } from '../../src/lib/plan/location-src.ts';

const check = process.argv.includes('--check');
const preview = process.argv.includes('--preview');

const jobs = [
  ...buildAll().map((f) => ({ path: join(GENPLAN_DIR, `${f.zk}.json`), data: f })),
  ...buildLocations().map((f) => ({ path: join(LOCATION_DIR, `${f.id}.json`), data: f })),
];
let stale = 0;
for (const { path, data } of jobs) {
  const have = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  const same = isDeepStrictEqual(have, JSON.parse(JSON.stringify(data)));
  if (check) {
    if (!same) {
      stale++;
      console.error(`✗ ${path.replace(/^.*\/src\//, 'src/')} устарел`);
    }
    continue;
  }
  if (!same) {
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, await format(JSON.stringify(data), { parser: 'json', printWidth: 140 }));
  }
  console.log(`${same ? '=' : '→'} ${path.replace(/^.*\/src\//, 'src/')}`);
}
if (check) {
  if (stale) {
    console.error('  node scripts/plans/genplan.mjs — пересобрать');
    process.exit(1);
  }
  console.log(`✓ genplan --check: ${jobs.length} файлов`);
}

if (preview) {
  const { rasterize } = await import('../../src/lib/plan/png.ts');
  const { genplanFileRefs, genplanSvg } = await import('../../src/lib/plan/genplan.ts');
  const { locationSvg, LOCATION_IDS } = await import('../../src/lib/plan/location.ts');
  const dir = join(process.cwd(), '.cache', 'plans', 'preview');
  mkdirSync(dir, { recursive: true });
  for (const r of genplanFileRefs()) {
    const svg = genplanSvg(r.zk, { mode: 'file', ...(r.highlight ? { highlight: r.highlight } : {}) });
    writeFileSync(join(dir, `${r.file}.png`), rasterize(svg, 1200));
  }
  for (const id of LOCATION_IDS) writeFileSync(join(dir, `lokaciya-${id}.png`), rasterize(locationSvg(id, { mode: 'file' }), 1200));
  console.log(`PNG → ${dir}`);
}
