// Посадочные × эпоха (D94 × D7, ревью data r3, r4, r1–r2 10.11): landings.json прибит к эпохе публикации (lock ?? ANCHOR).
// Опубликованная посадочная с лотами меньше порога на эпохе сборки — ошибка в любой сборке; прочее расхождение с D94 —
// ошибка в публикационной сборке (open/prod вне audit), в verify, зонах и closed — предупреждение. Кривой вход — exit 2.
// CLI гоняется на копии seo/ (OKOEM_SITE_DIR), рабочий seo/ не трогает.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { ANCHOR } from '../../src/lib/legend.ts';
import { isPublication, landingsAt, landingsDrift, landingsGate, siteEpochs, type DriftOut } from './landings-drift.ts';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const SCRIPT = join(SITE, 'scripts', 'catalog', 'landings.mjs');
const SDACHA_2027 = '/kvartiry/sdacha-2027/';
const SDACHA_2028 = '/kvartiry/sdacha-2028/';
const SDACHA_2029 = '/kvartiry/sdacha-2029/';
const atAnchor = landingsAt(ANCHOR).pages;
type FileJson = { epoch: string; pages: Parameters<typeof landingsDrift>[0] };
const readFile = (site: string) => JSON.parse(readFileSync(join(site, 'seo', 'landings.json'), 'utf8')) as FileJson;
const paths = (xs: readonly { path: string }[]) => xs.map((x) => x.path);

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
    const file = readFile(SITE);
    const { base } = siteEpochs(SITE, {});
    expect(file.epoch).toBe(base);
    expect(paths(file.pages)).toEqual(paths(landingsAt(base).pages));
    expect(landingsDrift(file.pages, base)).toEqual({ added: [], removed: [] });
  });
});

describe('D94 на других эпохах (подборка ANCHOR)', () => {
  it('Δ 45 (2026-12-16) — тот же список; Δ 46 (2026-12-17) — sdacha-2027 (82 лота одного ЖК) не проходит D94', () => {
    expect(paths(atAnchor)).toContain(SDACHA_2027);
    expect(landingsDrift(atAnchor, '2026-12-16')).toEqual({ added: [], removed: [] });
    expect(landingsDrift(atAnchor, '2026-12-17')).toEqual({
      added: [],
      removed: [{ path: SDACHA_2027, count: 82, min: 5, fail: ['zhks', 'zhkShare'] }],
    });
    const near = landingsAt('2026-12-17').near;
    expect(near.find((p) => p.path === SDACHA_2027)).toMatchObject({ count: 82, fail: ['zhks', 'zhkShare'] });
    expect(near.find((p) => p.path === SDACHA_2028)?.fail).toEqual(['share']); // 526 лотов — доля > 0,8
  });
  it('+ 365 (2027-11-01): sdacha-2027 пуста (0 лотов — причина count), вместо неё — sdacha-2028', () => {
    const d = landingsDrift(atAnchor, '2027-11-01');
    expect(d.removed).toContainEqual({ path: SDACHA_2027, count: 0, min: 5, fail: ['count'] });
    expect(d.added).toContain(SDACHA_2028);
    expect(landingsAt('2027-11-01').pages.some((p) => p.path === SDACHA_2027)).toBe(false);
  });
  it('Δ 228 (2027-06-17) — первая эпоха, где sdacha-2027 без лотов: count, а не доли', () => {
    expect(landingsDrift(atAnchor, '2027-06-16').removed.find((r) => r.path === SDACHA_2027)?.count).toBeGreaterThan(0);
    expect(landingsDrift(atAnchor, '2027-06-17').removed).toContainEqual({ path: SDACHA_2027, count: 0, min: 5, fail: ['count'] });
  });
  it('T05 и T05t: лоты считаются выборкой посадочной (ЖК + тип, ЖК + ТХ), порог — tipMin', () => {
    const t05 = atAnchor.find((p) => p.t === 'T05')!;
    const t05t = landingsAt(ANCHOR).near.find((p) => p.t === 'T05t')!; // у СГ 2 свободных ТХ — у порога
    // опубликованная строка, которой на эпохе нет среди прошедших: подменим путь, выборка — та же
    const fake = (p: typeof t05) => ({ ...p, path: `${p.path}x/` });
    const [a, b] = landingsDrift([fake(t05), fake(t05t)], ANCHOR).removed;
    expect([a, b].map((r) => r && [r.count, r.min])).toEqual(
      [t05, t05t].sort((x, y) => (x.path < y.path ? -1 : 1)).map((p) => [p.count, 3]),
    );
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
  it('landingsGate: пусто — ok; доли — error в публикационной, иначе warn; лотов < порога — error в любой сборке', () => {
    const shares: DriftOut = { path: SDACHA_2027, count: 82, min: 5, fail: ['zhks', 'zhkShare'] };
    const empty: DriftOut = { path: SDACHA_2027, count: 0, min: 5, fail: ['count'] };
    const thin: DriftOut = { path: '/zhk/tihiy-zaton/kvartiry/studii/', count: 2, min: 3, fail: ['count', 'parentShare'] };
    const o = { base: '2026-11-01', build: '2027-11-01' };
    const REANCHOR = [
      'нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch 2027-11-01, scripts/seo/epoch.mjs --write 2027-11-01 --apply,',
      '  seo-lock --write и тексты content — одним коммитом «re-anchor»',
    ];
    const HEAD = '[landings] на эпохе сборки 2027-11-01 посадочные D94 не те, что опубликованы в seo/landings.json (2026-11-01):';
    expect(landingsGate({ ...o, drift: { added: [], removed: [] }, publication: true })).toEqual({ level: 'ok', lines: [] });
    expect(landingsGate({ ...o, drift: { added: [], removed: [] }, publication: false })).toEqual({ level: 'ok', lines: [] });

    const drift = { added: [SDACHA_2028], removed: [shares] };
    const err = landingsGate({ ...o, drift, publication: true });
    expect(err).toEqual({
      level: 'error',
      lines: [
        HEAD,
        `  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`,
        `  + ${SDACHA_2028} — проходит, но не опубликована`,
        ...REANCHOR,
      ],
    });
    const warn = landingsGate({ ...o, drift, publication: false });
    expect(warn.level).toBe('warn');
    expect(warn.lines[0]).toMatch(/^\[landings\] предупреждение: на эпохе сборки 2027-11-01 /);
    expect(warn.lines.slice(1, 3)).toEqual(err.lines.slice(1, 3));
    expect(warn.lines.join('\n')).not.toContain('нужен re-anchor');

    // 0 лотов или меньше порога — ошибка и вне публикации (verify, зоны, closed): страница вышла бы пустой
    for (const out of [empty, thin]) {
      const g = landingsGate({ ...o, drift: { added: [], removed: [shares, out] }, publication: false });
      expect(g.level, out.path).toBe('error');
      expect(g.lines.slice(0, 3)).toEqual([
        HEAD,
        `  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`,
        `  − ${out.path} — не проходит D94: ${out === empty ? 'лотов 0 < 5' : 'лотов 2 < 3, parentShare'}`,
      ]);
      expect(g.lines.join('\n')).toContain(`опубликованная посадочная с лотами меньше порога D94 (${out.count}) — ошибка в любой сборке`);
      expect(g.lines.slice(-2)).toEqual(REANCHOR);
      expect(landingsGate({ ...o, drift: { added: [], removed: [out] }, publication: true }).level).toBe('error');
    }
  });
});

describe('CLI на копии seo/', () => {
  const OK = (epoch: string, build: string) =>
    new RegExp(`^\\[landings\\] ок: \\d+ посадочных, \\d+ у порога; эпоха ${epoch}, сборка ${build}\\n$`);

  it('без lock: пересчёт на ANCHOR = файлу репозитория на ANCHOR; verify — ок; Δ 46: closed/verify — предупреждение, open demo — exit 1', () => {
    const s = siteCopy();
    expect(cli(s, []).code).toBe(0);
    const file = readFile(s);
    expect([file.epoch, paths(file.pages)]).toEqual([ANCHOR, paths(atAnchor)]);
    const verify = { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'audit' };
    expect(cli(s, ['--check'], { ...verify, LEGEND_EPOCH: ANCHOR })).toEqual({
      code: 0,
      out: expect.stringMatching(OK(ANCHOR, ANCHOR)),
      err: '',
    });

    const closed = cli(s, ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2026-12-17' });
    expect([closed.code, closed.out]).toEqual([0, expect.stringMatching(OK(ANCHOR, '2026-12-17'))]);
    expect(closed.err).toContain('[landings] предупреждение: на эпохе сборки 2026-12-17');
    expect(closed.err).toContain(`  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`);

    const pub = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo', LEGEND_EPOCH: '2026-12-17' });
    expect(pub.code).toBe(1);
    expect(pub.err).toContain(`  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`);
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

  it('посадочная без лотов на эпохе сборки — exit 1 и вне публикации: closed с 2027-06-17, verify на ANCHOR при lock 2028-03-25', () => {
    const closed = cli(siteCopy(), ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2027-06-17' });
    expect(closed.code).toBe(1);
    expect(closed.err).toContain(`  − ${SDACHA_2027} — не проходит D94: лотов 0 < 5`);
    expect(closed.err).toContain('ошибка в любой сборке');
    expect(cli(siteCopy(), ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2027-06-16' }).code).toBe(0); // ещё есть лоты — warn

    const s = siteCopy('2028-03-25');
    expect(cli(s, []).code).toBe(0);
    expect(paths(readFile(s).pages)).toContain(SDACHA_2029);
    const verify = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'audit', LEGEND_EPOCH: ANCHOR });
    expect(verify.code).toBe(1);
    expect(verify.err).toContain(`  − ${SDACHA_2029} — не проходит D94: лотов 0 < 5`);
    expect(verify.err).toContain('собирайте на эпохе публикации (LEGEND_EPOCH=2028-03-25)');
  }, 180_000);

  it('аргументы и кривые эпохи: --epoch без даты, несуществующая дата, LEGEND_EPOCH и lock не дата — exit 2 одной строкой', () => {
    const s = siteCopy();
    const before = readFileSync(join(s, 'seo', 'landings.json'), 'utf8');
    for (const args of [['--epoch'], ['--epoch', '--check'], ['--epoch', '2026-02-30'], ['--epoch', '01.11.2026'], ['--chek']]) {
      expect([args, cli(s, args).code]).toEqual([args, 2]);
    }
    // LEGEND_EPOCH: исключение epoch()/legendAt() (с legend.ts core — и на 2026-02-30) ловится, без стека
    for (const e of ['2026-02-30', 'garbage', '2026-1-1', '2026-13-01']) {
      for (const args of [['--check'], []]) {
        const r = cli(s, args, { LEGEND_EPOCH: e });
        expect([e, args, r.code, r.out]).toEqual([e, args, 2, '']);
        expect(r.err, e).toMatch(/^\[landings\] [^\n]+\n$/);
        expect(r.err, e).toContain(e);
      }
    }
    expect(readFileSync(join(s, 'seo', 'landings.json'), 'utf8')).toBe(before);
    // кривой lock в публикационной сборке — exit 2; пустой lock — ANCHOR (как astro.config и epoch.mjs --print)
    const bad = siteCopy('2026-13-01');
    const r = cli(bad, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' });
    expect([r.code, r.err]).toEqual([2, expect.stringMatching(/^\[landings\] [^\n]*2026-13-01[^\n]*\n$/)]);
    const empty = siteCopy();
    writeFileSync(join(empty, 'seo', 'epoch.lock'), '\n');
    expect(siteEpochs(empty, { INDEXING_MODE: 'open' })).toEqual({ base: ANCHOR, build: ANCHOR });
    expect(cli(empty, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' })).toEqual({
      code: 0,
      out: expect.stringMatching(OK(ANCHOR, ANCHOR)),
      err: '',
    });
  }, 180_000);
});
