#!/usr/bin/env node
// Видео V1 — hero главной (90 §90.11, D39; ffmpeg 7.1.1 с libsvtav1 и libx264). usage (из site/):
//   node scripts/media/encode-video.mjs [--in f.mp4] [--out dir] [--manifest] [--report f.json]
//   · вход — принятый ролик Higgsfield (по умолчанию media/raw/V1.mp4 корня main, как у import-media);
//   · обрезка 120 кадров @ 24 fps, 1920 × 1080 lanczos → av1-1080 (≤ 0,9 МБ) и h264-1080 (≤ 1,5 МБ), CRF +2 до 3 раз;
//   · гейты: ffprobe (кодек, профиль, размер, fps, кадры, без аудио, faststart), шов кадра 0 с постером vl-EXT
//     (SSIM Y ≥ 0,98, ΔE00 ≤ 2), движение и петля (приёмка АД);
//   · провал гейтов — exit 1, в public/video ничего не пишется (с --out — пишется для разбора);
//   · --manifest — запись V1 в src/data/media-manifest.json (§7.3 А5) после зелёных гейтов.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';
import sharp from 'sharp';
import { sortManifest } from './lib.ts';
import {
  COMMON,
  SEAM,
  V1,
  VARIANTS,
  crfLadder,
  meanAbsDiff,
  meanDeltaE,
  moovBeforeMdat,
  probeErrors,
  seamErrors,
  trimFilter,
  v1Record,
} from './video.ts';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv[i + 1];
};
const fail = (msg) => {
  console.error(`✗ encode-video: ${msg}`);
  process.exit(1);
};
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });

/** Корень с media/raw: OKOEM_ROOT, своя worktree или main по git common dir (как import-media) */
function rawDir() {
  const own = resolve(SITE, '..');
  const candidates = [process.env.OKOEM_ROOT, own];
  try {
    candidates.push(resolve(run('git', ['-C', SITE, 'rev-parse', '--path-format=absolute', '--git-common-dir']).trim(), '..'));
  } catch {
    /* вне git — только явные пути */
  }
  return candidates.filter(Boolean).map((r) => join(r, 'media/raw'));
}
const input = opt('--in')
  ? resolve(opt('--in'))
  : rawDir()
      .map((d) => join(d, 'V1.mp4'))
      .find(existsSync);
if (!input || !existsSync(input)) fail('нет входа V1.mp4 (принятого ролика нет — фолбэк 90 §90.15.6: hero без видео)');
for (const enc of ['libsvtav1', 'libx264']) if (!run('ffmpeg', ['-hide_banner', '-encoders']).includes(enc)) fail(`ffmpeg без ${enc}`);

const probe = (file) => JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file])).streams;
const src = probe(input).find((s) => s.codec_type === 'video') ?? fail('во входе нет видео');
const [num, den] = src.r_frame_rate.split('/').map(Number);
if (Number(src.nb_frames) < V1.frames) fail(`во входе ${src.nb_frames} кадров < ${V1.frames}`);

const tmp = mkdtempSync(join(tmpdir(), 'okoem-v1-'));
try {
  // 1. мезонин без потерь: 120 кадров (последний = первый не дублируем), 24 fps, 1920 × 1080
  const mezz = join(tmp, 'mezz.mkv');
  const vf = trimFilter({ w: src.width, h: src.height, fps: num / den });
  run('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    input,
    '-vf',
    vf,
    '-frames:v',
    String(V1.frames),
    '-an',
    '-c:v',
    'ffv1',
    '-pix_fmt',
    'yuv420p',
    mezz,
  ]);

  // 2. варианты с лестницей CRF
  const errors = [];
  const out = {};
  for (const v of VARIANTS) {
    let file;
    let crf;
    for (crf of crfLadder(v.crf)) {
      file = join(tmp, `${v.id}.mp4`);
      run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', mezz, ...v.args(crf), ...COMMON, file]);
      if (readFileSync(file).length <= v.maxBytes) break;
    }
    const buf = readFileSync(file);
    errors.push(...probeErrors(v, probe(file), buf.length, moovBeforeMdat(buf)));
    out[v.key] = { file, buf, crf, bytes: buf.length };
  }

  // 3. шов, движение, петля — по h264 (вариант для всех браузеров)
  const frame = (n, grey) => {
    const png = join(tmp, `f${n}.png`);
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', out.h264.file, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', png]);
    const img = sharp(png).removeAlpha();
    return (grey ? img.greyscale() : img).raw().toBuffer();
  };
  const manifest = JSON.parse(readFileSync(join(SITE, 'src/data/media-manifest.json'), 'utf8'));
  const poster = manifest[V1.poster] ?? fail(`нет постера ${V1.poster}`);
  const posterPng = join(tmp, 'poster.png');
  await sharp(join(SITE, poster.src)).resize(V1.w, V1.h, { fit: 'fill', kernel: 'lanczos3' }).png().toFile(posterPng);
  // SSIM (Y) кадра 0 против постера: ffmpeg пишет итог в stderr
  const ssim = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-i',
      out.h264.file,
      '-i',
      posterPng,
      '-lavfi',
      '[0:v]select=eq(n\\,0),format=yuv420p[a];[1:v]format=yuv420p[b];[a][b]ssim',
      '-frames:v',
      '1',
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' },
  );
  const ssimY = Number(/Y:([\d.]+)/.exec(ssim.stderr)?.[1] ?? 0);
  const f0 = await frame(0, false);
  const posterRaw = await sharp(posterPng).removeAlpha().raw().toBuffer();
  const [g0, g60, g119] = await Promise.all([0, 60, V1.frames - 1].map((n) => frame(n, true)));
  const qa = { ssimY, deltaE: meanDeltaE(f0, posterRaw, 3, 7), motion: meanAbsDiff(g0, g60), loop: meanAbsDiff(g119, g0) };
  errors.push(...seamErrors(qa));

  // 4. имена от h264 (sha8 общий), отчёт, запись
  const sha8 = createHash('sha256').update(out.h264.buf).digest('hex').slice(0, 8);
  const report = {
    input: input.replace(resolve(SITE, '..') + '/', ''),
    source: { w: src.width, h: src.height, fps: src.r_frame_rate, frames: Number(src.nb_frames) },
    variants: Object.fromEntries(VARIANTS.map((v) => [v.id, { crf: out[v.key].crf, bytes: out[v.key].bytes, codecs: v.codecs }])),
    qa: { ...qa, thresholds: SEAM },
    errors,
    verdict: errors.length ? 'rejected' : 'approved',
  };
  if (opt('--report')) writeFileSync(resolve(opt('--report')), `${JSON.stringify(report, null, 2)}\n`);
  const explicitOut = opt('--out');
  if (!errors.length || explicitOut) {
    const dir = resolve(explicitOut ?? join(SITE, 'public/video'));
    mkdirSync(dir, { recursive: true });
    for (const v of VARIANTS) {
      const to = join(dir, `v1.${sha8}.${v.id}.mp4`);
      writeFileSync(`${to}.tmp`, out[v.key].buf);
      renameSync(`${to}.tmp`, to);
    }
  }
  if (argv.includes('--manifest') && !errors.length) {
    const next = sortManifest({ ...manifest, V1: v1Record(sha8, { av1: out.av1.bytes, h264: out.h264.bytes }) });
    const file = join(SITE, 'src/data/media-manifest.json');
    // канонический JSON как у import-media: ключи по алфавиту, prettier репозитория
    const text = await prettier.format(JSON.stringify(next, null, 2), {
      ...((await prettier.resolveConfig(file)) ?? {}),
      plugins: [],
      parser: 'json',
    });
    writeFileSync(file, text);
  }
  const mb = (b) => (b / 1048576).toFixed(2);
  console.log(
    `${errors.length ? '✗' : '✓'} V1 ${sha8}: av1 ${mb(out.av1.bytes)} МБ (crf ${out.av1.crf}), h264 ${mb(out.h264.bytes)} МБ (crf ${out.h264.crf}); ` +
      `SSIM ${qa.ssimY.toFixed(3)}, ΔE00 ${qa.deltaE.toFixed(2)}, движение ${qa.motion.toFixed(2)}, петля ${qa.loop.toFixed(2)}`,
  );
  if (errors.length) {
    console.error(errors.map((e) => `  ${e}`).join('\n'));
    process.exitCode = 1;
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
