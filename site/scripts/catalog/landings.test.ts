// Посадочные × эпоха (D94 × D7, ревью data r3): landings.json прибит к эпохе публикации; сборка на эпохе, где
// опубликованная подборка не проходит D94, падает в prebuild («нужен re-anchor»), а не публикует её молча.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ANCHOR } from '../../src/lib/legend.ts';
import { landingsAt, landingsDrift } from './landings-drift.ts';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const file = JSON.parse(readFileSync(`${SITE}seo/landings.json`, 'utf8')) as { epoch: string; pages: { path: string }[] };
const SDACHA_2027 = '/kvartiry/sdacha-2027/';
const SDACHA_2028 = '/kvartiry/sdacha-2028/';

/** `landings.mjs --check` на эпохе сборки: код выхода и вывод */
function check(epoch: string): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, ['scripts/catalog/landings.mjs', '--check'], {
      cwd: SITE,
      env: { ...process.env, LEGEND_EPOCH: epoch, INDEXING_MODE: 'closed' },
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { code: 0, out };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: `${err.stdout}${err.stderr}` };
  }
}

describe('landings.json и эпоха сборки', () => {
  it('файл — на ANCHOR (эпоха публикации без epoch.lock); на ней расхождений нет', () => {
    expect(file.epoch).toBe(ANCHOR);
    expect(file.pages.map((p) => p.path)).toEqual(landingsAt(ANCHOR).pages.map((p) => p.path));
    expect(landingsDrift(file.pages, ANCHOR)).toEqual({ added: [], removed: [] });
    expect(file.pages.map((p) => p.path)).toContain(SDACHA_2027);
  });
  it('Δ 45 (2026-12-16) — тот же список; Δ 46 (2026-12-17) — sdacha-2027 (82 лота одного ЖК) не проходит D94', () => {
    expect(landingsDrift(file.pages, '2026-12-16')).toEqual({ added: [], removed: [] });
    expect(landingsDrift(file.pages, '2026-12-17')).toEqual({ added: [], removed: [SDACHA_2027] });
    const near = landingsAt('2026-12-17').near;
    expect(near.find((p) => p.path === SDACHA_2027)).toMatchObject({ count: 82, fail: ['zhks', 'zhkShare'] });
    expect(near.find((p) => p.path === SDACHA_2028)?.fail).toEqual(['share']); // 526 лотов — доля > 0,8
  });
  it('+ 365 (2027-11-01): sdacha-2027 пуста, вместо неё — sdacha-2028', () => {
    const d = landingsDrift(file.pages, '2027-11-01');
    expect(d.removed).toContain(SDACHA_2027);
    expect(d.added).toContain(SDACHA_2028);
    expect(landingsAt('2027-11-01').pages.some((p) => p.path === SDACHA_2027)).toBe(false);
  });
  it('prebuild `landings.mjs --check`: эпоха ANCHOR — ок; 2026-12-17 — ошибка «нужен re-anchor» со списком', () => {
    const ok = check(ANCHOR);
    expect([ok.code, ok.out]).toEqual([0, expect.stringMatching(/^\[landings\] ок: .* эпоха 2026-11-01, сборка 2026-11-01\n$/)]);
    const bad = check('2026-12-17');
    expect(bad.code).toBe(1);
    expect(bad.out).toContain(`  − ${SDACHA_2027} — не проходит D94`);
    expect(bad.out).toContain('нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch 2026-12-17');
    expect(check('2027-11-01').out).toContain(`  + ${SDACHA_2028} — проходит, но не опубликована`);
  }, 60_000);
});
