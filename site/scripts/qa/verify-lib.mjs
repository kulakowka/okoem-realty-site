// Чистые функции оркестровки verify.mjs (60 §60.15.2; ревью qa r1 P1-11): выборка эталонов и сданные без страницы,
// итог гейта с known.json и skip, разбор вывода скриптов, сверка серии LH с ожидаемым набором, грязное дерево, метки
// заглушек §7.4, строгость интеграции, штамп сборки. Тесты — verify-lib.test.ts (опыты ревью — готовые кейсы).
import { applyKnown, knownCount } from './known.mjs';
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
 * Гейт [templates] verify: сданный эталон без страницы в dist — ошибка; у своих эталонов зоны — с пометкой зоны
 * @param {Template[]} templates — с учётом сдачи зоны (pending снят у своих)
 * @param {(e: Template) => boolean} exists
 * @param {{ zone?: string, own?: (e: Template) => boolean }} [o]
 */
export function templateIssues(templates, exists, { zone, own = () => false } = {}) {
  return templates
    .filter((e) => !e.pending && !exists(e))
    .map((e) => `[templates] ${e.key} ${e.url}: ${zone && own(e) ? `сдан зоной ${zone}` : 'сдан'}, нет в dist`);
}

/**
 * Сдан ли шаблон цели ссылки: эталон с этим URL — по нему; иначе шаблон ждёт, пока pending хоть один его вариант (T27)
 * @param {Template[]} templates
 */
export const awaitedFn = (templates) => (/** @type {string} */ path, /** @type {string} */ t) =>
  templates.some((e) => e.url === path)
    ? templates.some((e) => e.url === path && e.pending)
    : templates.some((e) => e.t === t && e.pending);

/**
 * Итог гейта: known.json делит ошибки, skip — только без ошибок (иначе ошибки пропуска терялись бы; ревью qa r1 P1-6в)
 * @param {number} step
 * @param {string} id
 * @param {GateOut} r
 * @param {import('./known.mjs').Known} known
 * @param {{ ms?: number, full?: boolean }} [o] — full: исчезнувшие записи known.json — предупреждения «убрать»
 * @returns {GateResult}
 */
export function gateResult(step, id, r, known, { ms = 0, full = false } = {}) {
  if (r.skip && !(r.errors ?? []).length)
    return { step, id, status: 'skip', ms, errors: [], warnings: r.warnings ?? [], known: [], note: r.skip };
  const k = applyKnown(id, r.errors ?? [], known);
  const warnings = [...(r.warnings ?? []), ...(full ? k.stale.map((s) => `исправлено? убрать или уменьшить в known.json: ${s}`) : [])];
  const status = k.errors.length ? 'fail' : warnings.length || k.known.length ? 'warn' : 'ok';
  return { step, id, status, ms, errors: k.errors, warnings, known: k.known, note: r.note ?? r.skip ?? '' };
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
 * Ожидаемые замеры LH: эталон × форма; desktop у зоны — только DESKTOP (D98 п. 2)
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
 * Метки заглушек §7.4 в отслеживаемых файлах (`git grep -c`: «путь:число»): к интеграции — 0 (§6.9, rc-1)
 * @param {string} grepCount
 */
export function todoIssues(grepCount) {
  return grepCount
    .split('\n')
    .filter(Boolean)
    .map((l) => /^(.*):(\d+)$/.exec(l))
    .filter((m) => !!m)
    .map((m) => `[todo] ${m[1]}: меток ${m[2]}`);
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
