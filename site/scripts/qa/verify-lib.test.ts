import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadTemplates } from './templates.mjs';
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
  lhMissing,
  lhPartial,
  mergedZones,
  parseLinks,
  pickTemplates,
  scriptMarks,
  stampFresh,
  templateIssues,
  todoIssues,
  expectedFails,
  UNIT_GENERATED,
  unitIssues,
  unknownIds,
  reportName,
  sampleUrls,
  zoneUrls,
} from './verify-lib.mjs';

const list = loadTemplates([
  { t: 'T01', url: '/', variant: 'main', lcp: 'img[data-lcp]', pending: true },
  { t: 'T07', url: '/zhk/tz/planirovki/a/', variant: 'sale', lcp: 'h1' },
  { t: 'T07', url: '/zhk/vl/planirovki/b/', variant: 'presale', lcp: 'h1' },
  { t: 'T27', url: '/karta-sayta/', variant: 'karta-sayta', lcp: 'h1' },
  { t: 'T27', url: '/faq/', variant: 'faq', lcp: 'h1', pending: true },
  { t: 'T29e', url: '/404.html', variant: '404', lcp: 'h1' },
]);
const has = (urls: string[]) => (e: { url: string }) => urls.includes(e.url);

describe('qa/verify-lib: оркестровка verify (ревью qa r1)', () => {
  it('P0-2: сданный эталон зоны без страницы — ошибка [templates], а не «вне прогона»', () => {
    // опыт ревью: verify --zone lot на сборке без страниц lot → зелёный
    const exists = has(['/karta-sayta/', '/404.html']);
    const p = pickTemplates(list, ['T07'], exists);
    expect(p.run).toEqual([]);
    expect(p.missing.map((e) => e.key)).toEqual(['T07:sale', 'T07:presale']);
    expect(p.skipped).toEqual([
      'T07:sale /zhk/tz/planirovki/a/ — сдан, нет в dist',
      'T07:presale /zhk/vl/planirovki/b/ — сдан, нет в dist',
    ]);
    expect(templateIssues(list, exists, { zone: 'lot', own: (e) => e.t === 'T07' })).toEqual({
      errors: [
        '[templates] T07:sale /zhk/tz/planirovki/a/: сдан зоной lot, нет в dist',
        '[templates] T07:presale /zhk/vl/planirovki/b/: сдан зоной lot, нет в dist',
      ],
      warnings: [],
    });
    // ревью qa r2 P2-22: pending со страницей — «снять pending», но только если зона-владелец влита (ревью qa r1 P2-15:
    // каркас core «/» есть в каждой сборке, а T01 — complex, не влит)
    const all = has(['/', '/faq/', '/karta-sayta/', '/404.html', '/zhk/tz/planirovki/a/', '/zhk/vl/planirovki/b/']);
    expect(templateIssues(list, all).warnings).toEqual([]);
    const merged = mergedZones(
      'Sync zone/content into main (phase 1)\nSync zone/qa into main (phase 1)\nqa: Sync zone/complex — не синк\n',
    );
    expect([...merged]).toEqual(['content', 'qa']);
    // фаза 2 (§7.4, git merge --no-ff): «Merge branch 'zone/lot'»; не с начала строки и merge main в зону — не влитие
    expect([
      ...mergedZones(
        "Merge branch 'zone/lot'\nMerge branch 'zone/buy' into main\nMerge branch 'main' into zone/qa\nrevert: Sync zone/catalog into main\nMerge branch 'zone/core' into zone/qa\n",
      ),
    ]).toEqual(['lot', 'buy']);
    const owner = (e: { t: string }) => (e.t === 'T01' ? 'complex' : e.t === 'T27' ? 'content' : 'lot');
    expect(templateIssues(list, all, { ownerMerged: (e) => merged.has(owner(e)) }).warnings).toEqual([
      '[templates] T27:faq /faq/: зона-владелец влита, страница есть — снять pending (D112)',
    ]);
    // pending без страницы — пропуск
    expect(pickTemplates(list, ['T01'], exists).missing).toEqual([]);
    // у зоны без эталонов — пусто, а не все (P2-11)
    expect(pickTemplates(list, [], exists).run).toEqual([]);
  });
  it('awaited: цель ссылки — по URL эталона, иначе по шаблону', () => {
    const aw = awaitedFn(list);
    expect(aw('/karta-sayta/', 'T27')).toBe(false);
    expect(aw('/faq/', 'T27')).toBe(true);
    expect(aw('/o-kompanii/', 'T27')).toBe(true);
    expect(aw('/zhk/tz/planirovki/c/', 'T07')).toBe(false);
  });
  it('P1-6в: skip с ошибками — не skip (ошибки не теряются); known.json делит ошибки', () => {
    const known = { lint: { '[prettier] a.json': 'core' } };
    expect(gateResult(4, 'ad-area', { skip: 'нет страниц', errors: ['[ad-area] tokens.json ad.warnFs.s = 17'] }, known).status).toBe(
      'fail',
    );
    expect(gateResult(4, 'ad-area', { skip: 'нет страниц' }, known)).toMatchObject({ status: 'skip', note: 'нет страниц' });
    const r = gateResult(2, 'lint', { errors: ['[prettier] a.json', '[prettier] b.json'] }, known, { full: true });
    expect(r).toMatchObject({ status: 'fail', errors: ['[prettier] b.json'], known: [{ e: '[prettier] a.json', zone: 'core' }] });
    expect(gateResult(2, 'lint', { errors: [] }, known, { full: true }).warnings).toEqual([
      'исправлено? убрать или уменьшить в known.json: [prettier] a.json',
    ]);
  });
  it('r2 P1-14: --zone z — свои записи known.json — ошибки, свои исчезнувшие — «убрать»; чужие — известные', () => {
    const known = {
      lint: {
        '[stylelint] zhk/index.css place-self': 'complex',
        '[stylelint] layout.css dup': { zone: 'core', n: 1 },
        '[stylelint] zhk/old.css gone': 'complex',
        '[stylelint] ui.css gone': 'core',
      },
    };
    const errs = ['[stylelint] zhk/index.css place-self', '[stylelint] layout.css dup'];
    const z = gateResult(2, 'lint', { errors: errs }, known, { zone: 'complex' });
    expect(z.status).toBe('fail');
    expect(z.errors).toEqual(['[stylelint] zhk/index.css place-self (известно в known.json, но это зона complex — исправить до сдачи)']);
    expect(z.known).toEqual([{ e: '[stylelint] layout.css dup', zone: 'core' }]);
    expect(z.warnings).toEqual(['исправлено? убрать или уменьшить в known.json: [stylelint] zhk/old.css gone']);
    // чужая зона: те же нарушения — известные, без своих stale
    const c = gateResult(2, 'lint', { errors: errs }, known, { zone: 'buy' });
    expect(c).toMatchObject({ status: 'warn', errors: [], warnings: [] });
    expect(c.known).toHaveLength(2);
  });
  it('r2 P1-17: overflow в --zone — URL маршрутов зоны (эталоны + шаблон одной зоны), массовый шаблон — выборкой', () => {
    const zones = {
      lot: { templates: ['T07', 'T08'] },
      core: { templates: ['T27:karta-sayta', 'T29e'] },
      content: { templates: ['T27:faq', 'T22'] },
    };
    const tOf = (u: string) =>
      u.startsWith('/kv/') ? 'T08' : u.startsWith('/zhk/') ? 'T07' : u.startsWith('/novosti/') ? 'T22' : u === '/404.html' ? 'T29e' : 'T27';
    const lots = Array.from({ length: 10 }, (_, i) => `/kv/${String(i).padStart(2, '0')}/`);
    const urls = [
      '/',
      '/404.html',
      '/karta-sayta/',
      '/faq/',
      '/o-nas/',
      '/zhk/tz/planirovki/a/',
      '/zhk/tz/planirovki/c/',
      ...lots,
      '/novosti/a/',
    ];
    const tpl = [...list, { key: 'T08', t: 'T08', url: '/kv/03/', variant: 'free', lcp: 'h1' }];
    const r = zoneUrls(urls, 'lot', zones, tpl, tOf, 4);
    expect(r.sampled).toEqual(['T08: 4 из 9']);
    expect(r.urls).toEqual(['/kv/00/', '/kv/02/', '/kv/03/', '/kv/05/', '/kv/07/', '/zhk/tz/planirovki/a/', '/zhk/tz/planirovki/c/']);
    // T27 — варианты разных зон: только свои эталоны; чужой шаблон — нет
    expect(zoneUrls(urls, 'content', zones, tpl, tOf).urls).toEqual(['/faq/', '/novosti/a/']);
    expect(zoneUrls(urls, 'core', zones, tpl, tOf).urls).toEqual(['/404.html', '/karta-sayta/']);
    // ревью qa r1 P2-16: к выборке — лоты риска (длинные H1, адрес, цена), только маршруты зоны; чужие — нет
    const risk = zoneUrls(urls, 'lot', zones, tpl, tOf, 4, ['/kv/09/', '/kv/00/', '/novosti/a/']);
    expect(risk.sampled).toEqual(['T08: 4 из 9 + риск 1']);
    expect(risk.urls).toContain('/kv/09/');
    expect(risk.urls).not.toContain('/novosti/a/');
  });
  it('ревью r1 mobile P2-11: WebKit 320 — выборка по шаблонам (эталоны, до cap на шаблон, риск), URL без шаблона — все', () => {
    const tOf = (u: string) => (u.startsWith('/kv/') ? 'T08' : u.startsWith('/zhk/') ? 'T07' : u === '/x/' ? null : 'T27');
    const lots = Array.from({ length: 10 }, (_, i) => `/kv/${String(i).padStart(2, '0')}/`);
    const urls = ['/', '/404.html', '/x/', '/zhk/tz/planirovki/a/', '/zhk/tz/planirovki/c/', ...lots];
    const tpl = [...list, { key: 'T08', t: 'T08', url: '/kv/03/', variant: 'free', lcp: 'h1' }];
    const r = sampleUrls(urls, tpl, tOf, 4, ['/kv/09/', '/kv/00/', '/nope/']);
    // эталон /kv/03/ — всегда (вне счёта шаблона), 9 прочих лотов — 4 равномерно + риск /kv/09/; /nope/ нет в списке
    expect(r.sampled).toEqual(['T08: 4 из 9 + риск 1']);
    expect(r.urls).toEqual([
      '/',
      '/404.html',
      '/kv/00/',
      '/kv/02/',
      '/kv/03/',
      '/kv/05/',
      '/kv/07/',
      '/kv/09/',
      '/x/',
      '/zhk/tz/planirovki/a/',
      '/zhk/tz/planirovki/c/',
    ]);
  });
  it('интеграция r3: --only пишет verify-only.{json,md}, полный и --zone — verify.{json,md}', () => {
    expect(reportName(['inp'])).toBe('verify-only');
    expect(reportName([])).toBe('verify');
  });
  it('r1 P1-10: unit — код ≠ 0 без упавших в JSON, skip/todo в файлах qa — ошибки', () => {
    const j = (assertions: { status: string; fullName: string }[], name = '/s/scripts/qa/a.test.ts') => ({
      testResults: [{ name, status: 'passed', assertionResults: assertions }],
    });
    const o = { rel: (f: string) => f.replace('/s/', ''), mine: (f: string) => f.startsWith('scripts/qa/'), fails: [] };
    // опыт ревью: throw в setTimeout — vitest код 1, а JSON success: true, numFailedTests 0
    expect(unitIssues(j([{ status: 'passed', fullName: 'x' }]), { ...o, code: 1, out: 'Errors  1 error' }).errors).toEqual([
      '[vitest] → 1 без упавших тестов в JSON (необработанная ошибка?): Errors  1 error',
    ]);
    expect(unitIssues(j([{ status: 'failed', fullName: 'x' }]), { ...o, code: 1 }).errors).toEqual(['[vitest] scripts/qa/a.test.ts › x']);
    expect(
      unitIssues(
        j([
          { status: 'skipped', fullName: 's' },
          { status: 'todo', fullName: 't' },
        ]),
        o,
      ).errors,
    ).toEqual(['[vitest] skipped в файле зоны: scripts/qa/a.test.ts › s', '[vitest] todo в файле зоны: scripts/qa/a.test.ts › t']);
    // чужой файл со skipIf (нет poppler) — не ошибка
    expect(unitIssues(j([{ status: 'skipped', fullName: 's' }], '/s/scripts/lint-content.test.ts'), o).errors).toEqual([]);
    expect(unitIssues(null, { code: 2, out: 'boom' }).errors).toEqual(['[vitest] → 2: boom']);
  });
  it('r2 P1-11: инверсия .fails — по репортёру vitest (options.fails), а не по исходнику; сверка с «N expected fail»', () => {
    const ok = { testResults: [{ name: '/s/scripts/qa/a.test.ts', status: 'passed', assertionResults: [] }] };
    const o = { rel: (f: string) => f.replace('/s/', ''), mine: (f: string) => f.startsWith('scripts/qa/') };
    // опыт ревью: прямой вызов, псевдоним `const inv = it.fails`, `import { it as check }` → `check.fails`,
    // `test.extend({}).fails` — в JSON все passed; репортёр видит каждый (scripts/qa/vitest-fails.test.ts — на живом vitest)
    const fails = ['d > a', 'd > inv', 'd > check', 'd > extend'].map((name) => ({ file: '/s/scripts/qa/a.test.ts', name }));
    const out = ' Tests  1 passed | 4 expected fail (5)';
    expect(unitIssues(ok, { ...o, out, fails }).errors).toEqual(
      fails.map((f) => `[vitest] инверсия .fails: scripts/qa/a.test.ts › ${f.name}`),
    );
    // файл другой зоны — тоже ошибка (ревью qa r3 P1-10: законных .fails нет ни в одном worktree)
    const theirs = [{ file: '/s/src/lib/x.test.ts', name: 'y' }];
    expect(unitIssues(ok, { ...o, out: '1 expected fail', fails: theirs })).toEqual({
      errors: ['[vitest] инверсия .fails: src/lib/x.test.ts › y'],
      warnings: [],
    });
    // граница сверки: итог vitest на 1 больше отчёта — ошибка (мутант `said > fails.length + 1`)
    expect(unitIssues(ok, { ...o, out: '2 expected fail', fails: theirs }).errors).toContain(
      '[vitest] инверсий .fails по итогу vitest 2, в отчёте qa/vitest-fails.mjs 1',
    );
    // репортёр не записал или нашёл меньше, чем итог vitest — ошибка, а не тихий зелёный
    expect(unitIssues(ok, { ...o, out, fails: null }).errors).toEqual([
      '[vitest] инверсий .fails × 4, а отчёта qa/vitest-fails.mjs нет — файлы не проверены',
    ]);
    expect(unitIssues(ok, { ...o, out: '\u001b[33m4 expected fail\u001b[39m', fails: theirs }).errors).toEqual([
      '[vitest] инверсий .fails по итогу vitest 4, в отчёте qa/vitest-fails.mjs 1',
      '[vitest] инверсия .fails: src/lib/x.test.ts › y',
    ]);
    expect(expectedFails('Tests  2 passed (2)')).toBe(0);
    expect(unitIssues(ok, { ...o, out: 'Tests  2 passed (2)', fails: null }).errors).toEqual([]);
  });
  it('r2 P2-20: GATE_IDS verify = все объявленные гейты (gate, gatesScript, variant)', () => {
    const src = readFileSync(new URL('../verify.mjs', import.meta.url), 'utf8');
    const ids = [...(/const GATE_IDS = \[([\s\S]*?)\];/.exec(src)?.[1] ?? '').matchAll(/'([\w:-]+)'/g)].map((m) => m[1]);
    const used = [...src.matchAll(/(?:gate\(\d, |gatesScript\(|variant\(\d, )'([\w:-]+)'/g)].map((m) => m[1]);
    expect([...new Set(used)].filter((x) => !ids.includes(x))).toEqual([]);
    expect(ids.filter((x) => x !== 'serve' && !used.includes(x))).toEqual([]);
  });
  it('r2 P2-20: опечатка в --only/--skip — неизвестный id (verify выходит с кодом 2)', () => {
    const gates = ['html-validate', 'lh', 'e2e'];
    expect(unknownIds(['html-validate', 'e2e', 'lh:T29e', 'lh:T07'], gates, list)).toEqual([]);
    expect(unknownIds(['html-valdate', 'lh:T99', 'lh:'], gates, list)).toEqual(['html-valdate', 'lh:T99', 'lh:']);
  });
  it('разбор вывода скрипта: ✗ и △, код без ✗ — хвостом', () => {
    expect(scriptMarks('seo', '  ✗ a\n△ b\nok', 1)).toEqual({ errors: ['[seo] a'], warnings: ['[seo] b'] });
    expect(scriptMarks('seo', 'x\nboom', 3).errors).toEqual(['[seo] → 3: x ⏎ boom']);
  });
  it('P0-3: LH упал на середине — недостающие эталон × форма — ошибки', () => {
    const entries = list.filter((e) => ['T29e', 'T27:karta-sayta', 'T07:sale'].includes(e.key));
    const exp = lhExpected(entries, ['mobile', 'desktop'], { zone: true, desktop: new Set(['T07']) });
    expect(exp).toEqual([
      { key: 'T07:sale', form: 'mobile' },
      { key: 'T27:karta-sayta', form: 'mobile' },
      { key: 'T29e', form: 'mobile' },
      { key: 'T07:sale', form: 'desktop' },
    ]);
    // опыт ревью: заглушка lh.mjs — 1 строка и исключение
    const rows = lastRows([
      { key: 'T29e', form: 'mobile', errors: ['[cls] 0.02'] },
      { key: 'T29e', form: 'mobile', errors: [] },
    ]);
    expect(rows).toEqual([{ key: 'T29e', form: 'mobile', errors: [] }]);
    expect(lhMissing(exp, rows)).toEqual([
      '[lh] нет замера T07:sale mobile (сбой Lighthouse? dist-report/logs)',
      '[lh] нет замера T27:karta-sayta mobile (сбой Lighthouse? dist-report/logs)',
      '[lh] нет замера T07:sale desktop (сбой Lighthouse? dist-report/logs)',
    ]);
  });
  it('r2 P2-16: сбойные прогоны LH — предупреждение; в полном прогоне повтор сбоя (≥ 2 по всем сериям) — ошибка', () => {
    const rows = [
      { key: 'T01', form: 'mobile', faults: ['LCP не измерен'] }, // серия × 1
      { key: 'T01', form: 'mobile', faults: ['LCP не измерен'] }, // повтор × 3 — та же причина
      { key: 'T03:tz', form: 'mobile', faults: ['runtimeError NO_FCP'] },
      { key: 'T08:free', form: 'mobile', faults: [] },
      { key: 'T15', form: 'mobile', faults: ['Performance 0', 'Performance 0'], pending: true },
    ];
    const zone = lhFaults(rows);
    expect(zone.errors).toEqual([]);
    expect(zone.warnings).toEqual([
      '[lh] сбоев LH 2: T01 mobile — LCP не измерен',
      '[lh] сбоев LH 1: T03:tz mobile — runtimeError NO_FCP',
      '[lh] сбоев LH 2: T15 mobile — Performance 0',
    ]);
    expect(zone.total).toBe(5);
    const full = lhFaults(rows, { full: true });
    expect(full.errors).toEqual(['[lh] сбоев LH 2: T01 mobile — LCP не измерен']); // pending — диагностика
    expect(full.warnings).toHaveLength(2);
    expect(lhFaults([{ key: 'T01', form: 'desktop' }]).total).toBe(0); // старые строки без faults
    // один эталон в двух формах — разные серии: по сбою в каждой — не «повтор» (мутант ключа без формы)
    const forms = lhFaults(
      [
        { key: 'T01', form: 'mobile', faults: ['LCP не измерен'] },
        { key: 'T01', form: 'desktop', faults: ['LCP не измерен'] },
      ],
      { full: true },
    );
    expect(forms).toEqual({
      errors: [],
      warnings: ['[lh] сбоев LH 1: T01 mobile — LCP не измерен', '[lh] сбоев LH 1: T01 desktop — LCP не измерен'],
      total: 2,
    });
  });
  it('r2 P2-26: медиана LH по неполной серии — предупреждение runs n/N (в полном прогоне verify делает её ошибкой)', () => {
    const rows = [
      { key: 'T01', form: 'mobile', runs: [{}, {}, {}], runsAsked: 3 },
      { key: 'T07', form: 'mobile', runs: [{}], runsAsked: 3 },
      { key: 'T08', form: 'mobile', runs: [], runsAsked: 3, crash: 'PROTOCOL_TIMEOUT' },
      { key: 'T09', form: 'mobile', runs: [{}] },
    ];
    expect(lhPartial(rows)).toEqual(['[lh] T07 mobile: медиана по 1 из 3 прогонов (сбои Lighthouse)']);
  });
  it('P1-9: грязное дерево — ошибка, кроме своей заметки зоны', () => {
    expect(dirtyIssues(' M docs/zones/qa.md\n M site/scripts/budget.mjs\n?? site/x.tmp\n', 'qa')).toEqual([
      '[zone-guard] незакоммичено: M site/scripts/budget.mjs — сдача только по коммиту',
      '[zone-guard] незакоммичено: ?? site/x.tmp — сдача только по коммиту',
    ]);
    expect(dirtyIssues('', 'qa')).toEqual([]);
    // исключается только своя заметка: чужая заметка, спецификация и ревью — грязь (мутант «весь docs/», ревью qa r2)
    expect(dirtyIssues(' M docs/zones/core.md\n M docs/spec/SPEC.md\n?? docs/reviews/zone-qa-r3.md\n', 'qa')).toEqual([
      '[zone-guard] незакоммичено: M docs/zones/core.md — сдача только по коммиту',
      '[zone-guard] незакоммичено: M docs/spec/SPEC.md — сдача только по коммиту',
      '[zone-guard] незакоммичено: ?? docs/reviews/zone-qa-r3.md — сдача только по коммиту',
    ]);
    expect(dirtyIssues(' M docs/zones/qa.md.bak\n', 'qa')).toHaveLength(1);
  });
  it('P1-8: полный прогон — метки заглушек, pending и known.json — ошибки интеграции', () => {
    expect(todoIssues('site/src/a.astro:2\nsite/src/b.ts:1\n')).toEqual([
      '[todo] site/src/a.astro: меток 2',
      '[todo] site/src/b.ts: меток 1',
    ]);
    // 60 §60.19 DoD п. 8: следы проекта-донора — тем же гейтом, своей подписью (ревью qa r2 P2-9)
    const donor = ['furniture', 'site'].join('-'); // собрано из частей: гейт не считает этот файл
    expect(todoIssues('site/scripts/x.mjs:1\n', donor)).toEqual([`[todo] site/scripts/x.mjs: ${donor} × 1`]);
    const errs = integrationIssues(list, { e2e: { '[e2e] x': 'core' }, iptc: { '[iptc] y': { zone: 'core', n: 3 } }, env: {} });
    expect(errs).toEqual([
      '[integration] T01 /: pending — шаблон не сдан',
      '[integration] T27:faq /faq/: pending — шаблон не сдан',
      '[integration] known.json e2e: [e2e] x (core)',
      '[integration] known.json iptc: [iptc] y (core × 3)',
    ]);
    expect(
      integrationIssues(
        list.filter((e) => !e.pending),
        { env: {} },
      ),
    ).toEqual([]);
  });
  it('P2-14: готовая сборка варианта — только со штампом того же чистого коммита и профиля', () => {
    const now = { sha: 'abc', dirty: false, env: { INDEXING_MODE: 'closed' } };
    expect(stampFresh({ sha: 'abc', dirty: false, env: { INDEXING_MODE: 'closed' } }, now)).toBe(true);
    expect(stampFresh(null, now)).toBe(false);
    expect(stampFresh({ sha: 'old', dirty: false, env: now.env }, now)).toBe(false);
    expect(stampFresh({ sha: 'abc', dirty: false, env: now.env }, { ...now, dirty: true })).toBe(false);
    expect(stampFresh({ sha: 'abc', dirty: false, env: { PUBLIC_YM_ID: 'test' } }, now)).toBe(false);
  });
});

describe('parseLinks: отчёт linkinator (интеграция r1)', () => {
  it('JSON между предупреждениями node и хвостом; падение без отчёта — null', () => {
    const rep = { passed: true, links: [{ url: 'https://localhost:4410/', state: 'OK', status: 200 }] };
    expect(parseLinks(`(node:1) Warning: NODE_TLS_REJECT_UNAUTHORIZED\n${JSON.stringify(rep)}\n`)).toEqual(rep);
    expect(parseLinks("node:events:505\n    throw er; // Unhandled 'error' event\nDOMException [TimeoutError]")).toBeNull();
    expect(parseLinks('')).toBeNull();
    expect(parseLinks('{"links": [')).toBeNull();
    expect(parseLinks('{"passed": true}')).toBeNull();
  });
});

// интеграция r2: unit (шаг 2) шёл до prebuild — src/.generated/catalog.json от 26.11 дал ложный ✗ quiz.test
describe('generatedIssues: файлы src/.generated/ для тестов шага 2 (интеграция r2)', () => {
  const G = ['', 'generated'].join('.'); // без буквального пути: verify сканирует и этот файл
  it('импорт с генератором — чисто; без генератора — ошибка один раз на файл; ?url и import() — тоже', () => {
    const tests = [
      { rel: 'src/a.test.ts', text: `import raw from '~/${G}/catalog.json';\nimport c from '../../${G}/catalog.json';` },
      { rel: 'src/b.test.ts', text: `import d from '~/${G}/documents.json';\nconst u = await import('~/${G}/documents.json?url');` },
      { rel: 'scripts/c.test.ts', text: `expect(w).toEqual([expect.stringMatching(/\\/src\\/\\${G}\\/catalog\\.json$/)]);` },
    ];
    expect(generatedIssues(tests)).toEqual([
      `[unit] src/b.test.ts: читает src/${G}/documents.json, генератора перед unit нет (verify-lib UNIT_GENERATED) — тест увидит файл прошлой сборки`,
    ]);
    expect(generatedIssues(tests, { ...UNIT_GENERATED, 'documents.json': ['x.mjs'] })).toEqual([]);
  });
  it('генераторы — файлы сайта; всё, что читают тесты сайта, покрыто', () => {
    const site = new URL('../../', import.meta.url);
    for (const cmd of Object.values(UNIT_GENERATED)) expect(existsSync(new URL(cmd[0], site)), cmd[0]).toBe(true);
    const tests = ['src', 'scripts']
      .flatMap((d) => readdirSync(new URL(d, site), { recursive: true, encoding: 'utf8' }).map((n) => `${d}/${n}`))
      .filter((n) => /\.test\.(?:ts|mjs)$/.test(n));
    expect(generatedIssues(tests.map((rel) => ({ rel, text: readFileSync(new URL(rel, site), 'utf8') })))).toEqual([]);
  });
});

describe('distStale: --only без build по готовой сборке (интеграция r2)', () => {
  it('штамп с HEAD и чистым деревом — молчит; чужой коммит, грязь, нет штампа — строка [dist]', () => {
    const now = { sha: 'b811d21', dirty: false };
    expect(distStale({ sha: 'b811d21', dirty: false, env: { INDEXING_MODE: 'open' } } as never, now, 'dist-audit')).toBeNull();
    expect(distStale({ sha: '0a1b2c3', dirty: false }, now, 'dist-audit')).toBe(
      '[dist] dist-audit собрана не с HEAD b811d21: штамп 0a1b2c3 — гейты меряют старую сборку, в --only добавьте build',
    );
    expect(distStale({ sha: 'b811d21', dirty: true }, now, 'dist-audit')).toMatch(/штамп b811d21 \(грязное дерево\)/);
    expect(distStale({ sha: 'b811d21', dirty: false }, { ...now, dirty: true }, 'd')).toMatch(/HEAD b811d21 \(дерево грязное\)/);
    expect(distStale(null, now, 'dist-audit')).toMatch(/: штампа нет — /);
  });
});
