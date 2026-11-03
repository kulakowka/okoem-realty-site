// Фиды (50 §50.10, §50.14 feeds.test.ts, D92, D93): структура по спецификации форматов (spec.ts — тот же проверщик,
// что в сборке), «одна правда» с проекциями, концовка feedDescription() побуквенно, снапшоты оффера YRL и строки YML.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../../lib/legend.ts';
import { feedDescription, lotStats, lotView, lotsOf, planView, zhkView } from '../../../lib/catalog/indexes.ts';
import { loadCatalog, type Catalog } from '../../../lib/catalog/load.ts';
import { planFileRefs } from '../../../lib/plan/files-catalog.ts';
import { url, type Tip } from '../../../lib/routes.ts';
import { PROJECT_IDS } from '../../../types/catalog.ts';
import { FEED_FRAMES, GROUP_MIN_FREE, forbiddenInYml, yml, yrl, type FeedCtx } from './feeds.ts';
import { YML_PARAMS, checkYml, checkYrl } from './spec.ts';
import { child, kids, parse, serialize, text, x, type XNode } from './xml.ts';

const SITE = 'https://okoem.example';
const LANDINGS = fileURLToPath(new URL('../../../../seo/landings.json', import.meta.url));
const SAMPLE = fileURLToPath(new URL('../../../../seo/fixtures/yml-sample.xml', import.meta.url));
const pages = new Set<string>((JSON.parse(readFileSync(LANDINGS, 'utf8')) as { pages: { path: string }[] }).pages.map((p) => p.path));

/** Контекст как у эндпоинта: кадры — пути вида /_astro/{id}.jpg, опубликованы — посадочные landings.json и все T07 */
function ctxAt(cat: Catalog): FeedCtx {
  const pictures = Object.fromEntries(PROJECT_IDS.map((z) => [z, FEED_FRAMES.map((k) => `/_astro/${z}-${k}.jpg`)]));
  return { cat, site: SITE, demo: true, pictures, isPublished: (p) => pages.has(p) || /\/planirovki\/[^/]+\/$/.test(p) };
}
const cat = loadCatalog(legendAt(ANCHOR));
const ctx = ctxAt(cat);
const yrlXml = yrl(ctx);
const ymlXml = yml(ctx);
const yrlRoot = parse(yrlXml);
const ymlRoot = parse(ymlXml);
const offersYrl = kids(yrlRoot, 'offer');
const shop = child(ymlRoot, 'shop')!;
const offersYml = kids(child(shop, 'offers')!, 'offer');
const t = (n: XNode, name: string) => text(child(n, name));
const params = (n: XNode) => Object.fromEntries(kids(n, 'param').map((p) => [p.attrs.name, text(p)]));
const local = (u: string) => u.slice(SITE.length);

describe('YRL realty: структура и данные', () => {
  it('проходит самопроверку формата, xmlns, дата фида — эпоха 00:05 МСК', () => {
    expect(checkYrl(yrlXml)).toEqual([]);
    expect(yrlRoot.attrs.xmlns).toBe('http://webmaster.yandex.ru/schemas/feed/realty/2010-06');
    expect(t(yrlRoot, 'generation-date')).toBe('2026-11-01T00:05:00+03:00');
  });
  it('офферов = свободных лотов sale/built: 627 (625 квартир + 2 ТХ), internal-id = lot.id', () => {
    expect(offersYrl).toHaveLength(627);
    expect(offersYrl.map((o) => o.attrs['internal-id']).sort()).toEqual(
      lotsOf({}, cat)
        .map((u) => u.id)
        .sort(),
    );
    expect(offersYrl.filter((o) => t(o, 'category') === 'таунхаус')).toHaveLength(2);
  });
  it('каждый оффер = LotView: url, цена, площади, комнаты по roomsLegal, план первым, концовка ч. 7', () => {
    const plans = new Set(planFileRefs(cat).map((r) => `/plans/${r.file}.png`));
    for (const o of offersYrl) {
      const v = lotView(o.attrs['internal-id']!, cat);
      expect(local(t(o, 'url')!)).toBe(v.url);
      expect(Number(t(child(o, 'price')!, 'value'))).toBe(v.price);
      expect(Number(t(child(o, 'area')!, 'value'))).toBe(v.area);
      if (v.studio) expect(t(o, 'studio')).toBe('да');
      else expect(Number(t(o, 'rooms'))).toBe(v.roomsLegal);
      const [plan, ...rest] = kids(o, 'image');
      expect([plan?.attrs.tag, local(text(plan)!)]).toEqual(['plan', v.plan.png]);
      expect(plans.has(v.plan.png)).toBe(true); // файл /plans/… строит plans (D92: копий под lotId нет)
      expect(rest.length).toBeGreaterThanOrEqual(2);
      expect(rest.length).toBeLessThanOrEqual(4);
      const d = t(o, 'description')!;
      expect(
        d.endsWith(
          feedDescription(
            lotsOf({}, cat).find((u) => u.id === v.id)!,
            {},
            cat,
          ),
        ),
      ).toBe(true);
      expect(d).not.toMatch(/[  ‑⁠]|undefined|NaN|₽\/мес|% годовых|ставк|взнос/u);
      expect(t(o, 'last-update-date')).toBe(`${v.updatedAt}T10:00:00+03:00`);
    }
  });
  it('очереди: ДДУ — 214ФЗ и unfinished с кварталом, ДКП — продажа от застройщика и hand-over; ID фида демо — 0', () => {
    const by = (id: string) => offersYrl.find((o) => o.attrs['internal-id'] === id)!;
    const tz = by('tz-k4-118');
    expect([t(tz, 'deal-status'), t(tz, 'building-state'), t(tz, 'built-year'), t(tz, 'ready-quarter')]).toEqual([
      '214ФЗ',
      'unfinished',
      '2027',
      '4',
    ]);
    expect(t(tz, 'creation-date')).toBe('2024-04-20T10:00:00+03:00'); // salesStart tz-2, lock ещё нет
    const sg = by('sg-t2-1');
    expect([t(sg, 'category'), t(sg, 'deal-status'), t(sg, 'building-state'), t(sg, 'ready-quarter')]).toEqual([
      'таунхаус',
      'продажа от застройщика',
      'hand-over',
      undefined,
    ]);
    expect(t(child(sg, 'lot-area')!, 'value')).toBe(String(lotView('sg-t2-1', cat).plotArea! / 100)); // сотки
    expect(offersYrl.every((o) => t(o, 'yandex-building-id') === '0' && t(o, 'yandex-house-id') === '0')).toBe(true);
    expect(yrlXml).not.toMatch(/<latitude>|<longitude>/);
  });
  it('снапшот оффера tz-k4-118', () => {
    expect(serialize(offersYrl.find((o) => o.attrs['internal-id'] === 'tz-k4-118')!)).toMatchSnapshot();
  });
});

describe('YML «Квартиры в ЖК»: структура и данные', () => {
  const zhkOffers = offersYml.filter((o) => o.attrs.id?.startsWith('zhk-'));
  const rows = offersYml.filter((o) => !o.attrs.id?.startsWith('zhk-'));
  it('проходит самопроверку формата; URL лотов и признаковых T05 нет', () => {
    expect(checkYml(ymlXml, { forbid: forbiddenInYml(SITE) })).toEqual([]);
    expect(offersYml.some((o) => forbiddenInYml(SITE)(t(o, 'url')!))).toBe(false);
  });
  it('сеты: zhk + ЖК sale/built (СГ, СЛ, ТЗ, ОЯ); ВЛ (presale) и concept — нет', () => {
    expect(kids(child(shop, 'sets')!, 'set').map((s) => s.attrs.id)).toEqual(['zhk', 'sg', 'sl', 'tz', 'oy']);
    expect(ymlXml).not.toMatch(/vysokiy-lug|vl-/);
  });
  it('оффер ЖК: url T03, price from = lowPrice ЖК, ≥ 4 картинки, параметры ЖК', () => {
    expect(zhkOffers.map((o) => o.attrs.id)).toEqual(['zhk-sg', 'zhk-sl', 'zhk-tz', 'zhk-oy']);
    for (const o of zhkOffers) {
      const z = zhkView(o.attrs.id!.slice(4) as 'tz', cat);
      expect([local(t(o, 'url')!), Number(t(o, 'price')), child(o, 'price')?.attrs.from, t(o, 'categoryId')]).toEqual([
        z.url,
        z.priceFrom,
        'true',
        '101',
      ]);
      expect(kids(o, 'picture').length).toBeGreaterThanOrEqual(4);
      expect(Object.keys(params(o))).toEqual([...YML_PARAMS.zhk]);
      expect(params(o)).toMatchObject({ Конверсия: '1', 'Тип предложения': 'Продажа', 'Рынок жилья': 'Первичный' });
      expect(params(o)['Число этажей']).toMatch(/^\d+$/);
      expect(t(o, 'description')!.endsWith(feedDescription(z.id, {}, cat))).toBe(true);
    }
  });
  it(`строки-группы (ЖК ≥ ${GROUP_MIN_FREE} свободных): опубликованные комнатные T05, price from = lotStats().min`, () => {
    const groups = rows.filter((o) => /-(studii|\d-komnatnye)$/.test(o.attrs.id!));
    expect(groups.map((o) => o.attrs.id)).toEqual([
      'tz-studii', 'tz-1-komnatnye', 'tz-2-komnatnye', 'tz-3-komnatnye', 'tz-4-komnatnye',
      'oy-studii', 'oy-1-komnatnye', 'oy-2-komnatnye', 'oy-3-komnatnye', 'oy-4-komnatnye',
    ]); // prettier-ignore
    for (const o of groups) {
      const [zk, ...rest] = o.attrs.id!.split('-');
      const tip = rest.join('-') as Tip;
      const set = lotsOf({ projectId: zk as 'tz', tip }, cat);
      const s = lotStats(set, cat);
      expect(local(t(o, 'url')!)).toBe(url.tip(zhkView(zk as 'tz', cat), tip));
      expect([Number(t(o, 'price')), Number(params(o)['Число объявлений'])]).toEqual([s.min, s.count]);
      expect(Object.keys(params(o))).toEqual([...YML_PARAMS.group]);
    }
    const name = (id: string) =>
      t(
        groups.find((o) => o.attrs.id === id)!,
        'name',
      );
    expect(name('tz-2-komnatnye')).toBe('2-комнатные квартиры и евротрёшки в ЖК «Тихий затон»');
    expect(name('oy-studii')).toBe('Квартиры-студии в ЖК «Ольховый яр»');
  });
  it('строки-планировки (СГ, СЛ < 20 свободных): url T07, price from = минимум свободных планировки, ТХ — категория 2', () => {
    for (const zk of ['sg', 'sl'] as const) {
      const mine = rows.filter((o) => t(o, 'set-ids') === zk);
      expect(mine.every((o) => /\/planirovki\/[^/]+\/$/.test(t(o, 'url')!))).toBe(true);
      expect(mine.reduce((s, o) => s + Number(params(o)['Число объявлений']), 0)).toBe(lotsOf({ projectId: zk }, cat).length);
      for (const o of mine) {
        const v = planView(o.attrs.id!, cat);
        expect([Number(t(o, 'price')), local(text(child(o, 'picture'))!)]).toEqual([v.priceFrom, v.png]);
        expect(Object.keys(params(o))).toEqual([...YML_PARAMS.plan]);
      }
    }
    const th = rows.filter((o) => t(o, 'categoryId') === '2');
    expect(th.map((o) => o.attrs.id)).toEqual(['sg-taunhaus-172m', 'sg-taunhaus-236m']); // 2 свободных ТХ СГ
  });
  it('счётчики ЖК: Σ «Число объявлений» строк = свободных ЖК (627 по всем)', () => {
    const sum = rows.reduce((s, o) => s + Number(params(o)['Число объявлений']), 0);
    expect(sum).toBe(627);
  });
  it('снапшот строки tz-2-komnatnye', () => {
    expect(serialize(rows.find((o) => o.attrs.id === 'tz-2-komnatnye')!)).toMatchSnapshot();
  });
  it.runIf(existsSync(SAMPLE))('имена param = образцу Вебмастера seo/fixtures/yml-sample.xml (qa-gates)', () => {
    const sample = new Set([...readFileSync(SAMPLE, 'utf8').matchAll(/<param name="([^"]+)"/g)].map((m) => m[1]));
    expect(
      Object.values(YML_PARAMS)
        .flat()
        .filter((n) => !sample.has(n)),
    ).toEqual([]);
  });
});

describe('самопроверка ловит нарушения формата', () => {
  const mutate = (xml: string, from: RegExp | string, to: string) => xml.replace(from, to);
  it('YRL: план не первым, координаты в демо, лишний тег, нет обязательного, повтор id', () => {
    expect(checkYrl(mutate(yrlXml, '<image tag="plan">', '<image>'))).toContainEqual(expect.stringMatching(/первым — <image tag="plan">/));
    expect(checkYrl(mutate(yrlXml, '<country>Россия</country>', '<country>Россия</country><latitude>55.9</latitude>'))).toContainEqual(
      expect.stringMatching(/координаты вне prod/),
    );
    expect(checkYrl(mutate(yrlXml, '<type>продажа</type>', '<type>продажа</type><commission>2</commission>'))).toContainEqual(
      expect.stringMatching(/лишний <commission>/),
    );
    expect(checkYrl(mutate(yrlXml, /<new-flat>да<\/new-flat>/, ''))).toContainEqual(expect.stringMatching(/нет <new-flat>/));
    const first = offersYrl[0]!.attrs['internal-id']!;
    expect(checkYrl(mutate(yrlXml, `internal-id="${offersYrl[1]!.attrs['internal-id']}"`, `internal-id="${first}"`))).toContainEqual(
      expect.stringMatching(/повтор internal-id/),
    );
  });
  it('YML: повтор картинки в сете, категория вне списка, param вне таблицы, URL лота', () => {
    const pic = text(
      child(
        offersYml.find((o) => o.attrs.id === 'tz-studii')!,
        'picture',
      ),
    )!;
    const dup = mutate(ymlXml, /(<offer id="tz-1-komnatnye">[\s\S]*?<picture>)[^<]+/, `$1${pic}`);
    expect(checkYml(dup)).toContainEqual(expect.stringMatching(/повтор picture в сете tz/));
    expect(checkYml(mutate(ymlXml, '<categoryId>101</categoryId>', '<categoryId>777</categoryId>'))).toContainEqual(
      expect.stringMatching(/categoryId вне/),
    );
    expect(checkYml(mutate(ymlXml, '<param name="Отделка">', '<param name="Ипотека">'))).toContainEqual(
      expect.stringMatching(/вне YML_PARAMS/),
    );
    // значения по справке Вебмастера (yml-sample.xml): конверсия — число, отделка — из трёх, площадь без unit
    expect(checkYml(mutate(ymlXml, '<param name="Конверсия">1<', '<param name="Конверсия">Звонок<'))).toContainEqual(
      expect.stringMatching(/«Конверсия» = «Звонок» — не по справке/),
    );
    expect(checkYml(mutate(ymlXml, '<param name="Отделка">Черновая<', '<param name="Отделка">Предчистовая<'))).toContainEqual(
      expect.stringMatching(/«Отделка» = «Предчистовая»/),
    );
    expect(checkYml(mutate(ymlXml, '<param name="Площадь">', '<param name="Площадь" unit="м²">'))).toContainEqual(
      expect.stringMatching(/с unit — не нужен/),
    );
    const lot = mutate(
      ymlXml,
      /<url>https:\/\/okoem\.example\/zhk\/tihiy-zaton\/kvartiry\/studii\/<\/url>/,
      `<url>${SITE}/zhk/tihiy-zaton/kvartira/k4-118/</url>`,
    );
    expect(checkYml(lot, { forbid: forbiddenInYml(SITE) })).toContainEqual(expect.stringMatching(/запрещённый url/));
  });
  it('разбор XML: сырой &, незакрытый тег, второй корень, без пролога', () => {
    const p = '<?xml version="1.0" encoding="UTF-8"?>';
    expect(() => parse(`${p}<a>Б & В</a>`)).toThrow(/&/);
    expect(() => parse(`${p}<a><b></a>`)).toThrow(/не закрывает/);
    expect(() => parse(`${p}<a/><b/>`)).toThrow(/второй корень/);
    expect(() => parse('<a/>')).toThrow(/пролог/);
    expect(parse(serialize(x('a', { q: 'ЖК «Б» & "В"' }, x('b', null, '<1 & 2>'))))).toEqual(
      x('a', { q: 'ЖК «Б» & "В"' }, x('b', null, '<1 & 2>')),
    );
  });
});

describe('эпоха + 92 дня (D7): даты сдвигаются, состав и проверка — те же', () => {
  const late = ctxAt(loadCatalog(legendAt('2027-02-01')));
  const a = yrl(late);
  const b = yml(late);
  it('YRL и YML проходят самопроверку, дата фида — эпоха', () => {
    expect(checkYrl(a)).toEqual([]);
    expect(checkYml(b, { forbid: forbiddenInYml(SITE) })).toEqual([]);
    expect(text(child(parse(a), 'generation-date'))).toBe('2027-02-01T00:05:00+03:00');
    expect(kids(parse(a), 'offer')).toHaveLength(lotsOf({}, late.cat).length);
  });
});
