// T03 «Обзор ЖК», T12, T13 — модели complex: фоны блоков, hero по стадии, «Квартиры в продаже», генплан, документы,
// другие проекты, акции, FAQ ЖК, кадры галереи и формы кадров, локация.
import { describe, expect, test } from 'vitest';
import fixture from '~/lib/media.fixture.json';
import { manifest, type MediaFrame } from '~/lib/images';
import { dateText as dateTextOf, NBSP } from '~/lib/format';
import { published } from '~/lib/published';
import { zhkView } from '~/lib/catalog/indexes';
import { saleArea } from './data';
import { galleryCount } from '../layout/chrome-data';
import {
  LIGHTBOX,
  cropFor,
  galleryFrames,
  galleryText,
  gridPreset,
  gridSpan,
  rubricsOf,
  stripFrames,
  stripPreset,
  wideCrop,
  type Manifest,
} from './gallery';
import { locationOf, poiTag } from './location';
import {
  T03_BLOCKS,
  SALES_OPEN,
  aptLead,
  aptRows,
  freeWhat,
  lotsWhat,
  presaleCopy,
  featureLinks,
  classRows,
  heroFacts,
  heroStage,
  houseRows,
  offersOf,
  othersOf,
  pageFrames,
  partsText,
  roadNote,
  presalePlans,
  surfaces,
  textFrames,
  whereHero,
  zhkFaq,
  type Part,
  type T03Block,
} from './overview';

const m = fixture as unknown as Manifest;
const nb = (s: string) => s.replaceAll(NBSP, ' ');
const tz = zhkView('tz');
const sl = zhkView('sl');
const sg = zhkView('sg');
const vl = zhkView('vl');
const prices = (ps: readonly Part[]) => ps.flatMap((p) => (typeof p === 'string' ? [] : [p.price]));
const words = (s: string) => s.match(/[\p{L}\d]+/gu)?.length ?? 0;
const isPub = (path: string) => published().some((p) => p.path === path);

describe('surfaces (20 §20.0, §20.7)', () => {
  const all = new Set<T03Block>(T03_BLOCKS.map(([id]) => id));
  test('полный набор — столбец «Фон» таблицы T03', () => {
    expect([...surfaces(all)]).toEqual(T03_BLOCKS.map(([id, s]) => [id, s]));
  });
  test('выпали B15 и B08 — base/alt заново, двух alt подряд нет, tint и dark на месте', () => {
    const present = new Set([...all].filter((b) => b !== 'B15' && b !== 'B08'));
    const seq = [...surfaces(present).values()];
    expect(seq.filter((s) => s === 'tint')).toHaveLength(2);
    expect(seq.at(-1)).toBe('dark');
    for (let i = 1; i < seq.length; i++) expect(seq[i] === 'alt' && seq[i - 1] === 'alt').toBe(false);
    expect(surfaces(present).get('B10')).toBe('alt');
    expect(surfaces(present).get('B07')).toBe('base');
  });
});

describe('hero T03 по стадии', () => {
  test('sale: «от …» = priceFrom, «N в продаже» = free; бейдж «Ввод — {квартал}»', () => {
    const f = heroFacts(tz);
    expect(prices(f.parts)).toEqual([tz.priceFrom]);
    expect(f.count).toBe(tz.counts.free);
    expect(nb(heroStage(tz).text)).toBe('Ввод — II кв. 2027');
  });
  test('built: «Сдан в {год} · ДКП · …»; бейдж «Сдан · ключи сразу»', () => {
    expect(nb(partsText(heroFacts(sl, '2025').parts))).toMatch(/^Сдан в 2025 · ДКП · /);
    expect(heroStage(sl)).toMatchObject({ kind: 'ok', text: 'Сдан · ключи сразу' });
  });
  test('presale: «Цена со старта продаж от …» без счётчика; бейдж до и после старта (D83)', () => {
    const f = heroFacts(vl);
    expect(nb(partsText(f.parts))).toMatch(/^Цена со старта продаж от /);
    expect(f.count).toBeUndefined();
    expect(heroStage(vl)).toMatchObject({ kind: 'brand', date: vl.salesStart, after: 'Продажи 1-й очереди открыты' });
  });
  test('локация: «{locality} · {природа} · {km} км от МКАД»', () => {
    expect(nb(whereHero(tz))).toBe('Мытищинский г. о. · у воды · 26 км от МКАД');
    expect(nb(whereHero(sl))).toContain('в парке');
  });
});

describe('B03 «Квартиры в продаже»', () => {
  test('строки по типам: «от» — минимум свободных, ссылка — опубликованная T05 или T04', () => {
    const rows = aptRows(tz);
    expect(rows.map((r) => r.label)).toEqual(['Студии', '1-комнатные', '2-комнатные', '3-комнатные', '4-комнатные', 'Пентхаусы']);
    expect(Math.min(...rows.map((r) => r.min))).toBe(tz.priceFrom);
    for (const r of rows) expect(r.href === tz.url.replace(/\/$/, '/kvartiry/') || isPub(r.href)).toBe(true);
  });
  test('посадочные T05 по признакам — только опубликованные (T03 ведёт на все T05 ЖК)', () => {
    expect(featureLinks(tz).map((l) => l.href)).toEqual(['/zhk/tihiy-zaton/kvartiry/s-terrasoy/', '/zhk/tihiy-zaton/kvartiry/s-patio/']);
    for (const l of featureLinks(tz)) expect(isPub(l.href)).toBe(true);
    expect(featureLinks(sl)).toEqual([]);
  });
  test('СГ — таунхаусы строкой', () => {
    expect(aptRows(sg).at(-1)).toMatchObject({ label: 'Таунхаусы' });
    expect(nb(aptRows(sg).at(-1)!.countText)).toMatch(/таунхаус/);
  });
  test('лид цифрами: цена в [data-price] = priceFrom, без ипотеки', () => {
    const lead = aptLead(tz);
    expect(prices(lead)).toEqual([tz.priceFrom]);
    expect(partsText(lead)).not.toMatch(/ипотек|₽\/мес|%/);
  });
  test('площади лида = площади ZhkCard (одна правда, одна функция формата)', () => {
    for (const z of [tz, sl, sg]) expect(partsText(aptLead(z))).toContain(`площадью ${saleArea(z)}.`);
  });
  test('presale: 6 планировок по возрастанию цены', () => {
    const ps = presalePlans(vl);
    expect(ps).toHaveLength(6);
    expect(ps.map((p) => p.priceFrom ?? 0)).toEqual(ps.map((p) => p.priceFrom ?? 0).toSorted((a, b) => a - b));
  });
});

describe('B05, B10, B12, B15', () => {
  test('корпуса: у sale — «в продаже», у presale — нет; шахматка — только опубликованная', () => {
    expect(houseRows(tz)).toHaveLength(6);
    expect(houseRows(tz).every((r) => nb(r.line).includes('в продаже'))).toBe(true);
    expect(houseRows(vl).some((r) => r.line.includes('продаже'))).toBe(false);
    for (const r of houseRows(tz)) if (r.chess) expect(isPub(r.chess)).toBe(true);
  });
  test('корпуса без шахматки с одной этажностью и сроком — диапазоном, «в продаже» — суммой (СГ: 20 → 3)', () => {
    const rows = houseRows(sg).map((r) => ({ ...r, line: nb(r.line) }));
    expect(rows.map((r) => r.name)).toEqual(['Дома 1–8', 'Дома 9–14', 'Блоки Т1–Т6']);
    expect(rows[0]?.line).toMatch(/^4 этажа · сданы в 2022 · \d+ в продаже$/);
    // число ТХ диапазона — суммой по блокам, не числом одного блока (ревью r1: «6 таунхаусов» при 36)
    const th = rows[2]?.line.match(/(\d+) таунхаус/)?.[1];
    expect(Number(th)).toBe(sg.counts.townhouses);
    expect(rows[2]?.line).toMatch(/^3 этажа · \d+ таунхаусов · сданы в 2024/);
    const free = rows.reduce((n, r) => n + Number(/(\d+) в продаже$/.exec(r.line)?.[1] ?? 0), 0);
    expect(free).toBe(sg.counts.free);
  });
  test('другие проекты: без своего, сначала того же класса', () => {
    const o = othersOf(vl);
    expect(o).toHaveLength(3);
    expect(o.map((z) => z.id)).not.toContain('vl');
    expect(o[0]?.class).toBe(vl.class);
  });
  test('акции ЖК: идут, затем скоро; без акций — пусто', () => {
    expect(offersOf(vl).map((o) => o.id)).toEqual(['vl-pervye-20']);
    expect(offersOf(tz).map((o) => o.id)).toEqual(['tz-terrasy-5']);
    expect(offersOf(sg)).toEqual([]);
  });
});

describe('B13 FAQ ЖК (50 §50.13): 6 шаблонов', () => {
  test.each([tz, sl, vl])('$id: 6 вопросов с именем ЖК, ответы непустые', (z) => {
    const f = zhkFaq(z);
    expect(f).toHaveLength(6);
    expect(new Set(f.map((x) => x.q)).size).toBe(6);
    for (const x of f) {
      expect(x.q).toContain(`ЖК «${z.name}»`);
      expect(words(partsText(x.a))).toBeGreaterThan(8);
      expect(partsText(x.a)).not.toMatch(/₽\/мес|% годовых|ставк/);
    }
  });
  test('цены — в [data-price]: от = priceFrom, до = priceTo', () => {
    expect(prices(zhkFaq(tz)[1]!.a)).toEqual([tz.priceFrom, tz.priceTo]);
  });
  test('сданный — без эскроу, декларации, срока ввода ([built]) и рассрочки (D50); presale — «со старта»', () => {
    for (const z of [sl, sg]) {
      const built = zhkFaq(z)
        .map((x) => partsText(x.a))
        .join(' ');
      expect(built).not.toMatch(/эскроу|проектн\S* деклар|срок ввода|рассрочк/i);
    }
    expect(partsText(zhkFaq(tz)[1]!.a)).toMatch(/рассрочк/);
    expect(partsText(zhkFaq(vl)[1]!.a)).toMatch(/со старта продаж/);
  });
  test('тексты шаблонов: шоссе в дательном, отделка творительным, дорога — с датой оценки (70 §70.7)', () => {
    const all = (z: typeof tz) =>
      nb(
        zhkFaq(z)
          .map((x) => partsText(x.a))
          .join(' '),
      );
    expect(all(tz)).toContain('26 км по Дмитровскому шоссе');
    expect(all(tz)).not.toMatch(/по направлению|отделкой: /);
    expect(all(tz)).toContain('с предчистовой отделкой');
    expect(all(tz)).toMatch(/по Яндекс Картам на \d+ \S+ 20\d\d, не гарантия/);
    expect(nb(roadNote(tz))).toMatch(/^Яндекс Карты, .+ — оценка на \d+ \S+ 20\d\d, не гарантия$/);
  });
});

describe('B04: кадры и «Класс в цифрах»', () => {
  const has = (id: string) => !!m[id];
  test('кадры секций по 90 §90.8.2', () => {
    expect(textFrames('tz', has).concept).toEqual(['tz-AER', 'tz-PIER']);
    expect(textFrames('vl', has).architecture).toEqual(['vl-ROOF', 'vl-DET']);
    expect(textFrames('sl', has).service).toEqual(['sl-POOL']);
    expect(textFrames('sg', has).service).toEqual([]);
  });
  test('«Класс в цифрах» — 6 строк из classSpec', () => {
    expect(classRows(tz).map((r) => r.dt)).toHaveLength(6);
  });
});

describe('галерея T13 и GalleryStrip', () => {
  const frames = galleryFrames(m, 'tz');
  test('кадры = гейт galleryCount; порядок kind; виды — сторона, полоса снизу вверх', () => {
    expect(galleryFrames(manifest, 'tz')).toHaveLength(galleryCount('tz'));
    expect(frames[0]?.id).toBe('tz-EXT');
    expect(frames.some((f) => f.id.includes('BUILD') || f.id.includes('~'))).toBe(false);
    const water = frames.filter((f) => f.id.startsWith('tz-VIEW-water')).map((f) => f.id.split('-').at(-1));
    expect(water).toEqual(['low', 'mid', 'high']);
  });
  test('рубрики покрывают все кадры; лента — 6 без EXT, кадры блоков страницы — в конце', () => {
    expect(rubricsOf(frames).reduce((s, r) => s + r.count, 0)).toBe(frames.length);
    const strip = stripFrames(frames, 'tz');
    expect(strip).toHaveLength(6);
    expect(strip.map((f) => f.id)).not.toContain('tz-EXT');
    const used = pageFrames('tz', (id) => !!m[id]);
    expect(used.has('tz-AER')).toBe(true);
    const fresh = stripFrames(frames, 'tz', used);
    const free = frames.filter((f) => f.id !== 'tz-EXT' && !used.has(f.id)).length;
    expect(fresh.slice(0, Math.min(6, free)).some((f) => used.has(f.id))).toBe(false);
  });
  test('панорама 3 : 1 (desk 3) ≥ 64em — кроп 21:9, у видов ~win-21x9; плитки поменьше — 3:2', () => {
    const view = frames.find((f) => f.kind === 'view' && wideCrop(m, f.id));
    if (view) {
      const p = gridPreset(m, view.id, undefined, { desk: 3, tab: 1 });
      expect(p.sources.at(-1)).toMatchObject({ media: '(min-width: 64em)', crop: wideCrop(m, view.id) });
      expect(wideCrop(m, view.id)).toMatch(/21x9$/);
    }
    expect(gridPreset(m, 'tz-AER', undefined, { desk: 2, tab: 2 }).sources.every((x) => x.crop !== '21x9')).toBe(true);
  });
  test('формы: кроп, кроп вида или мастер той же пропорции; нет — [img-crop]', () => {
    expect(cropFor(m, 'tz-AER', '3x2')).toBe('3x2');
    expect(cropFor(m, 'tz-YARD', '3x2')).toBeUndefined();
    expect(cropFor(m, 'tz-VIEW-water-high', '4x5')).toBe('win-4x5');
    expect(cropFor(m, 'vl-DET', '4x5')).toBeUndefined();
    const bad = { x: { w: 1000, h: 1000 } as MediaFrame } as Manifest;
    expect(() => cropFor(bad, 'x', '3x2')).toThrow(/img-crop/);
  });
  test('у всех кадров ЖК есть обе формы (сетка, лента)', () => {
    for (const z of ['tz', 'sl', 'vl', 'oy', 'sg'] as const)
      for (const f of galleryFrames(m, z)) {
        expect(() => gridPreset(m, f.id)).not.toThrow();
        expect(() => stripPreset(m, f.id)).not.toThrow();
      }
  });
  test('в media нет «>» — его не переносит разбор тегов postbuild', () => {
    const media = [...gridPreset(m, 'tz-AER').sources, ...stripPreset(m, 'tz-AER').sources].map((s) => s.media ?? '');
    expect(media.join('')).not.toContain('>');
  });
  test('текст T13: лид — одна фраза (LCP — кадр), тело — раскрытие ИИ; вместе ≥ 60 слов; подсказка — отдельно (html.js)', () => {
    const t = galleryText(tz, frames);
    expect(nb(t.lead)).toMatch(/^20 изображений ЖК «Тихий затон»: /);
    expect(t.lead).toBe(`${t.count}${t.rest}`);
    expect(nb(t.count)).toBe('20 изображений');
    expect(t.body).toMatch(/нейросеть/);
    expect(t.body).not.toMatch(/Нажмите/);
    expect(t.hint).toMatch(/^Нажмите/);
    expect(words(`${t.lead} ${t.body} ${t.hint}`)).toBeGreaterThanOrEqual(60);
  });
});

describe('локация T12', () => {
  test('адрес — направление и км; пешком — по возрастанию; транспорт отдельно', () => {
    const l = locationOf(tz);
    expect(nb(l.address)).toBe('Дмитровское шоссе, 26 км · Мытищинский г. о.');
    expect(l.walk.map((r) => r.mins)).toEqual(l.walk.map((r) => r.mins).toSorted((a, b) => a - b));
    expect(l.transport.every((r) => r.kind === 'transport')).toBe(true);
    expect(l.maps).toMatch(/^https:\/\/yandex\.ru\/maps\/\?text=/);
  });
  test('метка вида POI — только если имя не называет вид само', () => {
    expect(poiTag({ kindLabel: 'Школа', name: 'Школа' })).toBeUndefined();
    expect(poiTag({ kindLabel: 'Детский сад', name: 'Детский сад в квартале' })).toBeUndefined();
    expect(poiTag({ kindLabel: 'Вода', name: 'Набережная у водохранилища' })).toBe('Вода');
  });
  test('«Пешком — …» без повтора «пешком»; офисы на схеме — HTML-строками', () => {
    for (const z of [tz, sl, vl]) expect(locationOf(z).text.daily).not.toMatch(/\(\d+\S*мин\S*пешком\)/u);
    expect(
      locationOf(vl)
        .offices.map((o) => o.name)
        .join(),
    ).toMatch(/зал/u);
  });
  test.each([tz, sl, vl])('$id: текст шаблоном из данных ≥ 150 слов (со списками — ≥ 200)', (z) => {
    const l = locationOf(z);
    const text = Object.values(l.text).join(' ');
    expect(words(text)).toBeGreaterThanOrEqual(150);
    expect(nb(l.text.intro)).toContain(`около ${z.minsToMkad.am} минут`);
  });
});

describe('presale до и после старта (D83, 70 §70.6.4 п. 2)', () => {
  const FUTURE = /начн[её]м|сообщим|объявим|откро[ею]тся/iu;
  test('FAQ и FAQPage (без версий): без будущего времени, дата старта — фактом', () => {
    const text = zhkFaq(vl)
      .map((x) => partsText(x.a))
      .join(' ');
    expect(text).not.toMatch(FUTURE);
    expect(nb(text)).toContain(`Бронь — со старта продаж, ${nb(dateTextOf(vl.salesStart!))}`);
  });
  test('пары: до — с датой старта, после — дословно 70 §70.6.4 п. 2 и без будущего времени', () => {
    const c = presaleCopy(vl)!;
    expect(SALES_OPEN).toBe('Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж');
    for (const v of [c.plans, c.showroom, c.final]) {
      expect(v.date).toBe(vl.salesStart);
      expect(v.after).toContain(SALES_OPEN);
      expect(v.after).not.toMatch(FUTURE);
    }
    expect(nb(c.showroom.before)).toContain(nb(dateTextOf(vl.salesStart!))); // D9: подпись зала со {salesStart}
    expect(presaleCopy(tz)).toBeNull();
  });
});

describe('счётчики: таунхаусы — не «квартиры» (СГ)', () => {
  test('lotsWhat и freeWhat', () => {
    expect(nb(lotsWhat(13, 2))).toBe('11 квартир и 2 таунхауса');
    expect(nb(lotsWhat(236, 0))).toBe('236 квартир');
    expect(nb(lotsWhat(2, 2))).toBe('2 таунхауса');
    expect(nb(freeWhat(sg))).toBe(nb(lotsWhat(sg.counts.free, sg.counts.freeTownhouses)));
  });
  test('СГ: FAQ и лид B03 называют квартиры и таунхаусы раздельно', () => {
    const flats = sg.counts.free - sg.counts.freeTownhouses;
    expect(sg.counts.freeTownhouses).toBeGreaterThan(0);
    expect(nb(partsText(zhkFaq(sg)[1]!.a))).toMatch(new RegExp(`^${flats} квартир\\S* и ${sg.counts.freeTownhouses} таунхаус`, 'u'));
    expect(nb(partsText(aptLead(sg)))).toMatch(new RegExp(`^${flats} квартир\\S* и ${sg.counts.freeTownhouses} таунхаус`, 'u'));
  });
  test('лид B03: «— площадью» привязано к цене (U+00A0), не начинает строку', () => {
    expect(partsText(aptLead(tz))).toContain(`${NBSP}— площадью`);
  });
});

describe('сетка T13 без дыр и лайтбокс', () => {
  /** занятые ячейки ≥ 64em (3 колонки; первый 2 × 2) и 37.5–64em (2 колонки; первый на 2) */
  const cells = (n: number, k: 'desk' | 'tab') =>
    Array.from({ length: n }, (_, i) => (k === 'desk' && i === 0 ? 4 : gridSpan(i, n)[k])).reduce((a, b) => a + b, 0);
  test.each([10, 15, 16, 18, 19, 20])('%i кадров — последний ряд полон на 3 и 2 колонках', (n) => {
    expect(cells(n, 'desk') % 3).toBe(0);
    expect(cells(n, 'tab') % 2).toBe(0);
  });
  test('LIGHTBOX — q42 (90 §90.15.3, просьба media r1)', () => {
    expect(LIGHTBOX.q).toBe(42);
  });
});
