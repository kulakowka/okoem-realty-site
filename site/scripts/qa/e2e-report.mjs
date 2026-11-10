// Отчёт Playwright (JSON reporter, dist-report/e2e.json) → ошибки и предупреждения гейта `e2e` verify (60 §60.15.2).
// Ключ ошибки — «[e2e] спек › заголовок [проект]» без текста ошибки: храповик known.json не плывёт от чисел и таймингов;
// текст — предупреждением «[e2e:why] …». Спек — файл корневого suite, а не место вызова test(): тесты eachTemplate()
// объявлены в helpers.ts, и ключ «helpers.ts › …» терял спек и сиротил записи known.json (ревью qa r1 P1-3, P2-5).
// Аннотации `warning` (эталон pending, D112) — предупреждения. Ошибки прогона вне тестов (report.errors) и прерванные
// тесты — ошибки; пропуски видны сводкой «[e2e:skip] причина × N» (кроме отбора проектов).
// Спеки qa (e2e/*.spec.ts, не legal/ и seo/ qa-gates) строже (ревью qa r1 P1-10, P2-14):
//   · skip — только с аннотацией `qa-skip` из helpers.ts (notDelivered, awaitZone, awaitMedia, only, cookie по dist-ym), и
//     её основание сверяется с текущей сдачей: «url:/путь» — страница ещё pending, «zone:z» — зона z ещё не сдана,
//     «media:id» — id ещё нет в media-manifest, «ym» — прогон не по dist-ym, «project» — не во всех проектах сразу;
//     текст причины ничего не решает — `test.skip(true, '… — шаблон не сдан')` в обход helpers.ts — ошибка;
//   · `test.fixme()` — ошибка (у qa-gates — пропуск сводкой).
// Инверсия — во всех спеках, qa-gates тоже (законной нет нигде): ожидаемый исход не «passed» и не «skipped» — по полю
// `expectedStatus` из JSON, а не по аннотации: `test.info().expectedStatus = 'failed' | 'timedOut'` аннотаций не оставляет
// (ревью qa r2 P1-11, r3 P1-10); `test.fail()` — то же поле. Подмена исхода: у результата «passed» или «skipped» есть
// errors (`afterEach((_, i) => { i.status = 'passed' })` после упавшего expect — ревью qa r3 P1-10) — ошибка.
// Пропуск только по `project` во всех проектах — ошибка: опечатка в only() молча выключала тест (ревью qa r2 P2-13).
// Пропуск во всех проектах прогона по одной и той же причине (кроме оснований сдачи url, zone, media, ym) — тест не идёт
// нигде: в полном прогоне ошибка, иначе предупреждение (ревью qa r3 P2-17: `test.skip(info.project.name !== 'опечатка')`).
// strict (полный прогон): нестабильный тест — ошибка (повтор не прячет гонку).

/**
 * @typedef {{ type: string, description?: string }} Annotation
 * @typedef {{ title: string, file?: string, specs?: Spec[], suites?: Suite[] }} Suite
 * @typedef {{ title: string, file: string, tests: { projectName: string, status: string, expectedStatus?: string, results: Result[], annotations?: Annotation[] }[] }} Spec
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

/** Аннотация пропуска helpers.ts: основание — `url:/путь`, `zone:<зона>`, `media:<id>`, `project`, `ym` */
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
 * @typedef {{ pending?: (url: string) => boolean, zoneDone?: (zone: string) => boolean, media?: (id: string) => boolean, ym?: boolean }} Sdk
 *   сдача прогона (QA_DELIVERED): pending/zoneDone — эталоны и зоны; media — id в media-manifest; ym — прогон по dist-ym
 */

/**
 * Законен ли пропуск спека qa: только аннотация qa-skip, и её основание ещё в силе
 * @param {Annotation[]} notes
 * @param {Sdk} sdk
 * @returns {string | null} null — законен, иначе причина ошибки
 */
export function skipIssue(notes, { pending, zoneDone, media, ym }) {
  const q = notes.find((a) => a.type === QA_SKIP)?.description;
  if (!q) return 'skip не из helpers.ts (нет аннотации qa-skip)';
  const [kind, ...rest] = q.split(':');
  const arg = rest.join(':');
  if (kind === 'url') return !pending || pending(arg) ? null : `skip «шаблон не сдан», а ${arg} сдан`;
  if (kind === 'zone') return !zoneDone || !zoneDone(arg) ? null : `skip «${arg} не сдан», а зона ${arg} сдана`;
  if (kind === 'media') return !media || !media(arg) ? null : `skip «${arg} нет у media», а ${arg} в media-manifest`;
  if (kind === 'ym') return !ym ? null : 'skip «только dist-ym» в прогоне по dist-ym';
  if (kind === 'project') return null; // во всех проектах сразу — ошибка сводки (summarizeE2E)
  return `qa-skip с неизвестным основанием «${q}»`;
}

/**
 * @param {Report} report
 * @param {{ strict?: boolean } & Sdk} [o] — strict: нестабильный тест — ошибка (полный прогон); остальное — сдача
 *   прогона для сверки qa-skip
 * @returns {{ errors: string[], warnings: string[], skips: { why: string, n: number }[], stats: { passed: number, failed: number, skipped: number, flaky: number } }}
 */
export function summarizeE2E(report, { strict = false, ...sdk } = {}) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  /** @type {Map<string, number>} */
  const skips = new Map();
  /** тест без проекта → проекты прогона, сколько пропустили его по `project` и причины прочих пропусков */
  /** @type {Map<string, { n: number, byProject: number, skipped: number, why: Set<string>, delivery: boolean }>} */
  const perTest = new Map();
  const projects = new Set();
  for (const e of report.errors ?? []) errors.push(`[e2e] ошибка прогона: ${firstLine(e.message) || 'без текста'}`);
  eachTest(report, ({ at, spec, t, last, notes }) => {
    const ours = !FOREIGN.test(spec);
    projects.add(t.projectName);
    const id = at.slice(0, at.lastIndexOf(' ['));
    const pt = perTest.get(id) ?? { n: 0, byProject: 0, skipped: 0, why: new Set(), delivery: false };
    pt.n++;
    const basis = notes.find((a) => a.type === QA_SKIP)?.description;
    if (t.status === 'skipped') {
      pt.skipped++;
      if (basis === 'project') pt.byProject++;
      else pt.why.add(notes.find((a) => a.type === 'skip')?.description ?? 'без причины');
      // основания сдачи (url, zone, media, ym) — законно «не идёт нигде», пока не сдано
      if (basis && /^(?:url|zone|media|ym)\b/.test(basis)) pt.delivery = true;
    }
    perTest.set(id, pt);
    for (const a of notes)
      if (a.type === 'warning' && a.description) {
        const w = `[e2e] ${a.description}`;
        if (!seen.has(w)) (seen.add(w), warnings.push(w));
      }
    const expected = t.expectedStatus ?? 'passed';
    if ((expected !== 'passed' && expected !== 'skipped') || notes.some((a) => a.type === 'fail'))
      errors.push(`[e2e] инверсия (expectedStatus «${expected}», test.fail): ${at} — падающая проверка зелёная`);
    else if (ours && notes.some((a) => a.type === 'fixme')) errors.push(`[e2e] test.fixme() в спеке qa: ${at} — пропуск без основания`);
    // исход подменён в хуке: у результата «passed»/«skipped» есть ошибки (expect упал, статус переписан)
    for (const r of t.results ?? [])
      if ((r.status === 'passed' || r.status === 'skipped') && (r.errors?.length || r.error))
        errors.push(
          `[e2e] исход подменён: результат «${r.status}» с ошибкой «${firstLine(r.error?.message ?? r.errors?.[0]?.message)}»: ${at}`,
        );
    if (last?.status === 'interrupted') errors.push(`[e2e] прерван: ${at}`);
    else if (t.status === 'unexpected') {
      errors.push(`[e2e] ${at}`);
      const why = firstLine(last?.error?.message ?? last?.errors?.[0]?.message);
      if (why) warnings.push(`[e2e:why] ${at}: ${why}`);
    } else if (t.status === 'flaky') (strict ? errors : warnings).push(`[e2e] нестабилен: ${at}`);
    else if (t.status === 'skipped') {
      const why = notes.find((a) => a.type === 'skip')?.description ?? 'без причины';
      const bad = ours && notes.every((a) => a.type !== 'fixme') ? skipIssue(notes, sdk) : null;
      if (bad) errors.push(`[e2e] ${bad}: ${at}: ${why}`);
      if (notes.find((a) => a.type === QA_SKIP)?.description !== 'project') skips.set(why, (skips.get(why) ?? 0) + 1);
    }
  });
  // пропущен по `project` во всех проектах прогона — тест не идёт нигде (опыт ревью: only(info, 'chromium-1400'))
  if (projects.size > 1)
    for (const [id, x] of perTest) {
      if (x.n !== projects.size || x.skipped !== x.n) continue;
      if (x.byProject === x.n) errors.push(`[e2e] пропущен по only() во всех проектах — не идёт нигде: ${id}`);
      else if (!x.delivery && x.why.size === 1 && x.byProject === 0)
        (strict ? errors : warnings).push(`[e2e] пропущен во всех проектах по одной причине «${[...x.why][0]}» — не идёт нигде: ${id}`);
    }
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
