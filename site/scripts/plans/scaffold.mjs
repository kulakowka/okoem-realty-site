#!/usr/bin/env node
// Черновики планировок по мастеру kLayout (D75, 10 §10.7) — зона plans.
//   node scripts/plans/scaffold.mjs                 отчёт по всем 43: Σ, жилая, кухня к целям, замечания компиляции
//   node scripts/plans/scaffold.mjs L05 L23 --write  записать src/data/plans/{id}.json (существующий — только при
//                                                   оверрайде или --force; эталон L03 без оверрайда не трогается)
//   node scripts/plans/scaffold.mjs --check          у планировок с оверрайдом файл = мастер + оверрайд (воспроизводимость)
//   node scripts/plans/scaffold.mjs L05 --preview    PNG миниатюры, инлайна и PNG-файла в .cache/plans/preview/
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAYOUTS } from '../../src/data/catalog.config.ts';
import { checkPlan, planAreas } from '../../src/lib/plan/check.ts';
import { PLANS_DIR, overrideIds, planIds, readOverride, readPlan } from '../../src/lib/plan/files.ts';
import { rasterize, renderPng } from '../../src/lib/plan/png.ts';
import { renderPlan } from '../../src/lib/plan/render.ts';
import { scaffold } from '../../src/lib/plan/scaffold.ts';
import { serializePlan } from '../../src/lib/plan/serialize.ts';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const named = args.filter((a) => /^[LT]\d{2}$/.test(a));
const ids = named.length ? named : Object.keys(LAYOUTS);
const site = fileURLToPath(new URL('../../', import.meta.url));
const pct = (v, t) => (t ? `${((100 * (v - t)) / t).toFixed(1).padStart(5)} %` : '      ');

if (flag('--check')) {
  let bad = 0;
  for (const id of overrideIds()) {
    const draft = scaffold(LAYOUTS[id], readOverride(id));
    const want = serializePlan(draft.file);
    const path = join(PLANS_DIR, `${id}.json`);
    const have = existsSync(path) ? readFileSync(path, 'utf8') : '';
    if (have !== want) {
      bad++;
      console.error(`✗ ${id}: plans/${id}.json ≠ мастер + оверрайд — node scripts/plans/scaffold.mjs ${id} --write`);
    }
  }
  if (bad) process.exit(1);
  console.log(`✓ scaffold --check: ${overrideIds().length} планировок воспроизводимы`);
  process.exit(0);
}

let failed = 0;
for (const id of ids) {
  const l = LAYOUTS[id];
  if (!l) {
    console.error(`нет ${id} в LAYOUTS`);
    process.exit(1);
  }
  const ov = readOverride(id);
  const hand = planIds().includes(id) && !ov;
  const draft = hand ? null : scaffold(l, ov);
  const file = draft ? draft.file : readPlan(id);
  const a = planAreas(file);
  const errors = checkPlan(file, l);
  const k = l.target.kitchen;
  console.log(
    `${id} ${l.kLayout.padEnd(10)} Σ ${a.sum.toFixed(2).padStart(7)} / ${String(l.areaNominal).padEnd(5)} · жилая ${a.living.toFixed(2).padStart(6)} ${pct(a.living, l.target.living)} · кухня ${(a.kitchen ?? 0).toFixed(2).padStart(5)} ${pct(a.kitchen ?? 0, k)} · ${file.levels[0].outline[2].join('×')}${hand ? ' · эталон' : ov ? ' · оверрайд' : ''}${errors.length ? ` · ${errors.length} замеч.` : ' ✓'}`,
  );
  if (errors.length && (named.length || flag('--verbose'))) for (const e of [...(draft?.issues ?? []), ...errors]) console.log(`    ${e}`);
  if (errors.length) failed++;
  if (flag('--write') && draft) {
    const path = join(PLANS_DIR, `${id}.json`);
    if (existsSync(path) && !ov && !flag('--force')) console.log(`    пропуск: ${path} есть, оверрайда нет (--force — перезаписать)`);
    else {
      writeFileSync(path, serializePlan(draft.file));
      console.log(`    → src/data/plans/${id}.json`);
    }
  }
  if (flag('--preview')) {
    const dir = join(site, '.cache', 'plans', 'preview');
    mkdirSync(dir, { recursive: true });
    // инлайн красит CSS — его смотрят на витрине /dev/plans/; здесь — файлы
    writeFileSync(join(dir, `${id}-thumb.png`), rasterize(renderPlan(file, { mode: 'thumb' }), 480));
    writeFileSync(join(dir, `${id}.png`), renderPng(file));
    if (flag('--mirror')) writeFileSync(join(dir, `${id}-m.png`), renderPng(file, true));
    console.log(`    превью → .cache/plans/preview/${id}*.png`);
  }
}
console.log(failed ? `${failed} из ${ids.length} с замечаниями` : `✓ ${ids.length} без замечаний`);
