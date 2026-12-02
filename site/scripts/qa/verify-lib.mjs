// Чистые функции оркестровки verify.mjs (60 §60.15.2; ревью qa r1 P1-11): выборка эталонов и сданные без страницы,
// итог гейта с known.json и skip, разбор вывода скриптов, сверка серии LH с ожидаемым набором, грязное дерево, метки
// заглушек §7.4, строгость интеграции, штамп сборки. Тесты — verify-lib.test.ts (опыты ревью — готовые кейсы).
import { applyKnown, entryOf, knownCount } from './known.mjs';
import { selectTemplates } from './templates.mjs';

/** @typedef {import('./templates.mjs').Template} Template */
/** @typedef {{ errors?: string[], warnings?: string[], note?: string, skip?: string }} GateOut */
/** @typedef {{ step: number, id: string, status: 'ok' | 'warn' | 'fail' | 'skip', ms: number, errors: string[], warnings: string[], known: { e: string, zone: string }[], note: string }} GateResult */

/**
 * Эталоны прогона: выбранные (specs; null — все) и есть в dist. Нет страницы: pending — «вне прогона», сданный — ещё и
 * в missing (verify --zone: свой эталон зоны без страницы — ошибка [templates], а не тихий пропуск; ревью qa r1 P0-2)
 * @param {Template[]} templates
 * @param {readonly string[] | null} specs
 * @param {(e: Template) => boolean} exists
 */
export function pickTemplates(templates, specs, exists) {
  const chosen = specs ? selectTemplates(templates, specs) : templates;
  const run = chosen.filter(exists);
  const away = chosen.filter((e) => !exists(e));
  return {
    run,
    skipped: away.map((e) => `${e.key} ${e.url}${e.pending ? ' — pending' : ' — сдан, нет в dist'}`),
    missing: away.filter((e) => !e.pending),
  };
}

/**
 * Гейт [templates] verify: сданный эталон без страницы в dist — ошибка; у своих эталонов зоны — с пометкой зоны;
 * pending со страницей — предупреждение «снять pending» (ревью qa r2 P2-22), но только если зона-владелец шаблона уже
 * влита (ownerMerged): каркас core «/» есть в каждой сборке, а T01 — complex, и без этого условия предупреждение ложно
 * всегда (ревью qa r1 P2-15)
 * @param {Template[]} templates — с учётом сдачи зоны (pending снят у своих)
 * @param {(e: Template) => boolean} exists
 * @param {{ zone?: string, own?: (e: Template) => boolean, ownerMerged?: (e: Template) => boolean }} [o]
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function templateIssues(templates, exists, { zone, own = () => false, ownerMerged = () => false } = {}) {
  return {
    errors: templates
      .filter((e) => !e.pending && !exists(e))
      .map((e) => `[templates] ${e.key} ${e.url}: ${zone && own(e) ? `сдан зоной ${zone}` : 'сдан'}, нет в dist`),
    warnings: templates
      .filter((e) => e.pending && exists(e) && ownerMerged(e))
      .map((e) => `[templates] ${e.key} ${e.url}: зона-владелец влита, страница есть — снять pending (D112)`),
  };
}

/**
 * Зоны, влитые в ветку сборки, по `git log --format=%s`: синк фазы 1 «Sync zone/<z> into main» и merge фазы 2
 * (`git merge --no-ff`, §7.4: «Merge branch 'zone/<z>'» — в main без « into …»). Только тема целиком с начала строки:
 * «revert: Sync zone/…» и «Merge branch 'main' into zone/<z>» — не влитие зоны (ревью qa r2 P2-18)
 * @param {string} subjects
 */
export const mergedZones = (subjects) =>
  new Set(
    [...subjects.matchAll(/^(?:Sync zone\/([a-z-]+) into main\b|Merge branch 'zone\/([a-z-]+)'(?: into main)?$)/gm)].map(
      (m) => m[1] ?? m[2],
    ),
  );

/**
 * Неизвестные id в --only/--skip (ревью qa r2 P2-20): опечатка не должна снимать гейт молча; `lh:<эталон>` — эталон
 * templates.json
 * @param {readonly string[]} ids
 * @param {readonly string[]} gates
 * @param {Template[]} templates
 */
export function unknownIds(ids, gates, templates) {
  return ids.filter((id) => {
    if (gates.includes(id)) return false;
    if (!id.startsWith('lh:')) return true;
    try {
      return !selectTemplates(templates, [id.slice(3)]).length;
    } catch {
      return true;
    }
  });
}

/**
 * Зона-владелец шаблона или эталона по zones.json[z].templates (ключ `T08:free`, шаблон `T08` или `T27:kontakty`)
 * @param {Record<string, { templates?: string[] }>} zones
 * @param {{ key?: string, t: string, variant?: string }} e
 */
export const ownersOf = (zones, e) =>
  Object.entries(zones)
    .filter(([, z]) => (z.templates ?? []).some((k) => k === e.key || k === e.t || k === `${e.t}:${e.variant}`))
    .map(([name]) => name);

/**
 * URL сборки, чей маршрут — зоны z (overflow в --zone, §6.7; ревью qa r2 P1-17): URL эталона — по его ключу; иначе
 * шаблон routes.ts, если им владеет ровно одна зона (T27, T29 — варианты разных зон: только их эталоны). Шаблон, у
 * которого страниц больше cap (T08 — 717 лотов), — равномерная выборка cap плюс эталоны и risk — страницы риска
 * раскладки (лоты с самым длинным H1, адресом и ценой, h1-lib riskLots; ревью qa r1 P2-16), если они маршруты зоны;
 * полный прогон мерит все URL.
 * @param {readonly string[]} urls — все URL dist
 * @param {string} zone
 * @param {Record<string, { templates?: string[] }>} zones
 * @param {Template[]} templates
 * @param {(url: string) => string | null} templateOf — routes.ts
 * @param {number} [cap]
 * @param {readonly string[]} [risk]
 * @returns {{ urls: string[], sampled: string[] }} sampled — «T08: 60 из 717 + риск 9»
 */
export function zoneUrls(urls, zone, zones, templates, templateOf, cap = 60, risk = []) {
  const byUrl = new Map(templates.map((e) => [e.url, e]));
  /** @type {Map<string, string[]>} шаблон → URL зоны */
  const byT = new Map();
  const pinned = new Set();
  for (const u of urls) {
    const e = byUrl.get(u);
    if (e) {
      if (ownersOf(zones, e).includes(zone)) pinned.add(u);
      continue;
    }
    const t = templateOf(u);
    if (!t) continue;
    const owners = Object.entries(zones)
      .filter(([, z]) => (z.templates ?? []).some((k) => k === t || k.startsWith(`${t}:`)))
      .map(([name]) => name);
    if (owners.length === 1 && owners[0] === zone) byT.set(t, [...(byT.get(t) ?? []), u]);
  }
  const out = new Set(pinned);
  const sampled = [];
  for (const [t, list] of byT) {
    const sorted = [...list].sort();
    if (sorted.length <= cap) sorted.forEach((u) => out.add(u));
    else {
      for (let i = 0; i < cap; i++) out.add(sorted[Math.floor((i * sorted.length) / cap)]);
      const mine = new Set(sorted);
      const extra = risk.filter((u) => mine.has(u) && !out.has(u));
      extra.forEach((u) => out.add(u));
      sampled.push(`${t}: ${cap} из ${sorted.length}${extra.length ? ` + риск ${extra.length}` : ''}`);
    }
  }
  return { urls: [...out].sort(), sampled };
}

/**
 * Выборка URL по шаблонам для прогона WebKit (overflow 320, ревью r1 mobile P2-11): дефекты движка — в CSS шаблона,
 * а не в данных страницы, — все URL эталонов, до cap URL каждого шаблона routes.ts (равномерно по сортировке) и risk
 * (лоты риска раскладки), если они в списке; URL без шаблона — все
 * @param {readonly string[]} urls
 * @param {Template[]} templates
 * @param {(url: string) => string | null} templateOf
 * @param {number} [cap]
 * @param {readonly string[]} [risk]
 * @returns {{ urls: string[], sampled: string[] }} sampled — «T08: 12 из 717 + риск 3»
 */
export function sampleUrls(urls, templates, templateOf, cap = 12, risk = []) {
  const pinned = new Set(templates.map((e) => e.url));
  const all = new Set(urls);
  const out = new Set();
  /** @type {Map<string, string[]>} */
  const byT = new Map();
  for (const u of urls) {
    const t = pinned.has(u) ? null : templateOf(u);
    if (!t) out.add(u);
    else byT.set(t, [...(byT.get(t) ?? []), u]);
  }
  const sampled = [];
  for (const [t, list] of byT) {
    const sorted = [...list].sort();
    if (sorted.length <= cap) {
      sorted.forEach((u) => out.add(u));
      continue;
    }
    for (let i = 0; i < cap; i++) out.add(sorted[Math.floor((i * sorted.length) / cap)]);
    const mine = new Set(sorted);
    const extra = risk.filter((u) => all.has(u) && mine.has(u) && !out.has(u));
    extra.forEach((u) => out.add(u));
    sampled.push(`${t}: ${cap} из ${sorted.length}${extra.length ? ` + риск ${extra.length}` : ''}`);
  }
  return { urls: [...out].sort(), sampled };
}

/**
 * Имя отчёта verify в dist-report: `--only` пишет `verify-only.{json,md}` — перезапуск гейтов не затирает отчёт полного
 * прогона (интеграция r3: затёрт отчёт прогона № 1, пришлось гнать второй, 2 ч 20 мин)
 * @param {readonly string[]} only
 */
export const reportName = (only) => (only.length ? 'verify-only' : 'verify');

/**
 * Сдан ли шаблон цели ссылки: эталон с этим URL — по нему; иначе шаблон ждёт, пока pending хоть один его вариант (T27)
 * @param {Template[]} templates
 */
export const awaitedFn = (templates) => (/** @type {string} */ path, /** @type {string} */ t) =>
  templates.some((e) => e.url === path)
    ? templates.some((e) => e.url === path && e.pending)
    : templates.some((e) => e.t === t && e.pending);

/**
 * Итог гейта: known.json делит ошибки, skip — только без ошибок (иначе ошибки пропуска терялись бы; ревью qa r1 P1-6в).
 * `--zone z` (D112: свои сданные — строго; ревью qa r2 P1-14): записи known.json владельца z — ошибки «известно, но
 * твоё», исчезнувшие свои записи — предупреждения «убрать»; в полном прогоне — исчезнувшие все.
 * @param {number} step
 * @param {string} id
 * @param {GateOut} r
 * @param {import('./known.mjs').Known} known
 * @param {{ ms?: number, full?: boolean, zone?: string }} [o]
 * @returns {GateResult}
 */
export function gateResult(step, id, r, known, { ms = 0, full = false, zone } = {}) {
  if (r.skip && !(r.errors ?? []).length)
    return { step, id, status: 'skip', ms, errors: [], warnings: r.warnings ?? [], known: [], note: r.skip };
  const k = applyKnown(id, r.errors ?? [], known);
  const mine = (/** @type {string} */ z) => !!zone && z === zone;
  const errors = [
    ...k.errors,
    ...k.known.filter((x) => mine(x.zone)).map((x) => `${x.e} (известно в known.json, но это зона ${zone} — исправить до сдачи)`),
  ];
  const ownerOf = (/** @type {string} */ s) => {
    const v = known[id]?.[s.replace(/ \(n \d+ → \d+\)$/, '')];
    return v ? entryOf(v).zone : '';
  };
  const stale = k.stale.filter((s) => full || mine(ownerOf(s)));
  const warnings = [...(r.warnings ?? []), ...stale.map((s) => `исправлено? убрать или уменьшить в known.json: ${s}`)];
  const others = k.known.filter((x) => !mine(x.zone));
  const status = errors.length ? 'fail' : warnings.length || others.length ? 'warn' : 'ok';
  return { step, id, status, ms, errors, warnings, known: others, note: r.note ?? r.skip ?? '' };
}

/**
 * Вывод скрипта другой зоны: «✗ …» — ошибки, «△ …» — предупреждения; код ≠ 0 без «✗» — хвост вывода ошибкой
 * @param {string} id
 * @param {string} out
 * @param {number} code
 */
export function scriptMarks(id, out, code) {
  const pick = (/** @type {string} */ mark) =>
    out
      .split('\n')
      .filter((l) => new RegExp(`^\\s*${mark}`).test(l))
      .map((l) => `[${id}] ${l.replace(new RegExp(`^\\s*${mark}\\s*`), '')}`);
  const errors = pick('✗');
  const warnings = pick('△');
  if (code && !errors.length) errors.push(`[${id}] → ${code}: ${tail(out, 2).join(' ⏎ ')}`);
  return { errors, warnings };
}
export const tail = (/** @type {string} */ s, n = 25) => s.trim().split('\n').slice(-n);

/**
 * Ожидаемые замеры LH: эталон × форма; `zone` — desktop только у шаблонов `desktop` (до D140 п. 9; verify теперь
 * зовёт без zone — desktop на всех эталонах зоны)
 * @param {Template[]} entries
 * @param {readonly ('mobile' | 'desktop')[]} forms
 * @param {{ zone?: boolean, desktop: ReadonlySet<string> }} o
 */
export const lhExpected = (entries, forms, { zone = false, desktop }) =>
  forms.flatMap((form) => entries.filter((e) => form === 'mobile' || !zone || desktop.has(e.t)).map((e) => ({ key: e.key, form })));

/**
 * Последняя строка summary.jsonl на эталон × форму (повтор × 3 перекрывает первый прогон)
 * @template {{ key: string, form: string }} R
 * @param {R[]} rows
 * @returns {R[]}
 */
export const lastRows = (rows) => [...new Map(rows.map((r) => [`${r.form}|${r.key}`, r])).values()];

/**
 * Замеры, которых нет в summary.jsonl: LH упал на середине серии — оставшиеся эталоны не «зелёные» (ревью qa r1 P0-3)
 * @param {{ key: string, form: string }[]} expected
 * @param {{ key: string, form: string }[]} rows
 */
export function lhMissing(expected, rows) {
  const got = new Set(rows.map((r) => `${r.form}|${r.key}`));
  return expected
    .filter((x) => !got.has(`${x.form}|${x.key}`))
    .map((x) => `[lh] нет замера ${x.key} ${x.form} (сбой Lighthouse? dist-report/logs)`);
}

/**
 * Гейт unit по JSON vitest и коду выхода (ревью qa r1 P1-10): упавшие тесты и файлы; код ≠ 0 без упавших в JSON
 * (необработанная ошибка — vitest пишет success: true) — ошибка; в своих файлах зоны skip/todo — ошибки. Инверсия `.fails`
 * (в JSON — passed) — по репортёру qa/vitest-fails.mjs (options.fails задачи; ревью qa r2 P1-11: псевдоним, импорт под
 * другим именем и `test.extend` исходник не выдаёт): ошибка в любом файле (ревью qa r3 P1-10). Сверка с итогом
 * vitest «N expected fail»: репортёр не записал или нашёл меньше — ошибка (иначе обход вернулся бы молча)
 * @param {{ testResults: { name: string, status?: string, message?: string, assertionResults: { status: string, fullName: string }[] }[] } | null} j
 * @param {{ code?: number, out?: string, rel?: (f: string) => string, mine?: (rel: string) => boolean, fails?: { file: string, name: string }[] | null }} [o]
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function unitIssues(j, { code = 0, out = '', rel = (f) => f, mine = () => false, fails = null } = {}) {
  if (!j) return { errors: [`[vitest] → ${code}: ${tail(out, 3).join(' ⏎ ')}`], warnings: [] };
  const errors = j.testResults.flatMap((t) =>
    t.assertionResults.filter((a) => a.status === 'failed').map((a) => `[vitest] ${rel(t.name)} › ${a.fullName}`),
  );
  const warnings = [];
  for (const t of j.testResults.filter((x) => x.status === 'failed' && !x.assertionResults.length))
    errors.push(`[vitest] ${rel(t.name)}: ${(t.message ?? '').split('\n')[0]}`);
  if (code && !errors.length)
    errors.push(`[vitest] → ${code} без упавших тестов в JSON (необработанная ошибка?): ${tail(out, 3).join(' ⏎ ')}`);
  for (const t of j.testResults.filter((x) => mine(rel(x.name))))
    for (const a of t.assertionResults.filter((x) => SKIPPED.has(x.status)))
      errors.push(`[vitest] ${a.status} в файле зоны: ${rel(t.name)} › ${a.fullName}`);
  const said = expectedFails(out);
  if (!fails) {
    if (said) errors.push(`[vitest] инверсий .fails × ${said}, а отчёта qa/vitest-fails.mjs нет — файлы не проверены`);
    return { errors, warnings };
  }
  if (said > fails.length) errors.push(`[vitest] инверсий .fails по итогу vitest ${said}, в отчёте qa/vitest-fails.mjs ${fails.length}`);
  // инверсия — ошибка в любом файле (ревью qa r3 P1-10): законных .fails нет ни в одной зоне, а «чужой» файл зоны,
  // перевернувшей свой красный тест, сдавался зелёным
  for (const f of fails) errors.push(`[vitest] инверсия .fails: ${rel(f.file)} › ${f.name}`);
  return { errors, warnings };
}
const SKIPPED = new Set(['skipped', 'pending', 'todo', 'disabled']);

/**
 * src/.generated/* (gitignore) пишет prebuild шага 3, а тесты шага 2 их импортируют: файл прошлой сборки давал ложный ✗
 * (интеграция r2: catalog.json от 26.11 — quiz.test на ценах до SPEC 1.4 data). Файл → генератор без браузера, verify
 * зовёт его перед vitest
 */
export const UNIT_GENERATED = /** @type {Record<string, string[]>} */ ({ 'catalog.json': ['scripts/catalog/client.mjs'] });
/**
 * Тест читает src/.generated/<файл>, а генератора перед unit нет — ошибка: новый генерируемый файл снова дал бы ложный ✗
 * @param {{ rel: string, text: string }[]} tests — файлы *.test.{ts,mjs}
 * @param {Record<string, string[]>} [gens]
 */
export function generatedIssues(tests, gens = UNIT_GENERATED) {
  const errors = new Set();
  for (const t of tests)
    for (const m of t.text.matchAll(/['"`][^'"`\n]*\.generated\/([\w.-]+?)(?:\?[^'"`\n]*)?['"`]/g))
      if (!Object.hasOwn(gens, m[1]))
        errors.add(
          `[unit] ${t.rel}: читает src/.generated/${m[1]}, генератора перед unit нет (verify-lib UNIT_GENERATED) — тест увидит файл прошлой сборки`,
        );
  return [...errors];
}
/** «Tests  1 passed | 4 expected fail (5)» — итог vitest (ANSI снят) */
export const expectedFails = (/** @type {string} */ out) =>
  Number(/(\d+) expected fail/.exec(out.replace(/\u001b\[[0-9;]*m/g, ''))?.[1] ?? 0);

/**
 * Медиана LH по неполной серии (ревью qa r2 P2-26): из × 3 упали 2 — «медиана» из одного прогона без пометки
 * @param {{ key: string, form: string, runs?: unknown[], runsAsked?: number, crash?: string }[]} rows
 */
export const lhPartial = (rows) =>
  rows
    .filter((r) => !r.crash && (r.runsAsked ?? 1) > (r.runs?.length ?? 0))
    .map((r) => `[lh] ${r.key} ${r.form}: медиана по ${r.runs?.length ?? 0} из ${r.runsAsked} прогонов (сбои Lighthouse)`);

/**
 * Сбойные прогоны LH (runFault: runtimeError, LCP не измерен, Performance 0), которые lh.mjs повторил и не взял в
 * медиану (ревью qa r2 P2-16): перемежающийся настоящий дефект («LCP не измерен» у hero с opacity 0 и гонкой JS) прятался
 * в повторе. По всем строкам summary.jsonl (серия × 1 и её повтор × 3) на эталон × форму: сбои — предупреждение; в
 * полном прогоне сбой ≥ 2 раз — ошибка (один — шум общей машины, два — повторяется)
 * @param {{ key: string, form: string, faults?: string[], pending?: boolean }[]} rows — все строки, не только последние
 * @param {{ full?: boolean }} [o]
 * @returns {{ errors: string[], warnings: string[], total: number }}
 */
export function lhFaults(rows, { full = false } = {}) {
  /** @type {Map<string, { key: string, form: string, pending: boolean, why: string[] }>} */
  const by = new Map();
  for (const r of rows) {
    if (!r.faults?.length) continue;
    const k = `${r.form}|${r.key}`;
    const x = by.get(k) ?? { key: r.key, form: r.form, pending: !!r.pending, why: [] };
    x.why.push(...r.faults);
    by.set(k, x);
  }
  const errors = [];
  const warnings = [];
  let total = 0;
  for (const x of by.values()) {
    total += x.why.length;
    const msg = `[lh] сбоев LH ${x.why.length}: ${x.key} ${x.form} — ${[...new Set(x.why)].join('; ')}`;
    (full && x.why.length >= 2 && !x.pending ? errors : warnings).push(msg);
  }
  return { errors, warnings, total };
}

/**
 * Сдача по грязному дереву (ревью qa r1 P1-9): `git status --porcelain` рабочей копии зоны — кроме своей заметки
 * docs/zones/<z>.md (её дописывает accept) — ошибка
 * @param {string} porcelain
 * @param {string} zone
 */
export function dirtyIssues(porcelain, zone) {
  const note = `docs/zones/${zone}.md`;
  return porcelain
    .split('\n')
    .filter(Boolean)
    .map((l) => ({ st: l.slice(0, 2), path: l.slice(3).replace(/^"|"$/g, '') }))
    .filter((x) => !x.path.endsWith(note))
    .map((x) => `[zone-guard] незакоммичено: ${x.st.trim() || '?'} ${x.path} — сдача только по коммиту`);
}

/**
 * Метки заглушек §7.4 в отслеживаемых файлах (`git grep -c`: «путь:число»): к интеграции — 0 (§6.9, rc-1); то же —
 * следы пути проекта-донора «Сажень» (60 §60.19 DoD п. 8; ревью qa r2 P2-9)
 * @param {string} grepCount
 * @param {string} [what] — подпись маркера в ошибке (по умолчанию — метки заглушек)
 */
export function todoIssues(grepCount, what = '') {
  return grepCount
    .split('\n')
    .filter(Boolean)
    .map((l) => /^(.*):(\d+)$/.exec(l))
    .filter((m) => !!m)
    .map((m) => (what ? `[todo] ${m[1]}: ${what} × ${m[2]}` : `[todo] ${m[1]}: меток ${m[2]}`));
}

/**
 * Строгость полного прогона (DoD §6.9): эталон всё ещё pending и непустой known.json — ошибки, а не диагностика
 * @param {Template[]} templates
 * @param {import('./known.mjs').Known} known
 */
export function integrationIssues(templates, known) {
  const errors = templates.filter((e) => e.pending).map((e) => `[integration] ${e.key} ${e.url}: pending — шаблон не сдан`);
  const n = knownCount(known);
  if (n)
    for (const [gate, list] of Object.entries(known))
      for (const [k, v] of Object.entries(list))
        errors.push(`[integration] known.json ${gate}: ${k} (${typeof v === 'string' ? v : `${v.zone} × ${v.n}`})`);
  return errors;
}

/**
 * Готовую сборку варианта (dist-closed, dist-ym) можно взять, только если её штамп — с того же чистого коммита и профиля
 * (ревью qa r1 P2-14, P2-29); иначе — пересборка
 * @param {{ sha?: string, dirty?: boolean, env?: Record<string, string> } | null} stamp
 * @param {{ sha: string, dirty: boolean, env: Record<string, string> }} now
 */
export function stampFresh(stamp, now) {
  if (!stamp || now.dirty || stamp.dirty || stamp.sha !== now.sha) return false;
  return JSON.stringify(Object.entries(stamp.env ?? {}).sort()) === JSON.stringify(Object.entries(now.env).sort());
}

/**
 * Готовая сборка без build в этом прогоне (--only без build): не с HEAD или с грязного дерева — предупреждение
 * (интеграция r2: перезапуск списком гейтов в worktree взял dist-audit от 03.11 — эталонов 3 из 54)
 * @param {{ sha?: string, dirty?: boolean } | null} stamp — штамп .cache/qa-build
 * @param {{ sha: string, dirty: boolean }} now
 * @param {string} rel — каталог сборки
 */
export function distStale(stamp, now, rel) {
  if (stamp && stampFresh(stamp, { ...now, env: /** @type {any} */ (stamp).env ?? {} })) return null;
  const was = stamp ? `штамп ${stamp.sha}${stamp.dirty ? ' (грязное дерево)' : ''}` : 'штампа нет';
  return `[dist] ${rel} собрана не с HEAD ${now.sha}${now.dirty ? ' (дерево грязное)' : ''}: ${was} — гейты меряют старую сборку, в --only добавьте build`;
}

/**
 * Отчёт linkinator `--format json` из вывода процесса: JSON между первой `{` и последней `}`; нет или не разбирается —
 * null (linkinator 8 падает на `--timeout` с необработанным TimeoutError и пустым выводом — интеграция r1: гейт писал
 * «Unexpected end of JSON input» вместо причины)
 * @param {string} out
 * @returns {{ links: { url: string, state: string, status?: number, parent?: string }[] } | null}
 */
export function parseLinks(out) {
  const a = out.indexOf('{');
  const b = out.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    const j = JSON.parse(out.slice(a, b + 1));
    return j && Array.isArray(j.links) ? j : null;
  } catch {
    return null;
  }
}
