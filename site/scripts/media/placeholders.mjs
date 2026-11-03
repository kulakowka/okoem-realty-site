#!/usr/bin/env node
// Весовые плейсхолдеры (90 §90.15.5, D95 п. 5, D118). usage (из site/):
//   node scripts/media/placeholders.mjs            prebuild: JPEG для записей `placeholder: true` манифеста сайта →
//                                                  .cache/media-ph/ (σ шума — бисекцией до бюджета AVIF ±10 %); кропы
//                                                  плейсхолдеров режет следом import-media.mjs --crops
//   node scripts/media/placeholders.mjs --init [id…]  записи плейсхолдеров для позиций шот-листа без кадра; без id —
//                                                  все публикуемые, кроме принятого решения «без кадра» (missing[] факта)
// Импорт кадра (import-media --import) заменяет записи плейсхолдера: src → мастер, placeholder: false.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { bisectSigma, masterId, phCell, phControl, phPixels, placeholderRecords, SKIP_KINDS } from './lib.ts';
import { OUT, SITE, serialize } from './import-media.mjs';

const REPO = join(SITE, '..');
const SHOTLIST = join(REPO, 'docs/spec/media-shotlist.json');
const FACT = join(REPO, 'media/manifest.json');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** JPEG плейсхолдера и вес его AVIF на контрольной ширине */
async function draw(id, r, sigma) {
  const c = phControl(r.kind);
  const cell = phCell(r.w, c.width);
  const jpeg = await sharp(Buffer.from(phPixels(r.w, r.h, r.dominant, sigma, id, cell)), { raw: { width: r.w, height: r.h, channels: 3 } })
    .jpeg({ quality: 85, chromaSubsampling: '4:4:4' })
    .toBuffer();
  const avif = await sharp(jpeg).resize({ width: c.width }).avif({ quality: c.q }).toBuffer();
  return { jpeg, kb: avif.length / 1024 };
}

async function prebuild() {
  if (!existsSync(OUT)) return 0;
  const site = readJson(OUT);
  let n = 0;
  for (const [id, r] of Object.entries(site)) {
    if (id.includes('~') || !r.placeholder || existsSync(join(SITE, r.src))) continue;
    const tried = new Map();
    const weigh = async (s) => {
      const d = await draw(id, r, s);
      tried.set(s, d);
      return d.kb;
    };
    const { sigma, kb } = await bisectSigma(weigh, phControl(r.kind).kb);
    const { jpeg } = tried.get(sigma);
    console.log(`  · ${id}: σ ${sigma}, AVIF ${phControl(r.kind).width}w ${kb.toFixed(1)} КБ`);
    const abs = join(SITE, r.src);
    mkdirSync(dirname(abs), { recursive: true });
    const tmp = `${abs}.${process.pid}.tmp`;
    writeFileSync(tmp, jpeg);
    renameSync(tmp, abs); // кеш общий для worktree
    n++;
  }
  if (n) console.log(`[placeholders] ${n} → .cache/media-ph/`);
  return 0;
}

async function init(ids) {
  const shots = readJson(SHOTLIST);
  const site = existsSync(OUT) ? readJson(OUT) : {};
  const decided = new Set((existsSync(FACT) ? (readJson(FACT).missing ?? []) : []).map((m) => m.id));
  const have = new Set(Object.keys(site).map(masterId));
  const todo = shots.filter((s) => !SKIP_KINDS.has(s.kind) && !have.has(s.id) && (ids.length ? ids.includes(s.id) : !decided.has(s.id)));
  for (const s of todo) for (const [k, r] of placeholderRecords(s)) site[k] = r;
  writeFileSync(OUT, await serialize(site));
  console.log(`[placeholders] --init: позиций ${todo.length}${todo.length ? ` (${todo.map((s) => s.id).join(', ')})` : ''}`);
  return 0;
}

async function main(argv) {
  if (argv.includes('--init')) return init(argv.filter((a) => !a.startsWith('--')));
  return prebuild();
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
