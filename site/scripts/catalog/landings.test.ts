// Посадочные × эпоха (D94 × D7, ревью data r3, r4, r1–r3 10.11): landings.json прибит к эпохе публикации (lock ?? ANCHOR).
// Расхождение с D94 на эпохе сборки — ошибка в публикационной сборке (open/prod вне audit); в verify, зонах и closed
// лотов 1…порог−1 — ошибка, 0 лотов (посадочную снимает published()) и доли — предупреждение. Кривой вход — exit 2.
// CLI гоняется на копии seo/ (OKOEM_SITE_DIR), рабочий seo/ не трогает; файл копии всегда пересчитан на её эпохе —
// тесты не зависят от того, на какой эпохе посчитан seo/ репозитория (после коммита re-anchor — на lock).
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ANCHOR } from '../../src/lib/legend.ts';
import { isPublication, landingsAt, landingsDrift, landingsGate, landingsJson, siteEpochs, type DriftOut } from './landings-drift.ts';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const SEO = join(SITE, 'seo');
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
/**
 * Копия seo/ (по умолчанию — репозитория) во временном каталоге: свой epoch.lock или без него и landings.json,
 * пересчитанный на эпохе копии (lock ?? ANCHOR), — как после `landings.mjs` (ревью data r3 adversary P1)
 */
async function siteCopy(lock?: string, from = SEO): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'okoem-landings-'));
  tmp.push(dir);
  cpSync(from, join(dir, 'seo'), { recursive: true });
  rmSync(join(dir, 'seo', 'epoch.lock'), { force: true });
  if (lock) writeFileSync(join(dir, 'seo', 'epoch.lock'), `${lock}\n`);
  writeFileSync(join(dir, 'seo', 'landings.json'), await landingsJson(lock ?? ANCHOR));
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
  it('siteEpochs: lock и эпоха сборки — из одного site/, не из cwd', async () => {
    const none = await siteCopy();
    const locked = await siteCopy('2026-12-20');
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
  it('landingsGate (D136): пусто — ok; публикационная — error; вне неё всё — warn (0 и 1…порог−1 лотов снимает published())', () => {
    const shares: DriftOut = { path: SDACHA_2027, count: 82, min: 5, fail: ['zhks', 'zhkShare'] };
    const empty: DriftOut = { path: SDACHA_2029, count: 0, min: 5, fail: ['count'] };
    const thin: DriftOut = { path: '/zhk/tihiy-zaton/kvartiry/studii/', count: 2, min: 3, fail: ['count', 'parentShare'] };
    const o = { base: '2026-11-01', build: '2027-11-01' }; // сборка позже файла: closed, новая дата публикации
    const REANCHOR = [
      'нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch 2027-11-01, scripts/seo/epoch.mjs --write 2027-11-01 --apply,',
      '  seo-lock --write и тексты content — одним коммитом «re-anchor»',
    ];
    const HEAD = 'на эпохе сборки 2027-11-01 посадочные D94 не те, что опубликованы в seo/landings.json (2026-11-01):';
    const SHARES = `  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`;
    const AHEAD = '  сборка не публикационная (verify, зона, closed) — посадочные по файлу эпохи 2026-11-01; публикация на 2027-11-01 — только после re-anchor (D7)'; // prettier-ignore
    const GONE = `  без лотов (${SDACHA_2029}) — не публикуется: published() снимает посадочную без лотов на эпохе сборки (50 §50.3)`;
    expect(landingsGate({ ...o, drift: { added: [], removed: [] }, publication: true })).toEqual({ level: 'ok', lines: [] });
    expect(landingsGate({ ...o, drift: { added: [], removed: [] }, publication: false })).toEqual({ level: 'ok', lines: [] });

    const drift = { added: [SDACHA_2028], removed: [shares] };
    const ADDED = `  + ${SDACHA_2028} — проходит, но не опубликована`;
    expect(landingsGate({ ...o, drift, publication: true })).toEqual({ level: 'error', lines: [`[landings] ${HEAD}`, SHARES, ADDED, ...REANCHOR] }); // prettier-ignore
    expect(landingsGate({ ...o, drift, publication: false })).toEqual({ level: 'warn', lines: [`[landings] предупреждение: ${HEAD}`, SHARES, ADDED, AHEAD] }); // prettier-ignore

    // 0 лотов вне публикации — warn: страницы нет (published(), гейт landing на asOf; решение core r2 10.11)
    expect(landingsGate({ ...o, drift: { added: [], removed: [shares, empty] }, publication: false })).toEqual({
      level: 'warn',
      lines: [`[landings] предупреждение: ${HEAD}`, SHARES, `  − ${SDACHA_2029} — не проходит D94: лотов 0 < 5`, GONE, AHEAD],
    });
    // 1…порог−1 вне публикации (verify, зоны, closed, preview) — тоже warn (D136, было error): тонкую строку снимает
    // published() на эпохе сборки
    expect(landingsGate({ ...o, drift: { added: [], removed: [shares, thin, empty] }, publication: false })).toEqual({
      level: 'warn',
      lines: [
        `[landings] предупреждение: ${HEAD}`,
        SHARES,
        `  − ${thin.path} — не проходит D94: лотов 2 < 3, parentShare`,
        `  − ${SDACHA_2029} — не проходит D94: лотов 0 < 5`,
        GONE,
        `  лотов меньше порога D94 (${thin.path} — 2) — не публикуется: published() снимает тонкую строку на эпохе сборки (D136); в публикации — ошибка`, // prettier-ignore
        AHEAD,
      ],
    });
    for (const out of [empty, thin])
      expect(landingsGate({ ...o, drift: { added: [], removed: [out] }, publication: true }).level).toBe('error');
  });
  it('landingsGate: сборка раньше файла (verify и зоны на ANCHOR после re-anchor) — без re-anchor назад и LEGEND_EPOCH=<lock>', () => {
    const o = { base: '2028-03-25', build: ANCHOR };
    const empty: DriftOut = { path: SDACHA_2029, count: 0, min: 5, fail: ['count'] };
    const thin: DriftOut = { path: SDACHA_2029, count: 3, min: 5, fail: ['count'] };
    const BACK = 'сборка 2026-11-01 раньше эпохи публикации 2028-03-25 (verify, зоны на ANCHOR после re-anchor): re-anchor назад — откат демо'; // prettier-ignore
    const dead = (lines: string[]) => lines.filter((l) => /re-anchor \(D7\)|--epoch|LEGEND_EPOCH=/.test(l));
    // 0 лотов — warn (lock ≥ 2028-03-19 раньше давал exit 1 в verify навсегда — ревью data r3 adversary P2-2)
    const warn = landingsGate({ ...o, drift: { added: [SDACHA_2027], removed: [empty] }, publication: false });
    expect(warn.level).toBe('warn');
    expect(warn.lines.slice(-2)).toEqual([
      `  без лотов (${SDACHA_2029}) — не публикуется: published() снимает посадочную без лотов на эпохе сборки (50 §50.3)`,
      `  ${BACK}; посадочные — по файлу 2028-03-25, ничего делать не нужно`,
    ]);
    expect(dead(warn.lines)).toEqual([]);
    // 1…порог−1 — warn (D136), совет — тот же: откат демо не нужен
    const thinWarn = landingsGate({ ...o, drift: { added: [], removed: [thin] }, publication: false });
    expect([thinWarn.level, thinWarn.lines.at(-1)]).toEqual([
      'warn',
      `  ${BACK}; посадочные — по файлу 2028-03-25, ничего делать не нужно`,
    ]);
    expect(dead(thinWarn.lines)).toEqual([]);
    // публикационная сборка раньше lock (LEGEND_EPOCH в open) — на lock, без LEGEND_EPOCH
    const pub = landingsGate({ ...o, drift: { added: [], removed: [empty] }, publication: true });
    expect([pub.level, pub.lines.at(-1)]).toEqual(['error', `${BACK}; публикация — на lock 2028-03-25 (D7), без LEGEND_EPOCH`]);
    expect(dead(pub.lines)).toEqual([]);
  });
});

// Источник копий — seo/ репозитория и seo/ «после re-anchor» (lock 2026-12-20 и файл на нём): коммит re-anchor
// не должен краснить unit во всех зонах и в main (ревью data r3 adversary P1)
describe.each([
  ['seo/ репозитория', async () => SEO],
  ['seo/ после re-anchor на 2026-12-20', async () => join(await siteCopy('2026-12-20'), 'seo')],
])('CLI на копии: %s', (_, source) => {
  let from = SEO;
  beforeAll(async () => {
    from = await source();
  }, 60_000);
  const copy = (lock?: string) => siteCopy(lock, from);
  const OK = (epoch: string, build: string) =>
    new RegExp(`^\\[landings\\] ок: \\d+ посадочных, \\d+ у порога; эпоха ${epoch}, сборка ${build}\\n$`);
  const verify = { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'audit', LEGEND_EPOCH: ANCHOR };

  it('без lock: пересчёт на ANCHOR = файлу на ANCHOR; verify — ок; Δ 46: closed/verify — предупреждение, open demo — exit 1', async () => {
    const s = await copy();
    expect(cli(s, []).code).toBe(0);
    const file = readFile(s);
    expect([file.epoch, paths(file.pages)]).toEqual([ANCHOR, paths(atAnchor)]);
    expect(cli(s, ['--check'], verify)).toEqual({ code: 0, out: expect.stringMatching(OK(ANCHOR, ANCHOR)), err: '' });

    const closed = cli(s, ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2026-12-17' });
    expect([closed.code, closed.out]).toEqual([0, expect.stringMatching(OK(ANCHOR, '2026-12-17'))]);
    expect(closed.err).toContain('[landings] предупреждение: на эпохе сборки 2026-12-17');
    expect(closed.err).toContain(`  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`);
    expect(closed.err).toContain('публикация на 2026-12-17 — только после re-anchor (D7)');

    const pub = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo', LEGEND_EPOCH: '2026-12-17' });
    expect(pub.code).toBe(1);
    expect(pub.err).toContain(`  − ${SDACHA_2027} — не проходит D94: zhks, zhkShare`);
    expect(pub.err).toContain('нужен re-anchor (D7): node scripts/catalog/landings.mjs --epoch 2026-12-17');
  }, 120_000);

  it('lock 2026-12-20: файл на lock; verify на ANCHOR — предупреждение без re-anchor назад; open из чужого cwd — ок', async () => {
    const s = await copy('2026-12-20');
    expect(cli(s, []).code).toBe(0);
    expect(readFile(s).epoch).toBe('2026-12-20');
    const v = cli(s, ['--check'], verify);
    expect([v.code, v.out]).toEqual([0, expect.stringMatching(OK('2026-12-20', ANCHOR))]);
    expect(v.err).toContain(`  + ${SDACHA_2027} — проходит, но не опубликована`);
    expect(v.err).toContain('раньше эпохи публикации 2026-12-20');
    expect(v.err).not.toContain('re-anchor (D7)');
    // cwd без seo/: lock и эпоха сборки — обе из OKOEM_SITE_DIR, ложного drift нет
    const open = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' }, tmpdir());
    expect(open).toEqual({ code: 0, out: expect.stringMatching(OK('2026-12-20', '2026-12-20')), err: '' });
    // файл другой эпохи — устарел
    writeFileSync(join(s, 'seo', 'epoch.lock'), '2027-01-10\n');
    expect(cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' }).code).toBe(1);
  }, 120_000);

  it('посадочная без лотов на эпохе сборки — предупреждение (её снимает published()): closed с 2027-06-17, verify при lock 2028-03-25', async () => {
    const GONE = 'не публикуется: published() снимает посадочную без лотов на эпохе сборки';
    const closed = cli(await copy(), ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2027-06-17' });
    expect([closed.code, closed.out]).toEqual([0, expect.stringMatching(OK(ANCHOR, '2027-06-17'))]);
    expect(closed.err).toContain(`  − ${SDACHA_2027} — не проходит D94: лотов 0 < 5`);
    expect(closed.err).toContain(`  без лотов (${SDACHA_2027}) — ${GONE}`);
    expect(cli(await copy(), ['--check'], { INDEXING_MODE: 'closed', LEGEND_EPOCH: '2027-06-16' }).err).not.toContain(GONE); // ещё есть лоты

    // lock ≥ 2028-03-19: verify и зоны на ANCHOR — раньше exit 1 навсегда (ревью data r3 adversary P2-2)
    const s = await copy('2028-03-25');
    expect(paths(readFile(s).pages)).toContain(SDACHA_2029);
    const v = cli(s, ['--check'], verify);
    expect([v.code, v.out]).toEqual([0, expect.stringMatching(OK('2028-03-25', ANCHOR))]);
    expect(v.err).toContain(`  − ${SDACHA_2029} — не проходит D94: лотов 0 < 5`);
    expect(v.err).toContain(`  без лотов (${SDACHA_2029}) — ${GONE}`);
    expect(v.err).toContain('re-anchor назад — откат демо; посадочные — по файлу 2028-03-25, ничего делать не нужно');
    expect(v.err).not.toMatch(/LEGEND_EPOCH=|--epoch/);
    // публикация на lock — расхождения нет
    expect(cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' })).toEqual({
      code: 0,
      out: expect.stringMatching(OK('2028-03-25', '2028-03-25')),
      err: '',
    });
  }, 180_000);

  it('аргументы и кривые эпохи: --epoch без даты, несуществующая дата, LEGEND_EPOCH и lock не дата — exit 2 одной строкой', async () => {
    const s = await copy();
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
    writeFileSync(join(s, 'seo', 'epoch.lock'), '2026-13-01\n');
    const r = cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' });
    expect([r.code, r.err]).toEqual([2, expect.stringMatching(/^\[landings\] [^\n]*2026-13-01[^\n]*\n$/)]);
    writeFileSync(join(s, 'seo', 'epoch.lock'), '\n');
    expect(siteEpochs(s, { INDEXING_MODE: 'open' })).toEqual({ base: ANCHOR, build: ANCHOR });
    expect(cli(s, ['--check'], { INDEXING_MODE: 'open', PUBLIC_SITE_ENV: 'demo' })).toEqual({
      code: 0,
      out: expect.stringMatching(OK(ANCHOR, ANCHOR)),
      err: '',
    });
  }, 180_000);
});
