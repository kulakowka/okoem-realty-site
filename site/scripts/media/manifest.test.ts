// Контракт src/data/media-manifest.json (§7.3 А5, D95, 90 §90.15): поля, имена, кропы = шот-лист, порядок, tier A.
// Только JSON: мастера в других worktree — симлинк на main (их sha256 проверяет import-media --check).
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  altPrefix,
  cropsOf,
  masterId,
  masterSrc,
  recipeOf,
  recordsOf,
  SKIP_KINDS,
  sortManifest,
  suffixOf,
  type ShotItem,
  type SiteManifest,
  type Zhk,
} from './lib.ts';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const site = JSON.parse(read('../../src/data/media-manifest.json')) as SiteManifest;
const shots = JSON.parse(read('../../../docs/spec/media-shotlist.json')) as ShotItem[];
const slugs = Object.fromEntries(
  (parse(read('../../src/data/projects.yaml')) as { projects: { id: Zhk; slug: string }[] }).projects.map((p) => [p.id, p.slug]),
) as Record<Zhk, string>;
const frames = Object.keys(site).filter((k) => !k.includes('~'));
const FIELDS = ['ai', 'alt', 'caption', 'dominant', 'focus', 'h', 'horizonY', 'kind', 'placeholder', 'sha256', 'src', 'w', 'zhk'];

describe('media-manifest.json', () => {
  it('ключи и поля по алфавиту (повтор импорта — тот же sha256)', () => {
    expect(JSON.stringify(sortManifest(site))).toBe(JSON.stringify(site));
  });
  it('каждая запись — ровно поля канона, ИИ, без плейсхолдеров', () => {
    for (const [k, r] of Object.entries(site)) {
      expect(Object.keys(r), k).toEqual(FIELDS);
      expect(r.ai, k).toBe(true);
      expect(r.placeholder, k).toBe(false);
      expect(r.sha256, k).toMatch(/^[0-9a-f]{64}$/);
      expect(r.dominant, k).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('все позиции tier A шот-листа в манифесте (кроме видео V1 — ждёт решения)', () => {
    const missing = shots.filter((s) => s.tier === 'A' && !SKIP_KINDS.has(s.kind) && !site[s.id]).map((s) => s.id);
    expect(missing).toEqual([]);
    for (const id of frames)
      expect(
        shots.some((s) => s.id === id),
        id,
      ).toBe(true);
  });
  it('мастер — по имени 90 §90.15.1, ≤ 2560, alt с префиксом D80 и ≤ 125', () => {
    for (const id of frames) {
      const r = site[id]!;
      expect(r.src, id).toBe(masterSrc(id, r.zhk, slugs));
      expect(Math.max(r.w, r.h), id).toBeLessThanOrEqual(2560);
      expect(r.alt.startsWith(altPrefix(r.kind)), id).toBe(true);
      expect(r.alt.length, id).toBeLessThanOrEqual(125);
    }
  });
  it('кропы = шот-лист ∪ форма мастера; запись = бокс и фокус от мастера', () => {
    for (const id of frames) {
      const r = site[id]!;
      const s = shots.find((x) => x.id === id)!;
      const keys = Object.keys(site).filter((k) => masterId(k) === id && k !== id);
      expect(keys.map(suffixOf).sort(), id).toEqual(cropsOf(s, r.w, r.h).sort());
      const recipes = Object.fromEntries(keys.map((k) => [suffixOf(k), recipeOf(site[k]!.src)]));
      for (const [k, want] of recordsOf({ ...s, ...r, id, crops: s.crops }, r, recipes)) expect(site[k], k).toEqual(want);
    }
  });
  it('cover-кадры: ~4x3, ~1x1 и 16:9-форма (D95 п. 3)', () => {
    for (const s of shots.filter((x) => x.use.includes('cover') && site[x.id]))
      for (const c of ['4x3', '1x1', '16x9']) expect(site[`${s.id}~${c}`], `${s.id}~${c}`).toBeTruthy();
  });
  it('GalleryStrip T03: ≥ 6 кадров ЖК без EXT в галерейном порядке, T13 — ≥ 7 (90 §90.17 п. 5)', () => {
    const GAL = ['ext', 'aer', 'yard', 'lobby', 'amen', 'th', 'roof', 'det', 'int', 'fin', 'view'];
    for (const z of ['vl', 'tz', 'oy', 'sl', 'sg']) {
      const g = frames.filter((id) => site[id]!.zhk === z && GAL.includes(site[id]!.kind));
      expect(g.length, z).toBeGreaterThanOrEqual(7);
      expect(g.filter((id) => site[id]!.kind !== 'ext').length, z).toBeGreaterThanOrEqual(6);
    }
  });
});
