// Отчёт Playwright (JSON reporter, dist-report/e2e.json) → ошибки и предупреждения гейта `e2e` verify (60 §60.15.2).
// Ключ ошибки — «[e2e] спек › заголовок [проект]» без текста ошибки: храповик known.json не плывёт от чисел и таймингов;
// текст — предупреждением «[e2e:why] …». Спек — файл корневого suite, а не место вызова test(): тесты eachTemplate()
// объявлены в helpers.ts, и ключ «helpers.ts › …» терял спек и сиротил записи known.json (ревью qa r1 P1-3, P2-5).
// Аннотации `warning` (эталон pending, D112) — предупреждения. Ошибки прогона вне тестов (report.errors) и прерванные
// тесты — ошибки; пропуски видны сводкой «[e2e:skip] причина × N» (кроме отбора проектов).
// Спеки qa (e2e/*.spec.ts, не legal/ и seo/ qa-gates) строже (ревью qa r1 P1-10, P2-14):
//   · skip — только с аннотацией `qa-skip` из helpers.ts (notDelivered, awaitZone, only, waitsFor, cookie по dist-ym), и
//     её основание сверяется с текущей сдачей: «url:/путь» — страница ещё pending, «zone:z» — зона z ещё не сдана;
//     текст причины ничего не решает — `test.skip(true, '… — шаблон не сдан')` в обход helpers.ts — ошибка;
//   · `test.fail()` / `test.fixme()` — ошибка: инверсия делает падающую проверку зелёной.
// strict (полный прогон): нестабильный тест — ошибка (повтор не прячет гонку).

/**
 * @typedef {{ type: string, description?: string }} Annotation
 * @typedef {{ title: string, file?: string, specs?: Spec[], suites?: Suite[] }} Suite
 * @typedef {{ title: string, file: string, tests: { projectName: string, status: string, results: Result[], annotations?: Annotation[] }[] }} Spec
 * @typedef {{ status: string, error?: { message?: string }, errors?: { message?: string }[], annotations?: Annotation[] }} Result
 * @typedef {{ suites?: Suite[], errors?: { message?: string }[], stats?: { expected?: number, unexpected?: number, skipped?: number, flaky?: number } }} Report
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

/** Аннотация пропуска helpers.ts: основание — `url:/путь`, `zone:<зона>`, `project`, `waits`, `ym` */
export const QA_SKIP = 'qa-skip';
/** Спеки qa-gates (legal, seo) — их пропуски только сводкой */
const FOREIGN = /^(?:legal|seo)\//;
/** Путь спека от e2e/ */
const specPath = (/** @type {string} */ f) => f.replace(/\\/g, '/').replace(/^.*?e2e\//, '');

/**
 * Обход отчёта: каждый тест с ключом «спек › describe › тест [проект]» (спек — файл корневого suite)
 * @param {Report} report
 * @param {(x: { at: string, spec: string, t: Spec['tests'][number], last: Result | undefined, notes: Annotation[] }) => void} fn
 */
export function eachTest(report, fn) {
  /** @param {Suite} s @param {string[]} path @param {string} spec */
  const walk = (s, path, spec) => {
    const here = !s.title || s.title === spec || s.file === s.title ? path : [...path, s.title];
    for (const sp of s.specs ?? [])
      for (const t of sp.tests) {
        const at = `${spec} › ${[...here, sp.title].join(' › ')} [${t.projectName}]`;
        const last = t.results.at(-1);
        fn({ at, spec, t, last, notes: [...(t.annotations ?? []), ...(last?.annotations ?? [])] });
      }
    for (const c of s.suites ?? []) walk(c, here, spec);
  };
  for (const s of report.suites ?? []) walk(s, [], specPath(s.file ?? s.title));
}

/** Ключи всех тестов отчёта (как в known.json) */
export function testKeys(/** @type {Report} */ report) {
  const out = new Set();
  eachTest(report, ({ at }) => out.add(`[e2e] ${at}`));
  return out;
}

/**
 * Записи known.json гейта e2e без теста в отчёте (переименован, перенесён в eachTemplate): такая запись не глушит
 * ничего и тихо сиротеет — ошибка (ревью qa r1 P2-13). Префиксы «прерван:» / «нестабилен:» — ключи того же теста.
 * @param {Report} report
 * @param {Record<string, unknown>} knownE2E
 */
export function orphanKnown(report, knownE2E) {
  const keys = testKeys(report);
  return Object.keys(knownE2E)
    .filter((k) => !keys.has(k.replace(/^\[e2e\] (?:прерван|нестабилен): /, '[e2e] ')))
    .map((k) => `[e2e] known.json: нет такого теста — ${k}`);
}

/**
 * Законен ли пропуск спека qa: только аннотация qa-skip, и её основание ещё в силе
 * @param {Annotation[]} notes
 * @param {{ pending?: (url: string) => boolean, zoneDone?: (zone: string) => boolean }} sdk — сдача прогона (QA_DELIVERED)
 * @returns {string | null} null — законен, иначе причина ошибки
 */
export function skipIssue(notes, { pending, zoneDone }) {
  const q = notes.find((a) => a.type === QA_SKIP)?.description;
  if (!q) return 'skip не из helpers.ts (нет аннотации qa-skip)';
  const [kind, ...rest] = q.split(':');
  const arg = rest.join(':');
  if (kind === 'url') return !pending || pending(arg) ? null : `skip «шаблон не сдан», а ${arg} сдан`;
  if (kind === 'zone') return !zoneDone || !zoneDone(arg) ? null : `skip «${arg} не сдан», а зона ${arg} сдана`;
  if (kind === 'project' || kind === 'waits' || kind === 'ym') return null;
  return `qa-skip с неизвестным основанием «${q}»`;
}

/**
 * @param {Report} report
 * @param {{ strict?: boolean, pending?: (url: string) => boolean, zoneDone?: (zone: string) => boolean }} [o] —
 *   strict: нестабильный тест — ошибка (полный прогон); pending/zoneDone — сдача прогона для сверки qa-skip
 * @returns {{ errors: string[], warnings: string[], skips: { why: string, n: number }[], stats: { passed: number, failed: number, skipped: number, flaky: number } }}
 */
export function summarizeE2E(report, { strict = false, pending, zoneDone } = {}) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  /** @type {Map<string, number>} */
  const skips = new Map();
  for (const e of report.errors ?? []) errors.push(`[e2e] ошибка прогона: ${firstLine(e.message) || 'без текста'}`);
  eachTest(report, ({ at, spec, t, last, notes }) => {
    const ours = !FOREIGN.test(spec);
    for (const a of notes)
      if (a.type === 'warning' && a.description) {
        const w = `[e2e] ${a.description}`;
        if (!seen.has(w)) (seen.add(w), warnings.push(w));
      }
    const inverted = ours && notes.find((a) => a.type === 'fail' || a.type === 'fixme');
    if (inverted) errors.push(`[e2e] test.${inverted.type}() в спеке qa: ${at} — инверсия прячет провал`);
    if (last?.status === 'interrupted') errors.push(`[e2e] прерван: ${at}`);
    else if (t.status === 'unexpected') {
      errors.push(`[e2e] ${at}`);
      const why = firstLine(last?.error?.message ?? last?.errors?.[0]?.message);
      if (why) warnings.push(`[e2e:why] ${at}: ${why}`);
    } else if (t.status === 'flaky') (strict ? errors : warnings).push(`[e2e] нестабилен: ${at}`);
    else if (t.status === 'skipped') {
      const why = notes.find((a) => a.type === 'skip')?.description ?? 'без причины';
      const bad = ours && notes.every((a) => a.type !== 'fixme') ? skipIssue(notes, { pending, zoneDone }) : null;
      if (bad) errors.push(`[e2e] ${bad}: ${at}: ${why}`);
      if (notes.find((a) => a.type === QA_SKIP)?.description !== 'project') skips.set(why, (skips.get(why) ?? 0) + 1);
    }
  });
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
