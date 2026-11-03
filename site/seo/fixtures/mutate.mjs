#!/usr/bin/env node
// Мутационный прогон тестов гейтов qa-gates (ревью r1, P1-6): мутант «снять подправило» — guard `if (…)` перед вызовом
// отчёта (add, E, r.add, r.warn, note, out.push) → `if (false)`; плюс ручные мутанты границ (seo/fixtures/mutants.json).
// Каждый мутант: правка файла → vitest тестов гейта (--bail 1) → откат. Живой мутант = подправило без теста. usage:
//   node seo/fixtures/mutate.mjs [--only lint-ads,seo-assert] [--from прошлый.json] [--max-alive N] [--json f] [--list]
//                                [--in-place]
// Выход: 0 — живых ≤ N (по умолчанию 0), 1 — больше. Мутанты правят копию site/ во временном каталоге (node_modules —
// симлинк): рабочая копия не трогается; --in-place — правка на месте с откатом в finally и по SIGINT/SIGTERM.
// В verify — шагом полного прогона (просьба qa), не в --quick.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
/** Гейт → его исходники и тесты */
export const GATES = {
  'seo-assert': { files: ['scripts/seo-assert.mjs'], tests: ['scripts/seo-assert.test.ts'] },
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

/** Ручные мутанты (границы, ⊇ → ∃, область): seo/fixtures/mutants.json — [{id, file, from, to, gate}] */
function manual() {
  try {
    return JSON.parse(readFileSync(join(SITE, 'seo/fixtures/mutants.json'), 'utf8'));
  } catch {
    return [];
  }
}

function main(argv) {
  const opt = (k) => {
    const i = argv.indexOf(k);
    return i < 0 ? undefined : argv[i + 1];
  };
  const only = (opt('--only') ?? '').split(',').filter(Boolean);
  const maxAlive = Number(opt('--max-alive') ?? 0);
  const json = opt('--json');
  const list = [];
  for (const [gate, g] of Object.entries(GATES)) {
    if (only.length && !only.includes(gate)) continue;
    for (const file of g.files) {
      const src = readFileSync(join(SITE, file), 'utf8');
      for (const m of guards(src))
        list.push({ id: `${gate} ${file}:${m.line + 1}`, gate, file, line: m.line, from: m.from, to: m.to, tests: g.tests });
    }
  }
  for (const m of manual()) if (!only.length || only.includes(m.gate)) list.push({ ...m, line: null, tests: GATES[m.gate].tests });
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
      const r = spawnSync('npx', ['vitest', 'run', ...m.tests, '--bail=1', '--reporter=dot'], {
        cwd: SITE,
        encoding: 'utf8',
        timeout: 300_000,
      });
      const alive = r.status === 0;
      res.push({ id: m.id, gate: m.gate, from: m.from, res: alive ? 'жив' : 'убит' });
      console.log(`${alive ? 'ЖИВ ' : 'убит'} ${m.id} ${alive ? `— ${m.from}` : ''}`);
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
  for (const [g, e] of by) console.log(`${g}: убито ${e.killed} из ${e.killed + e.alive}`);
  console.log(`итого: убито ${res.length - alive.length} из ${res.length}, живы ${alive.length}`);
  if (json) writeFileSync(json, JSON.stringify({ by: Object.fromEntries(by), alive, total: res.length }, null, 1));
  return alive.length > maxAlive ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
