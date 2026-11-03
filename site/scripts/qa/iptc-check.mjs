#!/usr/bin/env node
// IPTC «ИИ» в dist (SPEC §6.5, 70 §70.15.3, 90 §90.15.4, D80): у 100 % JPEG и AVIF кадров с `ai: true` и OG с кадром
// (`og/zhk-*.jpg`, `og/default.jpg`) — XMP-iptcExt:DigitalSourceType = …/digitalsourcetype/trainedAlgorithmicMedia;
// у планов и кадров без `ai` — нет. Пишет метку scripts/media/iptc-dist (media, postbuild); здесь — только проверка
// (XMP — открытый пакет в байтах JPEG APP1 и AVIF mime-item, exiftool не нужен). usage:
//   node scripts/qa/iptc-check.mjs [--dist dist-audit] [--root <site/>] [--json f] [--quiet]   — --root: манифест и
//     iptc-dist другой рабочей копии (прогон по сборкам зон)
// Правила: [iptc] нет метки у кадра ИИ · [iptc-extra] метка у плана или не-ИИ кадра · [iptc-manifest] файл кадра вне
//   манифеста (предупреждение). До iptc-dist media нарушения — предупреждения «media ещё не сдала iptc-dist».
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadManifest, frameOfSrc } from '../lint-ads.mjs';
import { Report, SITE_DIR, cliArgs, distMissing, finish, gateOptions, walkDist } from '../seo-assert.mjs';

export const AI_SOURCE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
const DST = /DigitalSourceType(?:\s*=\s*["']([^"']*)["']|\s*>\s*([^<]*?)\s*<|[^>]*?rdf:resource\s*=\s*["']([^"']*)["'])/;

/** DigitalSourceType из XMP файла (атрибут, элемент или rdf:resource) или null */
export function digitalSourceType(buf) {
  const s = buf.toString('latin1');
  const at = s.indexOf('DigitalSourceType');
  if (at < 0) return null;
  const m = DST.exec(s.slice(at, at + 400));
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : '';
}

/** Какие файлы сборки проверяем и что ждём: true — метка нужна, false — её не должно быть, null — кадр вне манифеста */
export function expectations(files, frames) {
  const out = [];
  for (const f of files) {
    if (/^_astro\/[^/]+\.(?:jpe?g|avif)$/i.test(f)) {
      const fr = frameOfSrc(f, frames);
      out.push({ file: f, want: fr ? !!fr.ai : null });
    } else if (/^og\/[^/]+\.jpg$/i.test(f)) out.push({ file: f, want: /^og\/(?:zhk-[^/]+|default)\.jpg$/.test(f) ? true : null });
    else if (/^plans\/.+\.(?:png|jpe?g|avif|webp)$/i.test(f)) out.push({ file: f, want: false });
  }
  return out;
}

/** Гейт: {dist, delivered} → ошибки и предупреждения */
export function run(ctx, only = []) {
  const r = new Report(only);
  const site = ctx.siteDir ?? SITE_DIR;
  const { frames, file } = loadManifest(site);
  const delivered = ctx.delivered ?? ['scripts/media/iptc-dist.sh', 'scripts/media/iptc-dist.mjs'].some((f) => existsSync(join(site, f)));
  const wait = delivered ? null : 'media ещё не сдала iptc-dist';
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
          dst ? `DigitalSourceType «${dst}» ≠ trainedAlgorithmicMedia` : 'нет XMP DigitalSourceType = trainedAlgorithmicMedia',
          wait,
        );
    } else if (e.want === false && has) r.add('iptc-extra', `/${e.file}`, 'метка ИИ у плана или кадра без ai (70 §70.15.3)', wait);
    else if (e.want === null && !e.file.startsWith('og/')) r.warn('iptc-manifest', `/${e.file}`, `кадра нет в ${file ?? 'манифесте'}`);
  }
  return { ai, tagged, errors: r.errors, warnings: r.warnings };
}

if (import.meta.main) {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  if (distMissing('iptc-check', o.dist)) process.exit(1);
  const res = run({ dist: o.dist, siteDir: args.root ? resolve(String(args.root)) : SITE_DIR }, o.only);
  process.exit(finish('iptc-check', res, args, `кадров ИИ ${res.ai}, с меткой ${res.tagged}`));
}
