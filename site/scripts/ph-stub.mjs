#!/usr/bin/env node
// Весовые плейсхолдеры фикстуры (D95 п. 5) — временно, до scripts/media/placeholders.mjs.
// TODO(media): удалить вместе с src/lib/media.fixture.json, когда придёт src/data/media-manifest.json.
// Градиент от доминантного цвета + шум σ 6 (seed = id), размер записи манифеста; имя — .cache/media-ph/{id}.jpg.
// Бисекции σ до бюджета пресета здесь нет — она в placeholders.mjs (60 §60.9).
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(join(root, 'src/data/media-manifest.json'))) process.exit(0); // манифест media — плейсхолдеры его
const fixture = JSON.parse(readFileSync(join(root, 'src/lib/media.fixture.json'), 'utf8'));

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

async function make(id, { w, h, dominant = '#8A9A7B', src }) {
  const out = join(root, src);
  if (existsSync(out)) return false;
  mkdirSync(dirname(out), { recursive: true });
  const [R, G, B] = [1, 3, 5].map((i) => parseInt(dominant.slice(i, i + 2), 16));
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
  const tmp = `${out}.${process.pid}.tmp`;
  await sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    .jpeg({ quality: 85 })
    .toFile(tmp);
  renameSync(tmp, out); // запись атомарная: зоны делят .cache
  return true;
}

let n = 0;
for (const [id, frame] of Object.entries(fixture)) if (frame.placeholder && (await make(id, frame))) n++;
if (n) console.log(`ph-stub: плейсхолдеров ${n}`);
