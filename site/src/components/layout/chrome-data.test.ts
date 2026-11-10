// Кадры галереи каркаса (galleryFrames, galleryCount): пары same-as.json media — одна плита (просьба complex r1 п. 5)
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GALLERY_MIN, galleryCount, galleryFrames } from './chrome-data';
import type { ProjectId } from '../../types/catalog';

const FILE = new URL('../../assets/media/same-as.json', import.meta.url);
const same = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>) : {};
const zhkOf = (id: string) => id.split('-')[0] as ProjectId;

describe('galleryFrames: двойники same-as.json', () => {
  it.skipIf(!Object.keys(same).length)('двойник — без своей плиты, его пара — в галерее того же ЖК', () => {
    for (const [twin, pair] of Object.entries(same)) {
      const g = galleryFrames(zhkOf(pair));
      expect(g, pair).toContain(pair);
      expect(g, twin).not.toContain(twin);
    }
  });
  it(`у всех ЖК галерея ≥ ${GALLERY_MIN} кадров, без кропов и повторов`, () => {
    for (const z of ['tz', 'oy', 'vl', 'sl', 'sg'] as const) {
      const g = galleryFrames(z);
      expect(galleryCount(z), z).toBe(g.length);
      expect(g.length, z).toBeGreaterThanOrEqual(GALLERY_MIN);
      expect(new Set(g).size).toBe(g.length);
      expect(g.some((id) => id.includes('~'))).toBe(false);
    }
  });
});
