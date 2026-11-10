// Репортёр vitest для гейта unit (ревью qa r2 P1-11): тесты с инверсией `.fails` — по самой задаче (options.fails), а не
// по исходнику. Обходы псевдонимом (`const inv = it.fails`), импортом (`it as check` → `check.fails`) и `test.extend({}).fails`
// регэксп не видел; в JSON vitest такие тесты — `passed`. Выход: [{ file, name }] в outputFile (verify: VITEST_FAILS).
import { writeFileSync } from 'node:fs';

/** @typedef {{ file: string, name: string }} InvertedTest */

export default class FailsReporter {
  /** @param {{ outputFile?: string }} [o] */
  constructor(o = {}) {
    this.file = o.outputFile;
  }

  /** @param {ReadonlyArray<import('vitest/node').TestModule>} modules */
  onTestRunEnd(modules) {
    if (!this.file) return;
    /** @type {InvertedTest[]} */
    const out = [];
    for (const m of modules) for (const t of m.children.allTests()) if (t.options.fails) out.push({ file: m.moduleId, name: t.fullName });
    writeFileSync(this.file, JSON.stringify(out, null, 1));
  }
}
