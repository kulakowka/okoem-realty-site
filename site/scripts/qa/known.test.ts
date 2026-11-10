import { execFile } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { orphanKnown, testKeys } from './e2e-report.mjs';
import { applyKnown, entryOf, keyOf, knownCount, loadKnown } from './known.mjs';

const run = promisify(execFile);

describe('known.json (храповик)', () => {
  it('ключ без номеров строк и колонок, файлы _astro — по кадру без хешей', () => {
    expect(keyOf('[css-owner] src/styles/ui.css:338: .chips — x')).toBe('[css-owner] src/styles/ui.css: .chips — x');
    expect(keyOf('[html-validate] index.html:12:5 no-dup-id: dup')).toBe('[html-validate] index.html no-dup-id: dup');
    expect(keyOf('[iptc] /_astro/olhovyy-yar-fasad-4x3.3a3dcd0c.BQO72H8O_1cj5o0.avif: нет XMP')).toBe(
      '[iptc] /_astro/olhovyy-yar-fasad-4x3…avif: нет XMP',
    );
    expect(keyOf('[iptc] /_astro/vl-EXT~m115.zqsO-sjf_Z6jQFg.avif: нет XMP')).toBe('[iptc] /_astro/vl-EXT…avif: нет XMP');
    expect(keyOf('[frame] /_astro/frame.BsaXXVES.js')).toBe('[frame] /_astro/frame…js');
  });
  it('известное — предупреждение с зоной, новое — ошибка, исчезнувшее — stale', () => {
    const known = { lint: { '[prettier] a.json': 'core', '[prettier] gone.json': { zone: 'data', n: 1 } } };
    expect(applyKnown('lint', ['[prettier] a.json', '[prettier] b.json'], known)).toEqual({
      errors: ['[prettier] b.json'],
      known: [{ e: '[prettier] a.json', zone: 'core' }],
      stale: ['[prettier] gone.json'],
    });
    expect(applyKnown('budget', ['[html] x'], known).errors).toEqual(['[html] x']);
  });
  it('счётчик: сверх n — ошибка (одна запись не глушит 25 нарушений), меньше n — «уменьшить»', () => {
    const known = { 'html-validate': { '[html-validate] a.html no-inline-style: x': { zone: 'core', n: 2 } } };
    const e = (l: number) => `[html-validate] a.html:${l}:1 no-inline-style: x`;
    const r = applyKnown('html-validate', [e(1), e(2), e(3)], known);
    expect(r.known).toHaveLength(2);
    expect(r.errors).toEqual(['[html-validate] a.html:3:1 no-inline-style: x (сверх known.json: известно 2, core)']);
    expect(applyKnown('html-validate', [e(1)], known).stale).toEqual(['[html-validate] a.html no-inline-style: x (n 2 → 1)']);
    expect(knownCount({ a: { x: 'core', y: { zone: 'data', n: 3 } } })).toBe(4);
  });
});

// ── схема known.json (ревью qa r2 P2-25) и запрет записей на агрегированные e2e-тесты (P1-13) ──
const SITE = fileURLToPath(new URL('../..', import.meta.url));
/** id гейтов verify: литерал GATE_IDS в scripts/verify.mjs */
const gateIds = () => {
  const src = readFileSync(join(SITE, 'scripts/verify.mjs'), 'utf8');
  const lit = /const GATE_IDS = \[([\s\S]*?)\];/.exec(src)?.[1] ?? '';
  return [...lit.matchAll(/'([\w:-]+)'/g)].map((m) => m[1]);
};

/**
 * Заголовки тестов, собирающих нарушения по всем эталонам в один expect (одна запись known.json глушила бы все эталоны):
 * тело `test('…', …)` до следующего определения теста обходит TEMPLATES или зовёт presentTemplates()
 */
export function aggregatedTitles(src: string): string[] {
  const out: string[] = [];
  const lines = src.split('\n');
  for (const [i, line] of lines.entries()) {
    // `test('заголовок', …)` — без подстановок в заголовке; тело — до `});` с тем же отступом (код под prettier)
    const m = /^(\s*)test\(\s*(['"`])((?:(?!\2)[^$])*?)\2/.exec(line);
    if (!m) continue;
    const end = lines.findIndex((l, j) => j > i && l.startsWith(`${m[1]}});`));
    const body = lines.slice(i, end < 0 ? undefined : end + 1).join('\n');
    if (/presentTemplates\(|\bof TEMPLATES\b|TEMPLATES\.(?:filter|map|forEach)\(/.test(body)) out.push(m[3]);
  }
  return out;
}

describe('known.json: схема и записи', () => {
  const known = loadKnown();
  const zones = JSON.parse(readFileSync(join(SITE, 'scripts/zones.json'), 'utf8')) as Record<string, unknown>;
  it('гейт — id verify, зона — из zones.json, n — целое ≥ 1, ключ — уже нормализован keyOf', () => {
    const ids = gateIds();
    expect(ids.length).toBeGreaterThan(30);
    const bad: string[] = [];
    for (const [gate, list] of Object.entries(known)) {
      if (!ids.includes(gate)) bad.push(`гейт «${gate}» — не id verify`);
      for (const [k, v] of Object.entries(list)) {
        const { zone, n } = entryOf(v);
        if (!Object.hasOwn(zones, zone) || zone.startsWith('$')) bad.push(`${gate}: «${k}» — зона «${zone}» не из zones.json`);
        if (!Number.isInteger(n) || n < 1) bad.push(`${gate}: «${k}» — n = ${n}`);
        if (keyOf(k) !== k) bad.push(`${gate}: «${k}» — ключ не нормализован (keyOf)`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('детектор агрегированных тестов ловит обход эталонов внутри одного теста', () => {
    const src =
      `test('все эталоны', async ({ page }) => {\n  for (const e of TEMPLATES) await page.goto(e.url);\n});\n` +
      `eachTemplate('по эталону', async () => {});\nfor (const e of TEMPLATES)\n  test(\`\${e.key}: axe\`, async () => {});\n` +
      `test('старый', async ({ page }) => {\n  for (const e of await presentTemplates(page, 1)) {}\n});\n`;
    expect(aggregatedTitles(src)).toEqual(['все эталоны', 'старый']);
  });
  it('e2e и consent: нет записей на тест, агрегирующий все эталоны (только тест на эталон — ключ со своим эталоном)', () => {
    const specs = readdirSync(join(SITE, 'e2e'), { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.spec.ts'));
    const titles = specs.flatMap((f) => aggregatedTitles(readFileSync(join(SITE, 'e2e', f), 'utf8')).map((t) => ({ f, t })));
    const keys = [...Object.keys(known.e2e ?? {}), ...Object.keys(known.consent ?? {})];
    expect(
      keys.filter((k) =>
        titles.some(({ f, t }) => (k.startsWith(`[e2e] ${f} › `) && k.includes(` › ${t} [`)) || k.startsWith(`[e2e] ${f} › ${t} [`)),
      ),
    ).toEqual([]);
    // и в самих спеках qa агрегированных тестов больше нет
    expect(titles.filter(({ f }) => !/^(?:legal|seo)\//.test(f))).toEqual([]);
  });
  it('каждый ключ known.json e2e — существующий тест (playwright test --list; ревью qa r1 P2-13)', async () => {
    // переименование или перенос в eachTemplate сиротил запись молча: она ничего не глушила и не всплывала в --zone
    const dir = mkdtempSync(join(tmpdir(), 'okoem-list-'));
    const out = join(dir, 'list.json');
    try {
      await run('npx', ['playwright', 'test', '--list', '--reporter=json'], {
        cwd: SITE,
        env: { ...process.env, BASE_URL: 'https://localhost:1', PLAYWRIGHT_JSON_OUTPUT_FILE: out },
      });
      const report = JSON.parse(readFileSync(out, 'utf8'));
      expect(testKeys(report).size).toBeGreaterThan(1000);
      expect(orphanKnown(report, known.e2e ?? {})).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
