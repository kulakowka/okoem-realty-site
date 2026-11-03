// Фиды (50 §50.10, §50.14 feeds.test.ts, D92, D93): структура по спецификации форматов (spec.ts — тот же проверщик,
// что в сборке) и значения по таблице ожиданий из данных — у каждого оффера, независимым от feeds.ts расчётом
// (ревью data r1: формат без значений пропускал 15 из 21 мутации). Снапшоты — структура и теги; площади жилая/кухня
// ($generated plans) — не в снапшоте, а = lotView().
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../../lib/legend.ts';
import { feedDescription, lotStats, lotView, lotsOf, planView, quarterEnd, zhkView } from '../../../lib/catalog/indexes.ts';
import { loadCatalog, type Catalog } from '../../../lib/catalog/load.ts';
import { planFileRefs } from '../../../lib/plan/files-catalog.ts';
import { url, type Tip } from '../../../lib/routes.ts';
import { PROJECT_IDS, type ProjectId } from '../../../types/catalog.ts';
import { FEED_FRAMES, GROUP_MIN_FREE, feedProjects, forbiddenInYml, offerDate, yml, ymlCoverage, yrl, type FeedCtx } from './feeds.ts';
import { DESCRIPTION_MAX, YML_PARAMS, checkYml, checkYrl } from './spec.ts';
import { child, kids, parse, serialize, text, x, type XNode } from './xml.ts';

const SITE = 'https://okoem.example';
const LANDINGS = fileURLToPath(new URL('../../../../seo/landings.json', import.meta.url));
const SAMPLE = fileURLToPath(new URL('../../../../seo/fixtures/yml-sample.xml', import.meta.url));
const pages = new Set<string>((JSON.parse(readFileSync(LANDINGS, 'utf8')) as { pages: { path: string }[] }).pages.map((p) => p.path));

/** Контекст как у эндпоинта: кадры — пути вида /_astro/{id}.jpg, опубликованы — посадочные landings.json и все T07 */
function ctxAt(cat: Catalog, o: Partial<FeedCtx> = {}): FeedCtx {
  const pictures = Object.fromEntries(PROJECT_IDS.map((z) => [z, FEED_FRAMES.map((k) => `/_astro/${z}-${k}.jpg`)]));
  return { cat, site: SITE, demo: true, pictures, isPublished: (p) => pages.has(p) || /\/planirovki\/[^/]+\/$/.test(p), ...o };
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
const t = (n: XNode | undefined, name: string) => (n ? text(child(n, name)) : undefined);
const params = (n: XNode) => Object.fromEntries(kids(n, 'param').map((p) => [p.attrs.name, text(p)]));
const local = (u: string) => u.slice(SITE.length);
const value = (o: XNode, tag: string) => t(child(o, tag), 'value');
const yrlOf = (offers: XNode[], id: string) => offers.find((o) => o.attrs['internal-id'] === id)!;

// ── Независимые ожидания (справка Вебмастера, 02 §11, 50 §50.10): своими таблицами, не из feeds.ts ──
const RENOVATION = { none: 'без отделки', prefinish: 'предчистовая', final: 'чистовая', design: 'под ключ' } as const;
const YML_FINISH = { none: 'Черновая', prefinish: 'Черновая', final: 'Чистовая', design: 'Под ключ' } as const;
const YML_CLASS = { business: 'Бизнес', business_plus: 'Бизнес', premium: 'Премиум' } as const;
const GROUP = {
  studii: { rooms: '0', category: '10' },
  '1-komnatnye': { rooms: '1', category: '11' },
  '2-komnatnye': { rooms: '2', category: '12' },
  '3-komnatnye': { rooms: '3', category: '13' },
  '4-komnatnye': { rooms: '4', category: '14' },
} as const;
/** building-state по 50 §50.10: commissioned или квартал ввода закончился → hand-over; constructed → built */
const stateOf = (ph: { state: string; readyQuarter: string }, asOf: string) =>
  ph.state === 'commissioned' || asOf > quarterEnd(ph.readyQuarter) ? 'hand-over' : ph.state === 'constructed' ? 'built' : 'unfinished';
/** Ожидания оффера YRL из данных лота и очереди */
function yrlExpect(c: Catalog, id: string, fs?: FeedCtx['firstSeen']) {
  const v = lotView(id, c);
  const ph = c.phases.find((p) => p.id === v.queue.id)!;
  const p = c.projects.find((z) => z.id === v.zhk.id)!;
  const state = stateOf(ph, c.asOf);
  const lot = c.lots.find((l) => l.id === id)!;
  const created =
    [ph.salesStart, fs?.(v.url)]
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? lot.statusDate;
  const stamp = (d: string) => (d >= c.asOf ? `${c.asOf}T00:05:00+03:00` : `${d}T10:00:00+03:00`);
  const apt = v.kind === 'apartment';
  return {
    category: apt ? 'квартира' : 'таунхаус',
    url: v.url,
    'creation-date': stamp(created),
    'last-update-date': stamp(v.updatedAt > created ? v.updatedAt : created),
    district: p.seo.okrug,
    'locality-name': p.locality.includes(', ') ? p.locality.split(', ')[1] : p.locality,
    phone: `+${c.company.phone.replace(/\D/g, '')}`,
    organization: ph.developerName,
    'deal-status': ph.contract === 'dkp' ? 'продажа от застройщика' : '214ФЗ',
    price: String(v.price),
    area: String(v.area),
    'living-space': v.areaLiving === null ? undefined : String(v.areaLiving),
    'kitchen-space': v.areaKitchen === null ? undefined : String(v.areaKitchen),
    'lot-area': apt ? undefined : String((v.plotArea ?? 0) / 100),
    renovation: RENOVATION[v.finish],
    'new-flat': apt ? 'да' : undefined,
    rooms: v.studio ? undefined : String(v.roomsLegal),
    studio: v.studio ? 'да' : undefined,
    floor: apt ? String(v.floor) : undefined,
    'floors-total': String(apt ? v.floors : v.levels),
    'ceiling-height': String(v.ceiling),
    'building-name': p.name,
    'building-section': v.building.name,
    'building-state': state,
    'built-year': state === 'hand-over' && ph.rve ? ph.rve.date.slice(0, 4) : ph.readyQuarter.slice(0, 4),
    'ready-quarter': state === 'unfinished' ? ph.readyQuarter.slice(-1) : undefined,
  };
}
function yrlActual(o: XNode) {
  const loc = child(o, 'location')!;
  const agent = child(o, 'sales-agent')!;
  return {
    category: t(o, 'category'),
    url: local(t(o, 'url')!),
    'creation-date': t(o, 'creation-date'),
    'last-update-date': t(o, 'last-update-date'),
    district: t(loc, 'district'),
    'locality-name': t(loc, 'locality-name'),
    phone: t(agent, 'phone'),
    organization: t(agent, 'organization'),
    'deal-status': t(o, 'deal-status'),
    price: value(o, 'price'),
    area: value(o, 'area'),
    'living-space': value(o, 'living-space'),
    'kitchen-space': value(o, 'kitchen-space'),
    'lot-area': value(o, 'lot-area'),
    renovation: t(o, 'renovation'),
    'new-flat': t(o, 'new-flat'),
    rooms: t(o, 'rooms'),
    studio: t(o, 'studio'),
    floor: t(o, 'floor'),
    'floors-total': t(o, 'floors-total'),
    'ceiling-height': t(o, 'ceiling-height'),
    'building-name': t(o, 'building-name'),
    'building-section': t(o, 'building-section'),
    'building-state': t(o, 'building-state'),
    'built-year': t(o, 'built-year'),
    'ready-quarter': t(o, 'ready-quarter'),
  };
}
/** Расхождения таблицы ожиданий по всем офферам фида */
const yrlDiff = (c: Catalog, offers: XNode[], fs?: FeedCtx['firstSeen']) =>
  offers.flatMap((o) => {
    const id = o.attrs['internal-id']!;
    const want = yrlExpect(c, id, fs);
    const got = yrlActual(o);
    return (Object.keys(want) as (keyof typeof want)[]).filter((k) => want[k] !== got[k]).map((k) => `${id} ${k}: ${got[k]} ≠ ${want[k]}`);
  });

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
  it('таблица ожиданий: все 26 полей у каждого из 627 офферов = данные лота и очереди', () => {
    expect(yrlDiff(cat, offersYrl)).toEqual([]);
    // пробы различают ветки: студии, ТХ, сданные и строящиеся, чистовая и предчистовая есть в фиде
    const all = offersYrl.map(yrlActual);
    const count = (k: keyof ReturnType<typeof yrlActual>) =>
      Object.fromEntries([...new Set(all.map((a) => a[k]))].map((v) => [v, all.filter((a) => a[k] === v).length]));
    expect(count('building-state')).toEqual({ unfinished: 608, 'hand-over': 19 });
    expect(count('deal-status')).toEqual({ '214ФЗ': 608, 'продажа от застройщика': 19 });
    expect(all.filter((a) => a.studio === 'да').length).toBeGreaterThan(0);
    expect(Object.keys(count('renovation')).sort()).toEqual(['без отделки', 'предчистовая', 'чистовая']);
    expect(count('locality-name')).toMatchObject({ Апрелевка: lotsOf({ projectId: 'oy' }, cat).length });
  });
  it('план первым (файл plans), 2–4 кадра ЖК, концовка ч. 7, даты ≤ generation-date', () => {
    const plans = new Set(planFileRefs(cat).map((r) => `/plans/${r.file}.png`));
    const gen = t(yrlRoot, 'generation-date')!;
    for (const o of offersYrl) {
      const v = lotView(o.attrs['internal-id']!, cat);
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
      expect(d.length).toBeLessThanOrEqual(1000);
      const [c, u] = [t(o, 'creation-date')!, t(o, 'last-update-date')!];
      expect(c <= u && u <= gen, `${v.id}: ${c} · ${u} · ${gen}`).toBe(true);
    }
    // лот, обновлённый в день эпохи (updatedAt = asOf), — в дату фида, не в 10:00 будущего
    const today = offersYrl.filter((o) => lotView(o.attrs['internal-id']!, cat).updatedAt === cat.asOf);
    expect(today.length).toBeGreaterThan(0);
    expect(today.every((o) => t(o, 'last-update-date') === gen)).toBe(true);
  });
  it('creation-date = max(salesStart, первая дата URL в lock) (D93), last-update-date — не раньше', () => {
    const [a, b, c] = ['tz-k4-118', 'oy-k1-26', 'sg-t2-1'].map((id) => lotView(id, cat).url);
    const fs = (p: string) => ({ [a!]: '2026-10-20', [b!]: '2020-01-01', [c!]: cat.asOf })[p];
    const offers = kids(parse(yrl(ctxAt(cat, { firstSeen: fs }))), 'offer');
    expect(yrlDiff(cat, offers, fs)).toEqual([]);
    expect(t(yrlOf(offers, 'tz-k4-118'), 'creation-date')).toBe('2026-10-20T10:00:00+03:00'); // lock позже старта продаж
    expect(t(yrlOf(offers, 'oy-k1-26'), 'creation-date')).toBe(t(yrlOf(offersYrl, 'oy-k1-26'), 'creation-date')); // раньше — salesStart
    expect(t(yrlOf(offers, 'sg-t2-1'), 'creation-date')).toBe('2026-11-01T00:05:00+03:00'); // в день эпохи — дата фида
    expect(t(yrlOf(offers, 'sg-t2-1'), 'last-update-date')).toBe('2026-11-01T00:05:00+03:00');
  });
  it('ID фида демо — 0, координат нет; описание ≤ 1 000 знаков (50 §50.10)', () => {
    expect(offersYrl.every((o) => t(o, 'yandex-building-id') === '0' && t(o, 'yandex-house-id') === '0')).toBe(true);
    expect(yrlXml).not.toMatch(/<latitude>|<longitude>/);
    expect(DESCRIPTION_MAX).toBe(1000);
  });
  it('снапшот оффера tz-k4-118: структура и теги; жилая и кухня — из lotView (геометрия plans)', () => {
    const o = yrlOf(offersYrl, 'tz-k4-118');
    const v = lotView('tz-k4-118', cat);
    expect([value(o, 'living-space'), value(o, 'kitchen-space')]).toEqual([String(v.areaLiving), String(v.areaKitchen)]);
    const mask = (n: XNode): XNode =>
      ['living-space', 'kitchen-space'].includes(n.name)
        ? x(n.name, null, x('value', null, '{lotView}'), x('unit', null, t(n, 'unit')!))
        : { ...n, children: n.children.map((c) => (typeof c === 'string' ? c : mask(c))) };
    expect(serialize(mask(o))).toMatchSnapshot();
  });
});

describe('YML «Квартиры в ЖК»: структура и данные', () => {
  const zhkOffers = offersYml.filter((o) => o.attrs.id?.startsWith('zhk-'));
  const rows = offersYml.filter((o) => !o.attrs.id?.startsWith('zhk-'));
  it('проходит самопроверку формата и полноты; URL лотов и признаковых T05 нет', () => {
    expect(checkYml(ymlXml, { forbid: forbiddenInYml(SITE) })).toEqual([]);
    expect(ymlCoverage(ymlXml, ctx)).toEqual([]);
    expect(offersYml.some((o) => forbiddenInYml(SITE)(t(o, 'url')!))).toBe(false);
  });
  it('сеты: zhk + ЖК sale/built (СГ, СЛ, ТЗ, ОЯ); ВЛ (presale) и concept — нет', () => {
    expect(kids(child(shop, 'sets')!, 'set').map((s) => s.attrs.id)).toEqual(['zhk', 'sg', 'sl', 'tz', 'oy']);
    expect(ymlXml).not.toMatch(/vysokiy-lug|vl-/);
  });
  it('оффер ЖК: url T03, price from, ≥ 4 картинки; Класс, Этажей (максимум), Отделка — по справке из данных', () => {
    expect(zhkOffers.map((o) => o.attrs.id)).toEqual(['zhk-sg', 'zhk-sl', 'zhk-tz', 'zhk-oy']);
    for (const o of zhkOffers) {
      const id = o.attrs.id!.slice(4) as ProjectId;
      const z = zhkView(id, cat);
      const p = cat.projects.find((x) => x.id === id)!;
      const floors = cat.buildings
        .filter((b) => b.projectId === id && b.kind === 'house' && z.queues.includes(b.phaseId))
        .map((b) => b.floors);
      expect([local(t(o, 'url')!), Number(t(o, 'price')), child(o, 'price')?.attrs.from, t(o, 'categoryId')]).toEqual([
        z.url,
        z.priceFrom,
        'true',
        '101',
      ]);
      expect(kids(o, 'picture').length).toBeGreaterThanOrEqual(4);
      expect(Object.keys(params(o))).toEqual([...YML_PARAMS.zhk]);
      expect(params(o)).toEqual({
        Конверсия: '1',
        'Тип предложения': 'Продажа',
        'Рынок жилья': 'Первичный',
        'Класс жилья': YML_CLASS[p.class],
        Адрес: `Московская область, ${p.seo.okrug}, ${p.address}`,
        'Число этажей': String(Math.max(...floors)),
        'Сайт застройщика': `${SITE}/`,
        Отделка: YML_FINISH[p.finish.base],
      });
      expect(t(o, 'description')!.endsWith(feedDescription(id, {}, cat))).toBe(true);
    }
    // литералы: ТЗ — business_plus → «Бизнес», 7–9 этажей → 9, предчистовая → «Черновая» (не завышаем, ст. 5 38-ФЗ)
    const tz = params(zhkOffers.find((o) => o.attrs.id === 'zhk-tz')!);
    expect([tz['Класс жилья'], tz['Число этажей'], tz.Отделка]).toEqual(['Бизнес', '9', 'Черновая']);
    expect(
      t(
        zhkOffers.find((o) => o.attrs.id === 'zhk-sg'),
        'description',
      ),
    ).toMatch(/\. 11 квартир и 2 таунхауса в продаже от /);
  });
  it(`строки-группы (ЖК ≥ ${GROUP_MIN_FREE} свободных): Число комнат (студия 0), категория, price from = lotStats().min`, () => {
    const groups = rows.filter((o) => /-(studii|\d-komnatnye)$/.test(o.attrs.id!));
    expect(groups.map((o) => o.attrs.id)).toEqual([
      'tz-studii', 'tz-1-komnatnye', 'tz-2-komnatnye', 'tz-3-komnatnye', 'tz-4-komnatnye',
      'oy-studii', 'oy-1-komnatnye', 'oy-2-komnatnye', 'oy-3-komnatnye', 'oy-4-komnatnye',
    ]); // prettier-ignore
    for (const o of groups) {
      const [zk, ...rest] = o.attrs.id!.split('-');
      const tip = rest.join('-') as keyof typeof GROUP & Tip;
      const set = lotsOf({ projectId: zk as 'tz', tip }, cat);
      const s = lotStats(set, cat);
      expect(local(t(o, 'url')!)).toBe(url.tip(zhkView(zk as 'tz', cat), tip));
      expect([t(o, 'categoryId'), Number(t(o, 'price'))]).toEqual([GROUP[tip].category, s.min]);
      expect(params(o)).toEqual({
        Конверсия: '1',
        'Тип предложения': 'Продажа',
        'Рынок жилья': 'Первичный',
        'Число комнат': GROUP[tip].rooms,
        Площадь: String(s.Smin),
        'Число объявлений': String(s.count),
      });
      expect(t(o, 'description')).toContain(`: ${s.count} квартир`);
    }
    const name = (id: string) =>
      t(
        groups.find((o) => o.attrs.id === id),
        'name',
      );
    expect(name('tz-2-komnatnye')).toBe('2-комнатные квартиры и евротрёшки в ЖК «Тихий затон»');
    expect(name('oy-studii')).toBe('Квартиры-студии в ЖК «Ольховый яр»');
  });
  it('строки-планировки (СГ, СЛ < 20 свободных): url T07, Число комнат, категория, Этажи с уровнями; ТХ — «1–3»', () => {
    for (const zk of ['sg', 'sl'] as const) {
      const mine = rows.filter((o) => t(o, 'set-ids') === zk);
      expect(mine.every((o) => /\/planirovki\/[^/]+\/$/.test(t(o, 'url')!))).toBe(true);
      expect(mine.reduce((s, o) => s + Number(params(o)['Число объявлений']), 0)).toBe(lotsOf({ projectId: zk }, cat).length);
      for (const o of mine) {
        const v = planView(o.attrs.id!, cat);
        const free = lotsOf({ floorPlanId: v.id }, cat);
        const lo = Math.min(...free.map((u) => u.floor));
        const hi = Math.max(...free.map((u) => u.floor + u.levels - 1));
        const th = v.format === 'townhouse';
        expect([Number(t(o, 'price')), local(text(child(o, 'picture'))!)]).toEqual([v.priceFrom, v.png]);
        expect(t(o, 'categoryId')).toBe(th ? '2' : v.studio ? '10' : String(10 + Math.min(4, v.roomsLegal!)));
        expect(params(o)).toEqual({
          Конверсия: '1',
          'Тип предложения': 'Продажа',
          'Рынок жилья': 'Первичный',
          Площадь: String(v.areaNominal),
          'Число комнат': v.studio ? '0' : String(v.roomsLegal),
          Этажи: lo === hi ? String(lo) : `${lo}–${hi}`,
          'Число объявлений': String(free.length),
        });
        expect(t(o, 'description')).toMatch(th ? / в продаже, [23] уровня, / : / (квартира|квартиры|квартир) в продаже, этажи /);
      }
    }
    const th = rows.filter((o) => t(o, 'categoryId') === '2');
    expect(th.map((o) => o.attrs.id)).toEqual(['sg-taunhaus-172m', 'sg-taunhaus-236m']); // 2 свободных ТХ СГ
    expect(th.map((o) => params(o).Этажи)).toEqual(th.map((o) => `1–${planView(o.attrs.id!, cat).levels}`));
  });
  it('счётчики ЖК: Σ «Число объявлений» строк = свободных ЖК (627 по всем); в описаниях — «N квартир в продаже»', () => {
    const sum = rows.reduce((s, o) => s + Number(params(o)['Число объявлений']), 0);
    expect(sum).toBe(627);
    expect(offersYml.filter((o) => /\d в продаже/.test(t(o, 'description')!)).map((o) => o.attrs.id)).toEqual([]);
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

describe('будущие данные: фид не роняет сборку и не теряет лоты молча', () => {
  it('ЖК распродан: уходит из обоих фидов, YML валиден, полнота сходится', () => {
    // СГ: все свободные → проданы (обычное событие сданного ЖК)
    const sold: Catalog = {
      ...cat,
      lots: cat.lots.map((l) => (l.projectId === 'sg' && l.inSale ? { ...l, status: 'sold', inSale: false, hasPage: false } : l)),
    };
    const c = ctxAt(sold);
    const b = yml(c);
    expect(feedProjects(sold).map((p) => p.id)).toEqual(['sl', 'tz', 'oy']);
    expect(checkYml(b, { forbid: forbiddenInYml(SITE) })).toEqual([]);
    expect(ymlCoverage(b, c)).toEqual([]);
    expect(b).not.toMatch(/zhk-sg|set id="sg"|sosnovaya-gryada/);
    expect(checkYrl(yrl(c))).toEqual([]);
    expect(kids(parse(yrl(c)), 'offer')).toHaveLength(627 - 13); // 11 квартир и 2 ТХ СГ
  });
  it('T07 не опубликованы: строки-планировки выпали — ymlCoverage называет ЖК и планировки', () => {
    const c = ctxAt(cat, { isPublished: (p) => pages.has(p) });
    const errors = ymlCoverage(yml(c), c);
    // у ТЗ и ОЯ все лоты — в строках-группах опубликованных T05; у СГ и СЛ строк-групп нет (< 20 свободных)
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/^ЖК sg: в строках YML 0 объявлений из 13 свободных; T07 не опубликованы: sg-2e-46m, /);
    expect(errors[1]).toMatch(/^ЖК sl: в строках YML 0 объявлений из 6 свободных; T07 не опубликованы: sl-/);
  });
});

describe('правила строк YML на краях данных (D92)', () => {
  /** Каталог, где у ТЗ свободными остаются только `keep` лотов типа `tip` (прочие этого типа проданы) */
  const leave = (tip: Tip, keep: number): Catalog => {
    const ids = new Set(
      lotsOf({ projectId: 'tz', tip }, cat)
        .slice(keep)
        .map((u) => u.id),
    );
    return { ...cat, lots: cat.lots.map((l) => (ids.has(l.id) ? { ...l, status: 'sold', inSale: false, hasPage: false } : l)) };
  };
  const rowsOf = (c: Catalog, o: Partial<FeedCtx> = {}) => {
    const k = ctxAt(c, o);
    const b = yml(k);
    expect(checkYml(b, { forbid: forbiddenInYml(SITE) })).toEqual([]);
    expect(ymlCoverage(b, k)).toEqual([]);
    return kids(child(child(parse(b), 'shop')!, 'offers')!, 'offer').filter((o) => t(o, 'set-ids') === 'tz');
  };
  it('порог типа: 3 свободных — строка-группа, 2 — строки-планировки', () => {
    const three = rowsOf(leave('4-komnatnye', 3));
    expect(params(three.find((o) => o.attrs.id === 'tz-4-komnatnye')!)['Число объявлений']).toBe('3');
    const two = rowsOf(leave('4-komnatnye', 2));
    expect(two.some((o) => o.attrs.id === 'tz-4-komnatnye')).toBe(false);
    const plans = two.filter((o) => /\/planirovki\//.test(t(o, 'url')!));
    expect(plans.reduce((s, o) => s + Number(params(o)['Число объявлений']), 0)).toBe(2);
  });
  it('тип без опубликованной T05 → строки-планировки: студии — категория 10, Число комнат 0', () => {
    const rows = rowsOf(cat, { isPublished: (p) => (pages.has(p) && !p.endsWith('/studii/')) || /\/planirovki\/[^/]+\/$/.test(p) });
    expect(rows.some((o) => o.attrs.id === 'tz-studii')).toBe(false);
    const studios = rows.filter((o) => /\/planirovki\//.test(t(o, 'url')!) && planView(o.attrs.id!, cat).studio);
    expect(studios.length).toBeGreaterThan(0);
    for (const o of studios) expect([t(o, 'categoryId'), params(o)['Число комнат']]).toEqual(['10', '0']);
  });
  it('forbiddenInYml: лоты T08/T08t и признаковые T05 — запрещены, комнатные T05 и T07 — нет', () => {
    const f = forbiddenInYml(SITE);
    expect(f(`${SITE}/zhk/tihiy-zaton/kvartira/k4-118/`)).toBe(true);
    expect(f(`${SITE}/zhk/sosnovaya-gryada/taunhaus/t2-1/`)).toBe(true);
    expect(f(`${SITE}/zhk/tihiy-zaton/kvartiry/s-terrasoy/`)).toBe(true);
    expect(f(`${SITE}/zhk/tihiy-zaton/kvartiry/penthausy/`)).toBe(true);
    expect(f(`${SITE}/zhk/tihiy-zaton/kvartiry/2-komnatnye/`)).toBe(false);
    expect(f(`${SITE}/zhk/tihiy-zaton/planirovki/3e-72m/`)).toBe(false);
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
  it('YRL: телефон не +7XXXXXXXXXX, у квартиры и rooms, и studio', () => {
    expect(checkYrl(mutate(yrlXml, '<phone>+74950000000</phone>', '<phone>84950000000</phone>'))).toContainEqual(
      expect.stringMatching(/<sales-agent> = .* не по формату/),
    );
    expect(checkYrl(mutate(yrlXml, '<rooms>2</rooms>', '<rooms>2</rooms><studio>да</studio>'))).toContainEqual(
      expect.stringMatching(/ровно один из <rooms>, <studio>/),
    );
  });
  it('YML: повтор картинки и url в сете, категория вне списка, param вне таблицы, URL лота', () => {
    const pic = text(
      child(
        offersYml.find((o) => o.attrs.id === 'tz-studii')!,
        'picture',
      ),
    )!;
    const dup = mutate(ymlXml, /(<offer id="tz-1-komnatnye">[\s\S]*?<picture>)[^<]+/, `$1${pic}`);
    expect(checkYml(dup)).toContainEqual(expect.stringMatching(/повтор picture в сете tz/));
    const studii = t(
      offersYml.find((o) => o.attrs.id === 'tz-studii'),
      'url',
    )!;
    const dupUrl = mutate(ymlXml, /(<offer id="tz-1-komnatnye">\s*<name>[^<]*<\/name>\s*<url>)[^<]+/, `$1${studii}`);
    expect(checkYml(dupUrl)).toContainEqual(expect.stringMatching(/повтор url в сете tz/));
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

describe('эпохи (D7): даты сдвигаются, таблица ожиданий та же', () => {
  it('+ 92 дня: YRL и YML проходят самопроверку и полноту, дата фида — эпоха', () => {
    const late = ctxAt(loadCatalog(legendAt('2027-02-01')));
    const a = yrl(late);
    const b = yml(late);
    expect(checkYrl(a)).toEqual([]);
    expect(checkYml(b, { forbid: forbiddenInYml(SITE) })).toEqual([]);
    expect(ymlCoverage(b, late)).toEqual([]);
    expect(text(child(parse(a), 'generation-date'))).toBe('2027-02-01T00:05:00+03:00');
    expect(yrlDiff(late.cat, kids(parse(a), 'offer'))).toEqual([]);
  });
  it('+ 15 дней: РВЭ sg-1 переходит в 2023 год, квартал ввода — ещё 2022: built-year — год РВЭ', () => {
    const c = loadCatalog(legendAt('2026-11-16'));
    const sg1 = c.phases.find((p) => p.id === 'sg-1')!;
    expect([sg1.rve?.date.slice(0, 4), sg1.readyQuarter.slice(0, 4)]).toEqual(['2023', '2022']);
    const offers = kids(parse(yrl(ctxAt(c))), 'offer');
    expect(yrlDiff(c, offers)).toEqual([]);
    const ids = lotsOf({ phaseId: 'sg-1' }, c).map((u) => u.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.map((id) => t(yrlOf(offers, id), 'built-year'))).toEqual(ids.map(() => '2023'));
  });
  it('offerDate: день до эпохи — 10:00, день эпохи — дата фида', () => {
    expect(offerDate('2026-10-31', cat)).toBe('2026-10-31T10:00:00+03:00');
    expect(offerDate('2026-11-01', cat)).toBe('2026-11-01T00:05:00+03:00');
  });
});
