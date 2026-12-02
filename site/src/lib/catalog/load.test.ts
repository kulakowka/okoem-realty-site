// Загрузка каталога и файлы данных (10 §10.4–10.23): схемы, инварианты, [legend-sync], сдвиг эпохи (D7).
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { company } from '../../data/company.ts';
import { Company, Documents, IDENTITY, Market, Offers, Root, withLegend } from '../../types/catalog.ts';
import { BUILDINGS, LAYOUTS } from '../../data/catalog.config.ts';
import { DATA_DIR, isUnit, loadCatalog, promoPriceDates, updatedAtOf } from './load.ts';
import { invariants } from './schema.ts';
import { legendSync } from './indexes.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const later = loadCatalog(legendAt('2027-02-01')); // Δ 92 дня: даты + 92, кварталы + 1, годы + 0
const raw = (f: string) => readFileSync(`${DATA_DIR}/${f}`, 'utf8');
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

describe('файлы данных — схемы .strict()', () => {
  it('projects.yaml, offers.yaml, documents.json, market.json, company.ts', () => {
    withLegend(IDENTITY, () => {
      expect(() => Root.parse(parse(raw('projects.yaml')))).not.toThrow();
      expect(Offers.parse(parse(raw('offers.yaml')))).toHaveLength(3);
      expect(Documents.parse(JSON.parse(raw('documents.json')))).toHaveLength(29);
      expect(Market.parse(JSON.parse(raw('market.json'))).fetchedAt).toBe('2026-11-01');
      expect(Company.parse(company).founded).toBe(2011);
    });
  });
  it('лишнее поле — ошибка (strict)', () => {
    const r = withLegend(IDENTITY, () => Root.parse(parse(raw('projects.yaml'))));
    expect(() => withLegend(IDENTITY, () => Root.parse({ ...r, extra: 1 }))).toThrow();
  });
  it('акции: title и seoTitle без чисел, chip с числом (D54)', () => {
    const bad = withLegend(IDENTITY, () => Offers.safeParse([{ ...cat.offers[0], title: 'Скидка 3 %' }]));
    expect(bad.success).toBe(false);
    expect(cat.offers.map((o) => o.id)).toEqual(['vl-pervye-20', 'tz-terrasy-5', 'oy-parking-30']);
  });
  it('стройка: ТЗ и ОЯ × 4 месяца, текст 40–80 слов, кадр на месяц', () => {
    for (const zk of ['tz', 'oy'] as const) {
      const c = cat.projects.find((p) => p.id === zk)?.construction ?? [];
      expect(c.map((x) => x.id)).toEqual([`${zk}-2026-07`, `${zk}-2026-08`, `${zk}-2026-09`, `${zk}-2026-10`]);
      for (const [i, x] of c.entries()) {
        expect(words(x.text), x.id).toBeGreaterThanOrEqual(40);
        expect(words(x.text), x.id).toBeLessThanOrEqual(80);
        expect(x.media).toEqual([`${zk}-BUILD-${i + 1}`]);
      }
    }
    expect(
      cat.projects
        .find((p) => p.id === 'tz')
        ?.construction.at(-1)
        ?.progress.map((p) => p.pct),
    ).toEqual([75, 78, 71, 51, 54, 56]);
    // у корпусов очереди — свои проценты (ревью сайта r1, бизнес P2-16): в отчёте очередь не «74/74/74»
    for (const p of cat.projects)
      for (const c of p.construction) {
        const byPhase = new Map<string, number[]>();
        for (const x of c.progress) {
          const ph = cat.buildings.find((b) => b.id === x.buildingId)?.phaseId ?? '?';
          byPhase.set(ph, [...(byPhase.get(ph) ?? []), x.pct]);
        }
        for (const [ph, pcts] of byPhase)
          if (pcts.length > 1) expect(new Set(pcts).size, `${c.id} ${ph}: ${pcts.join('/')}`).toBe(pcts.length);
      }
  });
  it('POI — по 6 на ЖК (у ВЛ 5: демонстрационный зал — офис продаж, не POI), в viewBox 1000 × 750', () => {
    for (const p of cat.projects) {
      expect(p.poi, p.id).toHaveLength(p.id === 'vl' ? 5 : 6);
      expect(
        p.poi.some((x) => /демонстрационный зал/i.test(x.name)),
        p.id,
      ).toBe(false); // офисы — company.salesOffices
      for (const x of p.poi) expect(x.xy[0] >= 0 && x.xy[0] <= 1000 && x.xy[1] >= 0 && x.xy[1] <= 750, x.id).toBe(true);
    }
  });
  it('seo.place: prep ≤ 20, text ≤ 60; feed.yandexBuildingId — демо', () => {
    for (const p of cat.projects) {
      expect(p.seo.place.prep.length).toBeLessThanOrEqual(20);
      expect(p.seo.place.text.length).toBeLessThanOrEqual(60);
      expect(p.feed.yandexBuildingId).toBe('0');
    }
  });
});

describe('каталог на anchor', () => {
  it('инварианты пусты, [legend-sync] = SPEC §2', () => {
    expect(invariants(cat)).toEqual([]);
    expect(legendSync(cat)).toEqual([]);
  });
  it('статусы очередей (10 §10.11): built · sale · presale · concept', () => {
    expect(Object.fromEntries(cat.phases.map((p) => [p.id, p.saleState]))).toEqual({
      'sg-1': 'built', 'sg-2': 'built', 'sl-1': 'built', 'tz-1': 'sale', 'tz-2': 'sale', 'oy-1': 'sale', 'oy-2': 'sale', 'vl-1': 'presale', 'vl-2': 'concept',
    }); // prettier-ignore
  });
  it('производные лота: комнатность D21, НДС, основание площади, updatedAt (D93)', () => {
    const l = cat.lots.find((x) => x.id === 'oy-k1-26');
    expect(l && isUnit(l) && [l.floorPlanId, l.roomsLegal, l.euro, l.rooms, l.ceiling, l.areaBasis, l.vatRate]).toEqual([
      'oy-2e-44m',
      1,
      true,
      2,
      2.9,
      'project',
      0,
    ]);
    const p = cat.lots.find((x) => x.kind === 'commercial' && x.inSale);
    expect(p && p.vatRate === 0.22 && p.priceExVat === Math.round(p.price / 1.22)).toBe(true);
    const sg = cat.lots.find((x) => x.id.startsWith('sg-') && x.inSale);
    expect(sg?.areaBasis).toBe('actual');
    for (const x of cat.lots) expect(x.updatedAt >= x.statusDate).toBe(true);
    const tzFree = cat.lots.find((x) => x.id.startsWith('tz-') && x.inSale && x.statusDate < '2026-10-04' && !x.promoIds.length);
    expect(tzFree?.updatedAt).toBe('2026-10-04'); // последний шаг цены очереди
  });
  it('акция в updatedAt: старт и конец + 1 — края 0 / конец / конец + 1 / позже (prod: после акции цена вернулась)', () => {
    const o = [{ id: 'a', start: '2026-11-10', end: '2026-12-31' }];
    expect(promoPriceDates(['a'], o)).toEqual(['2026-11-10', '2027-01-01']);
    expect(promoPriceDates(['nope'], o)).toEqual([]);
    const at = (asOf: string) => updatedAtOf('2026-09-01', promoPriceDates(['a'], o), asOf);
    expect([at('2026-11-09'), at('2026-11-10'), at('2026-12-31'), at('2027-01-01'), at('2027-03-01')]).toEqual([
      '2026-09-01', // до старта — статус
      '2026-11-10', // старт в день эпохи — в счёт
      '2026-11-10', // последний день акции — ещё старт
      '2027-01-01', // день после конца — цена вернулась
      '2027-01-01', // и дальше не откатывается назад
    ]);
  });
  it('updatedAt (D93): max(statusDate, шаг цены очереди, старт и конец + 1 акций) ≤ asOf — у всех лотов своим расчётом', () => {
    // края updatedAtOf(): дата в день эпохи — в счёт, на день позже — нет; статус позже шага — статус
    expect(updatedAtOf('2026-09-01', ['2026-06-07', '2026-10-04'], '2026-11-01')).toBe('2026-10-04');
    expect(updatedAtOf('2026-09-01', ['2026-11-01'], '2026-11-01')).toBe('2026-11-01');
    expect(updatedAtOf('2026-09-01', ['2026-11-02'], '2026-11-01')).toBe('2026-09-01');
    expect(updatedAtOf('2026-10-20', ['2026-10-04'], '2026-11-01')).toBe('2026-10-20');
    expect(updatedAtOf('2026-10-20', [], '2026-11-01')).toBe('2026-10-20');
    for (const c of [cat, later]) {
      const bad = c.lots.flatMap((l) => {
        const ph = c.phases.find((p) => p.id === l.phaseId)!;
        const next = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        const promo = c.offers.filter((o) => l.promoIds.includes(o.id)).flatMap((o) => [o.start, next(o.end)]);
        const want = [l.statusDate, ...ph.priceSteps.map((s) => s.date), ...promo]
          .filter((d) => d <= c.asOf)
          .sort()
          .at(-1);
        return l.updatedAt === want ? [] : [`${l.id}: ${l.updatedAt} ≠ ${want}`];
      });
      expect(bad, c.asOf).toEqual([]);
    }
    // −5 % на террасы ТЗ со старта акции = эпоха: цена 34 лотов сменилась сегодня (было — шаг 2026-10-04 у 30 из них)
    const terrace = cat.lots.filter((l) => l.promoIds.includes('tz-terrasy-5'));
    expect([terrace.length, [...new Set(terrace.map((l) => l.updatedAt))]]).toEqual([34, [cat.asOf]]);
  });
  it('потолок: у планировки (ПХ, ДнК, надстройка) важнее корпуса; highCeiling — с 3,15 м включительно (10 §10.5)', () => {
    const bld = new Map(BUILDINGS.map((b) => [b.id, b]));
    const units = cat.lots.filter(isUnit);
    const want = (u: (typeof units)[number]) => LAYOUTS[u.layoutId]!.ceiling ?? bld.get(u.buildingId)!.ceiling;
    expect(units.filter((u) => u.ceiling !== want(u)).map((u) => u.id)).toEqual([]);
    expect(units.filter((u) => u.features.includes('highCeiling') !== want(u) >= 3.15).map((u) => u.id)).toEqual([]);
    // края буквально: ПХ L17 — 3,15 (SPEC §2 Б «ТЗ 3,0–3,15», не 3,2 из 10 §10.6) и в корпусах 3,0, и в 3,15; корпуса
    // ровно 3,15 (СГ к9–к14, ТЗ к4–к6) — высокий потолок
    expect([...new Set(units.filter((u) => u.layoutId === 'L17').map((u) => u.ceiling))]).toEqual([3.15]);
    expect(new Set(units.filter((u) => u.layoutId === 'L17').map((u) => bld.get(u.buildingId)!.ceiling))).toEqual(new Set([3, 3.15]));
    const at315 = units.filter((u) => u.ceiling === 3.15);
    expect(at315.length).toBeGreaterThan(100);
    expect(at315.every((u) => u.features.includes('highCeiling'))).toBe(true);
  });
  it('признаки: twoBaths, guestWc, highCeiling — от планировки и потолка', () => {
    const f = (id: string) => {
      const l = cat.lots.find((x) => x.id.startsWith(id));
      return l && isUnit(l) ? l.features : [];
    };
    expect(f('sl-k1-')).toContain('highCeiling');
    expect(cat.lots.filter(isUnit).find((l) => l.layoutId === 'L25')?.features).toEqual(['guestWc', 'highCeiling']);
    expect(cat.lots.filter(isUnit).find((l) => l.layoutId === 'L05' && l.projectId === 'oy')?.features).toEqual(['twoBaths']);
  });
  it('номера документов — год даты вместо {Y}; ИНН из нулей только у юрлиц', () => {
    expect(cat.documents.find((d) => d.id === 'tz-rns')?.number).toBe('50-00-000001-2024');
    expect(cat.declarations.find((d) => d.id === 'vl1-decl')?.rns.number).toBe('50-00-000003-2026');
    expect(cat.early[0]?.rve.number).toBe('50-00-000011-2014');
    expect(cat.developers.every((d) => d.inn === '0000000000')).toBe(true);
  });
});

describe('эпоха 2027-02-01 (D7): сборка без ошибок, даты сдвинуты', () => {
  it('инварианты и [legend-sync] — те же', () => {
    expect(invariants(later)).toEqual([]);
    expect(legendSync(later)).toEqual([]);
  });
  it('даты + 92 дня, кварталы + 1, годы + 0; статусы и цены не меняются', () => {
    const a = cat.lots.find((x) => x.id === 'tz-k4-118');
    const b = later.lots.find((x) => x.id === 'tz-k4-118');
    const days = (x?: string, y?: string) => (Date.parse(`${y}T00:00:00Z`) - Date.parse(`${x}T00:00:00Z`)) / 86_400_000;
    expect(days(a?.statusDate, b?.statusDate)).toBe(92);
    expect([b?.status, b?.price]).toEqual([a?.status, a?.price]);
    const ph = (c: typeof cat, id: string) => c.phases.find((p) => p.id === id);
    expect([ph(later, 'tz-1')?.readyQuarter, ph(later, 'vl-1')?.salesStart, ph(later, 'vl-1')?.saleState]).toEqual([
      '2027-Q3',
      '2027-02-14',
      'presale',
    ]);
    expect(later.company.founded).toBe(2011);
    expect(later.projects.find((p) => p.id === 'oy')?.construction[0]?.id).toBe('oy-2026-10');
    expect(later.offers.find((o) => o.id === 'vl-pervye-20')?.start).toBe('2027-02-14');
  });
});
