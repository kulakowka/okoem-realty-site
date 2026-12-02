#!/usr/bin/env node
// Все гейты SPEC §6 одним прогоном (60 §60.15.2, §60.15.4) → dist-report/verify.{json,md}. usage:
//   node scripts/verify.mjs [--quick] [--zone <z>] [--dist <dir>] [--mode open|closed] [--only ids] [--skip ids]
//                           [--runs N] [--port P] [--keep-going] [--verbose]
// Шаги: 1 env · 2 static · 3 build · 4 dist · 5 serve · 6 browser · 7 closed · 8 ym · 9 report. --only пишет
// dist-report/verify-only.{json,md} — отчёт полного прогона не затирается (интеграция r3).
//   · полный (финал, D98): LH mobile и desktop × 3, медиана, все эталоны templates.json; overflow всех URL 320/360/390
//     и WebKit-телефон 320 по выборке шаблонов (ревью r1 mobile P2-11);
//   · --zone z: эталоны зоны (zones.json) считаются сданными — их провалы LH и раскладки — ошибки, pending — только у чужих
//     (D112); LH mobile × 1 и desktop × 1 на всех эталонах зоны (D140 п. 9), провал — повтор × 3 и медиана; zone-guard z;
//   · --quick: шаги 1–3, budget, LH T01, T04, T08 mobile × 1;
//   · --dist: без сборки, проверяется переданная сборка (шаги 7–8 — только без --dist); --mode — её режим;
//   · id гейтов: env check lint lint-styles lint-content contrast unit zone-guard todo mutate contract build templates
//     html-validate budget img motion seo-assert url-lock lint-ads feeds-assert link-graph uniqueness iptc media ad-area links
//     overflow-360 layout e2e transfer inp cls-load glyphs photocontrast lh lh:<T> shots lh-closed seo-mode lh-ym ym-diag
//     consent pdf-check storage-check integration (contract — шаг 2 по src и шаг 4 по dist;
//     overflow-360 и layout — ещё [field-font], [seg-fill], [control-fit] (qa/fit-lib.mjs) и WebKit 320;
//     layout — first-screen (+ WebKit 320), [bar-fit], [header-fit], crumbs, cells, hyphen и [price-line]; в полном — ещё overflow
//     768–1600 и h1-lines; motion — 40 §40.12 п. 1, 2, 8: [motion-css] CSS сборки, [motion-scope] и [lcp] HTML,
//     [video-assets]);
//   · гейт без скрипта (зона не сдана) — «skip» с причиной (skip с ошибками — провал); известные нарушения
//     (scripts/qa/known.json, со счётчиком) — предупреждения;
//   · эталон pending (зона не сдала шаблон): страница есть — LH и раскладка как диагностика (предупреждения), нет — пропуск;
//     сданный эталон без страницы — ошибка [templates]; в --zone — грязное дерево (кроме docs/zones/<z>.md) — ошибка;
//   · полный прогон — строгий (DoD §6.9): метки заглушек [todo], pending и known.json — ошибки [integration];
//   · сборка — в OUT_DIR (умолчание dist-audit), порт — PORT или порт worktree (qa/port.mjs: зона — свой, main — 4400).
// Падение гейта останавливает прогон после своего шага (кроме --keep-going); код выхода 1 — есть красные гейты.
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadavg } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { match } from '../src/lib/routes.ts';
import { orphanKnown, summarizeE2E } from './qa/e2e-report.mjs';
import { riskLots } from './qa/h1-lib.mjs';
import { loadKnown } from './qa/known.mjs';
import { contractIssues, distIssues } from './qa/contract.mjs';
import { motionScopeDist, videoAssetsDist } from './qa/motion-scope.mjs';
import { tamperScan } from './qa/tamper.mjs';
import { FRAME_NO_MAP } from './budget.mjs';
import { lengthTargets } from './qa/first-screen-lib.mjs';
import { parse as parseYaml } from 'yaml';
import { portOf } from './qa/port.mjs';
import { distFile, loadTemplates, pendingAt, selectTemplates, templateOf, zoneDone } from './qa/templates.mjs';
import {
  awaitedFn,
  dirtyIssues,
  distStale,
  gateResult,
  generatedIssues,
  integrationIssues,
  lastRows,
  lhExpected,
  lhFaults,
  lhPartial,
  lhMissing,
  parseLinks,
  mergedZones,
  ownersOf as templateOwners,
  pickTemplates,
  scriptMarks,
  stampFresh,
  tail,
  templateIssues,
  todoIssues,
  UNIT_GENERATED,
  unitIssues,
  unknownIds,
  reportName,
  sampleUrls,
  zoneUrls,
} from './qa/verify-lib.mjs';
import { loadZones, ownersOf as fileOwners } from './zone-guard.mjs';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const REPORT = join(SITE, 'dist-report');
// Mac общей машины уходит в Maintenance Sleep каждые ≈ 16 мин: браузерный CLI-тест «через сон» длится 600–990 с при
// тайм-ауте 60–180 (синк lot 26.11, интеграция r1: feeds-assert, overflow, ports). Пока жив verify — машина бодрая
// (`caffeinate -i -w pid`; не macOS или нет caffeinate — ничего)
if (process.platform === 'darwin')
  spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
const require = createRequire(import.meta.url);
const EPOCH = '2026-11-01'; // verify, зоны, тесты — без сдвига легенды (D7)
const CLOSED = ['T01', 'T03:tz', 'T08:free']; // §6.1: LH SEO = 100 в closed
const YM = ['T01', 'T08:free']; // §6.1: audit-ym
const QUICK = ['T01', 'T04:tz', 'T08:free']; // 60 §60.15.2
const WIDE = '768,1024,1280,1440,1600'; // §6.7: эталоны
/** Версии 60 §60.1 (точные) */
const VERSIONS = {
  astro: '7.4.4',
  '@astrojs/check': '0.9.12',
  typescript: '6.0.3',
  sharp: '0.35.5',
  lightningcss: '1.33.0',
  zod: '4.6.7',
  vitest: '5.0.5',
  '@playwright/test': '1.64.1',
  '@axe-core/playwright': '4.14.0',
  lighthouse: '13.6.0',
  'chrome-launcher': '1.2.2',
  'html-validate': '11.17.0',
  linkinator: '8.1.0',
  stylelint: '17.16.0',
  prettier: '3.9.10',
  'web-vitals': '6.2.3',
};
const STEPS = { 1: 'env', 2: 'static', 3: 'build', 4: 'dist', 5: 'serve', 6: 'browser', 7: 'closed', 8: 'ym', 9: 'report' };
/** Все id гейтов (шапка файла): --only/--skip — только из них и lh:<эталон> */
const GATE_IDS = [
  'env',
  'check',
  'lint',
  'lint-styles',
  'lint-content',
  'contrast',
  'unit',
  'zone-guard',
  'todo',
  'mutate',
  'contract',
  'build',
  'templates',
  'html-validate',
  'budget',
  'img',
  'motion',
  'seo-assert',
  'url-lock',
  'lint-ads',
  'feeds-assert',
  'link-graph',
  'uniqueness',
  'iptc',
  'media',
  'ad-area',
  'links',
  'overflow-360',
  'layout',
  'e2e',
  'transfer',
  'inp',
  'cls-load',
  'glyphs',
  'photocontrast',
  'lh',
  'shots',
  'lh-closed',
  'seo-mode',
  'lh-ym',
  'ym-diag',
  'consent',
  'pdf-check',
  'storage-check',
  'integration',
  'serve',
];

// ── аргументы ──
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv.splice(i, 2)[1];
};
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 && !!argv.splice(i, 1);
};
const quick = flag('--quick');
const keepGoing = flag('--keep-going');
const verbose = flag('--verbose');
const zone = opt('--zone');
const distArg = opt('--dist');
const mode = opt('--mode') ?? 'open';
const list = (v) =>
  v
    ? v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
const only = list(opt('--only'));
const skip = new Set(list(opt('--skip')));
const zones = loadZones();
// опечатка в --only/--skip сняла бы гейт молча («✓ verify зелёный» без гейтов; deploy-demo.sh собирает --only списком)
{
  const bad = unknownIds([...only, ...skip], GATE_IDS, loadTemplates());
  if (bad.length) {
    console.error(`verify: неизвестные id гейтов: ${bad.join(', ')} (известные: ${GATE_IDS.join(' ')}, lh:<эталон>)`);
    process.exit(2);
  }
}
if (zone && !zones[zone]) throw new Error(`verify: нет зоны «${zone}»`);
if (!['open', 'closed'].includes(mode)) throw new Error(`verify: --mode ${mode}`);
const runsArg = opt('--runs');
const runs = Number(runsArg ?? (quick || zone ? 1 : 3));
const port = Number(opt('--port') ?? (zone ? zones[zone].port : portOf()));
const full = !quick && !zone && !only.length;
const kind = quick ? 'quick' : zone ? `zone ${zone}` : only.length ? `only ${only.join(',')}` : 'full';
/** Имя отчёта: --only — verify-only.{json,md}, отчёт полного прогона не затирается (интеграция r3) */
const REPORT_NAME = reportName(only);
const dist = resolve(SITE, distArg ?? process.env.OUT_DIR ?? 'dist-audit');
const base = `https://localhost:${port}`;

/** Только в полном прогоне (и --only): долгие и строгие гейты интеграции */
const FULL_ONLY = new Set(['todo', 'mutate', 'img', 'integration']);
const selected = (id) => {
  if (skip.has(id)) return false;
  // [templates] — спутник гейтов по сборке: сданный эталон без страницы не должен проходить ни в каком --only
  if (only.length)
    return (
      only.includes(id) ||
      (id === 'lh' && only.some((o) => o.startsWith('lh:'))) ||
      (id === 'templates' && only.some((o) => o.startsWith('lh') || [...stepGates(4), ...stepGates(6)].includes(o)))
    );
  if (quick)
    return [
      'env',
      'check',
      'lint',
      'lint-styles',
      'lint-content',
      'contrast',
      'unit',
      'zone-guard',
      'contract',
      'build',
      'templates',
      'budget',
      'lh',
    ].includes(id);
  return full || !FULL_ONLY.has(id);
};

// ── отчёт ──
if (!only.length) rmSync(REPORT, { recursive: true, force: true }); // --only дописывает в отчёт, не стирая чужие прогоны
mkdirSync(join(REPORT, 'logs'), { recursive: true });
const results = [];
const lhRows = [];
const extra = { budget: null, skippedTemplates: [], firstScreen: /** @type {string[] | null} */ (null) };
const known = loadKnown();
const started = Date.now();
const sec = (ms) => `${(ms / 1000).toFixed(1)} с`;

/** Дочерний процесс: вывод — в dist-report/logs/<id>.log (и в консоль при --verbose) */
function sh(id, cmd, args, { env = {} } = {}) {
  return new Promise((done) => {
    const log = join(REPORT, 'logs', `${id.replace(/[:/]/g, '-')}.log`);
    appendFileSync(log, `$ ${cmd} ${args.join(' ')}\n`);
    const p = spawn(cmd, args, { cwd: SITE, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const on = (d) => {
      out += d;
      appendFileSync(log, d);
      if (verbose) process.stdout.write(d);
    };
    p.stdout.on('data', on);
    p.stderr.on('data', on);
    p.on('close', (code) => done({ code: code ?? 1, out }));
  });
}
const readJson = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const has = (rel) => existsSync(join(SITE, rel));
const NOT_YET = (z, what = '') => ({ skip: `зона ${z} ещё не сдана${what ? ` (${what})` : ''}` });

/** Гейт: fn → {errors?, warnings?, note?, skip?} */
async function gate(step, id, fn) {
  if (id !== 'serve' && !selected(id)) return; // serve — инфраструктура браузерных гейтов
  rmSync(join(REPORT, 'logs', `${id.replace(/[:/]/g, '-')}.log`), { force: true });
  const t0 = Date.now();
  let r;
  try {
    r = (await fn()) ?? {};
  } catch (e) {
    r = { errors: [`[${id}] ${e.message.split('\n')[0]}`] };
  }
  const res = gateResult(step, id, r, known, { ms: Date.now() - t0, full, zone });
  results.push(res);
  if (res.status === 'skip') {
    console.log(`–  [${step}] ${id.padEnd(13)} skip: ${res.note}`);
    return;
  }
  const mark = { ok: '✓', warn: '△', fail: '✗' }[res.status];
  const counts = [
    res.errors.length && `ошибок ${res.errors.length}`,
    res.known.length && `известных ${res.known.length}`,
    res.warnings.length && `предупр. ${res.warnings.length}`,
  ]
    .filter(Boolean)
    .join(' · ');
  console.log(
    `${mark}  [${step}] ${id.padEnd(13)} ${sec(res.ms).padStart(7)}${counts ? `  ${counts}` : ''}${res.note ? `  — ${res.note}` : ''}`,
  );
  for (const e of res.errors.slice(0, 8)) console.log(`      ${e}`);
  if (res.errors.length > 8) console.log(`      … ещё ${res.errors.length - 8} (dist-report/${REPORT_NAME}.md)`);
}
const stepFailed = (step) => results.some((r) => r.step === step && r.status === 'fail');

// ── эталоны ──
// --zone z: свои эталоны зоны — сданные (ошибки, D112); pending остаётся только у чужих
const ownKeys = zone ? new Set(zones[zone].templates) : new Set();
const own = (e) => ownKeys.has(e.key) || ownKeys.has(e.t) || ownKeys.has(`${e.t}:${e.variant}`);
const templates = loadTemplates().map((e) => (zone && own(e) ? { ...e, pending: false } : e));
const exists = (e, d = dist) => existsSync(distFile(d, e.url));
/** Эталоны прогона (specs; null — все), что есть в сборке; прочие — в «вне прогона» (сданные без страницы — гейт [templates]) */
function pick(specs, d = dist) {
  const p = pickTemplates(templates, specs, (e) => exists(e, d));
  extra.skippedTemplates.push(...p.skipped);
  return p.run;
}
/** Ключи своих эталонов зоны; у зоны без эталонов — [] (не «все», ревью qa r1 P2-11) */
const zoneTemplates = () => (zone ? selectTemplates(templates, zones[zone].templates).map((e) => e.key) : null);
const allDelivered = templates.every((e) => !e.pending); // интеграция: все шаблоны сданы
const awaited = awaitedFn(templates);
const pendingUrl = new Map(templates.map((e) => [e.url, !!e.pending]));
/** Зоны, влитые в ветку сборки (коммиты «Sync zone/<z> into main»): [templates] «снять pending» — только у них */
const merged = (() => {
  try {
    return mergedZones(execFileSync('git', ['log', '--format=%s', '--grep=^Sync zone/'], { cwd: SITE, encoding: 'utf8' }));
  } catch {
    return new Set();
  }
})();
/** ЖК легенды (projects.yaml): [page-length] по всем ЖК, а не по эталонам */
const PROJECT_SLUGS = /** @type {{ projects: { slug: string }[] }} */ (
  parseYaml(readFileSync(join(SITE, 'src/data/projects.yaml'), 'utf8'))
).projects.map((p) => p.slug);
/** Страницы подкаталога сборки (`/zhk/tz/kvartira/` → лоты) */
function pagesIn(/** @type {string} */ d, /** @type {string} */ dir) {
  const abs = join(d, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(abs, e.name, 'index.html')))
    .map((e) => ({ url: `${dir}${e.name}/`, html: readFileSync(join(abs, e.name, 'index.html'), 'utf8') }));
}
/** Запас таймингов e2e на нагрузку общей машины (E2E_SLACK, мс): ранний клик ≤ 1 с + запас (ревью qa r3 P2-6) */
const slack = () => String(loadavg()[0] > 16 ? 500 : 0);
/** Сданные эталоны зоны для гейтов qa и Playwright (D112); QA_ZONE — зона сдачи (просьба qa-gates: заглушки по зоне) */
const deliveredEnv = zone ? { QA_DELIVERED: zones[zone].templates.join(','), QA_ZONE: zone } : {};
/** Сдача прогона для qa/e2e-report: skip «шаблон не сдан» / «зона не сдана» сверяется с ней (ревью qa r1 P2-14) */
const MEDIA_IDS = new Set(Object.keys(readJson(join(SITE, 'src/data/media-manifest.json')) ?? {}));
const sdk = { pending: (url) => pendingAt(templates, url), zoneDone: (z) => zoneDone(z, templates), media: (id) => MEDIA_IDS.has(id) };

// ── сервер h2.mjs ──
let server = null;
async function serve(d, m) {
  await stopServer();
  if (!existsSync(join(d, 'index.html'))) throw new Error(`нет ${relative(SITE, d)}/index.html`);
  server = spawn(process.execPath, ['scripts/qa/h2.mjs', relative(SITE, d), String(port), '--mode', m], {
    cwd: SITE,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`h2.mjs не поднялся на ${port}`)), 20_000);
    server.stdout.on('data', (b) => String(b).includes('h2: https://localhost') && (clearTimeout(timer), ok()));
    server.stderr.on('data', (b) => appendFileSync(join(REPORT, 'logs', 'serve.log'), b));
    server.on('exit', (c) => (clearTimeout(timer), fail(new Error(`h2.mjs вышел с кодом ${c} (порт ${port} занят?)`))));
  });
}
async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  s.removeAllListeners('exit');
  if (s.exitCode === null && s.signalCode === null) await new Promise((r) => (s.once('exit', r), s.kill()));
}
process.on('exit', () => server?.kill());

// ── сборки ──
const PROFILE = (out, extraEnv = {}) => ({
  PUBLIC_SITE_ENV: 'audit',
  INDEXING_MODE: 'open',
  LEGEND_EPOCH: EPOCH,
  OUT_DIR: out,
  PUBLIC_YM_ID: '',
  ...extraEnv,
});
const GENERATED = ['src/data/catalog', 'src/data/plans/derived.json', 'src/styles/tokens.css', 'src/styles/fonts.css'];
const gitDiff = () => {
  try {
    return execFileSync('git', ['diff', '--', ...GENERATED], { cwd: SITE, encoding: 'utf8' });
  } catch {
    return '';
  }
};
/** Коммит рабочей копии и чистота дерева (штамп сборки, отчёт) */
function gitState() {
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: SITE, encoding: 'utf8' }).trim();
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: SITE, encoding: 'utf8' }).trim();
    const porcelain = execFileSync('git', ['status', '--porcelain'], { cwd: SITE, encoding: 'utf8' });
    return { sha, branch, porcelain, dirty: porcelain.trim().length > 0 };
  } catch {
    return { sha: '?', branch: '?', porcelain: '', dirty: true };
  }
}
/** Штамп сборки — в .cache/qa-build (вне git): внутри dist он был бы файлом вне FILES ([route-contract]) */
const stampOf = (/** @type {string} */ out) => {
  mkdirSync(join(SITE, '.cache', 'qa-build'), { recursive: true });
  return join(SITE, '.cache', 'qa-build', `${relative(SITE, resolve(SITE, out)).replace(/[\\/.]+/g, '_') || 'site'}.json`);
};
/** Сборки этого прогона (out → env): грязное дерево не даёт свежего штампа, но собранное здесь же — свежее (ревью qa r2 P2-21) */
const builtNow = new Map();
/** Сборка профиля audit в out; штамп `{sha, dirty, env}` — чтобы готовую сборку варианта не взять с чужого коммита */
async function build(id, out, env = {}) {
  const before = gitDiff();
  const r = await sh(id, 'npm', ['run', 'build'], { env: PROFILE(out, env) });
  const errors = r.code ? [`[build] npm run build → ${r.code}: ${tail(r.out, 3).join(' ⏎ ')}`] : [];
  if (!r.code && gitDiff() !== before) errors.push(`[build] сборка изменила генерируемое: ${GENERATED.join(', ')} (git diff)`);
  if (!r.code) {
    const g = gitState();
    writeFileSync(stampOf(out), JSON.stringify({ sha: g.sha, dirty: g.dirty, env }));
    builtNow.set(out, JSON.stringify(Object.entries(env).sort()));
  }
  return { errors };
}
/** Сборка варианта (dist-closed, dist-ym): готовая — только со свежим штампом, иначе пересборка (ревью qa r1 P2-14) */
async function variantBuild(id, out, env) {
  const d = join(SITE, out);
  const g = gitState();
  const ready = existsSync(join(d, 'index.html'));
  if (ready && builtNow.get(out) === JSON.stringify(Object.entries(env).sort())) return { errors: [] };
  if (ready && stampFresh(readJson(stampOf(out)), { sha: g.sha, dirty: g.dirty, env })) return { errors: [] };
  return build(id, out, env);
}

// ── LH ──
/** Прогон qa/lh.mjs по эталонам; errors/warnings по вердикту, pending — диагностика (свои эталоны зоны — сданы) */
const pendingKey = new Map(templates.map((e) => [e.key, !!e.pending]));
async function lighthouse(id, out, entries, { forms, cats, runsN = runs }) {
  const errors = [];
  const warnings = [];
  const dir = join(REPORT, 'lh', out);
  rmSync(join(dir, 'summary.jsonl'), { force: true });
  let crashed = 0;
  const run = async (form, keys, n) => {
    const args = [
      'scripts/qa/lh.mjs',
      base,
      relative(SITE, dir),
      '--form',
      form,
      '--runs',
      String(n),
      ...(cats ? ['--cats', cats] : []),
      ...keys,
    ];
    const r = await sh(id, process.execPath, args);
    // код 1 — провал гейта (строки есть), 3 — сбой Lighthouse на эталоне (строка-ошибка), прочее — упал сам скрипт
    if (r.code === 3) crashed++;
    else if (r.code > 1) errors.push(`[lh] qa/lh.mjs → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`);
  };
  const read = () =>
    existsSync(join(dir, 'summary.jsonl'))
      ? readFileSync(join(dir, 'summary.jsonl'), 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
      : [];
  // D140 п. 9 (D98 п. 2 читать так): зона при сдаче — desktop × 1 на всех своих эталонах, не только T01, T03, T07, T08, T13, T22
  const expected = lhExpected(entries, forms, { zone: false, desktop: new Set() });
  for (const form of forms) {
    const keys = expected.filter((x) => x.form === form).map((x) => x.key);
    if (keys.length) await run(form, keys, runsN);
  }
  // сдача зоны × 1 (D98): провал сданного эталона — повтор × 3 и медиана (10 параллельных сборок шатают TBT)
  if (zone && runsN === 1)
    for (const form of forms) {
      const bad = [
        ...new Set(
          read()
            .filter((r) => r.form === form && r.errors.length && !pendingKey.get(r.key))
            .map((r) => r.key),
        ),
      ];
      if (bad.length) await run(form, bad, 3);
    }
  const all = read();
  const rows = lastRows(all); // повтор перекрывает первый прогон
  // сбойные прогоны, которые lh.mjs повторил (ревью qa r2 P2-16): видны всегда, в полном — повтор сбоя ошибка
  const flt = lhFaults(
    all.map((r) => ({ ...r, pending: pendingKey.get(r.key) ?? r.pending })),
    { full },
  );
  errors.push(...flt.errors);
  warnings.push(...flt.warnings);
  for (const row of rows) {
    const pending = pendingKey.get(row.key) ?? row.pending;
    lhRows.push({ ...row, pending, mode: out });
    for (const e of row.errors)
      (pending ? warnings : errors).push(`${e} · ${row.key} ${row.form}${pending ? ' (pending, диагностика)' : ''}`);
  }
  // каждый ожидаемый эталон × форма — с замером: упавший на середине серии LH не даёт «зелёных» пропусков (P0-3)
  for (const m of lhMissing(expected, rows)) (pendingKey.get(m.split(' ')[3]) ? warnings : errors).push(m);
  // финал (D98: медиана × 3) по неполной серии — ошибка; × 1 у зоны — предупреждение (ревью qa r1 P2-20)
  (full ? errors : warnings).push(...lhPartial(rows));
  return {
    errors,
    warnings,
    note: `${rows.length} из ${expected.length} замеров${runsN > 1 ? ` × ${runsN}` : ''}${crashed ? `, падений LH ${crashed}` : ''}${flt.total ? `, сбойных прогонов ${flt.total}` : ''}`,
  };
}

// ═════════ 1. env ═════════
await gate(1, 'env', async () => {
  const errors = [];
  const warnings = [];
  const [maj, min] = process.versions.node.split('.').map(Number);
  if (maj !== 24 || min < 21) errors.push(`[env] Node ${process.versions.node} ≠ 24.21+ (PATH=/opt/homebrew/opt/node@24/bin:$PATH)`);
  for (const [pkg, v] of Object.entries(VERSIONS)) {
    const file = join(SITE, 'node_modules', pkg, 'package.json');
    const got = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).version : 'нет';
    if (got !== v) errors.push(`[env] ${pkg} ${got} ≠ ${v} (60 §60.1)`);
  }
  try {
    execFileSync('git', ['lfs', 'version'], { stdio: 'ignore' });
  } catch {
    errors.push('[env] git-lfs не установлен (60 §60.1, D95: мастера медиа и видео — LFS)');
  }
  if (!has('scripts/qa/key.pem') || !has('scripts/qa/cert.pem')) errors.push('[env] нет scripts/qa/{key,cert}.pem — npm run qa:cert');
  const { Launcher } = await import(require.resolve('chrome-launcher'));
  if (!Launcher.getInstallations().length) errors.push('[env] нет Google Chrome stable (LH, qa/*)');
  // WebKit Playwright: e2e webkit-*, overflow и layout WebKit 320, снимок B14 (ревью r1 mobile P2-11)
  if (!existsSync(require('playwright').webkit.executablePath()))
    errors.push('[env] нет WebKit Playwright — npx playwright install webkit (e2e webkit-*, overflow и layout WebKit 320)');
  for (const bin of ['exiftool', 'ffmpeg', 'pdftotext'])
    try {
      execFileSync('which', [bin], { stdio: 'ignore' });
    } catch {
      warnings.push(`[env] нет ${bin} (media, qa-gates)`);
    }
  if (!existsSync(join(SITE, '..', '.venv'))) warnings.push('[env] нет realty-site/.venv (fonttools, brotli — build-fonts.sh, glyphs)');
  const lock = join(process.env.TMPDIR ?? '/tmp', 'okoem-lh.lock');
  if (existsSync(lock)) warnings.push(`[env] LH lock занят: ${lock} (PID ${readFileSync(lock, 'utf8').trim()}) — LH подождёт`);
  return { errors, warnings, note: `Node ${process.versions.node}` };
});

// ═════════ 2. static ═════════
await gate(2, 'check', async () => {
  const r = await sh('check', 'npx', ['astro', 'check']);
  const errors = r.out
    .split('\n')
    .filter((l) => /\s-\s(error|warning)\s/.test(l))
    .map((l) => `[check] ${l.trim()}`);
  if (r.code && !errors.length) errors.push(`[check] astro check → ${r.code}: ${tail(r.out, 3).join(' ⏎ ')}`);
  const files = /Result \((\d+) files\)/.exec(r.out)?.[1];
  const sum = ['error', 'warning', 'hint'].map((k) => `${new RegExp(`(\\d+) ${k}s?`).exec(r.out)?.[1] ?? '?'} ${k}`).join(', ');
  return { errors, note: `${files ?? '?'} файлов: ${sum}` };
});
await gate(2, 'lint', async () => {
  // prettier (60 §60.15.1); сгенерированное и вне git — по ../.gitignore. stylelint — с конфигом qa (фаза 1)
  const r = await sh('lint', 'npx', ['prettier', '--check', '.', '--ignore-path', '.prettierignore', '--ignore-path', '../.gitignore']);
  const errors = r.out
    .split('\n')
    .filter((l) => /^\[warn\] (?!Code style)/.test(l))
    .map((l) => `[prettier] ${l.slice(7).trim()}`);
  if (r.code > 1) errors.push(`[prettier] → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`);
  // stylelint (.stylelintrc.json qa): строка без номеров «at line N» — ключ храповика known.json не плывёт от правок выше
  const f = join(REPORT, 'stylelint.json');
  const sl = await sh('lint', 'npx', ['stylelint', 'src/**/*.css', '--formatter', 'json', '--output-file', f, '--allow-empty-input']);
  const j = readJson(f);
  if (!j) errors.push(`[stylelint] → ${sl.code}: ${tail(sl.out, 2).join(' ⏎ ')}`);
  for (const file of j ?? [])
    for (const w of file.warnings)
      errors.push(
        `[stylelint] ${relative(SITE, file.source)}:${w.line} ${w.rule}: ${w.text.replace(/\s*\([\w-]+\)$/, '').replace(/,? (?:first used )?at line \d+/g, '')}`,
      );
  return { errors };
});
await gate(2, 'contrast', async () => {
  // 30 §30.20 п. 1: tokens.css = tokens.json (clamp по формуле), пары contrast[], var(--x) без объявления
  const f = join(REPORT, 'contrast.json');
  const r = await sh('contrast', process.execPath, ['scripts/qa/contrast.mjs', '--json', f]);
  const j = readJson(f);
  if (!j) return { errors: [`[contrast] → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`] };
  return { errors: j.errors, note: `пар ${j.pairs.length}` };
});
await gate(2, 'lint-styles', async () => {
  const f = join(REPORT, 'lint-styles.json');
  const r = await sh('lint-styles', process.execPath, ['scripts/lint-styles.mjs', '--json', f]);
  const j = readJson(f);
  if (!j) return { errors: [`[lint-styles] → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`] };
  return { errors: j.errors };
});
await gate(2, 'lint-content', async () =>
  has('scripts/lint-content.mjs')
    ? runScript('lint-content', ['scripts/lint-content.mjs', '--src'])
    : NOT_YET('qa-gates', 'lint-content --src'),
);
await gate(2, 'unit', async () => {
  const f = join(REPORT, 'vitest.json');
  const ff = join(REPORT, 'vitest-fails.json');
  rmSync(ff, { force: true });
  // src/.generated/* — до vitest, а не из prebuild шага 3: тесты читали файл прошлой сборки (интеграция r2, quiz.test)
  const tests = ['src', 'scripts']
    .flatMap((d) => readdirSync(join(SITE, d), { recursive: true, encoding: 'utf8' }).map((n) => join(d, n)))
    .filter((n) => /\.test\.(?:ts|mjs)$/.test(n) && !n.includes('node_modules'));
  const pre = generatedIssues(tests.map((rel) => ({ rel, text: readFileSync(join(SITE, rel), 'utf8') })));
  for (const [file, cmd] of Object.entries(UNIT_GENERATED)) {
    const g = await sh('unit', process.execPath, cmd);
    if (g.code) pre.push(`[unit] ${cmd.join(' ')} → ${g.code} (src/.generated/${file}): ${tail(g.out, 2).join(' ⏎ ')}`);
  }
  // CI=1: vitest allowOnly = false — `it.only` не гасит молча остальные тесты файла (ревью qa r2 P1-15)
  const r = await sh('unit', 'npx', ['vitest', 'run', '--allowOnly=false'], { env: { VITEST_JSON: f, VITEST_FAILS: ff, CI: '1' } });
  const j = readJson(f);
  // код выхода, skip/todo в файлах qa (ревью qa r1 P1-10) и инверсии .fails по репортёру vitest (ревью qa r2 P1-11)
  const { errors, warnings } = unitIssues(j, {
    code: r.code,
    out: r.out,
    rel: (n) => relative(SITE, n),
    mine: (rel) => fileOwners(rel, zones).includes('qa'),
    fails: readJson(ff),
  });
  // подмена исхода в коде тестов (ревью qa r3 P1-10): ctx.task.fails = true, result.state = 'pass' — JSON vitest «passed»
  errors.push(...tamperScan(SITE, 'unit'));
  errors.unshift(...pre);
  const gen = Object.keys(UNIT_GENERATED).join(', ');
  const tested = j ? `${j.numPassedTests} из ${j.numTotalTests} тестов, файлов ${j.testResults.length} · ` : '';
  return { errors, warnings, note: `${tested}перед vitest — .generated/{${gen}}` };
});
await gate(2, 'zone-guard', async () => {
  const errors = [];
  const f = join(REPORT, 'zone-guard.json');
  await sh('zone-guard', process.execPath, ['scripts/zone-guard.mjs', '--self-test', '--json', f]);
  errors.push(...(readJson(f)?.errors ?? ['[zone-guard] нет отчёта --self-test']));
  let note = `self-test: файлов ${readJson(f)?.files ?? '?'}`;
  if (zone) {
    await sh('zone-guard', process.execPath, ['scripts/zone-guard.mjs', zone, '--json', f]);
    const z = readJson(f);
    errors.push(...(z?.errors ?? [`[zone-guard] нет отчёта ${zone}`]));
    note += ` · ${zone}: файлов ${z?.files.length ?? '?'}, меток TODO ${z?.todo.mine ?? '?'}, ждут зону ${z?.todo.waiting ?? '?'}`;
    // zone-guard смотрит коммиты (base...HEAD): сдача по незакоммиченному дереву — ошибка (ревью qa r1 P1-9)
    errors.push(...dirtyIssues(gitState().porcelain, zone));
  }
  return { errors, note };
});
// DoD §6.9, §7.4: метки заглушек в site/ к интеграции — 0 (полный прогон; zone-guard считает только у зоны); 60 §60.19
// DoD п. 8 — и следов проекта-донора (ревью qa r2 P2-9)
await gate(2, 'todo', () => {
  const MARK = ['TODO', '('].join(''); // собрано из частей: скрипт не считает сам себя
  const DONOR = ['furniture', 'site'].join('-');
  const grep = (/** @type {string} */ m) => {
    try {
      return execFileSync('git', ['grep', '-c', '-F', m, '--', ':/site'], { cwd: SITE, encoding: 'utf8' });
    } catch (e) {
      if (/** @type {{ status?: number }} */ (e).status !== 1) throw e; // 1 — совпадений нет
      return '';
    }
  };
  const marks = todoIssues(grep(MARK));
  const donor = todoIssues(grep(DONOR), DONOR);
  return { errors: [...marks, ...donor], note: `меток в ${marks.length} файлах, ${DONOR} — в ${donor.length}` };
});
// мутационный прогон гейтов qa-gates (ревью qa-gates r1 P1-6): «снять подправило» — ни один мутант не выживает
await gate(2, 'mutate', async () =>
  has('seo/fixtures/mutate.mjs') ? runScript('mutate', ['seo/fixtures/mutate.mjs']) : NOT_YET('qa-gates', 'seo/fixtures/mutate.mjs'),
);
await gate(2, 'contract', () => {
  const errors = contractIssues(); // минимум по src (D124): data-*, commandfor, якоря, острова; по dist и пропсам — фаза 1
  return { errors, note: 'src: data-*, commandfor, якоря <a>, острова §7.3 Ж' };
});
const stop = (step) => !keepGoing && stepFailed(step);

/**
 * Скрипт гейта другой зоны: строки «✗ …» — ошибки, «△ …» — предупреждения; код ≠ 0 без «✗» — хвост вывода.
 * При verify --zone гейтам qa-gates передаётся --zone: свои эталоны зоны — сданные (как в LH, D112)
 */
async function runScript(id, args, { zoneArg = false } = {}) {
  const r = await sh(id, process.execPath, [...args, ...(zoneArg && zone ? ['--zone', zone] : [])]);
  return scriptMarks(id, r.out, r.code);
}

/**
 * Гейт qa со своим --json: {errors, warnings, ...}; сданные эталоны зоны — QA_DELIVERED (снимает pending, D112)
 * @param {string} id — лог
 * @param {string[]} args — скрипт и аргументы
 * @param {string} [name] — имя отчёта dist-report/<name>.json
 */
async function qaJson(id, args, name = id) {
  const f = join(REPORT, `${name}.json`);
  rmSync(f, { force: true });
  const r = await sh(id, process.execPath, [...args, '--json', f], { env: deliveredEnv });
  const j = readJson(f);
  if (!j) return { errors: [`[${name}] ${args[0]} → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`] };
  return j;
}

// ═════════ 3. build ═════════
const needsBuild = !distArg && (stepGates(4).some(selected) || stepGates(6).some(selected) || selected('lh'));
function stepGates(step) {
  return {
    4: [
      'templates',
      'html-validate',
      'budget',
      'img',
      'motion',
      'seo-assert',
      'url-lock',
      'lint-ads',
      'lint-content',
      'feeds-assert',
      'link-graph',
      'uniqueness',
      'iptc',
      'pdf-check',
      'media',
      'ad-area',
      'contract',
    ],
    6: ['links', 'overflow-360', 'layout', 'e2e', 'storage-check', 'transfer', 'inp', 'cls-load', 'glyphs', 'photocontrast', 'lh', 'shots'],
  }[step];
}
if (!stop(1) && !stop(2) && needsBuild)
  await gate(3, 'build', async () => {
    const t0 = Date.now();
    const r = await build('build', relative(SITE, dist));
    const ms = Date.now() - t0;
    const pages = existsSync(dist) ? walkHtml(dist).length : 0;
    return {
      ...r,
      warnings: ms > 360_000 ? [`[build] ${sec(ms)} > 6 мин (60 §60.6)`] : [],
      note: `audit · open · ${EPOCH} → ${relative(SITE, dist)}, страниц ${pages}`,
    };
  });

function walkHtml(d) {
  return readdirSync(d, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath, e.name));
}
const urlOf = (f) =>
  `/${relative(dist, f)
    .replace(/\\/g, '/')
    .replace(/(^|\/)index\.html$/, '$1')}`;

// ═════════ 4. dist ═════════
const distOk = existsSync(join(dist, 'index.html'));
if (!stop(1) && !stop(2) && !stop(3)) {
  const missingDist = () => (distOk ? null : { errors: [`[dist] нет ${relative(SITE, dist)}/index.html`] });
  // D112: сданный эталон (в --zone — свои зоны) без страницы в сборке — ошибка, а не «вне прогона» (ревью qa r1 P0-2)
  await gate(4, 'templates', () => {
    if (!distOk) return missingDist();
    const ownerMerged = (e) => templateOwners(zones, e).some((z) => merged.has(z));
    const { errors, warnings } = templateIssues(templates, (e) => exists(e), { zone, own, ownerMerged });
    const present = templates.filter((e) => exists(e)).length;
    // --only без build меряет готовую сборку — с чужого коммита предупреждением
    const rel = relative(SITE, dist);
    const stale = distArg || builtNow.has(rel) ? null : distStale(readJson(stampOf(rel)), gitState(), rel);
    if (stale) warnings.push(stale);
    return {
      errors,
      warnings,
      note: `эталонов в dist ${present} из ${templates.length}${zone ? `, своих у ${zone} ${ownKeys.size}` : ''}`,
    };
  });
  await gate(4, 'html-validate', async () => {
    if (!distOk) return missingDist();
    // сборка зоны лежит вне site/ (.builds/<zone>) — конфиг явно, иначе html-validate берёт умолчания; отчёт — в файл,
    // не в stdout (на 840 страницах JSON обрезался бы — просьба media)
    const f = join(REPORT, 'html-validate.json');
    rmSync(f, { force: true });
    const r = await sh('html-validate', 'npx', [
      'html-validate',
      '--config',
      '.htmlvalidate.json',
      '-f',
      `json=${f}`,
      `${relative(SITE, dist)}/**/*.html`,
    ]);
    const res = readJson(f) ?? [];
    const errors = res.flatMap((f) =>
      f.messages.map((m) => `[html-validate] ${relative(dist, resolve(SITE, f.filePath))}:${m.line}:${m.column} ${m.ruleId}: ${m.message}`),
    );
    if (r.code && !errors.length) errors.push(`[html-validate] → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`);
    return { errors, note: `${walkHtml(dist).length} HTML` };
  });
  await gate(4, 'budget', async () => {
    if (!distOk) return missingDist();
    const f = join(REPORT, 'budget.json');
    // [templates] — отдельный гейт verify (с учётом сдачи зоны); budget — HTML, DOM, CSS, шрифты, JS островов с import()
    const r = await sh('budget', process.execPath, ['scripts/budget.mjs', '--dist', relative(SITE, dist), '--no-templates', '--json', f], {
      env: deliveredEnv,
    });
    const j = readJson(f);
    if (!j) return { errors: [`[budget] → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`] };
    extra.budget = { top: j.top, layers: j.layers, pages: j.pages };
    // финал: доли L2 без sourcemap не меряны — гейт D107 пустой (просьба core r2 perf)
    const noMap = j.warnings.filter((/** @type {string} */ w) => w === FRAME_NO_MAP);
    return {
      errors: [...j.errors, ...(full ? noMap : [])],
      warnings: full ? j.warnings.filter((/** @type {string} */ w) => w !== FRAME_NO_MAP) : j.warnings,
      note: `${j.pages} страниц`,
    };
  });
  const gatesScript = (id, file, args = []) =>
    gate(4, id, async () =>
      has(file)
        ? distOk
          ? runScript(id, [file, '--dist', relative(SITE, dist), ...args], { zoneArg: true })
          : missingDist()
        : NOT_YET('qa-gates', file),
    );
  await gatesScript('seo-assert', 'scripts/seo-assert.mjs', ['--mode', mode]);
  // [url-lock] (D79): без lock и эпохи seo-lock сам отвечает «–» и кодом 0
  await gate(4, 'url-lock', async () =>
    has('scripts/seo-lock.mjs')
      ? runScript('url-lock', ['scripts/seo-lock.mjs', '--check', '--dist', relative(SITE, dist)])
      : NOT_YET('qa-gates', 'seo-lock'),
  );
  await gatesScript('lint-ads', 'scripts/lint-ads.mjs');
  if (!quick) await gatesScript('lint-content', 'scripts/lint-content.mjs'); // в quick — только --src (шаг 2)
  await gatesScript('feeds-assert', 'scripts/feeds-assert.mjs', ['--profile', 'realty']);
  await gatesScript('link-graph', 'scripts/link-graph.mjs');
  await gatesScript('uniqueness', 'scripts/uniqueness.mjs');
  await gatesScript('iptc', 'scripts/qa/iptc-check.mjs');
  // PDF — одним гейтом в lint-ads (ревью qa-gates r1): пока lint-ads в main не зовёт pdf-check сам — отдельный шаг
  const pdfInLintAds =
    has('scripts/lint-ads.mjs') &&
    /await import\(['"]\.\/qa\/pdf-check\.mjs['"]\)/.test(
      readFileSync(join(SITE, 'scripts/lint-ads.mjs'), 'utf8').replace(/export async function pdfPagesOf[\s\S]*?\n}/, ''),
    );
  if (pdfInLintAds) await gate(4, 'pdf-check', () => ({ skip: 'PDF проверяет lint-ads (qa/pdf-check внутри, один гейт)' }));
  else await gatesScript('pdf-check', 'scripts/qa/pdf-check.mjs', ['--mode', mode]);
  // §6.8: позиции tier A приняты, sha256, плейсхолдеров 0 перед ревью (60 §60.15.4; бюджеты кадров — scripts/media/lib.ts)
  await gate(4, 'media', () =>
    has('scripts/media/import-media.mjs')
      ? runScript('media', ['scripts/media/import-media.mjs', '--check'])
      : NOT_YET('media', 'import-media --check'),
  );
  // §6.8, 04 §9: веса кадров по местам (scripts/media/lib.ts, пресеты lib/images.ts) — сверх предела ошибка, lab — предупреждение
  await gate(4, 'img', async () => {
    if (!has('scripts/media/import-media.mjs')) return NOT_YET('media', 'import-media --budget');
    const f = join(REPORT, 'img-budget.json');
    rmSync(f, { force: true });
    const r = await sh('img', process.execPath, ['scripts/media/import-media.mjs', '--budget', '--json', f]);
    const rows = readJson(f);
    if (!Array.isArray(rows)) return { errors: [`[img] import-media --budget → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`] };
    const at = (/** @type {any} */ x) => `${x.key} ${x.place} ${x.width}w q${x.q}: ${x.kb} КБ > ${x.limit}`;
    // ошибка — только замер с пределом: lab (ширина LH) и pending (предел ждёт решения зоны, просьба media 10.11) —
    // предупреждения с подписью
    const soft = (/** @type {any} */ x) => x.lab || x.pending;
    const over = rows.filter((x) => x.kb > x.limit);
    return {
      errors: over.filter((x) => !soft(x)).map((x) => `[img] ${at(x)}`),
      warnings: over
        .filter(soft)
        .map((x) => `[img] ${x.pending ? `предел ждёт ${x.pending}` : 'lab'} ${at(x)}${x.pending ? '' : ' (ширина LH 412 @1,75)'}`),
      note: `замеров ${rows.length}, lab ${rows.filter((x) => x.lab).length}, ждут предела ${rows.filter((x) => x.pending).length}`,
    };
  });
  // движение (40 §40.12 п. 1, 2, 8; 30 §30.18; ревью qa r3 P1-1): [motion-css] — lint-styles.mjs --dist (lightningcss по CSS
  // сборки и инлайн <style>), [motion-scope] и [lcp] — HTML страниц, [video-assets] — запись V1 ↔ файлы ↔ media/qa/v1.json
  await gate(4, 'motion', async () => {
    if (!distOk) return missingDist();
    const f = join(REPORT, 'motion-css.json');
    rmSync(f, { force: true });
    const r = await sh('motion', process.execPath, ['scripts/lint-styles.mjs', '--dist', relative(SITE, dist), '--json', f]);
    const j = readJson(f);
    const errors = j ? [...j.errors] : [`[motion-css] lint-styles --dist → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`];
    errors.push(...motionScopeDist(dist));
    const v = videoAssetsDist(dist, {
      manifest: readJson(join(SITE, 'src/data/media-manifest.json')) ?? {},
      qaFile: join(SITE, '..', 'media', 'qa', 'v1.json'),
    });
    errors.push(...v.errors);
    return { errors, note: `CSS и HTML сборки; ${v.note}` };
  });
  await gate(4, 'ad-area', async () => {
    if (!distOk) return missingDist();
    // D85 п. 3: полосы .ad-warn ≥ 5 % секции на 5 ширинах — эталоны T07, T08, T08t, T18 и Г1 (h2.mjs на свободном порту);
    // у сданного эталона нет секции [data-ad] — ошибка; skip с ошибками — провал (gateResult)
    return qaJson('ad-area', ['scripts/qa/ad-area.mjs', '--dist', relative(SITE, dist)]);
  });
  await gate(4, 'contract', () => {
    if (!distOk) return missingDist();
    // формы #lead по value — когда convert сдан (до того #lead — заглушка каркаса; ревью core r2)
    const leads = zoneDone('convert', templates);
    return {
      errors: distIssues(dist, { leads }),
      note: `dist: data-*, острова, цели команд, closedby, классы <html>, варианты, пути §7.3 З${leads ? ', формы #lead по value' : ''}`,
    };
  });
}

// ═════════ 5–6. serve + browser ═════════
const browserIds = stepGates(6).filter(selected);
if (!stop(1) && !stop(2) && !stop(3) && !stop(4) && browserIds.length && distOk) {
  let up = true;
  await gate(5, 'serve', async () => {
    try {
      await serve(dist, mode);
      return { note: `${base} ← ${relative(SITE, dist)} (${mode})` };
    } catch (e) {
      up = false;
      return { errors: [`[serve] ${e.message}`] };
    }
  });
  if (up) {
    const urls = walkHtml(dist).map(urlOf).sort();
    writeFileSync(join(REPORT, 'urls.txt'), `${urls.join('\n')}\n`);
    await gate(6, 'links', async () => {
      const f = join(REPORT, 'links.json');
      // linkinator 8: TimeoutError при --timeout — необработанное событие потока, процесс падает без отчёта (интеграция r1,
      // load 80+). Первый проход — таймаут 30 с и 16 соединений; упал — повтор без таймаута (сервер локальный) и 8
      // соединений; снова без отчёта — ошибка с хвостом вывода, а не «Unexpected end of JSON input»
      const crawl = (/** @type {string[]} */ extra) =>
        sh(
          'links',
          'npx',
          ['linkinator', `${base}/`, '--recurse', '--skip', `^(?!${base.replace(/\./g, '\\.')})`, '--format', 'json', ...extra],
          { env: { NODE_TLS_REJECT_UNAUTHORIZED: '0' } },
        );
      let r = await crawl(['--timeout', '30000', '--concurrency', '16', '--retry-errors', '--retry-errors-count', '2']);
      let j = parseLinks(r.out);
      const retried = !j;
      if (!j) {
        r = await crawl(['--concurrency', '8', '--retry-errors', '--retry-errors-count', '2']);
        j = parseLinks(r.out);
      }
      if (!j) return { errors: [`[links] linkinator без отчёта дважды (код ${r.code}): ${tail(r.out, 2).join(' ⏎ ')}`] };
      writeFileSync(f, JSON.stringify(j));
      const errors = [];
      const warnings = [];
      const seen = new Set();
      for (const l of j.links.filter((x) => x.state === 'BROKEN')) {
        const path = new URL(l.url).pathname;
        if (seen.has(path)) continue;
        seen.add(path);
        const t = match(path)?.route.t;
        const msg = `[links] ${l.status} ${path} ← ${l.parent ? new URL(l.parent).pathname : '—'}`;
        // цель — страница шаблона, который ещё не сдан: ждём; после интеграции (pending нет) — ошибка
        if (t && !allDelivered && awaited(path, t)) warnings.push(`${msg} (${t} ещё не сдан)`);
        else errors.push(msg);
      }
      if (retried) warnings.push('[links] первый проход linkinator упал без отчёта (таймаут под нагрузкой) — повтор без таймаута');
      return { errors, warnings, note: `ссылок ${j.links.length}, битых путей ${seen.size}` };
    });
    await gate(6, 'overflow-360', async () => {
      const f = join(REPORT, 'overflow.json');
      // §6.7: все URL на 320/360/390; --zone — URL маршрутов зоны (routes.ts × zones.json, ревью qa r2 P1-17) на 320/360,
      // массовый шаблон (T08 — 717 лотов) — выборкой; шторки #filters, #lead, #menu, #napisat — на URL эталонов
      // + лоты риска (самые длинные H1, адрес, цена — ревью qa r1 P2-16); 390 и 412 ([bar-fit]) и в --zone (ревью catalog r1)
      const risk = riskLots(dist, 3);
      const zs = zone ? zoneUrls(urls, zone, zones, templates, templateOf, 60, risk) : null;
      const scope = zs ? zs.urls : urls;
      if (!scope.length) return { skip: 'нет страниц зоны в dist' };
      const widths = '320,360,390,412';
      writeFileSync(join(REPORT, 'overflow-urls.txt'), `${scope.join('\n')}\n`);
      const r = await sh('overflow-360', process.execPath, [
        'scripts/qa/overflow.mjs',
        base,
        join(REPORT, 'overflow-urls.txt'),
        widths,
        '--dialogs',
        '--json',
        f,
      ]);
      const j = readJson(f);
      if (!j) return { errors: [`[overflow] → ${r.code}: ${tail(r.out, 2).join(' ⏎ ')}`] };
      const errors = [];
      const warnings = [];
      const to = (b) => (pendingAt(templates, b.url) ? warnings : errors);
      /** Отчёт overflow.mjs → строки гейта; WebKit — с префиксом движка */
      const take = (/** @type {{ bad: any[] }} */ rep, tag = '') => {
        for (const b of rep.bad.filter((x) => x.problems.length))
          to(b).push(
            `[overflow] ${tag}${b.w} ${b.url}: ${b.problems.join('; ')}${pendingAt(templates, b.url) ? ' (pending, диагностика)' : ''}`,
          );
        // текст, срезанный предком overflow-x: hidden | clip (§6.2 «без потери контента») — предупреждение
        for (const b of rep.bad) for (const w of b.warns ?? []) warnings.push(`[overflow] ${tag}${b.w} ${b.url}: ${w}`);
      };
      take(j);
      // WebKit-телефон 320 × 568 (ревью r1 mobile P2-11: чипы P1-3 и T06 P1-4 ломаются только в WebKit) — выборка по
      // шаблонам (CSS шаблона, а не данные страницы): эталоны, до 12 URL шаблона и лоты риска; со шторками
      const wk = sampleUrls(scope, templates, templateOf, 12, risk);
      const fw = join(REPORT, 'overflow-webkit.json');
      rmSync(fw, { force: true });
      writeFileSync(join(REPORT, 'overflow-webkit-urls.txt'), `${wk.urls.join('\n')}\n`);
      const rw = await sh('overflow-360', process.execPath, [
        'scripts/qa/overflow.mjs',
        base,
        join(REPORT, 'overflow-webkit-urls.txt'),
        '320',
        '568',
        '--engine',
        'webkit',
        '--dialogs',
        '--json',
        fw,
      ]);
      const jw = readJson(fw);
      if (jw) take(jw, 'webkit ');
      else errors.push(`[overflow] webkit → ${rw.code}: ${tail(rw.out, 2).join(' ⏎ ')}`);
      return {
        errors,
        warnings,
        note: `${j.checked} проверок (${scope.length} URL × ${widths})${zs?.sampled.length ? `; выборка ${zs.sampled.join(', ')}` : ''}; WebKit 320 — ${jw?.checked ?? 0} (${wk.urls.length} URL${wk.sampled.length ? `, ${wk.sampled.join(', ')}` : ''})`,
      };
    });
    await gate(6, 'layout', async () => {
      // полный: все эталоны (+ overflow 768–1600, h1-lines); зона: свои эталоны (D112: провал раскладки — ошибка)
      const set = full || only.includes('layout') ? pick(null) : zone ? pick(zoneTemplates()) : [];
      if (!set.length) return { skip: zone ? `нет эталонов зоны ${zone} в dist` : 'только в полном прогоне и --zone' };
      const errors = [];
      const warnings = [];
      const keys = set.map((e) => e.key);
      if (full || only.includes('layout')) {
        const to = (e, msg) => (pendingUrl.get(e) ? warnings : errors).push(`${msg}${pendingUrl.get(e) ? ' (pending, диагностика)' : ''}`);
        writeFileSync(join(REPORT, 'layout-urls.txt'), `${set.map((e) => e.url).join('\n')}\n`);
        const fo = join(REPORT, 'layout-overflow.json');
        // 768–1600 + [mid-word] (ревью complex r1, content r1 design: разрыв слова в H1–H3 и заголовках карточек на 1024–1280)
        await sh('layout', process.execPath, [
          'scripts/qa/overflow.mjs',
          base,
          join(REPORT, 'layout-urls.txt'),
          WIDE,
          '900',
          '--words',
          '--json',
          fo,
        ]);
        for (const b of readJson(fo)?.bad ?? []) {
          if (b.problems.length) to(b.url, `[overflow] ${b.w} ${b.url}: ${b.problems.join('; ')}`);
          for (const w of b.warns ?? []) warnings.push(`[overflow] ${b.w} ${b.url}: ${w}`);
        }
        const fh = join(REPORT, 'h1-lines.json');
        // + лоты по лоту на каждый nom (§6.7 «на лоте — по самым длинным nom», ревью qa r1 P2-4: `.main`, не весь H1)
        await sh('layout', process.execPath, ['scripts/qa/h1-lines.mjs', base, ...keys, '--dist', dist, '--longest', '20', '--json', fh]);
        for (const b of readJson(fh)?.bad ?? []) to(b.url, `[h1-lines] ${b.w} ${b.key}: ${b.problems.join('; ')}`);
      }
      if (!full && !only.includes('layout')) {
        // --zone: [mid-word] на ноутбуках (1024, 1280) по своим эталонам — заголовки рвутся посреди слова в узкой плите
        writeFileSync(join(REPORT, 'layout-urls.txt'), `${set.map((e) => e.url).join('\n')}\n`);
        const fw = join(REPORT, 'layout-words.json');
        await sh('layout', process.execPath, [
          'scripts/qa/overflow.mjs',
          base,
          join(REPORT, 'layout-urls.txt'),
          '1024,1280',
          '900',
          '--words',
          '--json',
          fw,
        ]);
        for (const b of readJson(fw)?.bad.filter((x) => x.problems.length) ?? [])
          errors.push(`[overflow] ${b.w} ${b.url}: ${b.problems.join('; ')}`);
      }
      // [page-length] сверх эталонов (ревью qa r3 P2-2): T03 всех ЖК и самые длинные лоты каждого ЖК — в полном прогоне
      // и у зон с эталонами T01, T03, T08 (длину страницы меняет их сдача)
      const lengthFor = full || only.includes('layout') || set.some((e) => /^T0(?:1|3|8)/.test(e.t));
      const longUrls = lengthFor ? lengthTargets(PROJECT_SLUGS, (dir) => pagesIn(dist, dir)) : [];
      // D98 п. 4: инварианты 1Э на 11 окнах, [bar-fit], [header-fit], диалог показа; координаты 20 — диагностика
      const fs = await qaJson(
        'layout',
        ['scripts/qa/first-screen.mjs', base, ...keys, ...(longUrls.length ? ['--length', longUrls.join(',')] : [])],
        'first-screen',
      );
      extra.firstScreen = fs.diag ?? [];
      // WebKit-телефон 320 × 568 (ревью r1 mobile P2-11): инварианты 1Э, [bar-fit], [overflow] — метрики шрифтов и
      // раскладка движка iOS (координаты 20 — только Chromium)
      const fsw = await qaJson(
        'layout',
        ['scripts/qa/first-screen.mjs', base, ...keys, '--engine', 'webkit', '--viewports', '320x568'],
        'first-screen-webkit',
      );
      // §6.7: переносы и [data-price] в одну строку — на 320/360/390 (+412 для цены)
      const ports = await Promise.all(
        ['crumbs', 'cells', 'hyphen'].map((g) =>
          qaJson('layout', [`scripts/qa/${g}.mjs`, base, ...keys, ...(g === 'hyphen' ? ['--widths', '320,360,390,412'] : [])], g),
        ),
      );
      for (const r of [fs, fsw, ...ports]) (errors.push(...(r.errors ?? [])), warnings.push(...(r.warnings ?? [])));
      return {
        errors,
        warnings,
        note: `${set.length} эталонов: first-screen × 11 окон и WebKit 320, crumbs, cells, hyphen и цена 320–412, [mid-word] ${full || only.includes('layout') ? `× ${WIDE}; overflow × ${WIDE}, h1-lines` : '1024, 1280'}`,
      };
    });
    await gate(6, 'e2e', async () => {
      const specs = existsSync(join(SITE, 'e2e'))
        ? readdirSync(join(SITE, 'e2e'), { recursive: true }).filter((f) => /\.spec\.ts$/.test(f))
        : [];
      if (!specs.length) return { skip: 'спеков e2e ещё нет (qa, qa-gates — фаза 1)' };
      // e2e/seo/http сверяет файлы сборки (OUT_DIR); отчёт JSON → ключи тестов для храповика (qa/e2e-report.mjs)
      const f = join(REPORT, 'e2e.json');
      rmSync(f, { force: true });
      // QA_DELIVERED: свои эталоны зоны — сданные и в e2e (нет элемента — провал, нарушения axe — ошибки; P1-8, P1-22)
      // --forbid-only и CI=1: `test.only` не делает зелёным прогон из 2 тестов (ревью qa r2 P1-15)
      // QA_ZONE — зона сдачи (просьба qa-gates 10.11: заглушки чужих зон в e2e/legal — по зоне, а не по QA_DELIVERED)
      const r = await sh('e2e', 'npx', ['playwright', 'test', '--forbid-only', '--reporter=line,json'], {
        env: { BASE_URL: base, OUT_DIR: dist, PLAYWRIGHT_JSON_OUTPUT_FILE: f, CI: '1', E2E_SLACK: slack(), ...deliveredEnv },
      });
      if (!existsSync(f)) return { errors: [`[e2e] playwright test → ${r.code}: ${tail(r.out, 3).join(' ⏎ ')}`] };
      const rep = JSON.parse(readFileSync(f, 'utf8'));
      const { errors, warnings, stats } = summarizeE2E(rep, { strict: full, ...sdk });
      // запись known.json без теста (переименован, eachTemplate) — сирота (ревью qa r1 P2-13)
      errors.push(...orphanKnown(rep, known.e2e ?? {}));
      // подмена исхода в коде спеков: info.status = 'passed', expectedStatus = … (ревью qa r3 P1-10)
      errors.push(...tamperScan(SITE, 'e2e'));
      // ненулевой код без упавших тестов и ошибок прогона в отчёте — провал вне отчёта (ревью qa r1 P2-28)
      if (r.code && !stats.failed && !errors.length) errors.push(`[e2e] playwright test → ${r.code}: ${tail(r.out, 3).join(' ⏎ ')}`);
      return {
        errors,
        warnings,
        note: `${specs.length} спеков: ✓ ${stats.passed} · ✗ ${stats.failed} · ~ ${stats.flaky} · skip ${stats.skipped}`,
      };
    });
    // 70 §70.10.6: реестр хранилищ — зонд в Chromium (статика видит только литеральные ключи; ревью qa-gates r1)
    await gate(6, 'storage-check', async () => {
      if (!has('scripts/qa/storage-check.mjs')) return NOT_YET('qa-gates', 'scripts/qa/storage-check.mjs');
      const urls = pick(null).map((e) => e.url);
      if (!urls.length) return { skip: 'нет эталонов в dist' };
      return runScript(
        'storage-check',
        ['scripts/qa/storage-check.mjs', '--dist', relative(SITE, dist), '--base', base, '--urls', urls.join(',')],
        { zoneArg: true },
      );
    });
    await gate(6, 'transfer', async () => {
      // 60 §60.14: DOM после load, JS старт и намерение (e2e/scenarios.ts), трафик до футера, шрифты, сторонние, CLS
      const set = full || only.includes('transfer') ? pick(null) : zone ? pick(zoneTemplates()) : [];
      if (!set.length) return { skip: zone ? `нет эталонов зоны ${zone} в dist` : 'только в полном прогоне и --zone' };
      const j = await qaJson('transfer', [
        'scripts/qa/transfer.mjs',
        base,
        ...set.map((e) => e.key),
        ...(zone ? ['--form', 'mobile'] : []),
      ]);
      return { ...j, note: `${set.length} эталонов × ${zone ? 'mobile' : 'mobile, desktop'}` };
    });
    await gate(6, 'inp', async () => {
      // §6.1, D98 п. 5: сценарии с INP-эталоном (зона — только свои) и LoAF на прокрутке T01, T03, T15; под lock LH
      const { SCENARIOS } = await import('../e2e/scenarios.ts');
      const own = zone ? new Set(zoneTemplates()) : null;
      const ids = [
        ...SCENARIOS.filter((x) => x.inp && (!own || own.has(x.inp))).map((x) => x.id),
        ...['T01', 'T03:tz', 'T15'].filter((k) => !own || own.has(k)).map((k) => `scroll:${k}`),
      ];
      if (!ids.length) return { skip: `у зоны ${zone} нет INP-эталонов` };
      const j = await qaJson('inp', ['scripts/qa/inp.mjs', base, ...ids, '--runs', String(Math.max(runs, 3))]);
      const skipped = (j.rows ?? []).filter((r) => r.skip).length;
      return { ...j, note: `сценариев ${ids.length}${skipped ? `, пропущено ${skipped} (шаблон не сдан)` : ''}` };
    });
    await gate(6, 'cls-load', async () => {
      // ревью r1 perf-a11y P1-2: CLS загрузки под DevTools-троттлингом (шрифты после FCP), 412 и 1440, холодный кеш;
      // ✗ > 0,1, △ > 0,01; под lock LH
      const set = full || only.includes('cls-load') ? pick(null) : zone ? pick(zoneTemplates()) : [];
      if (!set.length) return { skip: zone ? `нет эталонов зоны ${zone} в dist` : 'только в полном прогоне и --zone' };
      const j = await qaJson('cls-load', ['scripts/qa/cls-load.mjs', base, ...set.map((e) => e.key)]);
      return { ...j, note: `${set.length} эталонов × 412, 1440` };
    });
    await gate(6, 'glyphs', async () => {
      // 30 §30.4.1: unicode-range ⊆ cmap, U+2011, курсив; подписи планов; видимый текст эталонов 360/1440
      const set = full || only.includes('glyphs') ? pick(null) : zone ? pick(zoneTemplates()) : [];
      return qaJson('glyphs', [
        'scripts/qa/glyphs.mjs',
        '--dist',
        relative(SITE, dist),
        ...(set.length ? [base, ...set.map((e) => e.key)] : []),
      ]);
    });
    await gate(6, 'photocontrast', async () => {
      // §6.2, 30 §30.1 п. 2: текст на кадре (прозрачная шапка над небом) — p5 ≥ 4,5
      const set = (full || only.includes('photocontrast') ? pick(null) : zone ? pick(zoneTemplates()) : []).filter((e) =>
        e.lcp.includes('img[data-lcp]'),
      );
      if (!set.length) return { skip: 'нет эталонов с кадром в прогоне' };
      return qaJson('photocontrast', ['scripts/qa/photocontrast.mjs', base, ...set.map((e) => e.key)]);
    });
    await gate(6, 'lh', async () => {
      const keys = only.filter((o) => o.startsWith('lh:')).map((o) => o.slice(3));
      const specs = keys.length ? keys : quick ? QUICK : zone ? zoneTemplates() : null;
      if (specs && !specs.length) return { skip: `у зоны ${zone} нет эталонов LH (60 §60.18)` };
      const set = pick(specs);
      if (!set.length) return { skip: 'ни одной страницы эталонов в dist' };
      const forms = keys.length || quick ? ['mobile'] : ['mobile', 'desktop'];
      return lighthouse('lh', mode, set, { forms, runsN: keys.length || quick ? 1 : runs });
    });
    await gate(6, 'shots', async () => {
      if (!full && !only.includes('shots')) return { skip: 'только в полном прогоне' };
      const set = pick(null);
      if (!set.length) return { skip: 'нет эталонов в dist' };
      const out = join(REPORT, 'shots');
      const r1 = await sh('shots', process.execPath, [
        'scripts/qa/shot.mjs',
        base,
        relative(SITE, out),
        '--widths',
        '360,390,1024,1440',
        ...set.map((e) => e.key),
      ]);
      const r2 = r1.code ? r1 : await sh('shots', process.execPath, ['scripts/qa/sheet.mjs', relative(SITE, out)]);
      // forced-colors + dark (ревью plans r1 design): планы, генплан и локация — стены и плашки видны
      const forced = set.filter((e) => ['T07', 'T10', 'T12'].includes(e.t)).map((e) => e.key);
      const r3 = forced.length
        ? await sh('shots', process.execPath, [
            'scripts/qa/shot.mjs',
            base,
            relative(SITE, join(out, 'forced')),
            '--widths',
            '390,1440',
            '--forced',
            ...forced,
          ])
        : { code: 0, out: '' };
      // блок B14 на T01 (ревью r1 mobile P2-11: сегмент «Показ · Звонок · Ипотека» в Chromium — подписи 20 px в рамке
      // 48, P1-2): телефоны Chromium 320–412 и WebKit 320, 393 рядом — лист shots/b14/sheet.png
      const b14 = set.some((e) => e.key === 'T01')
        ? [
            ['b14', ['--widths', '320,360,390,412']],
            ['b14-webkit', ['--widths', '320,393', '--engine', 'webkit']],
          ]
        : [];
      const r4 = [];
      for (const [dir, extraArgs] of b14) {
        rmSync(join(out, dir), { recursive: true, force: true });
        const d = relative(SITE, join(out, dir));
        const rs = await sh('shots', process.execPath, [
          'scripts/qa/shot.mjs',
          base,
          d,
          ...extraArgs,
          '--selector',
          'section.lead-final',
          'T01',
        ]);
        r4.push(rs.code ? rs : await sh('shots', process.execPath, ['scripts/qa/sheet.mjs', d, '--crop', '0']));
      }
      return {
        errors: [r2, r3, ...r4].filter((x) => x.code).map((x) => `[shots] → ${x.code}: ${tail(x.out, 2).join(' ⏎ ')}`),
        note: `контактный лист — dist-report/shots/sheet.png (${set.length} × 4)${forced.length ? `; forced-colors dark — shots/forced (${forced.length} × 2)` : ''}${b14.length ? '; B14 T01 — shots/b14 (Chromium 320–412), shots/b14-webkit (320, 393)' : ''}`,
      };
    });
  }
  await stopServer();
}

// ═════════ 7–8. closed, ym ═════════
const variant = async (step, id, out, env, m, specs, opts) => {
  if (!selected(id) || distArg || stop(1) || stop(2) || stop(3)) return;
  await gate(step, id, async () => {
    const d = join(SITE, out);
    const b = await variantBuild(id, out, env);
    if (b.errors.length) return b;
    const set = pick(specs, d);
    if (!set.length) return { skip: `нет эталонов ${specs.join(', ')} в ${out}` };
    await serve(d, m);
    try {
      return await lighthouse(id, m === 'closed' ? 'closed' : 'ym', set, opts);
    } finally {
      await stopServer();
    }
  });
};
if (full || only.includes('lh-closed'))
  await variant(7, 'lh-closed', 'dist-closed', { INDEXING_MODE: 'closed' }, 'closed', CLOSED, { forms: ['mobile'], cats: 'seo', runsN: 1 });
// матрица режимов 06 §3.7 по сборке closed (просьба qa-gates): bot-meta, robots, Clean-param, sitemap, llms.txt
await gate(7, 'seo-mode', async () => {
  if (!has('scripts/seo-assert.mjs')) return NOT_YET('qa-gates', 'seo-assert --only mode');
  if (!(full || only.includes('seo-mode')) || distArg) return { skip: 'только в полном прогоне и --only seo-mode (сборка dist-closed)' };
  const b = await variantBuild('seo-mode', 'dist-closed', { INDEXING_MODE: 'closed' });
  if (b.errors.length) return b;
  return runScript(
    'seo-mode',
    [
      'scripts/seo-assert.mjs',
      '--dist',
      'dist-closed',
      '--mode',
      'closed',
      '--only',
      // 50 §50.14 «(обе)»: в closed другой title (fitTitle ≤ 60 без « · демо») — длина, ключ, ≠ H1, уникальность (ревью qa-gates r1)
      'mode,robots,clean-param-sync,sitemap,llms,h1,len,desc-all,h1-title,intent-kw,nbsp,dup,question,asset-noindex,favicon',
    ],
    { zoneArg: true },
  );
});
if (full || only.includes('lh-ym'))
  await variant(8, 'lh-ym', 'dist-ym', { PUBLIC_YM_ID: 'test' }, 'open', YM, { forms: ['mobile'], runsN: 1 });
// диагностика сборки с Метрикой (ревью core r1 perf): строка cookie в [data-nosnippet] + 14 узлов каркаса, на desktop
// LCP-узлом может стать p.cookie__text — [chrome-dom] по dist-ym и LH desktop × 1 (T08 СЛ, 404) идут предупреждениями
await gate(8, 'ym-diag', async () => {
  if (!(full || only.includes('ym-diag')) || distArg) return { skip: 'только в полном прогоне и --only ym-diag (сборка dist-ym)' };
  const d = join(SITE, 'dist-ym');
  const b = await variantBuild('ym-diag', 'dist-ym', { PUBLIC_YM_ID: 'test' });
  if (b.errors.length) return b;
  const f = join(REPORT, 'budget-ym.json');
  await sh('ym-diag', process.execPath, ['scripts/budget.mjs', '--dist', 'dist-ym', '--no-templates', '--json', f]);
  // [chrome-dom] по dist-ym (каркас с cookie ≤ 450, 60 §60.14) и [css-inline] (инлайн с cookie.css postbuild ≤ 9 КБ, §6.1,
  // D129; ревью lot r3 perf: T08t 9 225 > 9 216 уходил в прод молча): в полном прогоне — ошибка (ответ core r2: каркас
  // 418 с cookie, прогноз склейки ≤ 447), в --only — диагностика
  const dom = (readJson(f)?.errors ?? []).filter((e) => /^\[(?:chrome-dom|css-inline)\]/.test(e)).map((e) => `ym: ${e}`);
  const errors = full ? dom : [];
  const warnings = full ? [] : dom;
  const set = pick(['T08:sl-free', 'T29e'], d);
  if (set.length) {
    await serve(d, 'open');
    try {
      const r = await lighthouse('ym-diag', 'ym-desktop', set, { forms: ['desktop'], runsN: 1 });
      warnings.push(...(r.errors ?? []).map((e) => `ym desktop: ${e}`), ...(r.warnings ?? []));
    } finally {
      await stopServer();
    }
  }
  return {
    errors,
    warnings,
    note: `chrome-dom и css-inline dist-ym (полный — ошибка), LH desktop × 1 — ${set.map((e) => e.key).join(', ') || 'нет эталонов'}`,
  };
});
// 70 §70.11 (D42): cookie и Метрика по сборке с PUBLIC_YM_ID=test — спек сам видит баннер в сборке (qa-gates)
await gate(8, 'consent', async () => {
  if (!has('e2e/legal/consent.spec.ts')) return NOT_YET('qa-gates', 'e2e/legal/consent.spec.ts');
  if (!(full || only.includes('consent')) || distArg) return { skip: 'только в полном прогоне и --only consent (сборка dist-ym)' };
  const d = join(SITE, 'dist-ym');
  const b = await variantBuild('consent', 'dist-ym', { PUBLIC_YM_ID: 'test' });
  if (b.errors.length) return b;
  await serve(d, 'open');
  try {
    const f = join(REPORT, 'e2e-consent.json');
    rmSync(f, { force: true });
    // + состояние «cookie» (§6.2, §6.7): строка согласия есть только в dist-ym (QA_YM=1) — axe и фокус не под cookie
    // (e2e/cookie.spec.ts), один нижний слой «бар · cookie» и cookie в слоте бара (e2e/layers.spec.ts; ревью qa r2 P1-18)
    const r = await sh(
      'consent',
      'npx',
      [
        'playwright',
        'test',
        'e2e/legal/consent.spec.ts',
        'e2e/cookie.spec.ts',
        'e2e/layers.spec.ts',
        '--forbid-only',
        '--reporter=line,json',
      ],
      {
        env: { BASE_URL: base, OUT_DIR: join(SITE, 'dist-ym'), PLAYWRIGHT_JSON_OUTPUT_FILE: f, QA_YM: '1', CI: '1', ...deliveredEnv },
      },
    );
    if (!existsSync(f)) return { errors: [`[consent] playwright test → ${r.code}: ${tail(r.out, 3).join(' ⏎ ')}`] };
    const rep = JSON.parse(readFileSync(f, 'utf8'));
    const { errors, warnings, stats } = summarizeE2E(rep, { strict: full, ...sdk, ym: true });
    // сироты known.json consent — как у e2e (ревью qa r2 P2-15)
    errors.push(...orphanKnown(rep, known.consent ?? {}));
    if (r.code && !stats.failed && !errors.length) errors.push(`[consent] playwright test → ${r.code}: ${tail(r.out, 3).join(' ⏎ ')}`);
    return { errors, warnings, note: `consent, cookie (axe, фокус), слои: ✓ ${stats.passed} · ✗ ${stats.failed} · skip ${stats.skipped}` };
  } finally {
    await stopServer();
  }
});

// ═════════ 9. report ═════════
// DoD §6.9: полный прогон строгий — эталон pending и непустой known.json — ошибки, а не диагностика (ревью qa r1 P1-8)
await gate(9, 'integration', () => {
  const errors = integrationIssues(templates, known);
  return {
    errors,
    note: `pending ${templates.filter((e) => e.pending).length}, known.json — записей ${Object.values(known).reduce((s, g) => s + Object.keys(g).length, 0)}`,
  };
});
const commit = (({ sha, branch, dirty }) => ({ sha, branch, dirty }))(gitState());
const failed = results.filter((r) => r.status === 'fail');
const report = {
  date: new Date().toISOString(),
  // чей отчёт (ревью core r1 spec: параллельный accept одной зоны переписывал verify.md)
  run: { pid: process.pid, started: new Date(started).toISOString() },
  commit,
  env: { node: process.versions.node, kind, mode, epoch: EPOCH, runs, port, dist: relative(SITE, dist) },
  ms: Date.now() - started,
  ok: !failed.length,
  steps: results,
  lh: lhRows,
  budget: extra.budget,
  skippedTemplates: extra.skippedTemplates,
  firstScreen: extra.firstScreen
    ? { status: extra.firstScreen.length ? 'warn' : 'ok', diag: extra.firstScreen }
    : { status: 'skip', diag: [], note: 'first-screen не запускался (layout вне прогона)' },
};
writeFileSync(join(REPORT, `${REPORT_NAME}.json`), JSON.stringify(report, null, 2));
writeFileSync(join(REPORT, `${REPORT_NAME}.md`), markdown(report));
console.log(
  `\n${report.ok ? '✓ verify зелёный' : `✗ verify: красных гейтов ${failed.length} (${failed.map((r) => r.id).join(', ')})`} · ${sec(report.ms)} → dist-report/${REPORT_NAME}.{json,md}`,
);
process.exit(report.ok ? 0 : 1);

function markdown(r) {
  const icon = { ok: '✅', warn: '⚠️', fail: '❌', skip: '⏭️' };
  const pct = (v) => (v == null ? '—' : Math.round(v * 100));
  const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/</g, '&lt;');
  const by = (s) => r.steps.filter((x) => x.status === s);
  const out = [
    `# verify — ${r.date.slice(0, 16).replace('T', ' ')} UTC`,
    '',
    `Коммит \`${r.commit.sha}\` (${r.commit.branch}${r.commit.dirty ? ', есть незакоммиченное' : ''}) · ${r.env.kind} · ${r.env.mode} · эпоха ${r.env.epoch} · LH × ${r.env.runs} · ${sec(r.ms)} · pid ${r.run.pid}, старт ${r.run.started.slice(11, 19)} UTC`,
    '',
    `**Итог: ${r.ok ? '✅ зелёный' : `❌ красных ${by('fail').length}`}** · с предупреждениями ${by('warn').length} · пропущено ${by('skip').length} · зелёных ${by('ok').length}`,
    '',
    '| Шаг | Гейт | Итог | Время | Ошибок | Известных | Предупр. | Примечание |',
    '|---|---|---|---|---|---|---|---|',
    ...r.steps.map(
      (s) =>
        `| ${s.step} ${STEPS[s.step]} | ${s.id} | ${icon[s.status]} | ${sec(s.ms)} | ${s.errors.length || ''} | ${s.known.length || ''} | ${s.warnings.length || ''} | ${esc(s.note)} |`,
    ),
    '',
  ];
  if (by('fail').length) {
    out.push('## Ошибки', '');
    for (const s of by('fail')) out.push(`### ${s.id}`, '', ...s.errors.map((e) => `- ${esc(e)}`), '');
  }
  const kn = r.steps.flatMap((s) => s.known.map((k) => ({ ...k, id: s.id })));
  if (kn.length) {
    out.push('## Известные нарушения (scripts/qa/known.json → владельцам)', '');
    const zonesOf = [...new Set(kn.map((k) => k.zone))];
    for (const z of zonesOf) out.push(`### ${z}`, '', ...kn.filter((k) => k.zone === z).map((k) => `- \`${k.id}\` ${esc(k.e)}`), '');
  }
  const warn = r.steps.filter((s) => s.warnings.length);
  if (warn.length) {
    out.push('## Предупреждения', '');
    for (const s of warn) out.push(`### ${s.id}`, '', ...s.warnings.map((e) => `- ${esc(e)}`), '');
  }
  if (r.lh.length) {
    out.push(
      '## Lighthouse',
      '',
      '| Режим | Эталон | URL | Форма | P | A | BP | SEO | LCP, мс | TBT | CLS | Крит., КБ | LCP-узел | Прогоны | Итог |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    for (const l of r.lh)
      out.push(
        `| ${l.mode} | ${l.key}${l.pending ? ' (pending)' : ''} | ${l.url} | ${l.form} | ${pct(l.scores.performance)} | ${pct(l.scores.accessibility)} | ${pct(l.scores['best-practices'])} | ${pct(l.scores.seo)} | ${l.lcp ?? '—'} | ${l.tbt ?? '—'} | ${l.cls ?? '—'} | ${l.critical == null ? '—' : (l.critical / 1024).toFixed(1)} | ${esc(l.lcpElement ?? '—').slice(0, 60)} | ${l.runs?.length ?? 0}/${l.runsAsked ?? 1} | ${l.errors.length ? `${l.pending ? '⚠️ диагностика:' : '❌'} ${esc(l.errors.join('; '))}` : '✅'} |`,
      );
    out.push('');
  }
  if (r.budget) {
    out.push('## Бюджеты: топ-10 по HTML и DOM (D76)', '', '| HTML, КБ br | Страница | DOM (статично) | Страница |', '|---|---|---|---|');
    for (let i = 0; i < Math.max(r.budget.top.html.length, r.budget.top.dom.length); i++) {
      const h = r.budget.top.html[i];
      const d = r.budget.top.dom[i];
      out.push(
        `| ${h ? (h.html / 1024).toFixed(1) : ''} | ${h ? `${h.t} ${h.url}` : ''} | ${d?.dom ?? ''} | ${d ? `${d.t} ${d.url}` : ''} |`,
      );
    }
    out.push(
      '',
      '**JS (br):** ' +
        Object.entries(r.budget.layers)
          .map(([k, v]) => `${k} ${(v.br / 1024).toFixed(2)} КБ`)
          .join(' · '),
      '',
    );
  }
  out.push('## Первый экран: координаты 20 §20.5–20.15 (диагностика, D98 п. 4)', '');
  if (r.firstScreen.status === 'skip') out.push(`${r.firstScreen.note}.`, '');
  else if (!r.firstScreen.diag.length) out.push('Отклонений > 24 px нет.', '');
  else out.push(...r.firstScreen.diag.map((d) => `- ${esc(d)}`), '');
  if (r.skippedTemplates.length) out.push('## Эталоны вне прогона', '', ...[...new Set(r.skippedTemplates)].map((s) => `- ${s}`), '');
  out.push('Логи шагов — `dist-report/logs/`, LH — `dist-report/lh/{open,closed,ym}/`, сводки — `dist-report/*.json`.', '');
  return out.join('\n');
}
