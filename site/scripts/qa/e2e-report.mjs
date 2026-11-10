// Отчёт Playwright (JSON reporter, dist-report/e2e.json) → ошибки и предупреждения гейта `e2e` verify (60 §60.15.2).
// Ключ ошибки — «[e2e] файл › заголовок [проект]» без текста ошибки: храповик known.json не плывёт от чисел и таймингов;
// текст — предупреждением «[e2e:why] …». Аннотации `warning` (эталон pending, D112) — предупреждения.
// Ошибки прогона вне тестов (report.errors: global setup, webServer, загрузка спека) и прерванные тесты — ошибки;
// пропуски видны сводкой «[e2e:skip] причина × N» (кроме отбора проектов) — skip сданного шаблона helpers.ts не даёт.
// Спеки qa (e2e/*.spec.ts, не legal/ и seo/ qa-gates): skip — только с причиной из белого списка helpers.ts (notDelivered,
// awaitZone, only, waitsFor, QA_YM), иначе ошибка — `test.skip(cond, why)` в обход не делает зелёным пропуск сданного
// (ревью qa r2 P1-15). strict (полный прогон): нестабильный тест — ошибка (повтор не прячет гонку).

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

/** Пропуск отбором проектов (helpers.only) — не сигнал, в сводку не идёт */
const PROJECT_SKIP = /^спек — только /;
/** Причины skip helpers.ts: notDelivered, awaitZone, only, waitsFor, cookie по dist-ym (QA_YM) */
export const SKIP_WHITELIST = [
  / — шаблон не сдан$/,
  / не сдан \(заглушка core\)$/,
  PROJECT_SKIP,
  /^ждёт: /,
  /^cookie — только по сборке dist-ym/,
];
/** Спеки qa-gates (legal, seo) — их причины skip только сводкой */
const FOREIGN = /^(?:legal|seo)\//;

/**
 * @param {{ suites?: Suite[], errors?: { message?: string }[], stats?: { expected?: number, unexpected?: number, skipped?: number, flaky?: number } }} report
 * @param {{ strict?: boolean }} [o] — strict: нестабильный тест — ошибка (полный прогон)
 * @returns {{ errors: string[], warnings: string[], skips: { why: string, n: number }[], stats: { passed: number, failed: number, skipped: number, flaky: number } }}
 */
export function summarizeE2E(report, { strict = false } = {}) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  /** @type {Map<string, number>} */
  const skips = new Map();
  for (const e of report.errors ?? []) errors.push(`[e2e] ошибка прогона: ${firstLine(e.message) || 'без текста'}`);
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
        if (last?.status === 'interrupted') errors.push(`[e2e] прерван: ${at}`);
        else if (t.status === 'unexpected') {
          errors.push(`[e2e] ${at}`);
          const why = firstLine(last?.error?.message ?? last?.errors?.[0]?.message);
          if (why) warnings.push(`[e2e:why] ${at}: ${why}`);
        } else if (t.status === 'flaky') (strict ? errors : warnings).push(`[e2e] нестабилен: ${at}`);
        else if (t.status === 'skipped') {
          const why = [...(t.annotations ?? []), ...(last?.annotations ?? [])].find((a) => a.type === 'skip')?.description ?? 'без причины';
          const file = sp.file.replace(/^.*?e2e\//, '');
          if (!FOREIGN.test(file) && !SKIP_WHITELIST.some((re) => re.test(why)))
            errors.push(`[e2e] skip вне белого списка helpers.ts: ${at}: ${why}`);
          if (!PROJECT_SKIP.test(why)) skips.set(why, (skips.get(why) ?? 0) + 1);
        }
      }
    for (const c of s.suites ?? []) walk(c, here, false);
  };
  for (const s of report.suites ?? []) walk(s, [], true);
  const st = report.stats ?? {};
  const top = [...skips].map(([why, n]) => ({ why, n })).sort((a, b) => b.n - a.n || a.why.localeCompare(b.why));
  warnings.push(...top.map((x) => `[e2e:skip] ${x.why} × ${x.n}`));
  return {
    errors,
    warnings,
    skips: top,
    stats: { passed: st.expected ?? 0, failed: st.unexpected ?? 0, skipped: st.skipped ?? 0, flaky: st.flaky ?? 0 },
  };
}
