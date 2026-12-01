#!/usr/bin/env node
// Иконки и фавиконы (30 §30.15, §30.16.2, D77; 0 кр.). usage (из site/):
//   node scripts/media/build-icons.mjs           спрайт src/assets/media/icons.svg (96 символов) + фавиконы и
//                                                site.webmanifest в public/ из знака core (brand/mark.svg)
//   node scripts/media/build-icons.mjs --sync    79 файлов Lucide из lucide-static@1.66.0 как есть → src/assets/media/icons/
//   node scripts/media/build-icons.mjs --check   то же без записи: exit 1, если файлы в git отстали от источников
// Растр — resvg (как у OG и планов): детерминирован, без системных шрифтов.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { ICON_GROUPS, ICONS, INLINE, INLINE_MAX, LUCIDE_VERSION, SPRITE_MAX_BR, buildSprite, sourceOf, symbolsOf } from './icons.ts';
import { faviconSvg, hintSmall, icoOf, markIcon, webmanifest } from './brand.ts';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ICON_DIR = join(SITE, 'src/assets/media/icons');
const SPRITE = join(SITE, 'src/assets/media/icons.svg');
const LUCIDE = join(SITE, 'node_modules/lucide-static');
const MARK = join(SITE, 'src/components/ui/brand/mark.svg');
const PUB = join(SITE, 'public');
const args = process.argv.slice(2);
const check = args.includes('--check');

const tokens = JSON.parse(readFileSync(join(SITE, 'src/data/tokens.json'), 'utf8'));
const color = (name) => tokens.color[name] ?? fail(`нет цвета ${name} в tokens.json`);

function fail(msg) {
  console.error(`✗ build-icons: ${msg}`);
  process.exit(1);
}

/** Запись только при изменении (tmp + rename); в --check — список отставших файлов */
const stale = [];
function put(file, data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (existsSync(file) && readFileSync(file).equals(buf)) return;
  if (check) return void stale.push(file.slice(SITE.length + 1));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, buf);
  renameSync(`${file}.tmp`, file);
}

if (args.includes('--sync')) {
  const version = JSON.parse(readFileSync(join(LUCIDE, 'package.json'), 'utf8')).version;
  if (version !== LUCIDE_VERSION) fail(`lucide-static ${version} ≠ ${LUCIDE_VERSION} (30 §30.15)`);
  const names = ICONS.filter((n) => sourceOf(n) === 'lucide');
  for (const n of names) copyFileSync(join(LUCIDE, 'icons', `${n}.svg`), join(ICON_DIR, `${n}.svg`));
  console.log(`✓ Lucide ${version}: ${names.length} файлов → src/assets/media/icons/`);
  process.exit(0);
}

// ── спрайт ──
const files = new Map(
  readdirSync(ICON_DIR)
    .filter((f) => f.endsWith('.svg'))
    .map((f) => [f.slice(0, -4), readFileSync(join(ICON_DIR, f), 'utf8')]),
);
let sprite;
try {
  sprite = buildSprite(files);
} catch (e) {
  fail(e.message);
}
const br = brotliCompressSync(sprite, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
if (br > SPRITE_MAX_BR) fail(`спрайт ${(br / 1024).toFixed(1)} КБ br > 12 (30 §30.15)`);
const symbols = symbolsOf(sprite);
const inline = INLINE.reduce((s, n) => s + (symbols.get(n)?.length ?? 0), 0);
if (inline > INLINE_MAX) fail(`инлайн 1Э ${inline} Б > 1,5 КБ (D77)`);
put(SPRITE, sprite);

// ── фавиконы и манифест (30 §30.16.2) ──
const mark = readFileSync(MARK, 'utf8');
const ink = color('pine-700');
const paper = color('chalk-50');
const png = (svg, size) =>
  Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } }).render().asPng());
/** Иконка на фоне — RGB без альфа-канала (apple-touch «без прозрачности», 30 §30.16.2) */
const opaque = (svg, size) => sharp(png(svg, size)).removeAlpha().png({ compressionLevel: 9, palette: false }).toBuffer();
const tile = (share) => ({ fg: paper, bg: ink, share });

put(join(PUB, 'favicon.svg'), faviconSvg(mark, ink, paper));
// 16 px — с хинтингом кольца, 32 px — знак как есть; фон прозрачный
const ico = (size) => png(markIcon(size <= 16 ? hintSmall(mark) : mark, { fg: ink, share: 1 }), size);
put(join(PUB, 'favicon.ico'), icoOf([16, 32].map((size) => ({ size, png: ico(size) }))));
put(join(PUB, 'favicon-120.png'), await opaque(markIcon(mark, { fg: ink, bg: paper, share: 0.72 }), 120));
put(join(PUB, 'apple-touch-icon.png'), await opaque(markIcon(mark, tile(0.6)), 180));
put(join(PUB, 'icon-192.png'), await opaque(markIcon(mark, tile(0.6)), 192));
put(join(PUB, 'icon-512.png'), await opaque(markIcon(mark, tile(0.6)), 512));
// maskable: знак 50 % — внутри круга безопасной зоны 80 %
put(join(PUB, 'icon-maskable-512.png'), await opaque(markIcon(mark, tile(0.5)), 512));
put(join(PUB, 'site.webmanifest'), webmanifest(paper));

const sha = createHash('sha256').update(sprite).digest('hex').slice(0, 8);
if (check && stale.length) fail(`отстали от источников: ${stale.join(', ')} — запустите без --check`);
const counts = Object.entries(ICON_GROUPS)
  .map(([g, l]) => `${g} ${l.length}`)
  .join(' · ');
console.log(
  `✓ спрайт ${symbols.size} символов (${counts}), ${(sprite.length / 1024).toFixed(1)} КБ / ${(br / 1024).toFixed(1)} КБ br, ` +
    `инлайн 1Э ${inline} Б, sha ${sha}; фавиконы и site.webmanifest — public/${check ? ' (проверка)' : ''}`,
);
