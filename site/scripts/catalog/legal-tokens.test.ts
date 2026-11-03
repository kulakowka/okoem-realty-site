// Токены 70 → данные (10 §10.26, 70 §70.18): каждый {token} из src/content/legal/*.md, src/content/pages/**,
// components/ui/disclaimer.ts разрешается в данных; имена таблицы 10 §10.26 и токены текстов 70 есть в legalTokens().
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';
import { TOKEN_RE, fillTokens, legalTokens, queuesOf, tokenText, type LegalTokens } from '../../src/lib/catalog/indexes.ts';
import { PROJECT_IDS } from '../../src/types/catalog.ts';

const SITE = fileURLToPath(new URL('../../', import.meta.url));
const cat = loadCatalog(legendAt(ANCHOR));
const sp = (s: string) => s.replace(/[  ]/g, ' ');

/**
 * Файлы под проверкой (70 §70.18); каталогов content ещё может не быть — тогда только disclaimer.ts.
 * `pages/kvartiry/**` — тексты посадочных со словарём посадочной (`lots.*`, `zhk.*`, `{n|а,б,в}`): их разрешимость
 * проверяет content (`components/content/content.test.ts`, `landingTokens()`), не legalTokens().
 */
const LANDING_TEXTS = join(SITE, 'src/content/pages/kvartiry');
function sources(): string[] {
  const walk = (dir: string): string[] =>
    existsSync(dir) ? readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)])) : [];
  const legal = walk(join(SITE, 'src/content/legal')).filter((f) => f.endsWith('.md'));
  const pages = walk(join(SITE, 'src/content/pages')).filter((f) => /\.(md|mdx|ya?ml|json)$/.test(f) && !f.startsWith(LANDING_TEXTS));
  return [...legal, ...pages, join(SITE, 'src/components/ui/disclaimer.ts')].filter(existsSync);
}

/** Все области: без области, каждая очередь сайта, каждая активная программа */
const scopes: LegalTokens[] = [
  legalTokens({}, cat),
  ...PROJECT_IDS.flatMap((z) => queuesOf(z, cat).map((q) => legalTokens({ queue: q.id }, cat))),
  ...(['market', 'family'] as const).map((program) => legalTokens({ program }, cat)),
];
const resolves = (name: string, fmt?: string) =>
  scopes.some((t) => {
    const v = t.get(name);
    if (!v) return false;
    tokenText(v, fmt); // формат подходит к типу — иначе бросит
    return true;
  });

describe('legal-tokens (70 §70.18)', () => {
  it('каждый {token} в юр. текстах, страницах и disclaimer.ts разрешается', () => {
    const bad: string[] = [];
    for (const f of sources())
      for (const m of readFileSync(f, 'utf8').matchAll(TOKEN_RE)) {
        const [, name, fmt] = m as unknown as [string, string, string | undefined];
        let ok = false;
        try {
          ok = resolves(name, fmt);
        } catch {
          ok = false;
        }
        if (!ok) bad.push(`${f.slice(SITE.length)}: {${name}${fmt ? `:${fmt}` : ''}}`);
      }
    expect(bad).toEqual([]);
  });

  it('таблица 10 §10.26: имена в данных', () => {
    const names = [
      ['company.legal.name', 'company.legal.inn', 'company.legal.ogrn', 'company.legal.address', 'company.hours.from', 'company.hours.to'],
      ['company.warranty.structureYears', 'company.warranty.equipmentYears', 'company.warranty.finishYears', 'company.warranty.lawMin'],
      ['facts.keys.onTime', 'facts.keys.total', 'facts.floorsMax', 'facts.ceilingsMin', 'mortgagePrograms.asOf'],
      ['company.phone', 'company.email.sales', 'company.email.privacy', 'company.hours', 'company.bank.name', 'company.bank.license'],
      ['company.sales.bookingHours', 'company.processors', 'company.founded', 'company.channels.max.url', 'company.partner.fixDays'],
      ['market.keyRate.value', 'market.marketRate.value', 'market.fetchedAt', 'market.reference.asvLimit', 'asOf'],
    ].flat();
    const base = legalTokens({}, cat);
    expect(names.filter((n) => !base.has(n))).toEqual([]);
    const tz = legalTokens({ queue: 'tz-1' }, cat);
    const ddu = ['queue.rns.number', 'queue.rns.date', 'queue.readyQuarter', 'queue.developerName', 'queue.commercialName'];
    expect([...ddu, 'queue.escrowBank.name', 'queue.escrowBank.license', 'queue.declaration.url'].filter((n) => !tz.has(n))).toEqual([]);
    const sl = legalTokens({ queue: 'sl-1' }, cat);
    expect(['queue.rve.number', 'queue.rve.date', 'queue.developerName'].filter((n) => !sl.has(n))).toEqual([]);
    expect(sl.has('queue.rns.number')).toBe(false); // ДКП: РНС и декларации нет (10 §10.26)
    const fam = legalTokens({ program: 'family' }, cat);
    const prog = ['program.subsidyMonths', 'program.subsidyYears', 'program.minDownPct', 'program.minTermYears', 'program.maxLoan'];
    expect(
      [...prog, 'program.rates.2.limit', 'program.rateAfter.plusPp', 'creditor.name', 'creditor.license'].filter((n) => !fam.has(n)),
    ).toEqual([]);
  });

  it('значения и форматы: text · date · q · qs, числа без разрядов до 4 знаков (70 §70.0, §70.17)', () => {
    const t = legalTokens({ queue: 'tz-1', program: 'family' }, cat);
    const fill = (s: string) => sp(fillTokens(s, t));
    expect(fill('{company.legal.name} · {company.hours}')).toBe('ООО «ГК „Окоём“» · ежедневно 10:00–21:00 по Москве');
    expect(fill('{queue.rns.date} · {queue.rns.date:date} · {queue.rns.date:iso}')).toBe('18 марта 2024 года · 18.03.2024 · 2024-03-18');
    expect(fill('{queue.readyQuarter} · {queue.readyQuarter:qs}')).toBe('II квартал 2027 года · II кв. 2027');
    expect(fill('по закону — не менее {warranty.lawMin} года; {facts.keys.onTime} из {facts.keys.total}')).toBe(
      'по закону — не менее 3, 3 и 1 года; 9 из 9',
    );
    expect(fill('{program.subsidyYears} лет · до {program.rates.2.limit} ₽ · {market.marketRate.value} % · с {company.founded}')).toBe(
      '15 лет · до 15 000 000 ₽ · 18,74 % · с 2011',
    );
    expect(fill('{queue.contract}, {queue.land.kind}, {company.partner.commissionPct.vl} %')).toBe('ДДУ, собственность, 2,5–3 %');
    expect(fill('{{d 2026-11-14}} ${x} {not a token}')).toBe('{{d 2026-11-14}} ${x} {not a token}'); // легенда и код — не токены
  });

  it('неизвестный токен и чужой формат — ошибка; concept — без очереди (D10)', () => {
    const t = legalTokens({}, cat);
    expect(() => fillTokens('{company.legal.kpp}', t)).toThrow(/нет токена/);
    expect(() => fillTokens('{company.phone:date}', t)).toThrow(/формат/);
    expect(() => legalTokens({ queue: 'vl-2' }, cat)).toThrow(/concept/);
    expect(() => legalTokens({ program: 'it' }, cat)).toThrow(/active/); // IT — draft (P1, D50)
  });
});
