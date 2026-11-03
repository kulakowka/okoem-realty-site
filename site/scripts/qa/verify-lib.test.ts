import { describe, expect, it } from 'vitest';
import { loadTemplates } from './templates.mjs';
import {
  awaitedFn,
  dirtyIssues,
  gateResult,
  integrationIssues,
  lastRows,
  lhExpected,
  lhMissing,
  pickTemplates,
  scriptMarks,
  stampFresh,
  templateIssues,
  todoIssues,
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
    expect(templateIssues(list, exists, { zone: 'lot', own: (e) => e.t === 'T07' })).toEqual([
      '[templates] T07:sale /zhk/tz/planirovki/a/: сдан зоной lot, нет в dist',
      '[templates] T07:presale /zhk/vl/planirovki/b/: сдан зоной lot, нет в dist',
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
  it('P1-9: грязное дерево — ошибка, кроме своей заметки зоны', () => {
    expect(dirtyIssues(' M docs/zones/qa.md\n M site/scripts/budget.mjs\n?? site/x.tmp\n', 'qa')).toEqual([
      '[zone-guard] незакоммичено: M site/scripts/budget.mjs — сдача только по коммиту',
      '[zone-guard] незакоммичено: ?? site/x.tmp — сдача только по коммиту',
    ]);
    expect(dirtyIssues('', 'qa')).toEqual([]);
  });
  it('P1-8: полный прогон — метки заглушек, pending и known.json — ошибки интеграции', () => {
    expect(todoIssues('site/src/a.astro:2\nsite/src/b.ts:1\n')).toEqual([
      '[todo] site/src/a.astro: меток 2',
      '[todo] site/src/b.ts: меток 1',
    ]);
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
