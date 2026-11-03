// Токены 70 → данные (10 §10.26, 70 §70.18): каждый {token} из src/content/legal/*.md, src/content/pages/**,
// components/ui/disclaimer.ts разрешается в данных; имена таблицы 10 §10.26 и токены текстов 70 есть в legalTokens().
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';
import { TOKEN_RE, fillTokens, legalTokens, queuesOf, strayBraces, tokenText, type LegalTokens } from '../../src/lib/catalog/indexes.ts';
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
/** Формы числа в грамматике content (`components/content/tokens.ts`): `{key|год,года,лет}` — словарь content */
const PLURAL_RE = /(?<![{$])\{([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*)\|([^{}|]+)\}/g;
/** Значения сборки content `{{verified}}` (`components/content/legal.ts`, 70 §70.12.6): одно слово без точки */
const CONTENT_VAR_RE = /\{\{[a-z][A-Za-z]*\}\}/g;
const FORMS3 = /^[а-яё]+(?: [а-яё]+)*(?:,[а-яё]+(?: [а-яё]+)*){2}$/u;
/** Строки значений YAML/JSON (ключи, комментарии и скобки разметки `{ a: b }` — не текст страницы) */
const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
/** Текст страницы: значения .yaml/.json, фронтматтер .md — значения, тело .md — как есть */
function textOf(f: string): string {
  const src = readFileSync(f, 'utf8');
  if (/\.ya?ml$/.test(f)) return strings(parse(src)).join('\n');
  if (/\.json$/.test(f)) return strings(JSON.parse(src)).join('\n');
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(src);
  return [...strings(fm ? parse(fm[1]!) : null), src.slice(fm?.[0].length ?? 0)].join('\n');
}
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

  it('опечатки в токенах ловятся: всё похожее на {…} — токен 70 или формы content, иначе ошибка', () => {
    const typos = (text: string) => {
      const bad: string[] = [];
      const rest = text.replace(TOKEN_RE, '').replace(PLURAL_RE, (all, name: string, forms: string) => {
        const tok = scopes.map((t) => t.get(name)).find(Boolean);
        if (!FORMS3.test(forms) || (tok && tok.kind !== 'number')) bad.push(all);
        return '';
      });
      return [...bad, ...strayBraces(rest.replace(CONTENT_VAR_RE, ''))];
    };
    const found = sources()
      .filter((f) => !f.endsWith('.ts')) // disclaimer.ts — код: фигурные скобки там не токены
      .flatMap((f) => typos(textOf(f)).map((t) => `${f.slice(SITE.length)}: ${t}`));
    expect(found).toEqual([]);
    // мутации ревью r1: каждая опечатка видна
    expect(typos('{asof} · {company.phone:Q} · {company.phone:q2} · {company.legal.nam}} · {company.phone|x}')).toEqual([
      '{company.phone|x}',
      '{asof}',
      '{company.phone:Q}',
      '{company.phone:q2}',
      '{company.legal.nam}}',
    ]);
    expect(typos('{company.warranty.finishYears|год,года,лет} {{d 2026-11-14}} на шаблонах{{verified}};')).toEqual([]);
    expect(typos('{{company.phone}} · { company.phone } · {компания.телефон} · {company.phone')).toEqual([
      '{{company.phone}}',
      '{',
      '}',
      '{компания.телефон}',
      '{company.phone',
    ]);
    expect(() => fillTokens('Звоните {company.phon}}', legalTokens({}, cat))).toThrow(/не токен/);
    expect(() => fillTokens('на {asof}', legalTokens({}, cat))).toThrow(/не токен/);
  });

  it('fillTokens: любая скобка вне токенов 70 и легенды — ошибка (ревью r2: 6 из 7 форм уходили в текст)', () => {
    const t = legalTokens({}, cat);
    const forms = [
      '{{company.phone}}',
      '{ company.phone }',
      '{company.phone',
      'company.phone}',
      '{company .phone}',
      '{company.phone }',
      '{компания.телефон}',
      '{Company.Phone}',
      '${company.phone}',
      '{not a token}',
      '{{d 2026-11-14}',
      '{{x 2026}}', // не токен легенды: буква вне d · m · q · y
      '{{Y 2026}}',
      '{{d 14.11.2026}}',
    ];
    for (const f of forms) expect(() => fillTokens(`Звоните ${f} ежедневно`, t), f).toThrow(/не токен по грамматике|нет токена/);
    expect(strayBraces('Тел. {{company.phone}}, {{d 2026-11-14}} и {x')).toEqual(['{{company.phone}},', '{x']);
    // токены легенды D7 — четыре формы и больше никаких
    expect(strayBraces('{{d 2026-11-14}} {{m 2026-10}} {{q 2027-Q2}} {{y 2026}}')).toEqual([]);
    expect(strayBraces('с {{x 2026}} и {{dd 2026-11-14}}')).toEqual(['{{x', '2026}}', '{{dd', '2026-11-14}}']);
    expect(sp(fillTokens('Звоните {company.phone} с {{d 2026-11-14}}', t))).toMatch(/^Звоните \+7 .* с \{\{d 2026-11-14\}\}$/);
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
    expect(fill('с {{d 2026-11-14}} по {{q 2027-Q2}}')).toBe('с {{d 2026-11-14}} по {{q 2027-Q2}}'); // легенду раскрывает expand()
  });

  it('неизвестный токен и чужой формат — ошибка; concept — без очереди (D10)', () => {
    const t = legalTokens({}, cat);
    expect(() => fillTokens('{company.legal.kpp}', t)).toThrow(/нет токена/);
    expect(() => fillTokens('{company.phone:date}', t)).toThrow(/формат/);
    expect(() => legalTokens({ queue: 'vl-2' }, cat)).toThrow(/concept/);
    expect(() => legalTokens({ program: 'it' }, cat)).toThrow(/active/); // IT — draft (P1, D50)
  });
});
