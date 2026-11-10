// Репортёр инверсий .fails на живом vitest (ревью qa r2 P1-11): прямой вызов и три обхода, которые регэксп по исходнику
// пропускал, — псевдоним, импорт под другим именем, test.extend. Итог «N expected fail» совпадает с отчётом.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { expectedFails } from './verify-lib.mjs';

const run = promisify(execFile);
const SITE = fileURLToPath(new URL('../..', import.meta.url));

describe('qa/vitest-fails: инверсии по options.fails', () => {
  it('прямой it.fails, псевдоним, импорт `it as check`, test.extend — все в отчёте', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-fails-'));
    try {
      symlinkSync(join(SITE, 'node_modules'), join(dir, 'node_modules'));
      writeFileSync(
        join(dir, 'inv.test.ts'),
        [
          "import { describe, expect, it, it as check, test } from 'vitest';",
          'const inv = it.fails;',
          'const ext = test.extend({});',
          "describe('d', () => {",
          "  it.fails('a', () => expect(1).toBe(2));",
          "  inv('b', () => expect(1).toBe(2));",
          "  check.fails('c', () => expect(1).toBe(2));",
          "  ext.fails('e', () => expect(1).toBe(2));",
          "  it('ok', () => expect(1).toBe(1));",
          '});',
        ].join('\n'),
      );
      const out = join(dir, 'fails.json');
      writeFileSync(
        join(dir, 'vitest.config.mjs'),
        `export default { test: { include: ['*.test.ts'], fsModuleCache: false, reporters: ['default', [${JSON.stringify(
          join(SITE, 'scripts/qa/vitest-fails.mjs'),
        )}, { outputFile: ${JSON.stringify(out)} }]] } };`,
      );
      const r = await run(join(SITE, 'node_modules/.bin/vitest'), ['run'], { cwd: dir, env: { ...process.env, CI: '1', VITEST_JSON: '' } });
      const got = JSON.parse(readFileSync(out, 'utf8')) as { file: string; name: string }[];
      expect(got.map((x) => x.name).sort()).toEqual(['d > a', 'd > b', 'd > c', 'd > e']);
      expect(got.every((x) => x.file.endsWith('inv.test.ts'))).toBe(true);
      expect(expectedFails(r.stdout)).toBe(4);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
