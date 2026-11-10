import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { firstLine, orphanKnown, skipIssue, summarizeE2E, testKeys } from './e2e-report.mjs';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const exec = promisify(execFile);

const t = (projectName: string, status: string, extra: Record<string, unknown> = {}) => ({
  projectName,
  status,
  results: [{ status: status === 'unexpected' ? 'failed' : 'passed', ...extra }],
});

const report = {
  stats: { expected: 3, unexpected: 1, skipped: 2, flaky: 1 },
  suites: [
    {
      title: 'dialogs.spec.ts',
      file: 'dialogs.spec.ts',
      specs: [],
      suites: [
        {
          title: 'заявка (#lead)',
          file: 'dialogs.spec.ts',
          specs: [
            {
              title: 'Esc и фокус',
              file: 'dialogs.spec.ts',
              tests: [
                t('chromium-1440', 'unexpected', {
                  error: { message: '\u001b[31mError: expect(received).toBe(expected)\u001b[39m\n\nExpected: true\nReceived: false' },
                }),
                t('webkit-1440', 'flaky'),
                t('chromium-412', 'expected'),
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'layers.spec.ts',
      file: 'layers.spec.ts',
      specs: [
        {
          title: 'один слой',
          file: 'layers.spec.ts',
          tests: [
            {
              projectName: 'chromium-360',
              status: 'expected',
              annotations: [{ type: 'warning', description: 'T04:tz pending: y=900: div.bar + section.cookie' }],
              results: [{ status: 'passed' }],
            },
            {
              projectName: 'chromium-412',
              status: 'skipped',
              results: [
                {
                  status: 'skipped',
                  annotations: [
                    { type: 'qa-skip', description: 'url:/zhk/tihiy-zaton/kvartiry/' },
                    { type: 'skip', description: 'T04:tz: нет — шаблон не сдан' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe('qa/e2e-report: JSON Playwright → ошибки и предупреждения verify', () => {
  it('ключ ошибки — файл › describe › тест [проект], без текста ошибки (храповик known.json)', () => {
    const r = summarizeE2E(report);
    expect(r.errors).toEqual(['[e2e] dialogs.spec.ts › заявка (#lead) › Esc и фокус [chromium-1440]']);
  });
  it('причина, нестабильный и pending — предупреждения; skip — сводкой по причине (ревью qa r1 P0-1)', () => {
    const r = summarizeE2E(report);
    expect(r.warnings).toEqual([
      '[e2e:why] dialogs.spec.ts › заявка (#lead) › Esc и фокус [chromium-1440]: Expected: true',
      '[e2e] нестабилен: dialogs.spec.ts › заявка (#lead) › Esc и фокус [webkit-1440]',
      '[e2e] T04:tz pending: y=900: div.bar + section.cookie',
      '[e2e:skip] T04:tz: нет — шаблон не сдан × 1',
    ]);
    expect(r.skips).toEqual([{ why: 'T04:tz: нет — шаблон не сдан', n: 1 }]);
    expect(r.stats).toEqual({ passed: 3, failed: 1, skipped: 2, flaky: 1 });
  });
  it('ошибки прогона вне тестов и прерванные тесты — ошибки; отбор проектов в сводку skip не идёт', () => {
    const r = summarizeE2E({
      errors: [{ message: 'Error: Timed out waiting 60000ms from config.webServer.' }],
      suites: [
        {
          title: 'a.spec.ts',
          file: 'a.spec.ts',
          specs: [
            {
              title: 'x',
              file: 'a.spec.ts',
              tests: [
                { projectName: 'chromium-412', status: 'skipped', results: [{ status: 'interrupted' }] },
                {
                  projectName: 'webkit-1440',
                  status: 'skipped',
                  annotations: [
                    { type: 'qa-skip', description: 'project' },
                    { type: 'skip', description: 'спек — только chromium-412' },
                  ],
                  results: [],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(r.errors).toEqual([
      '[e2e] ошибка прогона: Error: Timed out waiting 60000ms from config.webServer.',
      '[e2e] прерван: a.spec.ts › x [chromium-412]',
    ]);
    expect(r.skips).toEqual([]);
  });
  it('firstLine: без ANSI, без «Error: expect(» и «Call log:», ≤ 200 знаков', () => {
    expect(firstLine('\u001b[2mError: expect(x).toBe(y)\u001b[22m\nCall log:\n  Timeout 7000ms')).toBe('Timeout 7000ms');
    expect(firstLine(`Error: ${'я'.repeat(300)}`)).toHaveLength(200);
    expect(firstLine(undefined)).toBe('');
  });
});

describe('qa/e2e-report: строгость (ревью qa r2 P1-15; r1 10.11 P1-10, P2-13, P2-14)', () => {
  type Note = { type: string; description?: string };
  type T = { status: string; expectedStatus?: string; results: { status: string; annotations?: Note[] }[]; annotations?: Note[] };
  const one = (file: string, test: T, specFile = file) => ({
    suites: [{ title: file, file, specs: [{ title: 'тест', file: specFile, tests: [{ projectName: 'chromium-412', ...test }] }] }],
  });
  const skipped = (file: string, notes: Note[]) => one(file, { status: 'skipped', results: [{ status: 'skipped', annotations: notes }] });
  const why = (d: string) => ({ type: 'skip', description: d });
  const sdk = { pending: (u: string) => u.startsWith('/zhk/'), zoneDone: (z: string) => z === 'core' };

  it('skip спека qa без аннотации qa-skip — ошибка, даже с текстом «шаблон не сдан»; qa-gates — только сводкой', () => {
    // опыт ревью: test.skip(true, '… — шаблон не сдан') в обход helpers.ts проходил по тексту причины
    expect(summarizeE2E(skipped('layers.spec.ts', [why('бар пропал — шаблон не сдан')]), sdk).errors).toEqual([
      '[e2e] skip не из helpers.ts (нет аннотации qa-skip): layers.spec.ts › тест [chromium-412]: бар пропал — шаблон не сдан',
    ]);
    expect(summarizeE2E(skipped('nojs.spec.ts', []), sdk).errors).toHaveLength(1);
    expect(summarizeE2E(skipped('legal/forms.spec.ts', [why('в сборке нет форм convert')]), sdk).errors).toEqual([]);
  });
  it('qa-skip сверяется со сдачей: url — ещё pending, zone — ещё не сдана, media — нет в манифесте, ym — не dist-ym', () => {
    const q = (d: string, more = {}) =>
      summarizeE2E(skipped('a.spec.ts', [{ type: 'qa-skip', description: d }, why('x')]), { ...sdk, ...more }).errors;
    expect(q('url:/zhk/tihiy-zaton/')).toEqual([]);
    expect(q('url:/karta-sayta/')).toEqual(['[e2e] skip «шаблон не сдан», а /karta-sayta/ сдан: a.spec.ts › тест [chromium-412]: x']);
    expect(q('zone:convert')).toEqual([]);
    expect(q('zone:core')).toEqual(['[e2e] skip «core не сдан», а зона core сдана: a.spec.ts › тест [chromium-412]: x']);
    // ревью qa r2 P2-13: V1 — по манифесту media, а не «waits» без сверки; ym — только вне прогона dist-ym
    const media = (id: string) => id === 'V1';
    expect(q('media:V2', { media })).toEqual([]);
    expect(q('media:V1', { media })).toEqual(['[e2e] skip «V1 нет у media», а V1 в media-manifest: a.spec.ts › тест [chromium-412]: x']);
    expect(q('ym')).toEqual([]);
    expect(q('ym', { ym: true })).toEqual(['[e2e] skip «только dist-ym» в прогоне по dist-ym: a.spec.ts › тест [chromium-412]: x']);
    expect(q('project')).toEqual([]);
    expect(q('waits')).toEqual(['[e2e] qa-skip с неизвестным основанием «waits»: a.spec.ts › тест [chromium-412]: x']);
    expect(q('как-нибудь')).toEqual(['[e2e] qa-skip с неизвестным основанием «как-нибудь»: a.spec.ts › тест [chromium-412]: x']);
    // без сведений о сдаче (старый вызов) — основание не сверяется
    expect(skipIssue([{ type: 'qa-skip', description: 'url:/karta-sayta/' }], {})).toBeNull();
  });
  it('пропуск по only() во всех проектах прогона — ошибка (опечатка «chromium-1400»); в части проектов — норма', () => {
    const proj = (name: string, by: string) => ({
      projectName: name,
      status: 'skipped',
      results: [{ status: 'skipped', annotations: [{ type: 'qa-skip', description: by }, why('спек — только chromium-1400')] }],
    });
    const rep = (tests: (T & { projectName: string })[]) => ({
      suites: [{ title: 'a.spec.ts', file: 'a.spec.ts', specs: [{ title: 'тест', file: 'a.spec.ts', tests }] }],
    });
    expect(summarizeE2E(rep([proj('chromium-412', 'project'), proj('chromium-1440', 'project')]), sdk).errors).toEqual([
      '[e2e] пропущен по only() во всех проектах — не идёт нигде: a.spec.ts › тест',
    ]);
    const ran = { projectName: 'chromium-1440', status: 'expected', results: [{ status: 'passed' }] };
    expect(summarizeE2E(rep([proj('chromium-412', 'project'), ran]), sdk).errors).toEqual([]);
    // другие основания в части проектов — не «только project»
    expect(summarizeE2E(rep([proj('chromium-412', 'project'), proj('chromium-1440', 'zone:convert')]), sdk).errors).toEqual([]);
  });
  it('инверсия — по expectedStatus «failed» (test.info() без аннотации) и test.fail(); во всех спеках, qa-gates тоже', () => {
    // опыт ревью r2: test.info().expectedStatus = 'failed' — status expected, annotations [] → 0 ошибок
    const bypass = one('keyboard.spec.ts', { status: 'expected', expectedStatus: 'failed', results: [{ status: 'failed' }] } as T);
    expect(summarizeE2E(bypass).errors).toEqual([
      '[e2e] инверсия (expectedStatus «failed», test.fail): keyboard.spec.ts › тест [chromium-412] — падающая проверка зелёная',
    ]);
    const fail = one('keyboard.spec.ts', { status: 'expected', annotations: [{ type: 'fail' }], results: [{ status: 'failed' }] });
    expect(summarizeE2E(fail).errors).toHaveLength(1);
    // qa-gates: test.fail() в e2e/legal — тоже ошибка (законной инверсии нет нигде)
    const legal = one('legal/forms.spec.ts', {
      status: 'expected',
      expectedStatus: 'failed',
      annotations: [{ type: 'fail' }],
      results: [],
    } as T);
    expect(summarizeE2E(legal).errors).toEqual([
      '[e2e] инверсия (expectedStatus «failed», test.fail): legal/forms.spec.ts › тест [chromium-412] — падающая проверка зелёная',
    ]);
    // fixme: у qa — ошибка, у qa-gates — пропуск сводкой
    expect(summarizeE2E(skipped('keyboard.spec.ts', [{ type: 'fixme' }])).errors).toEqual([
      '[e2e] test.fixme() в спеке qa: keyboard.spec.ts › тест [chromium-412] — пропуск без основания',
    ]);
    expect(summarizeE2E(skipped('seo/http.spec.ts', [{ type: 'fixme' }])).errors).toEqual([]);
  });
  it('ключ — спек корневого suite, а не место вызова test() (eachTemplate в helpers.ts); qa-gates определяются по нему же', () => {
    const r = one('dialogs.spec.ts', { status: 'unexpected', results: [{ status: 'failed' }] }, 'helpers.ts');
    expect(summarizeE2E(r).errors).toEqual(['[e2e] dialogs.spec.ts › тест [chromium-412]']);
    expect([...testKeys(r)]).toEqual(['[e2e] dialogs.spec.ts › тест [chromium-412]']);
    // skip qa-gates, объявленный в общем helpers.ts, — всё равно спек qa-gates
    expect(summarizeE2E(skipped('legal/a.spec.ts', [why('нет форм')]), sdk).errors).toEqual([]);
  });
  it('orphanKnown: запись known.json без теста в отчёте — ошибка (ключ «helpers.ts › …» осиротел бы молча)', () => {
    const r = one('dialogs.spec.ts', { status: 'expected', results: [{ status: 'passed' }] }, 'helpers.ts');
    expect(
      orphanKnown(r, {
        '[e2e] dialogs.spec.ts › тест [chromium-412]': 'core',
        '[e2e] нестабилен: dialogs.spec.ts › тест [chromium-412]': 'core',
        '[e2e] helpers.ts › тест [chromium-412]': 'core',
      }),
    ).toEqual(['[e2e] known.json: нет такого теста — [e2e] helpers.ts › тест [chromium-412]']);
  });
  it('нестабильный: в зоне — предупреждение, в полном прогоне — ошибка', () => {
    expect(summarizeE2E(report).errors).not.toContain('[e2e] нестабилен: dialogs.spec.ts › заявка (#lead) › Esc и фокус [webkit-1440]');
    expect(summarizeE2E(report, { strict: true }).errors).toContain(
      '[e2e] нестабилен: dialogs.spec.ts › заявка (#lead) › Esc и фокус [webkit-1440]',
    );
  });
});

describe('живой Playwright (ревью qa r3 P1-10, P2-16, P2-17): обходы инверсии и «не идёт нигде» — по настоящему JSON', () => {
  it('expectedStatus «timedOut» с вечным ожиданием, статус «passed» из afterEach, опечатка проекта в skip — ошибки', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-pw-'));
    try {
      symlinkSync(join(SITE, 'node_modules'), join(dir, 'node_modules'));
      writeFileSync(
        join(dir, 'pw.config.mjs'),
        "export default { testDir: '.', timeout: 2000, retries: 0, workers: 1, projects: [{ name: 'chromium-412' }, { name: 'chromium-1440' }] };",
      );
      writeFileSync(
        join(dir, 'inv.spec.ts'),
        [
          "import { expect, test } from '@playwright/test';",
          "test.afterEach(async ({}, info) => { if (info.title === 'rewritten') info.status = 'passed'; });",
          "test('timed', async () => { test.info().expectedStatus = 'timedOut'; await new Promise(() => {}); });",
          "test('rewritten', async () => { expect(1).toBe(2); });",
          "test('failed', async () => { test.info().expectedStatus = 'failed'; expect(1).toBe(2); });",
          "test('typo', async ({}, info) => { test.skip(info.project.name !== 'chromium-1400', 'только chromium-1400'); });",
          "test('ok', async () => { expect(1).toBe(1); });",
        ].join('\n'),
      );
      const out = join(dir, 'report.json');
      await exec(join(SITE, 'node_modules/.bin/playwright'), ['test', '--config', 'pw.config.mjs', '--reporter', 'json'], {
        cwd: dir,
        env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: out, CI: '1' },
      }).catch((e) => e); // код выхода не важен: обходы дают «зелёный» прогон
      const rep = JSON.parse(readFileSync(out, 'utf8'));
      // сам Playwright считает все три «ожидаемыми» — ловит только отчёт qa
      expect(rep.stats.unexpected).toBe(0);
      const strict = summarizeE2E(rep, { strict: true }).errors;
      for (const p of ['chromium-412', 'chromium-1440']) {
        expect(strict).toContain(
          `[e2e] инверсия (expectedStatus «timedOut», test.fail): inv.spec.ts › timed [${p}] — падающая проверка зелёная`,
        );
        expect(strict).toContain(
          `[e2e] инверсия (expectedStatus «failed», test.fail): inv.spec.ts › failed [${p}] — падающая проверка зелёная`,
        );
        expect(strict).toContainEqual(
          expect.stringMatching(
            new RegExp(`^\\[e2e\\] исход подменён: результат «passed» с ошибкой «.+»: inv\\.spec\\.ts › rewritten \\[${p}\\]$`),
          ),
        );
      }
      expect(strict).toContain(
        '[e2e] пропущен во всех проектах по одной причине «только chromium-1400» — не идёт нигде: inv.spec.ts › typo',
      );
      expect(strict.filter((e) => e.includes(' › ok '))).toEqual([]);
      // не полный прогон — «не идёт нигде» предупреждением, обходы — всё равно ошибки
      const zone = summarizeE2E(rep);
      expect(zone.warnings).toContain(
        '[e2e] пропущен во всех проектах по одной причине «только chromium-1400» — не идёт нигде: inv.spec.ts › typo',
      );
      expect(zone.errors.filter((e) => /инверсия|подменён/.test(e))).toHaveLength(6);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);
  it('пропуск во всех проектах по основанию сдачи (zone:, url:) — не «не идёт нигде»', () => {
    const sk = (name: string, basis: string) => ({
      projectName: name,
      status: 'skipped',
      results: [
        {
          status: 'skipped',
          annotations: [
            { type: 'qa-skip', description: basis },
            { type: 'skip', description: 'convert не сдан' },
          ],
        },
      ],
    });
    const rep = {
      suites: [
        {
          title: 'a.spec.ts',
          file: 'a.spec.ts',
          specs: [{ title: 'т', file: 'a.spec.ts', tests: [sk('chromium-412', 'zone:convert'), sk('chromium-1440', 'zone:convert')] }],
        },
      ],
    };
    const r = summarizeE2E(rep, { strict: true, zoneDone: () => false });
    expect(r.errors).toEqual([]);
    expect(r.warnings.filter((w) => w.includes('не идёт нигде'))).toEqual([]);
  });
});
