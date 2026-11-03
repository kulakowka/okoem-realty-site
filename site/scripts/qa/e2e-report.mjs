// Отчёт Playwright (JSON reporter, dist-report/e2e.json) → ошибки и предупреждения гейта `e2e` verify (60 §60.15.2).
// Ключ ошибки — «[e2e] файл › заголовок [проект]» без текста ошибки: храповик known.json не плывёт от чисел и таймингов;
// текст — предупреждением «[e2e:why] …». Аннотации `warning` (эталон pending, D112) — предупреждения.

/**
 * @typedef {{ title: string, file?: string, specs?: Spec[], suites?: Suite[] }} Suite
 * @typedef {{ title: string, file: string, tests: { projectName: string, status: string, results: Result[], annotations?: { type: string, description?: string }[] }[] }} Spec
 * @typedef {{ status: string, error?: { message?: string }, errors?: { message?: string }[], annotations?: { type: string, description?: string }[] }} Result
 */

const ANSI = /\u001b\[[0-9;]*m/g;
/** Первая содержательная строка ошибки, ≤ 200 знаков */
export const firstLine = (/** @type {string | undefined} */ m) =>
  (m ?? '')
    .replace(ANSI, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !/^Error: expect\(/.test(l) && !/^Call log:/.test(l))
    ?.slice(0, 200) ?? '';

/**
 * @param {{ suites?: Suite[], stats?: { expected?: number, unexpected?: number, skipped?: number, flaky?: number } }} report
 * @returns {{ errors: string[], warnings: string[], stats: { passed: number, failed: number, skipped: number, flaky: number } }}
 */
export function summarizeE2E(report) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  /** Верхний уровень — файлы, вложенные — describe @param {Suite} s @param {string[]} path @param {boolean} top */
  const walk = (s, path, top) => {
    const here = top || !s.title ? path : [...path, s.title];
    for (const sp of s.specs ?? [])
      for (const t of sp.tests) {
        const title = [...here, sp.title].join(' › ');
        const at = `${sp.file.replace(/^.*?e2e\//, '')} › ${title} [${t.projectName}]`;
        const last = t.results.at(-1);
        for (const a of [...(t.annotations ?? []), ...(last?.annotations ?? [])])
          if (a.type === 'warning' && a.description) {
            const w = `[e2e] ${a.description}`;
            if (!seen.has(w)) (seen.add(w), warnings.push(w));
          }
        if (t.status === 'unexpected') {
          errors.push(`[e2e] ${at}`);
          const why = firstLine(last?.error?.message ?? last?.errors?.[0]?.message);
          if (why) warnings.push(`[e2e:why] ${at}: ${why}`);
        } else if (t.status === 'flaky') warnings.push(`[e2e] нестабилен: ${at}`);
      }
    for (const c of s.suites ?? []) walk(c, here, false);
  };
  for (const s of report.suites ?? []) walk(s, [], true);
  const st = report.stats ?? {};
  return {
    errors,
    warnings,
    stats: { passed: st.expected ?? 0, failed: st.unexpected ?? 0, skipped: st.skipped ?? 0, flaky: st.flaky ?? 0 },
  };
}
