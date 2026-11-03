#!/usr/bin/env node
// Весовые плейсхолдеры фикстуры манифеста (D95 п. 5, D118) — до src/data/media-manifest.json зоны media.
// TODO(media): удалить вместе с src/lib/media.fixture.json, когда придёт манифест и scripts/media/placeholders.mjs
// (бисекция σ по AVIF до бюджета пресета, 90 §90.15.5).
//   node scripts/ph-stub.mjs           prebuild: фикстура = шот-лист (иначе exit 1), JPEG мастеров и кропов → .cache/media-ph/
//   node scripts/ph-stub.mjs --write   фикстура src/lib/media.fixture.json из docs/spec/media-shotlist.json
// Кадр — каждая позиция шот-листа, кроме сцены, бордов, рам и видео (в site/ не попадают, 90 §90.15.1); кроп — id
// `{id}~{suffix}` по `crops` с боксом 90 §90.15.3. Мастер — градиент от доминантного цвета + шум σ 6 (seed = id),
// кроп режется из мастера; запись атомарная (tmp + rename): зоны делят .cache/media-ph симлинком (60 §60.18).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE = join(root, 'src/lib/media.fixture.json');
const SHOTLIST = join(root, '../docs/spec/media-shotlist.json');

/** Размер мастера по пропорции шот-листа (90 §90.15.3; 4:5 — vl-DET) */
export const MASTER = { '16:9': [2560, 1429], '3:2': [2528, 1696], '4:5': [1856, 2304], '1:1': [2048, 2048] };
const RATIO = {
  '21x9': 21 / 9,
  '5x3': 5 / 3,
  '16x9': 16 / 9,
  '3x2': 3 / 2,
  '4x3': 4 / 3,
  '1x1': 1,
  '4x5': 4 / 5,
  m115: 1.15,
  og: 1200 / 630,
};
const SKIP = new Set(['scene', 'board', 'frame', 'video']);
/** Доминантный цвет: фасад — по ЖК, интерьер, вид (90 §90.15.5), прочее — фасад ЖК */
const FACADE = { sg: '#6F826F', sl: '#A08A73', tz: '#7E95A0', oy: '#7F8C6E', vl: '#8A9A7B' };
const INTERIOR = new Set(['int', 'fin', 'lobby', 'amen']);
const dominant = (kind, zhk) => (INTERIOR.has(kind) ? '#D9CFC0' : kind === 'view' ? '#9FB3B8' : (FACADE[zhk] ?? '#8A9A7B'));

/**
 * Бокс кропа {x, y, w, h} из мастера W × H (90 §90.15.3): по фокусу; у win-* — фиксированный; ~16x9 у 16:9 — мастер
 * @param {number} W @param {number} H @param {string} suffix @param {[number, number]} focus
 */
export function cropBox(W, H, suffix, [fx, fy] = [0.5, 0.5]) {
  const win = suffix.startsWith('win-');
  const key = win ? suffix.slice(4) : suffix;
  const r = RATIO[key];
  if (!r) throw new Error(`ph-stub: неизвестный кроп ~${suffix}`);
  if (Math.abs(W / H - r) < 0.02) return { x: 0, y: 0, w: W, h: H };
  if (suffix === 'og' && W === 2560 && H === 1429) return { x: 0, y: Math.round((H - 1340) / 2), w: 2560, h: 1340 }; // таблица 90
  const [w, h] = W / H > r ? [Math.round(H * r), H] : [W, Math.round(W / r)];
  const clamp = (v, max) => Math.min(Math.max(v, 0), max);
  if (win && key === '21x9') return { x: 0, y: clamp(Math.round(0.116 * H), H - h), w, h }; // полоса y 11,6–88,4 %
  if (win && key === '3x2') return { x: clamp(Math.round(0.58 * W - w / 2), W - w), y: 0, w, h }; // центр x 0,58
  if (win && key === '4x5') return { x: W - w, y: 0, w, h }; // по правому краю
  return { x: clamp(Math.round(fx * W - w / 2), W - w), y: clamp(Math.round(fy * H - h / 2), H - h), w, h };
}

const pct = (v) => `${Math.round(v * 100)}%`;
/** Фикстура из шот-листа: {id | id~suffix: запись манифеста §7.3 А5 с placeholder: true}, ключи по порядку */
export function fixtureOf(shots) {
  const out = {};
  for (const s of shots) {
    if (SKIP.has(s.kind)) continue;
    const size = MASTER[s.ratio];
    if (!size) throw new Error(`ph-stub: ${s.id} — нет мастера для ${s.ratio}`);
    const [w, h] = size;
    const focus = s.focus ?? [0.5, 0.5];
    const base = {
      ai: true,
      alt: s.alt,
      ...(s.caption ? { caption: s.caption } : {}),
      dominant: dominant(s.kind, s.zhk),
      focus: `${pct(focus[0])} ${pct(focus[1])}`,
      ...(s.horizonY != null ? { horizonY: s.horizonY } : {}),
      kind: s.kind,
      placeholder: true,
      zhk: s.zhk ?? null,
    };
    out[s.id] = { ...base, src: `.cache/media-ph/${s.id}.jpg`, w, h };
    for (const c of s.crops ?? []) {
      const b = cropBox(w, h, c, focus);
      out[`${s.id}~${c}`] = { ...base, src: `.cache/media-ph/${s.id}~${c}.jpg`, w: b.w, h: b.h };
    }
  }
  return Object.fromEntries(
    Object.keys(out)
      .sort()
      .map((k) => [k, Object.fromEntries(Object.entries(out[k]).sort())]),
  );
}
const serialize = (f) => `${JSON.stringify(f, null, 2)}\n`;

/** mulberry32 от строки: детерминированный шум, один и тот же файл на каждой сборке */
function rng(seed) {
  let a = [...seed].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0, 1779033703);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Нормальное распределение (Бокс — Мюллер) */
const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

async function atomic(out, pipeline) {
  mkdirSync(dirname(out), { recursive: true });
  const tmp = `${out}.${process.pid}.tmp`;
  await pipeline.jpeg({ quality: 85 }).toFile(tmp);
  renameSync(tmp, out); // запись атомарная: зоны делят .cache
}
async function master(id, { w, h, dominant: dom }) {
  const [R, G, B] = [1, 3, 5].map((i) => parseInt(dom.slice(i, i + 2), 16));
  const r = rng(id);
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const k = 0.78 + 0.44 * (y / h); // небо светлее, земля темнее
    for (let x = 0; x < w; x++) {
      const n = gauss(r) * 6;
      const i = (y * w + x) * 3;
      buf[i] = Math.max(0, Math.min(255, R * k + n));
      buf[i + 1] = Math.max(0, Math.min(255, G * k + n));
      buf[i + 2] = Math.max(0, Math.min(255, B * k + n));
    }
  }
  await atomic(join(root, `.cache/media-ph/${id}.jpg`), sharp(buf, { raw: { width: w, height: h, channels: 3 } }));
}

async function main(argv) {
  if (argv.includes('--write')) {
    writeFileSync(FIXTURE, serialize(fixtureOf(JSON.parse(readFileSync(SHOTLIST, 'utf8')))));
    console.log(`ph-stub: ${FIXTURE.slice(root.length)} — из шот-листа`);
    return 0;
  }
  if (existsSync(join(root, 'src/data/media-manifest.json'))) return 0; // манифест media — плейсхолдеры его
  const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  if (existsSync(SHOTLIST) && serialize(fixtureOf(JSON.parse(readFileSync(SHOTLIST, 'utf8')))) !== serialize(fixture)) {
    console.error('ph-stub: src/lib/media.fixture.json ≠ шот-лист — npm run media:stub');
    return 1;
  }
  const shots = existsSync(SHOTLIST) ? JSON.parse(readFileSync(SHOTLIST, 'utf8')) : [];
  const focusOf = new Map(shots.map((s) => [s.id, s.focus ?? [0.5, 0.5]]));
  let n = 0;
  for (const [id, f] of Object.entries(fixture)) {
    if (id.includes('~') || !f.placeholder || existsSync(join(root, f.src))) continue;
    await master(id, f);
    n++;
  }
  for (const [key, f] of Object.entries(fixture)) {
    if (!key.includes('~') || !f.placeholder || existsSync(join(root, f.src))) continue;
    const [id, suffix] = key.split('~');
    const m = fixture[id];
    const b = cropBox(m.w, m.h, suffix, focusOf.get(id));
    await atomic(join(root, f.src), sharp(join(root, m.src)).extract({ left: b.x, top: b.y, width: b.w, height: b.h }));
    n++;
  }
  if (n) console.log(`ph-stub: плейсхолдеров ${n}`);
  return 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
