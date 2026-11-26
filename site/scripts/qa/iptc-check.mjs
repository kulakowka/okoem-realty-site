#!/usr/bin/env node
// IPTC «ИИ» в dist (SPEC §6.5, 70 §70.15.3, 90 §90.15.4, D80): у 100 % растровых кадров с `ai: true` (JPEG, AVIF, WebP, PNG —
// в любой папке dist, в т. ч. постеры V1) и OG с кадром (`og/zhk-*.jpg`, `og/default.jpg`) — XMP-iptcExt:DigitalSourceType =
// …/digitalsourcetype/trainedAlgorithmicMedia; у планов и кадров без `ai` — нет. Пишет метку scripts/media/iptc-dist
// (media, postbuild); здесь — только проверка. XMP берём только из его места в контейнере: JPEG APP1 (ns.adobe.com/xap),
// AVIF — item `mime` application/rdf+xml (iinf/iloc), WebP — чанк `XMP `, PNG — iTXt `XML:com.adobe.xmp`; метка в COM,
// после EOI или в данных — не метка. exiftool не нужен. usage:
//   node scripts/qa/iptc-check.mjs [--dist dist-audit] [--root <site/>] [--json f] [--quiet]   — --root: манифест и
//     iptc-dist другой рабочей копии (прогон по сборкам зон)
// Правила: [iptc] нет метки у кадра ИИ · [iptc-extra] метка у плана или не-ИИ кадра · [iptc-manifest] файл кадра вне
//   манифеста (до интеграции — предупреждение, после — ошибка). До iptc-dist media нарушения — предупреждения «media ещё не
//   сдала iptc-dist».
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { frameOfSrc, loadManifest } from '../lint-ads.mjs';
import {
  Report,
  SITE_DIR,
  cliArgs,
  distMissing,
  finish,
  gateOptions,
  isIntegrated,
  onlyGuard,
  walkDist,
  exitFlushed,
} from '../seo-assert.mjs';

/** Коды iptc-check (--only сверяется с ними) */
export const CODES = ['iptc', 'iptc-extra', 'iptc-manifest'];

export const AI_SOURCE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
const DST = /DigitalSourceType(?:\s*=\s*["']([^"']*)["']|\s*>\s*([^<]*?)\s*<|[^>]*?rdf:resource\s*=\s*["']([^"']*)["'])/;
const XAP = 'http://ns.adobe.com/xap/1.0/\0';
const RASTER = /\.(?:jpe?g|avif|webp|png)$/i;

/** XMP JPEG: сегменты до SOS, APP1 с заголовком xap */
function jpegXmp(buf) {
  let i = 2;
  while (i + 4 <= buf.length && buf[i] === 0xff) {
    const marker = buf[i + 1];
    if (marker === 0xd9 || marker === 0xda) break; // EOI, SOS — дальше данные изображения
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xe1 && buf.toString('latin1', i + 4, i + 4 + XAP.length) === XAP)
      return buf.toString('utf8', i + 4 + XAP.length, i + 2 + len);
    i += 2 + len;
  }
  return null;
}

/** XMP PNG: чанк iTXt с ключом XML:com.adobe.xmp (без сжатия) */
function pngXmp(buf) {
  let i = 8;
  while (i + 8 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    if (type === 'iTXt') {
      const data = buf.subarray(i + 8, i + 8 + len);
      const z = data.indexOf(0);
      if (data.toString('latin1', 0, z) === 'XML:com.adobe.xmp' && data[z + 1] === 0) {
        let k = z + 3; // флаг и метод сжатия
        k = data.indexOf(0, k) + 1; // язык
        k = data.indexOf(0, k) + 1; // переведённый ключ
        return data.toString('utf8', k);
      }
    }
    if (type === 'IEND') break;
    i += 12 + len;
  }
  return null;
}

/** XMP WebP: RIFF-чанк «XMP » */
function webpXmp(buf) {
  let i = 12;
  while (i + 8 <= buf.length) {
    const type = buf.toString('latin1', i, i + 4);
    const len = buf.readUInt32LE(i + 4);
    if (type === 'XMP ') return buf.toString('utf8', i + 8, i + 8 + len);
    i += 8 + len + (len & 1);
  }
  return null;
}

/** Боксы ISO BMFF [от, до) → [{type, start, end}] (start — после заголовка) */
function boxes(buf, from, to) {
  const out = [];
  let i = from;
  while (i + 8 <= to) {
    let size = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    let head = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(i + 8));
      head = 16;
    } else if (size === 0) size = to - i;
    if (size < head || i + size > to) break;
    out.push({ type, start: i + head, end: i + size });
    i += size;
  }
  return out;
}
const uint = (buf, at, n) =>
  n === 0 ? 0 : n === 2 ? buf.readUInt16BE(at) : n === 4 ? buf.readUInt32BE(at) : Number(buf.readBigUInt64BE(at));

/** XMP AVIF/HEIF: meta → iinf (infe `mime` application/rdf+xml) → iloc (смещение и длина item) */
function avifXmp(buf) {
  const meta = boxes(buf, 0, buf.length).find((b) => b.type === 'meta');
  if (!meta) return null;
  const kids = boxes(buf, meta.start + 4, meta.end); // full box: version + flags
  const iinf = kids.find((b) => b.type === 'iinf');
  const iloc = kids.find((b) => b.type === 'iloc');
  if (!iinf || !iloc) return null;
  const v = buf[iinf.start];
  let id = null;
  for (const infe of boxes(buf, iinf.start + 4 + (v === 0 ? 2 : 4), iinf.end)) {
    if (infe.type !== 'infe' || buf[infe.start] < 2) continue;
    const iv = buf[infe.start];
    let k = infe.start + 4;
    const itemId = iv === 2 ? buf.readUInt16BE(k) : buf.readUInt32BE(k);
    k += (iv === 2 ? 2 : 4) + 2; // item_ID, protection index
    const type = buf.toString('latin1', k, k + 4);
    k += 4;
    k = buf.indexOf(0, k) + 1; // item_name
    const ct = buf.toString('latin1', k, Math.max(k, buf.indexOf(0, k)));
    if (type === 'mime' && ct === 'application/rdf+xml') id = itemId;
  }
  if (id === null) return null;
  const lv = buf[iloc.start];
  let k = iloc.start + 4;
  const sizes = buf.readUInt16BE(k);
  k += 2;
  const [off, len, baseOff, idx] = [(sizes >> 12) & 15, (sizes >> 8) & 15, (sizes >> 4) & 15, lv > 0 ? sizes & 15 : 0];
  const count = lv < 2 ? buf.readUInt16BE(k) : buf.readUInt32BE(k);
  k += lv < 2 ? 2 : 4;
  for (let n = 0; n < count; n++) {
    const itemId = lv < 2 ? buf.readUInt16BE(k) : buf.readUInt32BE(k);
    k += lv < 2 ? 2 : 4;
    const method = lv > 0 ? buf.readUInt16BE(k) & 15 : 0;
    if (lv > 0) k += 2;
    k += 2; // data_reference_index
    const base = uint(buf, k, baseOff);
    k += baseOff;
    const extents = buf.readUInt16BE(k);
    k += 2;
    const parts = [];
    for (let e = 0; e < extents; e++) {
      k += idx;
      const o = uint(buf, k, off);
      k += off;
      const l = uint(buf, k, len);
      k += len;
      parts.push([base + o, l]);
    }
    if (itemId === id && method === 0) return parts.map(([o, l]) => buf.toString('utf8', o, o + l)).join('');
  }
  return null;
}

/** XMP-пакет файла из его места в контейнере или null */
export function xmpOf(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return jpegXmp(buf);
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return pngXmp(buf);
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return webpXmp(buf);
  if (buf.toString('latin1', 4, 8) === 'ftyp') return avifXmp(buf);
  return null;
}

/** DigitalSourceType из XMP файла (атрибут, элемент или rdf:resource): null — XMP нет, '' — XMP без поля */
export function digitalSourceType(buf) {
  const s = xmpOf(buf);
  if (s === null) return null;
  const at = s.indexOf('DigitalSourceType');
  if (at < 0) return '';
  const m = DST.exec(s.slice(at, at + 400));
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : '';
}

/** Какие файлы сборки проверяем и что ждём: true — метка нужна, false — её не должно быть, null — кадр вне манифеста */
export function expectations(files, frames) {
  const out = [];
  for (const f of files) {
    if (!RASTER.test(f)) continue;
    if (/^og\//.test(f)) out.push({ file: f, want: /^og\/(?:zhk-[^/]+|default)\.jpg$/.test(f) ? true : null });
    else if (/^plans\//.test(f)) out.push({ file: f, want: false });
    else if (/^(?:favicon|apple-touch-icon|icon-)/.test(f))
      continue; // фавиконы — не кадры
    else {
      const fr = frameOfSrc(f, frames);
      out.push({ file: f, want: fr ? !!fr.ai : null });
    }
  }
  return out;
}

/** Гейт: {dist, siteDir, delivered} → ошибки и предупреждения */
export function run(ctx, only = []) {
  const r = new Report(only);
  const site = ctx.siteDir ?? SITE_DIR;
  const { frames, file } = loadManifest(site);
  // сдано: скрипт media есть и шаг postbuild (core) его зовёт — иначе метку в dist никто не ставит
  const script = ['scripts/media/iptc-dist.sh', 'scripts/media/iptc-dist.mjs'].some((f) => existsSync(join(site, f)));
  const wired = ['scripts/postbuild.mjs', 'package.json'].some(
    (f) => existsSync(join(site, f)) && readFileSync(join(site, f), 'utf8').includes('iptc-dist'),
  );
  const wait =
    ctx.delivered === true
      ? null
      : ctx.delivered === false || !script
        ? 'media ещё не сдала iptc-dist'
        : !wired
          ? 'core ещё не подключила iptc-dist в postbuild'
          : null;
  let ai = 0;
  let tagged = 0;
  for (const e of expectations(walkDist(ctx.dist), frames)) {
    const dst = digitalSourceType(readFileSync(join(ctx.dist, e.file)));
    const has = dst === AI_SOURCE;
    if (e.want === true) {
      ai++;
      if (has) tagged++;
      else
        r.add(
          'iptc',
          `/${e.file}`,
          dst
            ? `DigitalSourceType «${dst}» ≠ trainedAlgorithmicMedia`
            : 'нет XMP DigitalSourceType = trainedAlgorithmicMedia (APP1 / mime-item / XMP-чанк)',
          wait,
        );
    } else if (e.want === false && has) r.add('iptc-extra', `/${e.file}`, 'метка ИИ у плана или кадра без ai (70 §70.15.3)', wait);
    else if (e.want === null && !e.file.startsWith('og/'))
      // вне манифеста — ИИ ли кадр, не узнать: до интеграции △ (кроп ещё не внесли), на интеграции — ✗
      r.add(
        'iptc-manifest',
        `/${e.file}`,
        `кадра нет в ${file ?? 'манифесте'} — метку ИИ не проверить`,
        ctx.integrated ? null : 'до интеграции',
      );
  }
  return { ai, tagged, errors: r.errors, warnings: r.warnings };
}

/** CLI: без top-level await */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('iptc-check', o.only, CODES);
  if (distMissing('iptc-check', o.dist)) return 1;
  const res = run({ dist: o.dist, siteDir: o.root, integrated: isIntegrated(o.root, o.zone) }, o.only);
  return finish('iptc-check', res, args, `кадров ИИ ${res.ai}, с меткой ${res.tagged}`);
}

if (import.meta.main) main().then(exitFlushed);
