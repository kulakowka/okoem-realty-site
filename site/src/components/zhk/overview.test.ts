// T03 «Обзор ЖК», T12, T13 — модели complex: фоны блоков, hero по стадии, «Квартиры в продаже», генплан, документы,
// другие проекты, акции, FAQ ЖК, кадры галереи и формы кадров, локация.
import { describe, expect, test } from 'vitest';
import { IMG, manifest, type MediaFrame } from '~/lib/images';
import { dateText as dateTextOf, NBSP } from '~/lib/format';
import { published } from '~/lib/published';
import { zhkView } from '~/lib/catalog/indexes';
import { saleArea } from './data';
import { galleryCount } from '../layout/chrome-data';
import SAME_AS from '~/assets/media/same-as.json';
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
import { HERO_ZHK, photoPreset, textPreset, textSizes, ZHK_COMPACT4 } from './presets';
import {
  T03_BLOCKS,
  SALES_OPEN,
  aptLead,
  aptRows,
  freeWhat,
  lotsWhat,
  presaleCopy,
  featureLinks,
  foldHtml,
  genplanLede,
  classRows,
  H1_NAME_FIT,
  h1Zhk,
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

const m: Manifest = manifest;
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
  test('sale: «от …» = priceFrom, «N в продаже» = free; бейдж «Ввод — {кварталы очередей}»', () => {
    const f = heroFacts(tz);
    expect(prices(f.parts)).toEqual([tz.priceFrom]);
    expect(f.count).toBe(tz.counts.free);
    expect(nb(heroStage(tz).text)).toBe('Ввод — II и IV кв. 2027');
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
    // способы оплаты строящегося — в ответе «Как купить» (цена — одной фразой на всех T03, ревью final spec P0-1)
    expect(partsText(zhkFaq(tz)[5]!.a)).toMatch(/рассрочк/);
    expect(partsText(zhkFaq(tz)[1]!.a)).toMatch(/Цена одна при любом способе оплаты\.$/);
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
    expect(all(tz)).toMatch(/по Яндекс Картам на \d+ \S+ 20\d\d\sгода, не гарантия/);
    expect(nb(roadNote(tz))).toMatch(/^Яндекс Карты, .+ — оценка на \d+ \S+ 20\d\d года, не гарантия$/);
  });
});

describe('B04 «Читать полностью», B05 лид (D131, ревью final)', () => {
  test('foldHtml: лид — первый блок, остальное — в details; один блок — null', () => {
    expect(foldHtml('<p>А</p>\n<p>Б</p><ul><li>В</li></ul>')).toEqual({ lead: '<p>А</p>', rest: '<p>Б</p><ul><li>В</li></ul>' });
    expect(foldHtml('<p class="x">А <a href="#">a</a></p><p>Б</p>')?.lead).toBe('<p class="x">А <a href="#">a</a></p>');
    expect(foldHtml('<p>А</p>')).toBeNull();
    expect(foldHtml('текст без блоков')).toBeNull();
  });
  test('genplanLede: этажность — данными ЖК (ТЗ и ОЯ по 6 корпусов — лиды разные), таунхаусы — блоками', () => {
    expect(nb(genplanLede(tz))).toBe('6 корпусов в 7–9 этажей, двор и благоустройство — на одной схеме.');
    expect(nb(genplanLede(zhkView('oy')))).toBe('6 корпусов в 6–9 этажей, двор и благоустройство — на одной схеме.');
    expect(nb(genplanLede(vl))).toMatch(/^3 дома в 4 этажа, 3 блока таунхаусов, двор/);
  });
  test('FAQ строящихся: данные ЖК в ответах — сроки, офис; у сданных — без декларации', () => {
    const buy = nb(partsText(zhkFaq(tz)[5]!.a));
    expect(buy).toContain('II и IV кв. 2027');
    expect(buy).toContain('в павильоне продаж «Тихий затон»');
    expect(nb(partsText(zhkFaq(tz)[4]!.a))).toContain('новые сады и школы ЖК «Тихий затон» — только из проектной декларации');
    expect(nb(partsText(zhkFaq(zhkView('oy'))[0]!.a))).toBe(
      'Ввод по проектной декларации: 1-я очередь — IV кв. 2027 (ключи по ДДУ — I кв. 2028); 2-я — III кв. 2028 (ключи — IV кв. 2028).',
    );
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
  test('«Архитектура» — th/roof/det, не {z}-EXT (кадр hero, ревью r2 design P2-3); в секции ≤ 2 кадров', () => {
    const real = (id: string) => !!manifest[id];
    for (const z of ['vl', 'tz', 'oy', 'sl', 'sg'] as const) {
      const t = textFrames(z, real);
      expect(t.architecture).not.toContain(`${z}-EXT`);
      for (const id of t.architecture) expect(['th', 'roof', 'det']).toContain(manifest[id]?.kind);
      for (const ids of Object.values(t)) expect(ids.length).toBeLessThanOrEqual(2);
    }
    expect(textFrames('sg', real).architecture).toEqual(['sg-TH']);
    expect(textFrames('tz', real).architecture).toEqual([]);
  });
  test('«Класс в цифрах» — 6 строк из classSpec', () => {
    expect(classRows(tz).map((r) => r.dt)).toHaveLength(6);
  });
});

describe('галерея T13 и GalleryStrip', () => {
  const frames = galleryFrames(m, 'tz');
  test('кадры = гейт galleryCount на 5 ЖК; двойник same-as.json — без плиты (ревью r3 spec P1-1)', () => {
    for (const z of ['tz', 'oy', 'vl', 'sl', 'sg'] as const) expect(galleryFrames(manifest, z), z).toHaveLength(galleryCount(z));
    const vl = galleryFrames(manifest, 'vl').map((f) => f.id);
    for (const [twin, pair] of Object.entries(SAME_AS).filter(([t]) => t.startsWith('vl-'))) {
      expect(vl).toContain(pair);
      expect(vl).not.toContain(twin);
    }
    // пара не в галерее этого ЖК (другой ЖК, нет записи) — двойник остаётся
    const one = Object.keys(manifest).find((id) => id.startsWith('tz-VIEW-') && !id.includes('~'))!;
    expect(galleryFrames(manifest, 'tz', { [one]: 'vl-EXT' }).map((f) => f.id)).toContain(one);
    expect(galleryFrames(manifest, 'tz', { [one]: 'tz-NOPE' }).map((f) => f.id)).toContain(one);
    expect(galleryFrames(manifest, 'tz', { [one]: 'tz-EXT' }).map((f) => f.id)).not.toContain(one);
  });
  test('порядок kind; виды — сторона, полоса снизу вверх', () => {
    expect(frames[0]?.id).toBe('tz-EXT');
    expect(frames.some((f) => f.id.includes('BUILD') || f.id.includes('~'))).toBe(false);
    // полосы — без плит same-as.json (media: одна плита вида на сторону, ревью сайта r1 desktop P2-23)
    const water = galleryFrames(m, 'tz', {})
      .filter((f) => f.id.startsWith('tz-VIEW-water'))
      .map((f) => f.id.split('-').at(-1));
    expect(water).toEqual(['low', 'mid', 'high']);
  });
  test('рубрики покрывают все кадры', () => {
    expect(rubricsOf(frames).reduce((s, r) => s + r.count, 0)).toBe(frames.length);
  });
  test('лента B21: без EXT и без кадров блоков страницы; свои кадры по порядку T13, виды — стороны по кругу (ревью сайта r1 P1-6)', () => {
    for (const z of ['vl', 'tz', 'oy', 'sl', 'sg'] as const) {
      const all = galleryFrames(manifest, z);
      const used = pageFrames(z, (id) => !!manifest[id]);
      const strip = stripFrames(all, z, used);
      const ids = strip.map((f) => f.id);
      const fresh = all.filter((f) => f.id !== `${z}-EXT` && !used.has(f.id));
      expect(ids).not.toContain(`${z}-EXT`);
      expect(strip.length).toBeLessThanOrEqual(6);
      expect(strip.length).toBe(Math.min(6, Math.max(3, fresh.length)));
      // кадр страницы — только добором до трёх (своих меньше, чем плиток ряда ≥ 64em)
      if (fresh.length >= 3) expect(strip.filter((f) => used.has(f.id))).toEqual([]);
      // свои кадры других видов — первыми и по порядку T13
      const rank = (id: string) => all.findIndex((f) => f.id === id);
      const other = strip.filter((f) => f.kind !== 'view').map((f) => rank(f.id));
      expect(other).toEqual(other.toSorted((a, b) => a - b));
      expect(strip.slice(other.length).every((f) => f.kind === 'view')).toBe(true);
      // ряд ≥ 64em (первые 4): виды — с разных сторон, пока сторон хватает
      const row = strip.slice(0, 4).filter((f) => f.kind === 'view');
      const sides = new Set(fresh.filter((f) => f.kind === 'view').map((f) => f.id.split('-')[2]));
      expect(new Set(row.map((f) => f.id.split('-')[2])).size).toBe(Math.min(row.length, sides.size));
    }
  });
  test('лента ТЗ: ни одного кадра «Концепции», «Двора», «Сервиса», «Отделки» и B02; виды — природные стороны первыми', () => {
    const all = galleryFrames(manifest, 'tz');
    const used = pageFrames('tz', (id) => !!manifest[id]);
    const strip = stripFrames(all, 'tz', used);
    expect(strip.some((f) => used.has(f.id))).toBe(false);
    const sides = strip.filter((f) => f.kind === 'view').map((f) => f.id.split('-')[2]);
    expect(sides.slice(0, 2).toSorted()).toEqual(['forest', 'water']);
  });
  test('лента ВЛ: свои кадры (таунхаус, интерьер, чистовая) — до видов; «Холлы и сервис» не повторяет B04', () => {
    const all = galleryFrames(manifest, 'vl');
    const strip = stripFrames(
      all,
      'vl',
      pageFrames('vl', (id) => !!manifest[id]),
    );
    expect(strip.slice(0, 3).map((f) => f.id)).toEqual(['vl-TH', 'vl-INT2', 'vl-FIN-final']);
    expect(strip.some((f) => f.id === 'vl-LOBBY')).toBe(false);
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
    // мастер 3:2 без своего кропа ~3x2 — сам мастер (undefined)
    const plain = Object.keys(m).find(
      (id) => !id.includes('~') && !m[`${id}~3x2`] && Math.abs(m[id]!.w / m[id]!.h - 1.5) < 0.03 && m[id]!.kind !== 'view',
    );
    if (plain) expect(cropFor(m, plain, '3x2')).toBeUndefined();
    expect(cropFor(m, 'tz-VIEW-water-high', '4x5')).toBe('win-4x5');
    // мастер 4:5 (деталь) без своего кропа — сам мастер
    const tall = Object.keys(m).find((id) => !id.includes('~') && !m[`${id}~4x5`] && Math.abs(m[id]!.w / m[id]!.h - 0.8) < 0.02);
    if (tall) expect(cropFor(m, tall, '4x5')).toBeUndefined();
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
    expect(nb(t.lead)).toMatch(new RegExp(`^${frames.length} изображени\\S* ЖК «Тихий затон»: `));
    expect(t.lead).toBe(`${t.count} ${t.rest}`);
    expect(t.rest).toMatch(/^ЖК/);
    expect(nb(t.count)).toMatch(new RegExp(`^${frames.length} изображени`));
    expect(t.body).toMatch(/нейросеть/);
    expect(t.body).not.toMatch(/Нажмите/);
    expect(t.hint).toMatch(/^Нажмите/);
    expect(t.hint).toContain(`←${NBSP}→`); // стрелки не разводятся переносом (ревью r3 design P2-5)
    expect(t.hintTouch).toBe('Нажмите на изображение и листайте свайпом.');
    expect(words(`${t.lead} ${t.body} ${t.hint}`)).toBeGreaterThanOrEqual(60);
  });
});

describe('H1 hero T03 (ревью r3 design P2-2)', () => {
  test('перенос после «ЖК»; имя ≤ 12 знаков — целиком; длиннее — между словами, без сироты ≤ 3 букв', () => {
    expect(h1Zhk(`ЖК${NBSP}«Ольховый яр»`)).toEqual({ lead: 'ЖК', name: `«Ольховый${NBSP}яр»` });
    expect(h1Zhk('ЖК «Тихий затон»')).toEqual({ lead: 'ЖК', name: `«Тихий${NBSP}затон»` });
    expect(h1Zhk('ЖК «Сосновая гряда»')).toEqual({ lead: 'ЖК', name: '«Сосновая гряда»' });
    expect(h1Zhk('ЖК «Сосновая большая яр»')?.name).toBe(`«Сосновая большая${NBSP}яр»`);
    expect(h1Zhk('Без кавычек')).toBeNull();
    for (const z of [tz, sl, sg, vl, zhkView('oy')]) expect(z.name.length <= H1_NAME_FIT, z.id).toBe(z.id !== 'sg');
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
    // r1 P2-7 / r3 spec P2-3: прежний replace искал U+00A0 перед «пешком», а строка шла с обычным пробелом
    for (const z of [tz, sl, vl, zhkView('oy'), sg]) {
      const { daily } = locationOf(z).text;
      expect(nb(daily), z.id).toMatch(/^(?:Пешком|На машине) — [^.]+ \((?:\d+ мин|рядом)\)/u);
      expect(nb(daily), z.id).not.toMatch(/(?:пешком|на машине)\)/u);
      if (locationOf(z).drive.length) expect(nb(daily), z.id).toMatch(/На машине — [^.]+ \(\d+ мин\)/u);
    }
    expect(nb(locationOf(tz).text.daily)).toContain('(4 мин)');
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
    expect(c.plans.date).toBe(vl.salesStart);
    expect(c.plans.after).toContain(SALES_OPEN);
    expect(c.plans.after).not.toMatch(FUTURE);
    expect(nb(c.plans.before)).toContain(`${nb(dateTextOf(vl.salesStart!))} года`);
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

describe('пресеты мест: sizes по раскладке и ряды ширин (ревью r1 perf P2-2, P2-3; r2 perf P2-1)', () => {
  /** Ширина слота sizes при окне vw (первое подошедшее условие; px, vw, calc с + − × ÷) */
  const slot = (sizes: string, vw: number) => {
    for (const part of sizes.split(/,\s*(?![^(]*\))/)) {
      const m = /^\((min-width|width\s*<)\s*:?\s*([\d.]+)(em|px)\)\s+(.+)$/.exec(part.trim());
      const len = m ? m[4]! : part.trim();
      if (m) {
        const px = Number(m[2]) * (m[3] === 'em' ? 16 : 1);
        if (m[1] === 'min-width' ? vw < px : vw >= px) continue;
      }
      return Function(
        `return ${len
          .replace(/^calc/, '')
          .replace(/(\d+(?:\.\d+)?)vw/g, `($1*${vw}/100)`)
          .replace(/px/g, '')}`,
      )() as number;
    }
    throw new Error(`[sizes] нет слота при ${vw}: ${sizes}`);
  };
  const strip = stripPreset(manifest, 'tz-AER');
  test('лента B21 и B09 на планшете — 45 % контейнера с потолком 416 px, не 85vw', () => {
    expect(slot(strip.sizes, 820)).toBeCloseTo((820 - 64) * 0.45, 0);
    expect(slot(strip.sizes, 1000)).toBe(416);
    expect(slot(strip.sizes, 412)).toBeCloseTo((412 - 32) * 0.85, 0);
    expect(slot(strip.sizes, 560)).toBe(416);
    expect(slot(strip.sizes, 1440)).toBeCloseTo((1440 - 152) / 4, 0);
    const photo = photoPreset(manifest, 'sl-EXT');
    expect(slot(photo.sizes, 820)).toBeCloseTo((820 - 64) * 0.45, 0);
    expect(slot(photo.sizes, 1440)).toBeCloseTo((1440 - 176) / 3, 0);
    expect(slot(photo.sizes, 1024)).toBeCloseTo((1024 - 128) / 3, 0);
    // 1920: плитка 459 css — потолок, 540w (было calc → 581 px → 720w, ревью r3 perf P2-2)
    expect(slot(photo.sizes, 1920)).toBe(459);
    expect(slot(photo.sizes, 1920)).toBeLessThanOrEqual(540);
    expect(slot(strip.sizes, 1920)).toBe(336);
    // 820 @2: 340 css × 2 = 680 → 720w (было 1080w)
    expect(slot(strip.sizes, 820) * 2).toBeLessThan(720);
  });
  test('B04: один кадр и пара — ряд с 540w (90 §90.15.3); 48–64em — колонка 1/2', () => {
    const one = textPreset(manifest, 'tz-YARD', 1, 0);
    const pair = textPreset(manifest, 'tz-INT1', 2, 1);
    expect(one.sources.at(-1)?.widths).toEqual([540, 720, 1080, 1440]);
    expect(pair.sources.at(-1)?.widths).toEqual([540, 720, 1080, 1440]);
    expect(one.sources[0]?.widths).toEqual([540, 720, 1080]);
    // < 37.5em: двор — ~4x5, аэросъёмка «Концепции» — ~3x2 (30 §30.9.4: 4:5 — интерьер и двор; D131, интеграция r2)
    expect(one.sources[0]?.crop).toBe('4x5');
    expect(textPreset(manifest, 'tz-AER', 1, 0).sources[0]?.crop).toBe('3x2');
    expect(slot(textSizes(1, 0), 768)).toBeCloseTo((768 - 84) / 2, 0);
    expect(slot(textSizes(1, 0), 700)).toBe(700 - 64);
    expect(slot(textSizes(1, 0), 1366)).toBeCloseTo(((1366 - 152) * 7) / 12, 0);
    expect(slot(textSizes(1, 0), 1100)).toBeCloseTo(((1100 - 104) * 7) / 12, 0);
    expect(slot(textSizes(2, 1), 820)).toBeCloseTo(((820 - 84) * 7) / 24, 0);
    expect(slot(textSizes(1, 0, true), 360)).toBeCloseTo(360 * 0.85 - 44, 0);
    // 1024: одиночный кадр 537 css → 540w (был 720w)
    expect(slot(textSizes(1, 0), 1024)).toBeLessThanOrEqual(540);
  });
  test('ZhkCard compact в 4 колонки — ¼ контейнера: на 1440 плитка 322 css → 360w', () => {
    expect(slot(ZHK_COMPACT4.sizes, 1440)).toBeCloseTo((1440 - 200) / 4, 0);
    expect(slot(ZHK_COMPACT4.sizes, 1440)).toBeLessThanOrEqual(360);
    expect(ZHK_COMPACT4.sources).toEqual(IMG.zhkCompact.sources);
  });
  test('hero T03 ≥ 64em: слот = ширина кадра 21:9 по высоте бокса (1 420–1 860 px на 64–100em), с 100em — окно', () => {
    expect(slot(HERO_ZHK.sizes, 1280)).toBe(1860);
    expect(slot(HERO_ZHK.sizes, 1024)).toBe(1860);
    expect(slot(HERO_ZHK.sizes, 1920)).toBe(1920);
    expect(slot(HERO_ZHK.sizes, 768)).toBe(768);
    expect(HERO_ZHK.sources).toEqual(IMG.heroZhk.sources);
    expect(HERO_ZHK.name).toBe(IMG.heroZhk.name);
  });
  test('в sizes нет min()/max() — их не разбирает сверка budget media', () => {
    for (const s of [strip.sizes, photoPreset(manifest, 'sl-EXT').sizes, textSizes(2, 0), ZHK_COMPACT4.sizes, HERO_ZHK.sizes])
      expect(s).not.toMatch(/\b(min|max|clamp)\(/);
  });
});
