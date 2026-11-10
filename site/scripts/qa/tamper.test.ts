// Статический запрет подмены исхода (ревью qa r3 P1-10): обходы ревью и псевдонимы — ошибки; строки, комментарии и
// обычные присвоения — нет. На живом vitest: `ctx.task.fails = true` в теле и `result.state = 'pass'` в afterEach JSON
// vitest показывает «passed» — ловит только этот запрет.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { tamperIssues, tamperScan } from './tamper.mjs';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const exec = promisify(execFile);
const at = (file: string, code: string) =>
  tamperIssues(file, code).map((e) => e.replace(/ — подмена исхода теста \(ревью qa r3 P1-10\)$/, ''));

describe('[tamper]: присвоения исхода в тестах', () => {
  it('vitest: task.fails, task.result.state/errors, task.mode, псевдонимы и деструктуризация', () => {
    const code = [
      "it('a', (ctx) => { ctx.task.fails = true; });",
      "afterEach((ctx) => { ctx.task.result.state = 'pass'; ctx.task.result.errors = []; });",
      'const t = ctx.task; t.mode = "skip";',
      'const { result } = ctx.task; result.state = "pass";',
      'const r = ctx.task.result!; r.errors = [];',
      "ctx.task['fails'] = true;",
      'obj.state = 1; cfg.mode = "x"; res.status = 404; x.errors = [];',
      "const s = 'ctx.task.fails = true'; // ctx.task.result.state = 'pass'",
    ].join('\n');
    expect(at('src/lib/a.test.ts', code)).toEqual([
      '[tamper] src/lib/a.test.ts:1: присвоение .fails',
      '[tamper] src/lib/a.test.ts:2: присвоение .state',
      '[tamper] src/lib/a.test.ts:2: присвоение .errors',
      '[tamper] src/lib/a.test.ts:3: присвоение .mode',
      '[tamper] src/lib/a.test.ts:4: присвоение .state',
      '[tamper] src/lib/a.test.ts:5: присвоение .errors',
      '[tamper] src/lib/a.test.ts:6: присвоение .fails',
    ]);
  });
  it('Playwright: expectedStatus, status у TestInfo (в e2e — любое .status =), Object.assign и defineProperty', () => {
    const code = [
      "test.info().expectedStatus = 'timedOut';",
      "test.afterEach(async ({}, info) => { info.status = 'passed'; });",
      "test.afterEach(async ({}, ti) => { ti.status = 'passed'; });",
      "Object.assign(test.info(), { status: 'passed' });",
      "Object.defineProperty(info, 'expectedStatus', { value: 'skipped' });",
      "Reflect.set(testInfo, 'status', 'passed');",
      "Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true }) });",
      'await route.fulfill({ status: 500 });',
    ].join('\n');
    expect(at('e2e/x.spec.ts', code)).toEqual([
      '[tamper] e2e/x.spec.ts:1: присвоение .expectedStatus',
      '[tamper] e2e/x.spec.ts:2: присвоение .status',
      '[tamper] e2e/x.spec.ts:3: присвоение .status',
      '[tamper] e2e/x.spec.ts:4: Object.assign(…, status)',
      '[tamper] e2e/x.spec.ts:5: Object.defineProperty(…, expectedStatus)',
      '[tamper] e2e/x.spec.ts:6: Reflect.set(…, status)',
    ]);
    // вне e2e `.status =` — только у TestInfo
    expect(at('scripts/a.test.ts', 'res.status = 404;\ninfo.status = "passed";')).toEqual([
      '[tamper] scripts/a.test.ts:2: присвоение .status',
    ]);
  });
  it('запасной разбор (код не разобрался): регэкспы без комментариев', () => {
    const code = '---\nctx.task.fails = true\n// info.status = 1\ntask.result.state = 2';
    expect(at('src/a.test.ts', code)).toEqual(['[tamper] src/a.test.ts:2: «.fails =»', '[tamper] src/a.test.ts:4: «task.result.state =»']);
  });
  it('репозиторий: тесты и e2e зоны — без подмен', () => {
    expect(tamperScan(SITE, 'unit')).toEqual([]);
    expect(tamperScan(SITE, 'e2e')).toEqual([]);
  });
  it('живой vitest: обходы ревью дают «passed» в JSON — ловит запрет, а не репортёр', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-tamper-'));
    try {
      symlinkSync(join(SITE, 'node_modules'), join(dir, 'node_modules'));
      const code = [
        "import { afterEach, expect, it } from 'vitest';",
        "afterEach((ctx) => { if (ctx.task.name === 'b') { ctx.task.result!.state = 'pass'; ctx.task.result!.errors = []; } });",
        "it('a', (ctx) => { ctx.task.fails = true; expect(1).toBe(2); });",
        "it('b', () => { expect(1).toBe(2); });",
      ].join('\n');
      writeFileSync(join(dir, 'inv.test.ts'), code);
      const out = join(dir, 'r.json');
      writeFileSync(join(dir, 'vitest.config.mjs'), `export default { test: { include: ['*.test.ts'], fsModuleCache: false } };`);
      await exec(join(SITE, 'node_modules/.bin/vitest'), ['run', '--reporter=json', `--outputFile=${out}`], {
        cwd: dir,
        env: { ...process.env, CI: '1' },
      }).catch((e) => e);
      const j = JSON.parse(readFileSync(out, 'utf8')) as { testResults: { assertionResults: { title: string; status: string }[] }[] };
      // сам vitest: оба «passed» (обход работает)
      expect(j.testResults[0].assertionResults.map((a) => `${a.title}:${a.status}`).sort()).toEqual(['a:passed', 'b:passed']);
      expect(at('inv.test.ts', code)).toEqual([
        '[tamper] inv.test.ts:2: присвоение .state',
        '[tamper] inv.test.ts:2: присвоение .errors',
        '[tamper] inv.test.ts:3: присвоение .fails',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
