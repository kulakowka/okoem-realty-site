// Видео V1 (90 §90.11): варианты, лестница CRF, гейты ffprobe и шва, faststart, CIEDE2000, запись манифеста.
import { describe, expect, it } from 'vitest';
import {
  SEAM,
  V1,
  VARIANTS,
  crfLadder,
  deltaE00,
  meanAbsDiff,
  meanDeltaE,
  moovBeforeMdat,
  probeErrors,
  seamErrors,
  srgbToLab,
  trimFilter,
  v1Record,
  type ProbeStream,
} from './video.ts';

const [av1, h264] = VARIANTS as [(typeof VARIANTS)[0], (typeof VARIANTS)[1]];
const ok: ProbeStream = {
  codec_type: 'video',
  codec_name: 'h264',
  profile: 'High',
  width: 1920,
  height: 1080,
  r_frame_rate: '24/1',
  nb_frames: '120',
};

describe('варианты 90 §90.11 п. 4', () => {
  it('av1-1080 crf 35 ≤ 0,9 МБ, h264-1080 crf 23 ≤ 1,5 МБ, строки codecs для canPlayType', () => {
    expect([av1.id, av1.crf, av1.maxBytes, av1.codecs]).toEqual(['av1-1080', 35, 0.9 * 1048576, 'av01.0.08M.08']);
    expect([h264.id, h264.crf, h264.maxBytes, h264.codecs]).toEqual(['h264-1080', 23, 1.5 * 1048576, 'avc1.640028']);
    expect(av1.args(35)).toEqual(['-c:v', 'libsvtav1', '-crf', '35', '-preset', '4']);
    expect(h264.args(25)).toContain('-profile:v');
  });
  it('превышение — CRF +2 до 3 раз', () => expect(crfLadder(35)).toEqual([35, 37, 39, 41]));
  it('обрезка: fps и масштаб только если отличаются', () => {
    expect(trimFilter({ w: 1284, h: 716, fps: 24 })).toBe('scale=1920:1080:flags=lanczos,setsar=1');
    expect(trimFilter({ w: 1920, h: 1080, fps: 30 })).toBe('fps=24,setsar=1');
    expect(trimFilter({ w: 1920, h: 1080, fps: 24 })).toBe('setsar=1');
  });
});

describe('гейты ffprobe (п. 5)', () => {
  it('зелёный файл — без ошибок', () => expect(probeErrors(h264, [ok], 700_000, true)).toEqual([]));
  it('аудио, кадры, размер, профиль, faststart и вес — по ошибке на каждое', () => {
    const bad = { ...ok, profile: 'Main', width: 1284, height: 716, nb_frames: '121', r_frame_rate: '30/1' };
    const e = probeErrors(h264, [bad, { codec_type: 'audio' }], 2_000_000, false);
    expect(e).toHaveLength(7);
    expect(e.join('\n')).toMatch(
      /есть аудио[\s\S]*профиль Main[\s\S]*1284 × 716[\s\S]*fps 30\/1[\s\S]*кадров 121[\s\S]*moov[\s\S]*1\.91 МБ > 1\.5/,
    );
  });
  it('moovBeforeMdat: порядок атомов верхнего уровня', () => {
    const atom = (type: string, len = 8) => {
      const b = new Uint8Array(len);
      new DataView(b.buffer).setUint32(0, len);
      b.set(
        [...type].map((c) => c.charCodeAt(0)),
        4,
      );
      return b;
    };
    const cat = (...a: Uint8Array[]) => Uint8Array.from(a.flatMap((x) => [...x]));
    expect(moovBeforeMdat(cat(atom('ftyp', 16), atom('moov'), atom('mdat')))).toBe(true);
    expect(moovBeforeMdat(cat(atom('ftyp', 16), atom('mdat'), atom('moov')))).toBe(false);
  });
});

describe('шов и движение', () => {
  it('CIEDE2000: эталонные пары Sharma 2005', () => {
    expect(deltaE00([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(deltaE00([50, -1.3802, -84.2814], [50, 0, -82.7485])).toBeCloseTo(1.0, 3);
    expect(deltaE00([60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387])).toBeCloseTo(1.2644, 3);
  });
  it('sRGB → Lab: белый и чёрный', () => {
    for (const [v, want] of srgbToLab(255, 255, 255).map((v, i) => [v, [100, 0, 0][i]] as const)) expect(v).toBeCloseTo(want as number, 2);
    expect(srgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 6);
  });
  it('meanDeltaE и meanAbsDiff на растрах', () => {
    const a = new Uint8Array([10, 20, 30, 10, 20, 30]);
    expect(meanDeltaE(a, a, 3)).toBe(0);
    expect(meanAbsDiff(new Uint8Array([0, 10]), new Uint8Array([4, 6]))).toBe(4);
  });
  it('seamErrors: пороги п. 5 и приёмки АД (оба ролика kling_o3_flf — брак)', () => {
    expect(seamErrors({ ssimY: 0.99, deltaE: 1.2, motion: 4, loop: 1 })).toEqual([]);
    const e = seamErrors({ ssimY: 0.848, deltaE: 2.87, motion: 1.48, loop: 1.44 });
    expect(e).toHaveLength(3);
    expect(e[2]).toMatch(/читается как фото/);
    expect(SEAM).toMatchObject({ ssimY: 0.98, deltaE: 2 });
  });
});

describe('манифест (п. 6)', () => {
  it('запись V1: постер vl-EXT, 1920 × 1080, 24 × 120, 3 петли, пара файлов по sha8 h264', () => {
    expect(v1Record('abcd1234', { av1: 1, h264: 2 })).toEqual({
      kind: 'video',
      poster: 'vl-EXT',
      w: 1920,
      h: 1080,
      fps: 24,
      frames: 120,
      loops: 3,
      av1: '/video/v1.abcd1234.av1-1080.mp4',
      h264: '/video/v1.abcd1234.h264-1080.mp4',
      bytes: { av1: 1, h264: 2 },
      ai: true,
    });
    expect(V1.frames / V1.fps).toBe(5);
  });
});
