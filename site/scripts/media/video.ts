// Видео V1 (90 §90.11, D39, §7.3 А5): варианты кодирования, лестница CRF, гейты ffprobe и шва, запись манифеста.
// Чистые функции; ffmpeg/ffprobe и запись файлов — в encode-video.mjs.

export const V1 = { w: 1920, h: 1080, fps: 24, frames: 120, loops: 3, poster: 'vl-EXT' } as const;

export interface Variant {
  id: 'av1-1080' | 'h264-1080';
  key: 'av1' | 'h264';
  codec: string;
  /** профиль ffprobe и строка `codecs` для canPlayType (40) */
  profile: string;
  codecs: string;
  crf: number;
  args: (crf: number) => string[];
  maxBytes: number;
}

/** 90 §90.11 п. 4: общие ключи + кодек; бюджет — до IPTC и прочего, байты файла */
export const COMMON = ['-an', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '24', '-g', '120'];
export const VARIANTS: readonly Variant[] = [
  {
    id: 'av1-1080',
    key: 'av1',
    codec: 'av1',
    profile: 'Main',
    codecs: 'av01.0.08M.08',
    crf: 35,
    args: (crf) => ['-c:v', 'libsvtav1', '-crf', String(crf), '-preset', '4'],
    maxBytes: 0.9 * 1024 * 1024,
  },
  {
    id: 'h264-1080',
    key: 'h264',
    codec: 'h264',
    profile: 'High',
    codecs: 'avc1.640028',
    crf: 23,
    args: (crf) => ['-c:v', 'libx264', '-crf', String(crf), '-preset', 'slow', '-profile:v', 'high', '-level', '4.0'],
    maxBytes: 1.5 * 1024 * 1024,
  },
];
/** Превышение бюджета — CRF +2, до 3 раз (90 §90.11 п. 4) */
export const crfLadder = (base: number) => [base, base + 2, base + 4, base + 6];

/** Фильтр обрезки и приведения (п. 3): первые 120 кадров, 24 fps, 1920 × 1080 lanczos */
export function trimFilter(src: { w: number; h: number; fps: number }): string {
  const f: string[] = [];
  if (Math.abs(src.fps - V1.fps) > 0.01) f.push(`fps=${V1.fps}`);
  if (src.w !== V1.w || src.h !== V1.h) f.push(`scale=${V1.w}:${V1.h}:flags=lanczos`);
  return [...f, 'setsar=1'].join(',');
}

export interface ProbeStream {
  codec_type: string;
  codec_name?: string;
  profile?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  nb_frames?: string;
}
const rate = (r = '0/1') => {
  const [a, b] = r.split('/').map(Number);
  return b ? (a as number) / b : 0;
};

/** Гейты ffprobe (п. 5): кодек, профиль, 1920 × 1080, 24 fps, 120 кадров, без аудио, moov до mdat, размер */
export function probeErrors(v: Variant, streams: ProbeStream[], bytes: number, moovFirst: boolean): string[] {
  const e: string[] = [];
  const video = streams.filter((s) => s.codec_type === 'video');
  if (streams.some((s) => s.codec_type === 'audio')) e.push('есть аудио');
  if (video.length !== 1) return [...e, `видеопотоков ${video.length} ≠ 1`];
  const s = video[0] as ProbeStream;
  if (s.codec_name !== v.codec) e.push(`кодек ${s.codec_name} ≠ ${v.codec}`);
  if (s.profile !== v.profile) e.push(`профиль ${s.profile} ≠ ${v.profile}`);
  if (s.width !== V1.w || s.height !== V1.h) e.push(`${s.width} × ${s.height} ≠ ${V1.w} × ${V1.h}`);
  if (Math.abs(rate(s.r_frame_rate) - V1.fps) > 0.01) e.push(`fps ${s.r_frame_rate} ≠ ${V1.fps}`);
  if (Number(s.nb_frames) !== V1.frames) e.push(`кадров ${s.nb_frames} ≠ ${V1.frames}`);
  if (!moovFirst) e.push('moov после mdat (нет faststart)');
  if (bytes > v.maxBytes) e.push(`${(bytes / 1048576).toFixed(2)} МБ > ${(v.maxBytes / 1048576).toFixed(1)}`);
  return e.map((m) => `[video] ${v.id}: ${m}`);
}

/** Порядок атомов MP4 верхнего уровня: faststart — moov раньше mdat */
export function moovBeforeMdat(buf: Uint8Array): boolean {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let o = 0;
  while (o + 8 <= buf.length) {
    let size = dv.getUint32(o);
    const type = String.fromCharCode(...buf.subarray(o + 4, o + 8));
    if (type === 'moov') return true;
    if (type === 'mdat') return false;
    if (size === 1) size = Number(dv.getBigUint64(o + 8));
    if (size < 8) return false;
    o += size;
  }
  return false;
}

// ── шов: кадр 0 против постера (п. 5), CIEDE2000 по Lab D65 ──

type Lab = [number, number, number];
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function srgbToLab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [r, g, b].map((v) => lin(v / 255)) as [number, number, number];
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** ΔE00 (Sharma, Wu, Dalal 2005) */
export function deltaE00([L1, a1, b1]: Lab, [L2, a2, b2]: Lab): number {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const hp = (a: number, b: number) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1p = hp(a1p, b1);
  const h2p = hp(a2p, b2);
  const dL = L2 - L1;
  const dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p !== 0) dh = Math.abs(h2p - h1p) <= 180 ? h2p - h1p : h2p - h1p > 180 ? h2p - h1p - 360 : h2p - h1p + 360;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh * rad) / 2);
  const Lm = (L1 + L2) / 2;
  const Cmp = (C1p + C2p) / 2;
  let hm = h1p + h2p;
  if (C1p * C2p !== 0) hm = Math.abs(h1p - h2p) <= 180 ? hm / 2 : hm < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const Sc = 1 + 0.045 * Cmp;
  const Sh = 1 + 0.015 * Cmp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

/** Средний ΔE00 двух RGB-растров одного размера (шаг `step` px — достаточно для шва 1920 × 1080) */
export function meanDeltaE(a: Uint8Array, b: Uint8Array, channels: number, step = 1): number {
  if (a.length !== b.length) throw new Error('meanDeltaE: разные размеры');
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.length; i += channels * step) {
    sum += deltaE00(
      srgbToLab(a[i] as number, a[i + 1] as number, a[i + 2] as number),
      srgbToLab(b[i] as number, b[i + 1] as number, b[i + 2] as number),
    );
    n++;
  }
  return n ? sum / n : 0;
}

/** Средний |ΔY| двух кадров в оттенках серого (0–255): мера движения в ролике */
export function meanAbsDiff(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) throw new Error('meanAbsDiff: разные размеры');
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs((a[i] as number) - (b[i] as number));
  return a.length ? s / a.length : 0;
}

export interface SeamQa {
  ssimY: number;
  deltaE: number;
  /** |ΔY| кадра 60 против кадра 0 — есть ли движение вообще */
  motion: number;
  /** |ΔY| кадра 119 против кадра 0 — скачок петли */
  loop: number;
}
/** Пороги п. 5 (SSIM, ΔE00) и приёмки АД: ролик без видимого движения — брак («▶» ничего не меняет) */
export const SEAM = { ssimY: 0.98, deltaE: 2, motionMin: 2.5, loopMax: 3 } as const;
export function seamErrors(q: SeamQa): string[] {
  const e: string[] = [];
  if (q.ssimY < SEAM.ssimY) e.push(`шов: SSIM (Y) ${q.ssimY.toFixed(3)} < ${SEAM.ssimY}`);
  if (q.deltaE > SEAM.deltaE) e.push(`шов: средний ΔE00 ${q.deltaE.toFixed(2)} > ${SEAM.deltaE}`);
  if (q.motion < SEAM.motionMin)
    e.push(`движение: |ΔY| кадров 0 и 60 = ${q.motion.toFixed(2)} < ${SEAM.motionMin} — ролик читается как фото`);
  if (q.loop > SEAM.loopMax) e.push(`петля: |ΔY| кадров 119 и 0 = ${q.loop.toFixed(2)} > ${SEAM.loopMax}`);
  return e.map((m) => `[video] ${m}`);
}

/** Имя файла `v1.{sha8}.{вариант}.mp4`, sha8 — от h264-1080 (общий для пары) */
export const videoName = (sha8: string, v: Variant['id']) => `/video/v1.${sha8}.${v}.mp4`;

/** Запись V1 манифеста сайта (90 §90.11 п. 6) */
export function v1Record(sha8: string, bytes: { av1: number; h264: number }) {
  return {
    kind: 'video' as const,
    poster: V1.poster,
    w: V1.w,
    h: V1.h,
    fps: V1.fps,
    frames: V1.frames,
    loops: V1.loops,
    av1: videoName(sha8, 'av1-1080'),
    h264: videoName(sha8, 'h264-1080'),
    bytes,
    ai: true,
  };
}
