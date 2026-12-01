#!/usr/bin/env node
// OG-картинки (D62, 30 §30.16.3, 90 §90.15.8; 0 кр.). usage (из site/):
//   node scripts/media/make-og.mjs            10 файлов public/og/*.jpg 1200 × 630, JPEG q82 ≤ 120 КБ
//   node scripts/media/make-og.mjs --cached   шаг prebuild: пропуск файла, если входы те же (.cache/og/index.json)
// zhk-{slug} × 5 и default — плита chalk-50 x 0–520 и окно кадра {z}-EXT~og 680 × 630 правее (D142 п. 3, бокс 90
// §90.15.3 от мастера по focus); razdel-* × 4 — pine-950.
// Текст — <text> в SVG-слое, resvg с TTF из build-fonts.sh, loadSystemFonts: false (D77). IPTC — у кадров ИИ.
// Раскладка (bbox строк) → .cache/og/og-layout.json для [og] (qa-gates); public/og/ — вне git.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import * as fontkit from 'fontkit';
import sharp from 'sharp';
import { parse } from 'yaml';
import { boxOfRecord, xmpPacket } from './lib.ts';
import { fillShapes, shapesIn } from './retouch.ts';
import {
  OG_FRAME,
  OG_H,
  OG_MAX_BYTES,
  OG_QUALITY,
  OG_W,
  OG_WINDOW,
  adsProblems,
  bboxOf,
  checkLayout,
  layoutRazdel,
  layoutZhk,
  overlaySvg,
  viewBoxSize,
} from './og.ts';
import { DEFAULT_OG, RAZDEL, RAZDEL_NOTE, zhkNotes } from './og.config.mjs';
import { tp } from '../../src/lib/typograf.ts';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(SITE, 'public/og');
const CACHE = join(SITE, '.cache/og');
const cached = process.argv.includes('--cached');
const VERSION = 'og-v2';

const read = (rel) => readFileSync(join(SITE, rel));
const sha = (...parts) => createHash('sha256').update(parts.join('\0')).digest('hex');
function fail(msg) {
  console.error(`✗ make-og: ${msg}`);
  process.exit(1);
}

// ── входы ──
const tokens = JSON.parse(read('src/data/tokens.json'));
const color = (n) => tokens.color[n] ?? fail(`нет цвета ${n}`);
const manifest = JSON.parse(read('src/data/media-manifest.json'));
/** Заливки только в OG из паспорта (`ogRetouch`, ревью r2 P2-1): id кадра → фигуры в долях мастера */
const ogFill = Object.fromEntries(
  JSON.parse(readFileSync(join(SITE, '../media/manifest.json'), 'utf8'))
    .frames.filter((f) => f.ogRetouch?.fill?.length)
    .map((f) => [f.id, f.ogRetouch.fill]),
);
const projects = parse(read('src/data/projects.yaml').toString()).projects;
const FONT_FILES = ['src/assets/fonts/ss4-48-400.ttf', 'src/assets/fonts/onest-500.ttf'];
const wordmarkSrc = read('src/components/ui/brand/wordmark.svg').toString();
const wm = /<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/.exec(wordmarkSrc) ?? fail('brand/wordmark.svg: нет viewBox');
const wordmark = { viewBox: wm[1], body: wm[2].trim() };
const [vbW, vbH] = viewBoxSize(wordmark.viewBox);
if (!(vbW > 0 && vbH > 0)) fail(`brand/wordmark.svg: viewBox «${wordmark.viewBox}» — нет ширины и высоты`);

/** Метрики fontkit: ширина с кернингом, как shaping resvg; вынос — от hhea */
function metrics(file) {
  const f = fontkit.openSync(join(SITE, file));
  return {
    family: f.familyName,
    weight: f['OS/2'].usWeightClass,
    ascent: f.ascent / f.unitsPerEm,
    descent: -f.descent / f.unitsPerEm,
    advance: (text, size) => (f.layout(text).advanceWidth * size) / f.unitsPerEm,
    missing: (text) => [...new Set(text)].filter((ch) => !f.hasGlyphForCodePoint(ch.codePointAt(0))),
  };
}
const fonts = { serif: metrics(FONT_FILES[0]), sans: metrics(FONT_FILES[1]) };
const palette = {
  paper: color('chalk-50'),
  ink: color('ink-900'),
  brand: color('pine-700'),
  muted: color('stone-700'),
  rule: color('stone-600'),
  night: color('pine-950'),
  nightText: color('night-text'),
  nightMuted: color('night-muted'),
  nightRule: color('pine-300'),
};
const accent = (zhk) => color(tokens.zhk[zhk]?.[1] ?? fail(`нет --zhk-fg у ${zhk}`));

// ── задания: 5 zhk, default, 4 razdel ──
const nbspKm = (s) => s.replace(/ км$/, ' км');
const jobs = [
  ...projects.map((p) => ({
    name: `zhk-${p.slug}`,
    frame: OG_FRAME.zhk(p.id),
    og: {
      title: p.name,
      where: nbspKm(`${p.highway} · ${p.kmFromMkad} км`),
      slogan: p.usp[0],
      accent: accent(p.id),
      notes: zhkNotes(p.id),
    },
  })),
  {
    name: 'default',
    frame: OG_FRAME.default,
    og: { title: DEFAULT_OG.title, slogan: DEFAULT_OG.sub(projects.length), accent: palette.brand, notes: zhkNotes('vl') },
  },
  ...Object.entries(RAZDEL).map(([name, title]) => ({ name, title })),
];
if (jobs.length !== 10) fail(`файлов ${jobs.length} ≠ 10 (D62)`);

const fontSha = sha(...FONT_FILES.map((f) => sha(read(f))));
const codeSha = sha(
  ...['scripts/media/og.ts', 'scripts/media/og.config.mjs', 'scripts/media/make-og.mjs', 'scripts/media/retouch.ts'].map((f) => read(f)),
);
const index = cached && existsSync(join(CACHE, 'index.json')) ? JSON.parse(readFileSync(join(CACHE, 'index.json'), 'utf8')) : {};
const layouts = {};
const report = [];
mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });

function render(svg) {
  const r = new Resvg(svg, {
    fitTo: { mode: 'original' },
    font: { fontFiles: FONT_FILES.map((f) => join(SITE, f)), loadSystemFonts: false, defaultFontFamily: fonts.sans.family },
  });
  return Buffer.from(r.render().asPng());
}

/**
 * Окно кадра: бокс кропа `{id}~og` манифеста (90 §90.15.3; сдвиг и масштаб паспорта — из него) — режем от мастера,
 * не из `.cache/media-crops`: make-og не зависит от порядка шагов prebuild → cover 680 × 630 (D142 п. 3)
 */
async function photo(id) {
  const rec = manifest[id] ?? fail(`нет кадра ${id} в media-manifest.json`);
  const crop = manifest[`${id}~og`] ?? fail(`нет кропа ${id}~og в media-manifest.json`);
  if (rec.placeholder) fail(`${id} — плейсхолдер, OG только с настоящим кадром`);
  const b = boxOfRecord(rec, 'og', crop);
  let img = sharp(join(SITE, rec.src)).extract({ left: b.x, top: b.y, width: b.w, height: b.h });
  if (ogFill[id]) {
    // заливка участка до уменьшения (как ретушь при импорте): зерно — от id, повтор даёт те же байты
    const { data, info } = await img.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const raster = { data: Float32Array.from(data), w: info.width, h: info.height, ch: info.channels };
    fillShapes(raster, shapesIn(ogFill[id], rec.w, rec.h, b), `${id}~og`);
    const out = Buffer.from(Uint8ClampedArray.from(raster.data, (v) => Math.round(v)));
    img = sharp(out, { raw: { width: info.width, height: info.height, channels: info.channels } });
  }
  // PNG без потерь до наложения слоя (сырой вход sharp иначе отдаёт сырые байты, JPEG — второй круг сжатия)
  const buf = await img
    .resize(OG_WINDOW.w, OG_WINDOW.h, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
    .png({ compressionLevel: 1 })
    .toBuffer();
  return { rec, buf };
}

for (const job of jobs) {
  const t = (s) => tp(s);
  const layout = job.og
    ? layoutZhk(
        {
          name: job.name,
          ...job.og,
          title: t(job.og.title),
          where: job.og.where && t(job.og.where),
          slogan: t(job.og.slogan),
          notes: job.og.notes.map(t),
        },
        fonts,
        palette,
        vbW / vbH,
      )
    : layoutRazdel(job.name, t(job.title), t(RAZDEL_NOTE), fonts, palette, vbW / vbH);
  const errors = [
    ...checkLayout(layout),
    ...layout.lines.flatMap((l) => adsProblems(l.text).map((p) => `[og] ${job.name}: «${l.text}» — ${p}`)),
  ];
  if (errors.length) fail(errors.join('\n  '));
  layouts[job.name] = { lines: layout.lines.map((l) => ({ text: l.text, ...bboxOf(l) })), wordmark: layout.wordmark };

  const rec = job.frame ? manifest[job.frame] : null;
  const crop = job.frame ? manifest[`${job.frame}~og`] : null;
  const key = sha(
    VERSION,
    codeSha,
    fontSha,
    JSON.stringify(layout),
    wordmarkSrc,
    rec?.sha256 ?? '',
    crop?.src ?? '',
    `${crop?.w}x${crop?.h}`,
    JSON.stringify(job.frame ? (ogFill[job.frame] ?? null) : null),
  );
  const file = join(OUT, `${job.name}.jpg`);
  if (cached && index[job.name] === key && existsSync(file)) {
    report.push(`${job.name} (кеш)`);
    continue;
  }
  const overlay = render(overlaySvg(layout, wordmark));
  const canvas = sharp({ create: { width: OG_W, height: OG_H, channels: 3, background: job.frame ? palette.paper : palette.night } });
  const layers = job.frame
    ? [{ input: (await photo(job.frame)).buf, left: OG_WINDOW.x, top: OG_WINDOW.y }, { input: overlay }]
    : [{ input: overlay }];
  const flat = await canvas.composite(layers).removeAlpha().toColorspace('srgb').png().toBuffer();
  let jpg;
  let q;
  for (q of OG_QUALITY) {
    let s = sharp(flat).jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' });
    // IPTC DigitalSourceType у OG с кадром ИИ (90 §90.15.4, 70 §70.15.3)
    if (rec?.ai) s = s.withXmp(xmpPacket(`okoem og ${job.name} ← ${job.frame} ${rec.sha256.slice(0, 8)} ${VERSION}`));
    jpg = await s.toBuffer();
    if (jpg.length <= OG_MAX_BYTES) break;
  }
  if (jpg.length > OG_MAX_BYTES) fail(`${job.name}: ${(jpg.length / 1024).toFixed(1)} КБ > 120 при q${q}`);
  writeFileSync(`${file}.tmp`, jpg);
  renameSync(`${file}.tmp`, file);
  index[job.name] = key;
  report.push(`${job.name} ${(jpg.length / 1024).toFixed(1)} КБ q${q}`);
}

writeFileSync(join(CACHE, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
writeFileSync(
  join(CACHE, 'og-layout.json'),
  `${JSON.stringify({ safe: { x0: 60, x1: 1140, y0: 45, y1: 585 }, files: layouts }, null, 2)}\n`,
);
console.log(`✓ OG ${jobs.length}: ${report.join(' · ')}`);
