#!/usr/bin/env node
// Мутационный прогон тестов гейтов qa-gates (ревью r1, P1-6): мутант «снять подправило» — guard `if (…)` перед вызовом
// отчёта (add, E, r.add, r.warn, note, out.push) → `if (false)`; плюс ручные мутанты границ (seo/fixtures/mutants.json).
// Каждый мутант: правка файла → vitest тестов гейта (--bail 1) → откат. Живой мутант = подправило без теста. usage:
//   node seo/fixtures/mutate.mjs [--full [--write-base] | --since <git-rev> | --manual] [--only lint-ads,seo-assert]
//                                [--from прошлый.json] [--max-alive N] [--json f] [--list] [--in-place]
//                                [--grep <подстрока id>|<ещё>] [--tests f1,f2]
//   без режима (так зовёт verify) — круг изменений: мутанты на строках, изменённых после базы полного круга
//   (seo/fixtures/mutate-base.json → rev; нет базы — merge-base с main), и новые ручные. Полный круг (≈ 800 мутантов,
//   часы; integration r1: в verify под нагрузкой ≈ 715 × 5 мин ≈ 60 ч) — отдельным ночным прогоном `--full --write-base`:
//   при 0 живых и 0 таймаутов он пишет базу (rev HEAD), и следующий verify гоняет только изменённое после неё.
//   --since <rev> — то же по rev; --manual — только ручные; --grep — только мутанты, чей id содержит подстроку.
//   Общая библиотека seo-assert.mjs мутируется против тестов всех гейтов: сначала быстрые, тесты фидов (~15 с) — только
//   если мутант пережил быстрые.
// Выход: 0 — живых ≤ N (по умолчанию 0) и таймаутов 0, 1 — иначе; строки «✗ ЖИВ …» и «✗ ТАЙМАУТ …» — ошибки verify.
// Мутанты правят копию site/ во временном каталоге (node_modules — симлинк): рабочая копия не трогается; --in-place —
// правка на месте с откатом в finally и по SIGINT/SIGTERM.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = fileURLToPath(new URL('../..', import.meta.url));
let SITE = HOME;
/** Копия site/ без node_modules, кэшей и сборок; node_modules — симлинк (зависимости общие, только чтение) */
function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'qag-mut-'));
  const skip = /^(?:node_modules|\.cache|\.astro|dist-[^/]*|dist|test-results|dist-report)(?:\/|$)/;
  cpSync(HOME, dir, { recursive: true, verbatimSymlinks: true, filter: (src) => !skip.test(relative(HOME, src)) });
  symlinkSync(join(HOME, 'node_modules'), join(dir, 'node_modules'));
  return dir;
}
/** Тесты всех гейтов: seo-assert.mjs — общая библиотека (AD_RE, normalize, areaOf, deliveredFn), её мутант убивает любой */
const ALL_TESTS = ['scripts/seo-assert.test.ts', 'scripts/lint-ads.test.ts', 'scripts/lint-content.test.ts', 'scripts/link-graph.test.ts', 'scripts/uniqueness.test.ts', 'scripts/feeds-assert.test.ts']; // prettier-ignore
/** Медленные тесты (каталог data, ≈ 700 файлов образца): второй ступенью — только для переживших быстрые */
const SLOW = new Set(['scripts/feeds-assert.test.ts']);
/** База полного круга: rev, на котором `--full` прошёл без живых (пишет `--full --write-base`) */
export const BASE_FILE = 'seo/fixtures/mutate-base.json';
/** Тайм-аут прогона тестов одного мутанта, мс */
const RUN_MS = 300_000;
/** Гейт → его исходники и тесты */
export const GATES = {
  'seo-assert': { files: ['scripts/seo-assert.mjs'], tests: ALL_TESTS },
  'link-graph': { files: ['scripts/link-graph.mjs'], tests: ['scripts/link-graph.test.ts'] },
  uniqueness: { files: ['scripts/uniqueness.mjs'], tests: ['scripts/uniqueness.test.ts'] },
  'feeds-assert': { files: ['scripts/feeds-assert.mjs'], tests: ['scripts/feeds-assert.test.ts'] },
  'lint-ads': {
    files: ['scripts/lint-ads.mjs', 'scripts/qa/iptc-check.mjs', 'scripts/qa/storage-check.mjs'],
    tests: ['scripts/lint-ads.test.ts'],
  },
  'lint-content': {
    files: ['scripts/lint-content.mjs', 'scripts/qa/pdf-check.mjs'],
    tests: ['scripts/lint-content.test.ts', 'scripts/lint-ads.test.ts'],
  },
  'seo-lock': { files: ['scripts/seo-lock.mjs'], tests: ['scripts/seo-lock.test.ts'] },
};
const REPORT = /^\s*(?:add|E|r\.add|r\.warn|note|out\.push|errors\.push|bad\.push)\(/;

/**
 * Мутанты «снять подправило» в исходнике: [{line, from, to}]; guard — однострочный `if (…) отчёт(…)` или `if (…)` и
 * отчёт строкой ниже. Условие с вызовом отчёта внутри не трогаем
 * @param {string} src
 */
export function guards(src) {
  const lines = src.split('\n');
  const out = [];
  const isExpr = (code) => {
    try {
      new Function(`return (${code});`); // только разбор: условие — законченное выражение
      return true;
    } catch {
      return false;
    }
  };
  lines.forEach((l, i) => {
    const at = l.search(/\bif \(/);
    if (
      at < 0 ||
      l
        .slice(0, at)
        .trim()
        .replace(/^\}?\s*(?:else)?\s*/, '') !== ''
    )
      return;
    const start = at + 4;
    for (let j = start; j < l.length; j++) {
      if (l[j] !== ')') continue;
      const cond = l.slice(start, j);
      if (!isExpr(cond)) continue;
      const rest = l.slice(j + 1).trim();
      if (REPORT.test(rest) || (!rest && REPORT.test(lines[i + 1] ?? ''))) out.push({ line: i, from: `if (${cond})`, to: 'if (false)' });
      break; // первое законченное условие — оно и есть guard
    }
  });
  return out;
}

/** Номера строк (с 1) файла, изменённые после rev: новые и правленые по git diff -U0 */
export function changedLines(file, rev) {
  const r = spawnSync('git', ['diff', '-U0', rev, '--', file], { cwd: HOME, encoding: 'utf8' });
  const out = new Set();
  for (const m of (r.stdout ?? '').matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]);
    const n = m[2] === undefined ? 1 : Number(m[2]);
    for (let i = 0; i < n; i++) out.add(start + i);
  }
  return out;
}

/** Ручные мутанты (границы, ⊇ → ∃, область): seo/fixtures/mutants.json — [{id, file, from, to, gate}] */
function manual() {
  try {
    return JSON.parse(readFileSync(join(SITE, 'seo/fixtures/mutants.json'), 'utf8'));
  } catch {
    return [];
  }
}
/** id ручных мутантов на rev (нет файла или rev — пусто): новый ручной мутант идёт в круг изменений */
function manualAt(rev) {
  const r = spawnSync('git', ['show', `${rev}:site/seo/fixtures/mutants.json`], { cwd: HOME, encoding: 'utf8' });
  try {
    return new Set(JSON.parse(r.stdout).map((m) => m.id));
  } catch {
    return new Set();
  }
}
/** Строки (с 1), которые занимает единственное вхождение `from` в исходнике; нет или не одно — [] */
export function linesOf(src, from) {
  const at = src.indexOf(from);
  if (at < 0 || src.indexOf(from, at + 1) >= 0) return [];
  const first = src.slice(0, at).split('\n').length;
  const n = from.replace(/\n$/, '').split('\n').length;
  return Array.from({ length: n }, (_, i) => first + i);
}
/**
 * Rev круга изменений (режим verify): база полного круга из BASE_FILE, иначе merge-base HEAD с main
 * @returns {{ rev: string, why: string } | null}
 */
export function changeBase(home = HOME) {
  const f = join(home, BASE_FILE);
  if (existsSync(f)) {
    const b = JSON.parse(readFileSync(f, 'utf8'));
    if (b.rev) return { rev: b.rev, why: `база полного круга ${String(b.rev).slice(0, 7)} (${b.date ?? '?'})` };
  }
  const r = spawnSync('git', ['merge-base', 'HEAD', 'main'], { cwd: home, encoding: 'utf8' });
  const rev = r.status === 0 ? r.stdout.trim() : '';
  return rev ? { rev, why: `merge-base с main ${rev.slice(0, 7)} (базы полного круга нет)` } : null;
}
/** Тесты мутанта ступенями: быстрые, затем медленные (если быстрые не убили) */
export const stages = (tests) => [tests.filter((t) => !SLOW.has(t)), tests.filter((t) => SLOW.has(t))].filter((x) => x.length);

function main(argv) {
  const opt = (k) => {
    const i = argv.indexOf(k);
    return i < 0 ? undefined : argv[i + 1];
  };
  const only = (opt('--only') ?? '').split(',').filter(Boolean);
  const maxAlive = Number(opt('--max-alive') ?? 0);
  const json = opt('--json');
  const list = [];
  const full = argv.includes('--full');
  const onlyManual = argv.includes('--manual');
  // режим: --full — весь круг; --manual — ручные; --since rev или без режима (verify) — круг изменений после базы
  let since = opt('--since');
  if (!full && !onlyManual && !since) {
    const b = changeBase();
    if (!b) {
      console.log('✗ круг изменений: нет базы полного круга и merge-base с main — запустите --full');
      return 1;
    }
    since = b.rev;
    console.log(`круг изменений после ${b.why}; полный круг — node seo/fixtures/mutate.mjs --full --write-base (ночью)`);
  }
  const changed = new Map(); // файл → строки, изменённые после since
  const changedOf = (file) => changed.get(file) ?? changed.set(file, changedLines(file, since)).get(file);
  for (const [gate, g] of Object.entries(GATES)) {
    if (only.length && !only.includes(gate)) continue;
    if (onlyManual) continue;
    for (const file of g.files) {
      const src = readFileSync(join(SITE, file), 'utf8');
      for (const m of guards(src))
        if (!since || changedOf(file).has(m.line + 1))
          list.push({ id: `${gate} ${file}:${m.line + 1}`, gate, file, line: m.line, from: m.from, to: m.to, tests: g.tests });
    }
  }
  // ручные в круге изменений: их строка изменена после since или мутант новый (нет в mutants.json на since)
  const known = since ? manualAt(since) : null;
  for (const m of manual()) {
    if (only.length && !only.includes(m.gate)) continue;
    if (since && known?.has(m.id)) {
      const src = readFileSync(join(SITE, m.file), 'utf8');
      if (!linesOf(src, m.from).some((l) => changedOf(m.file).has(l))) continue;
    }
    list.push({ ...m, line: null, tests: GATES[m.gate].tests });
  }
  // --grep 'a|b' — id содержит любую из подстрок; --tests f1,f2 — свои тесты вместо тестов гейта (быстрый прогон:
  // убит подмножеством — убит и полным набором; «жив» на подмножестве — перепроверить без --tests)
  const grep = opt('--grep');
  // разделитель — «|» или «\|» (как в grep -E и grep): 'a\|b' в одинарных кавычках оболочка не раскрывает (ревью r3·10.11)
  const subs = grep ? grep.split(/\\?\|/).filter(Boolean) : [];
  if (grep) list.splice(0, list.length, ...list.filter((m) => subs.some((g) => m.id.includes(g))));
  const tests = opt('--tests');
  if (tests) for (const m of list) m.tests = tests.split(',');
  // --from f.json — только живые мутанты прошлого прогона (проверка новых тестов без полного круга)
  const from = opt('--from');
  if (from) {
    const ids = new Set(JSON.parse(readFileSync(from, 'utf8')).alive.map((a) => `${a.id}|${a.from}`));
    list.splice(0, list.length, ...list.filter((m) => ids.has(`${m.id}|${m.from}`)));
  }
  if (argv.includes('--list')) {
    for (const m of list) console.log(`${m.id}: ${m.from} → ${m.to}`);
    return 0;
  }
  const t0 = Date.now();
  // база — rev, с которого скопирована песочница: тесты и исходники гейтов закоммичены (смотрим до копии)
  const writeBase = full && argv.includes('--write-base');
  const rev0 = writeBase ? spawnSync('git', ['rev-parse', 'HEAD'], { cwd: HOME, encoding: 'utf8' }).stdout.trim() : '';
  const dirty0 = writeBase ? spawnSync('git', ['status', '--porcelain', '--', 'scripts', 'seo/fixtures'], { cwd: HOME, encoding: 'utf8' }).stdout.trim() : ''; // prettier-ignore
  const box = argv.includes('--in-place') ? null : sandbox();
  if (box) SITE = box;
  const originals = new Map();
  const restore = () => {
    for (const [f, s] of originals) writeFileSync(join(SITE, f), s);
  };
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.on(sig, () => {
      restore();
      process.exit(130);
    });
  const res = [];
  for (const m of list) {
    const path = join(SITE, m.file);
    const src = readFileSync(path, 'utf8');
    originals.set(m.file, src);
    let mutated;
    if (m.line !== null) {
      const lines = src.split('\n');
      lines[m.line] = lines[m.line].replace(m.from, m.to);
      mutated = lines.join('\n');
    } else {
      const n = src.split(m.from).length - 1;
      if (n !== 1) {
        res.push({ ...m, res: `пропуск: «${m.from}» × ${n}` });
        continue;
      }
      mutated = src.replace(m.from, m.to);
    }
    if (mutated === src) continue;
    try {
      writeFileSync(path, mutated);
      // ступени: быстрые тесты, затем медленные; тайм-аут (status null) — не «убит»: мутант не проверен (integration r1:
      // под нагрузкой verify таймаут считался убийством)
      let out = 'жив';
      for (const tests of stages(m.tests)) {
        const r = spawnSync('npx', ['vitest', 'run', ...tests, '--bail=1', '--reporter=dot'], {
          cwd: SITE,
          encoding: 'utf8',
          timeout: RUN_MS,
        });
        if (r.status === null) out = 'таймаут';
        else if (r.status !== 0) out = 'убит';
        if (out !== 'жив') break;
      }
      res.push({ id: m.id, gate: m.gate, from: m.from, res: out });
      if (out === 'убит') console.log(`убит ${m.id}`);
      else console.log(`✗ ${out === 'жив' ? 'ЖИВ' : `ТАЙМАУТ ${RUN_MS / 1000} с`} ${m.id} — ${m.from.trim().slice(0, 120)}`);
    } finally {
      writeFileSync(path, src);
    }
  }
  originals.clear();
  if (box) rmSync(box, { recursive: true, force: true });
  const by = new Map();
  for (const r of res) {
    const e = by.get(r.gate) ?? { killed: 0, alive: 0 };
    if (r.res === 'убит') e.killed++;
    if (r.res === 'жив') e.alive++;
    by.set(r.gate, e);
  }
  const alive = res.filter((r) => r.res === 'жив');
  const timeouts = res.filter((r) => r.res === 'таймаут');
  for (const [g, e] of by) console.log(`${g}: убито ${e.killed} из ${e.killed + e.alive}`);
  const killed = res.filter((r) => r.res === 'убит').length;
  const skipped = res.filter((r) => r.res.startsWith('пропуск'));
  for (const r of skipped) console.log(`ПРОПУСК ${r.id}: ${r.res}`);
  const ms = Date.now() - t0;
  console.log(
    `итого: мутантов ${list.length}, убито ${killed}, живы ${alive.length}${timeouts.length ? `, таймаутов ${timeouts.length}` : ''}${skipped.length ? `, пропущено ${skipped.length}` : ''} · ${Math.round(ms / 1000)} с`,
  );
  if (json) writeFileSync(json, JSON.stringify({ by: Object.fromEntries(by), alive, timeouts, total: res.length }, null, 1));
  const ok = alive.length <= maxAlive && !timeouts.length;
  if (writeBase) {
    if (!ok || alive.length || dirty0 || only.length || opt('--grep') || opt('--from') || argv.includes('--in-place'))
      console.log(
        `база не записана: ${dirty0 ? 'scripts/ или seo/fixtures/ не закоммичены на старте' : 'круг неполный или не чистый (живые, таймауты, --only/--grep/--from/--in-place)'}`,
      );
    else {
      const base = {
        rev: rev0,
        date: new Date().toISOString().slice(0, 10),
        total: list.length,
        killed,
        alive: 0,
        seconds: Math.round(ms / 1000),
      };
      writeFileSync(join(HOME, BASE_FILE), `${JSON.stringify(base, null, 2)}\n`);
      console.log(`база полного круга: ${BASE_FILE} ← ${rev0.slice(0, 7)} (закоммитьте файл)`);
    }
  }
  return ok ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
