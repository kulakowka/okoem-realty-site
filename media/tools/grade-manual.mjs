#!/usr/bin/env node
// Грейд к цели цвета без клампа гаммы (tools.mjs grade ограничивает гамму 0,85–1,15): каналы — усиления в линейном
// свете (≤ ±3 %, из tools.mjs grade --to), гамма — по L* p50 вручную. Запуск: node grade-manual.mjs <in> <out> <gamma> <gR> <gG> <gB>
import sharp from 'sharp';
const [inp, o, gs, ...gains] = process.argv.slice(2); const gam = Number(gs); const G = gains.map(Number);
if (!o || !gam || G.length !== 3 || G.some((v) => Math.abs(v - 1) > 0.0301)) { console.error('usage: <in> <out> <gamma> <gR> <gG> <gB> (усиления ≤ ±3 %)'); process.exit(1); }
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const out = Buffer.alloc(data.length);
for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = enc(Math.min(1, lin[data[i + k]] * G[k]) ** gam);
await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(o);
console.log(JSON.stringify({ out: o, gamma: gam, gains: G }));
