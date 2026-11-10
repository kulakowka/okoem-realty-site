// Посадочные × эпоха (D94 × D7, ревью data r3, r4, r1 10.11): landings.json прибит к эпохе публикации (lock ?? ANCHOR).
// Расхождение с D94 на эпохе сборки — ошибка только в публикационной сборке (open/prod вне audit), в verify, зонах
// и closed — предупреждение. CLI гоняется на копии seo/ (OKOEM_SITE_DIR), рабочий seo/ не трогает.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { ANCHOR } from '../../src/lib/legend.ts';
import { isPublication, landingsAt, landingsDrift, landingsGate, siteEpochs } from './landings-drift.ts';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const SCRIPT = join(SITE, 'scripts', 'catalog', 'landings.mjs');
const SDACHA_2027 = '/kvartiry/sdacha-2027/';
const SDACHA_2028 = '/kvartiry/sdacha-2028/';
const atAnchor = landingsAt(ANCHOR).pages;

const tmp: string[] = [];
afterAll(() => tmp.forEach((d) => rmSync(d, { recursive: true, force: true })));
/** Копия site/seo во временном каталоге (+ свой epoch.lock или без него) */
function siteCopy(lock?: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'okoem-landings-'));
  tmp.push(dir);
  cpSync(join(SITE, 'seo'), join(dir, 'seo'), { recursive: true });
  rmSync(join(dir, 'seo', 'epoch.lock'), { force: true });
  if (lock) writeFileSync(join(dir, 'seo', 'epoch.lock'), `${lock}\n`);
  return dir;
}

/** `landings.mjs` на копии: код выхода, stdout, stderr; env — только заданный (без LEGEND_EPOCH/INDEXING_MODE раннера) */
function cli(site: string, args: string[], env: Record<string, string> = {}, cwd = SITE): { code: number; out: string; err: string } {
  const base = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !['LEGEND_EPOCH', 'INDEXING_MODE', 'PUBLIC_SITE_ENV', 'OKOEM_SITE_DIR'].includes(k)),
  );
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, env: { ...base, OKOEM_SITE_DIR: site, ...env }, encoding: 'utf8' });
  return { code: r.status ?? -1, out: r.stdout, err: r.stderr };
}

describe('landings.json — на эпохе публикации', () => {
  it('эпоха файла = lock ?? ANCHOR; пути = D94 на ней; там же расхождений нет', () => {
    const file = JSON.parse(readFileSync(join(SITE, 'seo', 'landings.json'), 'utf8')) as { epoch: string; pages: { path: string }[] };
    const { base } = siteEpochs(SITE, {});
    expect(file.epoch).toBe(base);
    expect(file.pages.map((p) => p.path)).toEqual(landingsAt(base).pages.map((p) => p.path));
    expect(landingsDrift(file.pages, base)).toEqual({ added: [], removed: [] });
  });
});

describe('D94 на других эпохах (подборка ANCHOR)', () => {
  it('Δ 45 (2026-12-16) — тот же список; Δ 46 (2026-12-17) — sdacha-2027 (82 лота одного ЖК) не проходит D94', () => {
    expect(atAnchor.map((p) => p.path)).toContain(SDACHA_2027);
    expect(landingsDrift(atAnchor, '2026-12-16')).toEqual({ added: [], removed: [] });
    expect(landingsDrift(atAnchor, '2026-12-17')).toEqual({ added: [], removed: [SDACHA_2027] });
    const near = landingsAt('2026-12-17').near;
    expect(near.find((p) => p.path === SDACHA_2027)).toMatchObject({ count: 82, fail: ['zhks', 'zhkShare'] });
    expect(near.find((p) => p.path === SDACHA_2028)?.fail).toEqual(['share']); // 526 лотов — доля > 0,8
  });
  it('+ 365 (2027-11-01): sdacha-2027 пуста, вместо неё — sdacha-2028', () => {
    const d = landingsDrift(atAnchor, '2027-11-01');
    expect(d.removed).toContain(SDACHA_2027);
    expect(d.added).toContain(SDACHA_2028);
    expect(landingsAt('2027-11-01').pages.some((p) => p.path === SDACHA_2027)).toBe(false);
  });
});

describe('гейт: эпохи, публикационная сборка, вердикт', () => {
  it('siteEpochs: lock и эпоха сборки — из одного site/, не из cwd', () => {
    const none = siteCopy();
    const locked = siteCopy('2026-12-20');
    expect(siteEpochs(none, {})).toEqual({ base: ANCHOR, build: ANCHOR });
    expect(siteEpochs(none, { INDEXING_MODE: 'open' })).toEqual({ base: ANCHOR, build: ANCHOR });
    expect(siteEpochs(locked, {})).toEqual({ base: '2026-12-20', build: ANCHOR }); // closed без LEGEND_EPOCH — ANCHOR
    expect(siteEpochs(locked, { INDEXING_MODE: 'open' })).toEqual({ base: '2026-12-20', build: '2026-12-20' });
    expect(siteEpochs(locked, { INDEXING_MODE: 'prod' })).toEqual({ base: '2026-12-20', build: '2026-12-20' });
    expect(siteEpochs(locked, { INDEXING_MODE: 'open', LEGEND_EPOCH: ANCHOR })).toEqual({ base: '2026-12-20', build: ANCHOR });
    // чужой OKOEM_SITE_DIR в env не перебивает переданный site
    expect(siteEpochs(locked, { INDEXING_MODE: 'open', OKOEM_SITE_DIR: none })).toEqual({ base: '2026-12-20', build: '2026-12-20' });
  });
  it('isPublication: open/prod вне audit (как D7-проверка lock в astro.config)', () => {
    const table: [Record<string, string>, boolean][] = [
      [{}, false],
      [{ INDEXING_MODE: 'closed', PUBLIC_SITE_ENV: 'demo' }, false],
      [{ INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'audit' }, false], // verify и зоны
      [{ INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' }, true], // deploy-demo
      [{ INDEXING_MODE: 'open' }, true],
      [{ INDEXING_MODE: 'prod', PUBLIC_SITE_ENV: 'prod' }, true],
    ];
    for (const [env, want] of table) expect([env, isPublication(env)]).toEqual([env, want]);
  });
  it('landingsGate: пусто — ok; публикационная — error с re-anchor; иначе — warn со списком', () => {
    const drift = { added: [SDACHA_2028], removed: [SDACHA_2027] };
    const o = { base: '2026-11-01', build: '2027-11-01' };
    expect(landingsGate({ ...o, drift: { added: [], removed: [] }, publication: true })).toEqual({ level: 'ok', lines: [] });
    const err = landingsGate({ ...o, drift, publication: true });
    expect(err.level).toBe('error');
    expect(err.lines).toEqual([
      '[landings] на эпохе сборки 2027-11-01 посадочные D94 не те, что опубликованы в seo/landings.json (2026-11-01):',
      `  − ${SDACHA_2027} — не проходит D94`,
      `  + ${SDACHA_2028} — проходит, но не опубликована`,
      'нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch 2027-11-01, scripts/seo/epoch.mjs --write 2027-11-01 --apply,',
      '  seo-lock --write и тексты content — одним коммитом «re-anchor»',
    ]);
    const warn = landingsGate({ ...o, drift, publication: false });
    expect(warn.level).toBe('warn');
    expect(warn.lines[0]).toMatch(/^\[landings\] предупреждение: на эпохе сборки 2027-11-01 /);
    expect(warn.lines.slice(1, 3)).toEqual(err.lines.slice(1, 3));
    expect(warn.lines.join('\n')).not.toContain('нужен re-anchor');
  });
});

describe('CLI на копии seo/', () => {
  const OK = (epoch: string, build: string) =>
    new RegExp(`^\\[landings\\] ок: \\d+ посадочных, \\d+ у порога; эпоха ${epoch}, сборка ${build}\\n$`);

  it('без lock: пересчёт на ANCHOR = файлу репозитория на ANCHOR; verify — ок; Δ 46: closed/verify — предупреждение, open demo — exit 1', () => {
    const s = siteCopy();
    expect(cli(s, []).code).toBe(0);
    const file = JSON.parse(readFileSync(join(s, 'seo', 'landings.json'), 'utf8')) as { epoch: string; pages: { path: string }[] };
    expect([file.epoch, file.pages.map((p) => p.path)]).toEqual([ANCHOR, atAnchor.map((p) => p.path)]);
    const verify = { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'audit' };
    expect(cli(s, ['--check'], { ...verify, LEGEND_EPOCH: ANCHOR })).toEqual({
      code: 0,
      out: expect.stringMatching(OK(ANCHOR, ANCHOR)),
      err: '',
    });

    const closed = cli(s, ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2026-12-17' });
    expect([closed.code, closed.out]).toEqual([0, expect.stringMatching(OK(ANCHOR, '2026-12-17'))]);
    expect(closed.err).toContain('[landings] предупреждение: на эпохе сборки 2026-12-17');
    expect(closed.err).toContain(`  − ${SDACHA_2027} — не проходит D94`);

    const pub = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo', LEGEND_EPOCH: '2026-12-17' });
    expect(pub.code).toBe(1);
    expect(pub.err).toContain(`  − ${SDACHA_2027} — не проходит D94`);
    expect(pub.err).toContain('нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch 2026-12-17');
  }, 120_000);

  it('lock 2026-12-20: файл на lock; verify на ANCHOR — предупреждение, не ошибка; open без LEGEND_EPOCH из чужого cwd — ок', () => {
    const s = siteCopy('2026-12-20');
    expect(cli(s, []).code).toBe(0);
    expect(JSON.parse(readFileSync(join(s, 'seo', 'landings.json'), 'utf8')).epoch).toBe('2026-12-20');
    const verify = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'audit', LEGEND_EPOCH: ANCHOR });
    expect([verify.code, verify.out]).toEqual([0, expect.stringMatching(OK('2026-12-20', ANCHOR))]);
    expect(verify.err).toContain(`  + ${SDACHA_2027} — проходит, но не опубликована`);
    // cwd без seo/: lock и эпоха сборки — обе из OKOEM_SITE_DIR, ложного drift нет
    const open = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' }, tmpdir());
    expect(open).toEqual({ code: 0, out: expect.stringMatching(OK('2026-12-20', '2026-12-20')), err: '' });
    // файл другой эпохи — устарел
    writeFileSync(join(s, 'seo', 'epoch.lock'), '2027-01-10\n');
    expect(cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' }).code).toBe(1);
  }, 120_000);

  it('аргументы: --epoch без даты, несуществующая дата, лишний аргумент — exit 2, файл не тронут', () => {
    const s = siteCopy();
    const before = readFileSync(join(s, 'seo', 'landings.json'), 'utf8');
    for (const args of [['--epoch'], ['--epoch', '--check'], ['--epoch', '2026-02-30'], ['--epoch', '01.11.2026'], ['--chek']]) {
      expect([args, cli(s, args).code]).toEqual([args, 2]);
    }
    expect(cli(s, ['--check'], { LEGEND_EPOCH: '2026-02-30' }).code).toBe(2);
    expect(readFileSync(join(s, 'seo', 'landings.json'), 'utf8')).toBe(before);
  }, 120_000);
});
