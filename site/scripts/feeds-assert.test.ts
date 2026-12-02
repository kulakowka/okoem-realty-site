// feeds-assert на настоящем каталоге (627 свободных лотов): образцовые YRL и YML проходят, каждая поломка — свой код.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { png, writeSite } from '../seo/fixtures/mini-site.mjs';
import { feedFiles } from '../seo/fixtures/feeds-sample.mjs';
import { SITE_DIR, baseContext, loadData } from './seo-assert.mjs';
import {
  AI_NOTE,
  DATE_NO_YEAR,
  buildingStateOf,
  categoryOf,
  descStats,
  feedExpect,
  floorsRange,
  quarterEnd,
  run,
  sampleParams,
  sot,
  sunLine,
  tailRules,
} from './feeds-assert.mjs';

type Files = Record<string, string | Buffer>;
type Exp = ReturnType<typeof feedExpect>;
let exp: Exp;
let base: Files;
/** Образец (≈ 700 файлов: 627 страниц лотов, планы, кадры) пишется один раз; gate() меняет в нём только правленые файлы */
let site = '';
/**
 * Ожидания по правилам SPEC 1.4, пока data их не сделала (D135 «года», D134 п. 12 солнце): образец — фид, каким он должен
 * быть; после правок data — без изменений (регулярки ничего не находят)
 */
const withYear = (s: string) => s.replace(new RegExp(DATE_NO_YEAR.source, 'gu'), '$& года');
function spec14(e: Exp) {
  for (const l of e.lots) {
    l.description = withYear(l.description);
    const sun = l.sun === null ? null : sunLine(l.sun);
    if (sun) l.view = sun;
  }
  const descZhk = e.descZhk;
  e.descZhk = (id) => withYear(descZhk(id));
  return e;
}
beforeAll(async () => {
  const landings = JSON.parse(readFileSync(join(SITE_DIR, 'seo/landings.json'), 'utf8')).pages;
  exp = spec14(feedExpect(await loadData(), landings));
  base = feedFiles(exp);
  site = writeSite(base);
});
afterAll(() => site && rmSync(site, { recursive: true, force: true }));

/** Записать файл образца (undefined — удалить) */
function put(rel: string, body: string | Buffer | undefined) {
  const f = join(site, rel);
  if (body === undefined) return rmSync(f, { force: true });
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, body);
}
/**
 * Прогон по образцу с правкой mut: пишутся только изменённые, добавленные и удалённые файлы (обычно два фида), после
 * прогона — откат. 73 полных копии (≈ 52 тыс. файлов) удалялись в afterAll дольше hookTimeout под нагрузкой (ревью r1·10.11)
 */
function gate(mut?: (f: Files) => void, o: Parameters<typeof baseContext>[0] = {}, profile = 'realty') {
  const files = { ...base };
  mut?.(files);
  const touched = [...new Set([...Object.keys(base), ...Object.keys(files)])].filter((k) => files[k] !== base[k]);
  for (const k of touched) put(k, files[k]);
  try {
    return run(baseContext({ dist: site, ...o }), { profile, exp });
  } finally {
    for (const k of touched) put(k, base[k]);
  }
}
const YRL = 'feeds/yrl-realty.xml';
const YML = 'feeds/yml-realty.xml';
function edit(f: Files, rel: string, from: string | RegExp, to: string) {
  const s = String(f[rel]);
  if (!(typeof from === 'string' ? s.includes(from) : from.test(s))) throw new Error(`нет «${from}» в ${rel}`);
  f[rel] = s.replace(from, to);
}
const codes = (list: string[]) => [...new Set(list.map((e) => e.slice(1, e.indexOf(']'))))].sort();

describe('feeds-assert: данные', () => {
  it('ожидания: 627 офферов YRL; YML — 4 ЖК, группы ТЗ и ОЯ, планировки СГ и СЛ', () => {
    expect(exp.lots).toHaveLength(627);
    expect(exp.lots.filter((l) => l.kind === 'townhouse')).toHaveLength(2);
    const by = (k: string) => exp.yml.filter((x) => x.kind === k);
    expect(
      by('zhk')
        .map((x) => x.id)
        .sort(),
    ).toEqual(['zhk-oy', 'zhk-sg', 'zhk-sl', 'zhk-tz']);
    expect(new Set(by('group').map((x) => x.zhk))).toEqual(new Set(['tz', 'oy']));
    expect(new Set(by('plan').map((x) => x.zhk))).toEqual(new Set(['sg', 'sl']));
    expect(by('zhk').every((x) => x.price === Math.min(...exp.lots.filter((l) => l.zhk === x.zhk).map((l) => l.price)))).toBe(true);
  });
  it('categoryOf по roomsLegal (D21), образец param', () => {
    expect(categoryOf({ kind: 'townhouse', studio: false, roomsLegal: 4 })).toBe('2');
    expect(categoryOf({ kind: 'apartment', studio: true, roomsLegal: 0 })).toBe('10');
    expect(categoryOf({ kind: 'apartment', studio: false, roomsLegal: 6 })).toBe('14');
    const names = sampleParams();
    for (const n of ['Конверсия', 'Тип предложения', 'Число объявлений', 'Площадь', 'Этажи', 'Широта']) expect(names.has(n)).toBe(true);
  });
});

describe('feeds-assert: образцовые фиды', () => {
  it('YRL и YML без ошибок и предупреждений', () => {
    const r = gate();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.offers).toBe(627 + exp.yml.length);
  });
  it('нет файлов: data не сдала — предупреждение, сдала — ошибка; direct — P1', () => {
    const drop = (f: Files) => {
      delete f[YRL];
      delete f[YML];
    };
    expect(gate(drop, { ready: { feeds: false } }).errors).toEqual([]);
    expect(gate(drop).errors).toEqual(['[xml] /feeds/yrl-realty.xml: нет в dist', '[xml] /feeds/yml-realty.xml: нет в dist']);
    expect(gate(undefined, {}, 'direct').errors).toEqual(['[xml] /feeds/yrl-direct.xml: профиль direct — P1 (§4.2)']);
  });
});

describe('feeds-assert: YRL', () => {
  const lot = () => exp.lots[0];
  it('[xml] битый XML и чужой namespace', () => {
    expect(codes(gate((f) => edit(f, YRL, '</realty-feed>', '')).errors)).toContain('xml');
    expect(gate((f) => edit(f, YRL, 'realty/2010-06', 'realty/2009')).errors[0]).toMatch(/^\[xml\] .*корень/);
  });
  it('[price-sync] цена лота ≠ данным; [count-sync] оффер пропал', () => {
    const l = lot();
    const r = gate((f) => edit(f, YRL, `<value>${l.price}</value>`, `<value>${l.price + 1000}</value>`));
    expect(r.errors).toContain(`[price-sync] /feeds/yrl-realty.xml#${l.id}: цена ${l.price + 1000} ≠ ${l.price}`);
    const gone = gate((f) => edit(f, YRL, new RegExp(`<offer internal-id="${l.id}">[\\s\\S]*?</offer>`), ''));
    expect(gone.errors.some((e) => e.startsWith(`[count-sync] /feeds/yrl-realty.xml: офферов 626 ≠ свободных 627; нет ${l.id}`))).toBe(
      true,
    );
  });
  it('[yrl] план не первым, /feeds/img/; [feed-geo] координаты', () => {
    const l = lot();
    const r = gate((f) =>
      edit(
        f,
        YRL,
        new RegExp(`(<offer internal-id="${l.id}">[\\s\\S]*?)<image tag="plan">([^<]*)</image>`),
        `$1<image>https://localhost/feeds/img/x.jpg</image><image tag="plan">$2</image>`,
      ),
    );
    expect(r.errors).toContain(`[yrl] /feeds/yrl-realty.xml#${l.id}: первым не <image tag="plan">`);
    expect(r.errors).toContain(`[yrl] /feeds/yrl-realty.xml#${l.id}: /feeds/img/ запрещён (D92): /feeds/img/x.jpg`);
    const geo = gate((f) =>
      edit(f, YRL, '<country>Россия</country>', '<country>Россия</country><latitude>56</latitude><longitude>37</longitude>'),
    );
    expect(codes(geo.errors)).toEqual(['feed-geo']);
    expect(
      gate((f) => edit(f, YRL, '<country>Россия</country>', '<country>Россия</country><latitude>56</latitude>'), { mode: 'prod' }).errors,
    ).toEqual([]);
  });
  it('[feed-desc] концовка ≠ feedDescription(); [yrl] rooms ≠ roomsLegal', () => {
    const l = exp.lots.find((x) => x.kind === 'apartment' && !x.studio && x.roomsLegal === 2) as Exp['lots'][number];
    const r = gate((f) => {
      edit(f, YRL, new RegExp(`(<offer internal-id="${l.id}">[\\s\\S]*?)<rooms>2</rooms>`), '$1<rooms>3</rooms>');
      edit(
        f,
        YRL,
        new RegExp(`(<offer internal-id="${l.id}">[\\s\\S]*?)Демо-проект: компания вымышленная\\.</description>`),
        '$1</description>',
      );
    });
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toMatch(new RegExp(`^\\[feed-desc\\] /feeds/yrl-realty.xml#${l.id}: описание не кончается feedDescription\\(\\)`));
    expect(r.errors[1]).toBe(`[price-sync] /feeds/yrl-realty.xml#${l.id}: rooms 3 ≠ roomsLegal 2 (D21)`);
  });
  it('[feed-url] картинки плана нет в dist', () => {
    const l = lot();
    expect(gate((f) => delete f[l.png.slice(1)]).errors.some((e) => e.startsWith('[feed-url]') && e.includes(l.png))).toBe(true);
  });
});

describe('feeds-assert: YML', () => {
  it('[yml] неизвестный param, URL лота, признаковая T05', () => {
    const lotUrl = `https://localhost${exp.lots[0].url}`;
    const r = gate((f) => {
      edit(f, YML, '<param name="Конверсия">1</param>', '<param name="Скидка">10</param><param name="Конверсия">1</param>');
      edit(f, YML, '<url>https://localhost/zhk/tihiy-zaton/kvartiry/2-komnatnye/</url>', `<url>${lotUrl}</url>`);
    });
    expect(r.errors.some((e) => e.includes('param «Скидка» нет в yml-sample.xml'))).toBe(true);
    expect(r.errors.some((e) => e.includes('URL лота в YML (D92)'))).toBe(true);
  });
  it('[yml] значения param по справке: «Звонок», «Новостройка» — ошибки', () => {
    const r = gate((f) => {
      edit(f, YML, '<param name="Конверсия">1</param>', '<param name="Конверсия">Звонок</param>');
      edit(f, YML, '<param name="Рынок жилья">Первичный</param>', '<param name="Рынок жилья">Новостройка</param>');
    });
    expect(r.errors.filter((e) => e.includes('не по справке')).map((e) => e.replace(/ \(.*\)$/, ''))).toEqual([
      expect.stringMatching(/param «Конверсия» = «Звонок» — не по справке$/),
      expect.stringMatching(/param «Рынок жилья» = «Новостройка» — не по справке$/),
    ]);
  });
  it('[price-sync] [count-sync] оффер ЖК и строка-группа ≠ данным', () => {
    const zhk = exp.yml.find((x) => x.id === 'zhk-tz') as Exp['yml'][number];
    const grp = exp.yml.find((x) => x.kind === 'group') as Exp['yml'][number];
    const r = gate((f) => {
      edit(
        f,
        YML,
        `<offer id="zhk-tz"><name>ЖК</name><url>https://localhost/zhk/tihiy-zaton/</url><price from="true">${zhk.price}`,
        `<offer id="zhk-tz"><name>ЖК</name><url>https://localhost/zhk/tihiy-zaton/</url><price from="true">${zhk.price - 1}`,
      );
      edit(
        f,
        YML,
        new RegExp(`(<offer id="${grp.id}">[\\s\\S]*?)<param name="Число объявлений">${grp.count}</param>`),
        `$1<param name="Число объявлений">${grp.count + 1}</param>`,
      );
    });
    expect(r.errors).toEqual([
      `[price-sync] /feeds/yml-realty.xml#zhk-tz: price ${zhk.price - 1} ≠ минимум свободных ${zhk.price}`,
      `[price-sync] /feeds/yml-realty.xml#zhk-tz: оффер ЖК ${zhk.price - 1} ≠ минимум YRL ${zhk.price}`,
      `[count-sync] /feeds/yml-realty.xml#${grp.id}: Число объявлений ${grp.count + 1} ≠ ${grp.count}`,
    ]);
  });
  it('[yml] оффер ЖК в своём сете, < 4 picture; строка пропала', () => {
    const r = gate((f) => {
      edit(f, YML, /(<offer id="zhk-tz">[\s\S]*?)<set-ids>zhk<\/set-ids>/, '$1<set-ids>zhk,tz</set-ids>');
      edit(f, YML, '<picture>https://localhost/_astro/tihiy-zaton-4.jpg</picture>', '');
      edit(f, YML, /<offer id="sg-[^"]+">[\s\S]*?<\/offer>/, '');
    });
    expect(r.errors.filter((e) => e.startsWith('[yml]'))).toHaveLength(3);
    expect(r.errors).toContain('[yml] /feeds/yml-realty.xml#zhk-tz: оффер ЖК в своём сете');
    expect(r.errors).toContain('[yml] /feeds/yml-realty.xml#zhk-tz: оффер ЖК: picture 3 < 4');
  });
  it('[yml] повтор picture в сете', () => {
    const plans = exp.yml.filter((x) => x.kind === 'plan' && x.zhk === 'sl');
    const r = gate((f) =>
      edit(f, YML, `<picture>https://localhost${plans[1].png}</picture>`, `<picture>https://localhost${plans[0].png}</picture>`),
    );
    expect(r.errors).toContain(`[yml] /feeds/yml-realty.xml#${plans[1].id}: повтор в сете sl: https://localhost${plans[0].png}`);
  });
});

describe('feeds-assert: значения = данные (мутанты ревью r1)', () => {
  const apt = () => exp.lots.find((x) => x.kind === 'apartment' && x.living != null) as Exp['lots'][number];
  /** Правка внутри оффера YRL лота */
  const inOffer = (f: Files, id: string, from: string, to: string) =>
    edit(f, YRL, new RegExp(`(<offer internal-id="${id}">[\\s\\S]*?)${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `$1${to}`);
  const at = (id: string) => `/feeds/yrl-realty.xml#${id}`;
  it('[price-sync] YRL: area, floor, living-space, building-name, built-year', () => {
    const l = apt();
    expect(gate((f) => inOffer(f, l.id, `<area><value>${l.area}</value>`, `<area><value>${l.area + 1}</value>`)).errors).toEqual([
      `[price-sync] ${at(l.id)}: area ${l.area + 1} ≠ ${l.area}`,
    ]);
    expect(gate((f) => inOffer(f, l.id, `<floor>${l.floor}</floor>`, `<floor>${l.floor + 1}</floor>`)).errors).toEqual([
      `[yrl] ${at(l.id)}: floor ${l.floor + 1} ≠ ${l.floor}`,
    ]);
    expect(
      gate((f) => inOffer(f, l.id, `<living-space><value>${l.living}</value>`, `<living-space><value>${l.area + 5}</value>`)).errors,
    ).toEqual([
      `[yrl] ${at(l.id)}: living-space ${l.area + 5} > area ${l.area}`,
      `[price-sync] ${at(l.id)}: living-space ${l.area + 5} ≠ ${l.living}`,
    ]);
    expect(gate((f) => inOffer(f, l.id, `<building-name>`, `<building-name>Другой `)).errors).toEqual([
      `[yrl] ${at(l.id)}: building-name «Другой ${l.zhkName}» ≠ ЖК «${l.zhkName}»`,
    ]);
    const built = exp.lots.find((x) => x.buildingState === 'hand-over') as Exp['lots'][number];
    expect(
      gate((f) => inOffer(f, built.id, `<built-year>${built.builtYear}</built-year>`, '<built-year>2030</built-year>')).errors,
    ).toEqual([`[price-sync] ${at(built.id)}: built-year 2030 ≠ ${built.builtYear} (год РВЭ)`]);
  });
  it('[yrl] даты: last-update-date ≤ generation-date, creation-date ≤ last-update-date; телефон +7', () => {
    const l = apt();
    expect(
      gate((f) => inOffer(f, l.id, '<last-update-date>', '<last-update-date>2026-11-02T10:00:00+03:00</last-update-date><x>')).errors,
    ).toContain(`[yrl] ${at(l.id)}: last-update-date 2026-11-02T10:00:00+03:00 позже generation-date 2026-11-01T00:05:00+03:00`);
    expect(gate((f) => inOffer(f, l.id, '<phone>+74950000000</phone>', '<phone>84950000000</phone>')).errors).toEqual([
      `[yrl] ${at(l.id)}: sales-agent/phone «84950000000» — не +7 и 10 цифр`,
    ]);
  });
  it('[yrl] картинки: JPEG 2–4, PNG плана ≥ 1200 px; [feed-desc] ≤ 1 000 знаков и без U+00A0', () => {
    const l = apt();
    expect(gate((f) => inOffer(f, l.id, `<image>https://localhost/_astro/${l.slug}-2.jpg</image>`, '')).errors).toEqual([
      `[yrl] ${at(l.id)}: JPEG ЖК 1 (2–4)`,
    ]);
    expect(gate((f) => (f[l.png.slice(1)] = png(800, 600))).errors.filter((e) => e.startsWith(`[yrl] ${at(l.id)}`))).toEqual([
      `[yrl] ${at(l.id)}: PNG плана 800 px < 1200`,
    ]);
    // голова описания меняется — [price-sync] голова (отдельный тест); здесь — правила [feed-desc]
    const fd = (xs: string[]) => xs.filter((e) => e.startsWith('[feed-desc]'));
    expect(fd(gate((f) => inOffer(f, l.id, '<description>', `<description>${'Ж'.repeat(1000)}`)).errors)).toEqual([
      expect.stringMatching(new RegExp(`^\\[feed-desc\\] ${at(l.id).replace(/[./#]/g, '\\$&')}: описание \\d+ > 1000$`)),
    ]);
    expect(fd(gate((f) => inOffer(f, l.id, '<description>', '<description>Квартира в ЖК.')).errors)).toEqual([
      `[feed-desc] ${at(l.id)}: U+00A0/U+2011 в описании (tpMeta, 50 §50.7)`,
    ]);
  });
  it('[xml] U+000B в описании — запрещённый символ XML 1.0', () => {
    const l = apt();
    expect(
      gate((f) => inOffer(f, l.id, '<description>', '<description>Квартира\u000b в ЖК.')).errors.filter((e) => e.startsWith('[xml]')),
    ).toEqual([expect.stringMatching(/^\[xml\] \/feeds\/yrl-realty\.xml: строка \d+: запрещённый в XML 1\.0 символ U\+000B$/)]);
  });
  it('[price-sync] YML: Класс, Отделка, Число этажей, Адрес — по данным; описание: «N в продаже» и «от X» — lotStats()', () => {
    const row = exp.yml.find((x) => x.id === 'zhk-tz') as Exp['yml'][number];
    const z = { ...row, params: row.params ?? {}, address: row.address ?? [] };
    const inZhk = (f: Files, from: string, to: string) => edit(f, YML, new RegExp(`(<offer id="zhk-tz">[\\s\\S]*?)${from}`), `$1${to}`);
    const Z = '/feeds/yml-realty.xml#zhk-tz';
    expect(
      gate((f) => inZhk(f, `<param name="Класс жилья">${z.params['Класс жилья']}</param>`, '<param name="Класс жилья">Премиум</param>'))
        .errors,
    ).toEqual([`[price-sync] ${Z}: param «Класс жилья» = «Премиум» ≠ по данным «${z.params['Класс жилья']}»`]);
    expect(
      gate((f) => inZhk(f, `<param name="Отделка">${z.params.Отделка}</param>`, '<param name="Отделка">Чистовая</param>')).errors,
    ).toEqual([`[price-sync] ${Z}: param «Отделка» = «Чистовая» ≠ по данным «${z.params.Отделка}»`]);
    expect(
      gate((f) => inZhk(f, `<param name="Число этажей">${z.params['Число этажей']}</param>`, '<param name="Число этажей">3</param>'))
        .errors,
    ).toEqual([`[price-sync] ${Z}: param «Число этажей» = «3» ≠ по данным «${z.params['Число этажей']}»`]);
    expect(gate((f) => inZhk(f, '<param name="Адрес">[^<]*</param>', '<param name="Адрес">Москва</param>')).errors).toEqual([
      `[price-sync] ${Z}: param «Адрес» без «${z.address.join('», «')}» (адрес ЖК по данным)`,
    ]);
    expect(gate((f) => inZhk(f, `Факты: ${z.count} в продаже`, `Факты: ${z.count + 64} в продаже`)).errors).toEqual([
      `[count-sync] ${Z}: описание: ${z.count + 64} в продаже ≠ ${z.count} (lotStats)`,
    ]);
    expect(gate((f) => inZhk(f, 'в продаже от [\\d,]+ млн ₽', 'в продаже от 9,9 млн ₽')).errors).toEqual([
      `[price-sync] ${Z}: описание: «от …» ≠ минимум ${z.price} (lotStats)`,
    ]);
  });
  it('buildingStateOf (D137 п. 7: hand-over — только при РВЭ), quarterEnd, descStats', () => {
    const rve = { date: '2025-11-20' };
    expect(buildingStateOf('commissioned', rve)).toBe('hand-over');
    expect(buildingStateOf('unfinished', rve)).toBe('hand-over');
    expect(buildingStateOf('commissioned', null)).toBe('unfinished'); // без РВЭ — не сдан
    expect(buildingStateOf('constructed', undefined)).toBe('built');
    expect(buildingStateOf('unfinished', { date: '' })).toBe('unfinished');
    expect(quarterEnd('2027-Q2')).toBe('2027-06-30');
    expect(descStats('ЖК у воды. 11 квартир и 2 таунхауса в продаже от 15,8 млн ₽ на 1 ноября')).toEqual({
      count: 13,
      price: { mln: 15.8 },
    });
    expect(descStats('2-комнатная, 64 м² в ЖК: 1 в продаже, этажи 2, от 21 491 200 ₽')).toEqual({ count: 1, price: { rub: 21491200 } });
    expect(descStats('Без счётчика')).toBeNull();
  });
});

// Мутационный прогон: подправила YRL и YML — по случаю на каждое, текст сообщения точно.
describe('feeds-assert: подправила YRL', () => {
  const apt = () => exp.lots.find((x) => x.kind === 'apartment' && !x.studio && x.buildingState === 'unfinished') as Exp['lots'][number];
  const th = () => exp.lots.find((x) => x.kind === 'townhouse') as Exp['lots'][number];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inOffer = (f: Files, id: string, from: string, to: string) =>
    edit(f, YRL, new RegExp(`(<offer internal-id="${id}">[\\s\\S]*?)${esc(from)}`), `$1${to}`);
  const at = (id: string) => `/feeds/yrl-realty.xml#${id}`;
  type Lot = Exp['lots'][number];
  it.each<[string, (l: Lot) => [string, string], string | RegExp | ((l: Lot) => string | RegExp)]>([
    ['type', () => ['<type>продажа</type>', '<type>аренда</type>'], 'type ≠ «продажа»'],
    [
      'property-type',
      () => ['<property-type>жилая</property-type>', '<property-type>коммерческая</property-type>'],
      'property-type ≠ «жилая»',
    ],
    ['category', () => ['<category>квартира</category>', '<category>дом</category>'], 'category «дом» ∉ квартира, таунхаус'],
    [
      'deal-status',
      (l: Lot) => [`<deal-status>${l.dealStatus}</deal-status>`, '<deal-status>переуступка</deal-status>'],
      'deal-status «переуступка»',
    ],
    [
      'building-state словарь',
      () => ['<building-state>unfinished</building-state>', '<building-state>soon</building-state>'],
      'building-state «soon»',
    ],
    ['строящийся без ready-quarter', () => [/<ready-quarter>\d<\/ready-quarter>/.source, ''], 'строящийся без built-year/ready-quarter'],
    ['валюта', () => ['<currency>RUB</currency>', '<currency>USD</currency>'], 'price/currency ∉ RUB, RUR'],
    ['единица площади', () => ['<unit>кв. м</unit></area>', '<unit>м²</unit></area>'], 'area/unit ≠ «кв. м»'],
    ['new-flat', () => ['<new-flat>да</new-flat>', '<new-flat>нет</new-flat>'], 'new-flat ≠ «да»'],
    ['нет floor', (l: Lot) => [`<floor>${l.floor}</floor>`, ''], 'нет <floor>'],
    ['нет rooms', (l: Lot) => [`<rooms>${l.roomsLegal}</rooms>`, ''], 'нет rooms или studio'],
    ['дата не ISO', () => ['T10:00:00+03:00</creation-date>', 'T10:00:00Z</creation-date>'], 'creation-date не ISO с +03:00'],
    [
      'creation-date не 10:00',
      () => ['T10:00:00+03:00</creation-date>', 'T11:00:00+03:00</creation-date>'],
      /^creation-date \d{4}-\d{2}-\d{2}T11:00:00\+03:00: время не T10:00:00\+03:00 \(T00:05 — только у даты эпохи, D136\)$/,
    ],
    [
      'план не /plans/',
      (l: Lot) => [`<image tag="plan">https://localhost${l.png}`, '<image tag="plan">https://localhost/_astro/plan.png'],
      'план не /plans/{zhk}-{plan}{-m}.png: /_astro/plan.png',
    ],
    [
      'картинка ЖК не JPEG',
      (l: Lot) => [`/_astro/${l.slug}-1.jpg`, `/_astro/${l.slug}-1.webp`],
      (l) => `не JPEG: /_astro/${l.slug}-1.webp`,
    ],
    [
      'url ≠ данным',
      (l: Lot) => [
        `<url>https://localhost${l.url}</url>`,
        `<url>https://localhost${exp.lots.find((x) => x.id !== l.id && x.kind === l.kind)!.url}</url>`,
      ],
      (l) => new RegExp(`^url https://localhost/zhk/.+ ≠ https://localhost${esc(l.url)}$`),
    ],
    [
      'building-state ≠ данным',
      () => ['<building-state>unfinished</building-state>', '<building-state>built</building-state>'],
      'building-state built ≠ unfinished',
    ],
    [
      'kitchen-space ≠ данным',
      (l: Lot) => [`<kitchen-space><value>${l.kitchen}</value>`, '<kitchen-space><value>99</value>'],
      (l) => `kitchen-space 99 ≠ ${l.kitchen}`,
    ],
    [
      'ceiling-height ≠ данным',
      (l: Lot) => [`<ceiling-height>${l.ceiling}</ceiling-height>`, '<ceiling-height>30</ceiling-height>'],
      (l) => `ceiling-height 30 ≠ ${l.ceiling}`,
    ],
    [
      'last-update-date ≠ yrlDates()',
      (l: Lot) => [`<last-update-date>${l.dates!.lastUpdate.slice(0, 10)}`, '<last-update-date>2020-01-01'],
      (l) => `last-update-date 2020-01-01${l.dates!.lastUpdate.slice(10)} ≠ yrlDates() ${l.dates!.lastUpdate} (D136)`,
    ],
    [
      'yandex-building-id',
      () => ['<yandex-building-id>0</yandex-building-id>', '<yandex-building-id>1</yandex-building-id>'],
      'yandex-building-id ≠ Project.feed',
    ],
    [
      'yandex-house-id',
      () => ['<yandex-house-id>0</yandex-house-id>', '<yandex-house-id>1</yandex-house-id>'],
      'yandex-house-id ≠ Building.feed',
    ],
  ])('[yrl] %s', (_, pair, m) => {
    const l = apt();
    const msg = typeof m === 'function' ? m(l) : m;
    const [from, to] = pair(l);
    const errs = gate((f) =>
      from.startsWith('<ready')
        ? edit(f, YRL, new RegExp(`(<offer internal-id="${l.id}">[\\s\\S]*?)${from}`), `$1${to}`)
        : inOffer(f, l.id, from, to),
    ).errors.filter((e) => e.startsWith(`[`) && e.includes(`${at(l.id)}:`));
    expect(
      errs.some((e) => (typeof msg === 'string' ? e.endsWith(`${at(l.id)}: ${msg}`) : msg.test(e.slice(e.indexOf(': ') + 2)))),
      errs.join('\n'),
    ).toBe(true);
  });
  it('[yrl] ТХ без lot-area; creation-date позже эпохи и позже last-update-date; раньше старта продаж', () => {
    const t = th();
    expect(gate((f) => inOffer(f, t.id, '<unit>сотка</unit>', '<unit>га</unit>')).errors).toContain(
      `[yrl] ${at(t.id)}: ТХ без lot-area в сотках`,
    );
    const l = apt();
    const late = gate((f) =>
      edit(
        f,
        YRL,
        new RegExp(`(<offer internal-id="${l.id}">[\\s\\S]*?)<creation-date>[^<]*</creation-date>`),
        '$1<creation-date>2026-12-01T10:00:00+03:00</creation-date>',
      ),
    ).errors;
    expect(late).toContain(`[yrl] ${at(l.id)}: creation-date позже эпохи`);
    expect(late).toContain(`[yrl] ${at(l.id)}: creation-date позже last-update-date`);
    const early = exp.lots.find((x) => x.salesStart) as Exp['lots'][number];
    expect(
      gate((f) =>
        edit(
          f,
          YRL,
          new RegExp(`(<offer internal-id="${early.id}">[\\s\\S]*?)<creation-date>[^<]*</creation-date>`),
          '$1<creation-date>2000-01-01T10:00:00+03:00</creation-date>',
        ),
      ).errors,
    ).toContain(`[yrl] ${at(early.id)}: creation-date раньше старта продаж ${early.salesStart}`);
  });
  it('[yrl] internal-id: нет, повтор; оффер не из свободных; generation-date', () => {
    const [a, b] = exp.lots;
    expect(gate((f) => edit(f, YRL, `<offer internal-id="${b!.id}">`, `<offer internal-id="${a!.id}">`)).errors).toContain(
      `[yrl] ${at(a!.id)}: повтор internal-id`,
    );
    expect(
      gate((f) => edit(f, YRL, `<offer internal-id="${a!.id}">`, '<offer>')).errors.some((e) =>
        /^\[yrl\] \/feeds\/yrl-realty\.xml#строка \d+: нет internal-id$/.test(e),
      ),
    ).toBe(true);
    expect(gate((f) => edit(f, YRL, `<offer internal-id="${a!.id}">`, '<offer internal-id="x-1">')).errors).toContain(
      `[count-sync] ${at('x-1')}: оффер не свободный лот sale/built`,
    );
    expect(
      gate((f) => edit(f, YRL, '<generation-date>2026-11-01T00:05:00+03:00', '<generation-date>2026-11-02T00:05:00+03:00')).errors,
    ).toContain('[xml] /feeds/yrl-realty.xml: generation-date 2026-11-02T00:05:00+03:00 ≠ 2026-11-01T00:05:00+03:00');
  });
  it('[yrl] обязательные поля, url страницы нет в dist, условия кредита в описании', () => {
    const l = apt();
    expect(gate((f) => inOffer(f, l.id, '<country>Россия</country>', '<country></country>')).errors).toContain(
      `[yrl] ${at(l.id)}: нет <location/country>`,
    );
    expect(gate((f) => delete f[`${l.url.slice(1)}index.html`]).errors).toContain(`[feed-url] ${at(l.id)}: страницы ${l.url} нет в dist`);
    expect(gate((f) => inOffer(f, l.id, '<description>', '<description>Ипотека от 6 % годовых. ')).errors).toContain(
      `[feed-desc] ${at(l.id)}: условия кредита /\\d\\s?%/ в описании`,
    );
  });
});

describe('feeds-assert: подправила YML', () => {
  it('корень, дата, shop/url, категории, сет zhk', () => {
    const Y = '/feeds/yml-realty.xml';
    expect(gate((f) => edit(f, YML, /<yml_catalog date="[^"]*">/, '<yml_catalog date="2026-11-02T00:05:00+03:00">')).errors).toContain(
      `[xml] ${Y}: yml_catalog date 2026-11-02T00:05:00+03:00 ≠ 2026-11-01T00:05:00+03:00`,
    );
    expect(
      gate((f) => edit(f, YML, '<url>https://localhost/</url><currencies>', '<url>https://localhost/x/</url><currencies>')).errors,
    ).toContain(`[yml] ${Y}: shop/url ≠ https://localhost/`);
    expect(gate((f) => edit(f, YML, '<category id="11" parentId="1">', '<category id="11">')).errors).toContain(
      `[yml] ${Y}: категория 11 без parentId="1"`,
    );
    expect(gate((f) => edit(f, YML, ' id="zhk"><name>', ' id="all"><name>')).errors).toContain(`[yml] ${Y}: нет сета zhk`);
    const root = (f: Files) => {
      edit(f, YML, '<yml_catalog date=', '<catalog date=');
      edit(f, YML, '</yml_catalog>', '</catalog>');
    };
    expect(gate(root).errors).toContain(`[xml] ${Y}: корень ≠ <yml_catalog>`);
  });
});

describe('feeds-assert: подправила строк YML и сверки YRL с данными', () => {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inYml = (f: Files, id: string, from: string | RegExp, to: string) =>
    edit(f, YML, new RegExp(`(<offer id="${esc(id)}">[\\s\\S]*?)${typeof from === 'string' ? esc(from) : from.source}`), `$1${to}`);
  const Y = (id: string) => `/feeds/yml-realty.xml#${id}`;
  const grp = () => exp.yml.find((x) => x.kind === 'group') as Exp['yml'][number];
  const plan = () => exp.yml.find((x) => x.kind === 'plan') as Exp['yml'][number];
  it.each<[string, () => string, (f: Files, id: string) => void, (id: string) => string]>([
    [
      'нет <currencyId>',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '<currencyId>RUR</currencyId>', ''),
      (id) => `[yml] ${Y(id)}: нет <currencyId>`,
    ],
    [
      'currencyId ≠ RUR',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '<currencyId>RUR</currencyId>', '<currencyId>USD</currencyId>'),
      (id) => `[yml] ${Y(id)}: currencyId ≠ RUR`,
    ],
    [
      'price без from',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '<price from="true">', '<price>'),
      (id) => `[yml] ${Y(id)}: price без from="true"`,
    ],
    [
      'param пустой',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, /<param name="Сайт застройщика">[^<]*<\/param>/, '<param name="Сайт застройщика"></param>'),
      (id) => `[yml] ${Y(id)}: param «Сайт застройщика» = «» — не по справке (^https:\\/\\/\\S+$)`,
    ],
    [
      'нет Конверсии',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '<param name="Конверсия">1</param>', ''),
      (id) => `[yml] ${Y(id)}: нет param «Конверсия»`,
    ],
    [
      'координаты вне prod',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '<param name="Конверсия">1</param>', '<param name="Конверсия">1</param><param name="Широта">55.1</param>'),
      (id) => `[feed-geo] ${Y(id)}: координаты вне prod`,
    ],
    [
      'оффер ЖК: categoryId',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '<categoryId>101</categoryId>', '<categoryId>1</categoryId>'),
      (id) => `[yml] ${Y(id)}: оффер ЖК: categoryId ≠ 101`,
    ],
    [
      'оффер ЖК без param',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, /<param name="Отделка">[^<]*<\/param>/, ''),
      (id) => `[yml] ${Y(id)}: оффер ЖК без param «Отделка»`,
    ],
    [
      'picture ЖК не JPEG',
      () => 'zhk-tz',
      (f, id) => inYml(f, id, '/_astro/tihiy-zaton-4.jpg', '/_astro/tihiy-zaton-4.png'),
      (id) => `[yml] ${Y(id)}: picture не JPEG: https://localhost/_astro/tihiy-zaton-4.png`,
    ],
    ['строка без set-ids', () => grp().id, (f, id) => inYml(f, id, /<set-ids>[^<]*<\/set-ids>/, ''), (id) => `[yml] ${Y(id)}: нет set-ids`],
    [
      'строка без param группы',
      () => grp().id,
      (f, id) => inYml(f, id, /<param name="Площадь">[^<]*<\/param>/, ''),
      (id) => `[yml] ${Y(id)}: нет param «Площадь»`,
    ],
    [
      'не в сете своего ЖК',
      () => grp().id,
      (f, id) => inYml(f, id, /<set-ids>[^<]*<\/set-ids>/, '<set-ids>zhk</set-ids>'),
      (id) => `[yml] ${Y(id)}: не в сете своего ЖК ${grp().zhk}`,
    ],
    [
      'set-ids: нет сета',
      () => grp().id,
      (f, id) => inYml(f, id, /<set-ids>([^<]*)<\/set-ids>/, `<set-ids>${grp().zhk},nope</set-ids>`),
      (id) => `[yml] ${Y(id)}: set-ids: нет сета nope`,
    ],
    [
      'picture > 10',
      () => plan().id,
      (f, id) =>
        inYml(
          f,
          id,
          '<picture>',
          `${Array.from({ length: 10 }, (_, i) => `<picture>https://localhost/_astro/sosnovaya-gryada-${(i % 4) + 1}.jpg?x=${i}</picture>`).join('')}<picture>`,
        ),
      (id) => `[yml] ${Y(id)}: picture 11 > 10`,
    ],
    [
      'picture не на сайте',
      () => plan().id,
      (f, id) => inYml(f, id, /<picture>[^<]*<\/picture>/, '<picture>https://example.ru/a.png</picture>'),
      (id) => `[feed-url] ${Y(id)}: picture не на https://localhost`,
    ],
    [
      'picture нет в dist',
      () => plan().id,
      (f, id) => inYml(f, id, /<picture>[^<]*<\/picture>/, '<picture>https://localhost/_astro/none.jpg</picture>'),
      (id) => `[feed-url] ${Y(id)}: picture нет в dist: /_astro/none.jpg`,
    ],
    [
      'picture ≠ план',
      () => plan().id,
      (f, id) => inYml(f, id, /<picture>[^<]*<\/picture>/, '<picture>https://localhost/_astro/sosnovaya-gryada-1.jpg</picture>'),
      (id) => `[yml] ${Y(id)}: picture /_astro/sosnovaya-gryada-1.jpg ≠ план ${plan().png} (D92)`,
    ],
    [
      'categoryId ≠ данным',
      () => plan().id,
      (f, id) => inYml(f, id, /<categoryId>\d+<\/categoryId>/, `<categoryId>${plan().category === '10' ? '11' : '10'}</categoryId>`),
      (id) => `[yml] ${Y(id)}: categoryId ${plan().category === '10' ? '11' : '10'} ≠ ${plan().category}`,
    ],
  ])('[yml] %s', (_, idOf, mut, msg) => {
    const id = idOf();
    expect(gate((f) => mut(f, id)).errors).toContain(msg(id));
  });
  it('[yml] нет id и повтор id; сет без name; строка вне ожидаемых', () => {
    const [a, b] = exp.yml;
    expect(gate((f) => edit(f, YML, `<offer id="${b!.id}">`, `<offer id="${a!.id}">`)).errors).toContain(`[yml] ${Y(a!.id)}: повтор id`);
    expect(
      gate((f) => edit(f, YML, `<offer id="${a!.id}">`, '<offer>')).errors.some((e) =>
        /^\[yml\] \/feeds\/yml-realty\.xml#строка \d+: нет id$/.test(e),
      ),
    ).toBe(true);
    expect(gate((f) => edit(f, YML, /(<set id="tz">)<name>[^<]*<\/name>/, '$1')).errors).toContain(
      '[yml] /feeds/yml-realty.xml: сет tz без name/url',
    );
    expect(gate((f) => edit(f, YML, `<offer id="${a!.id}">`, '<offer id="x-row">')).errors).toContain(
      `[yml] ${Y('x-row')}: строки нет в ожидаемых (D92: ЖК, группы комнатных T05, планировки)`,
    );
  });
  it('[yrl] сверка с данными: category, deal-status, план лота', () => {
    const l = exp.lots.find((x) => x.kind === 'apartment' && x.dealStatus === '214ФЗ') as Exp['lots'][number];
    const other = exp.lots.find((x) => x.png !== l.png) as Exp['lots'][number];
    const inOffer = (f: Files, from: string, to: string) =>
      edit(f, YRL, new RegExp(`(<offer internal-id="${l.id}">[\\s\\S]*?)${esc(from)}`), `$1${to}`);
    const at = `/feeds/yrl-realty.xml#${l.id}`;
    expect(gate((f) => inOffer(f, '<category>квартира</category>', '<category>таунхаус</category>')).errors).toContain(
      `[yrl] ${at}: category таунхаус ≠ квартира`,
    );
    expect(
      gate((f) => inOffer(f, '<deal-status>214ФЗ</deal-status>', '<deal-status>продажа от застройщика</deal-status>')).errors,
    ).toContain(`[yrl] ${at}: deal-status ≠ 214ФЗ`);
    expect(
      gate((f) => inOffer(f, `<image tag="plan">https://localhost${l.png}`, `<image tag="plan">https://localhost${other.png}`)).errors,
    ).toContain(`[yrl] ${at}: план https://localhost${other.png} ≠ ${l.png}`);
  });
});

describe('feeds-assert: остаток мутантов (r1)', () => {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inYml = (f: Files, id: string, from: RegExp, to: string) =>
    edit(f, YML, new RegExp(`(<offer id="${esc(id)}">[\\s\\S]*?)${from.source}`), `$1${to}`);
  it('[yml] пустой param без словаря; признаковая T05; строка не T05/T07; url ≠ данным; лишний файл фидов', () => {
    const Y = (id: string) => `/feeds/yml-realty.xml#${id}`;
    const grp = exp.yml.find((x) => x.kind === 'group') as Exp['yml'][number];
    const plans = exp.yml.filter((x) => x.kind === 'plan');
    expect(gate((f) => inYml(f, 'zhk-tz', /<param name="Адрес">[^<]*<\/param>/, '<param name="Адрес"></param>')).errors).toContain(
      `[yml] ${Y('zhk-tz')}: param «Адрес» пустой`,
    );
    const t05 = '/zhk/tihiy-zaton/kvartiry/s-terrasoy/';
    expect(gate((f) => inYml(f, grp.id, /<url>[^<]*<\/url>/, `<url>https://localhost${t05}</url>`)).errors).toContain(
      `[yml] ${Y(grp.id)}: признаковая T05 в YML: s-terrasoy`,
    );
    expect(
      gate((f) => inYml(f, plans[0]!.id, /<url>[^<]*<\/url>/, '<url>https://localhost/zhk/sosnovaya-gryada/planirovki/</url>')).errors,
    ).toContain(`[yml] ${Y(plans[0]!.id)}: строка не T05 и не T07: /zhk/sosnovaya-gryada/planirovki/`);
    expect(gate((f) => inYml(f, plans[0]!.id, /<url>[^<]*<\/url>/, `<url>https://localhost${plans[1]!.url}</url>`)).errors).toContain(
      `[yml] ${Y(plans[0]!.id)}: url https://localhost${plans[1]!.url} ≠ https://localhost${plans[0]!.url}`,
    );
    expect(gate((f) => (f['feeds/yrl-direct.xml'] = '<realty-feed/>')).errors).toContain(
      '[xml] /feeds/yrl-direct.xml: лишний файл фидов (MVP — 2, D92)',
    );
  });
});

describe('feeds-assert: ревью r2 — значения строк YML, продавец, округ, кадры своего ЖК, тело описания', () => {
  const at = (id: string) => `/feeds/yrl-realty.xml#${id}`;
  const inOffer = (f: Files, id: string, from: string | RegExp, to: string) =>
    edit(
      f,
      YRL,
      new RegExp(
        `(<offer internal-id="${id}">[\\s\\S]*?)${typeof from === 'string' ? from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : from.source}`,
      ),
      `$1${to}`,
    );
  const inYml = (f: Files, id: string, from: string, to: string) =>
    edit(f, YML, new RegExp(`(<offer id="${id}">[\\s\\S]*?)${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `$1${to}`);
  const one = (mut: (f: Files) => void) => gate(mut).errors;
  it('YRL: organization чужого СЗ, district чужого округа, кадр чужого ЖК, нет kitchen-space при экспликации', () => {
    const l = exp.lots.find((x) => x.kind === 'apartment' && x.kitchen != null && x.district)!;
    expect(one((f) => inOffer(f, l.id, `<organization>${l.organization}`, '<organization>ООО «СЗ „Чужой“»'))).toEqual([
      `[yrl] ${at(l.id)}: sales-agent/organization «ООО «СЗ „Чужой“»» ≠ застройщик очереди «${l.organization}» (50 §50.10)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `<district>${l.district}`, '<district>городской округ Чужой'))).toEqual([
      `[yrl] ${at(l.id)}: district «городской округ Чужой» ≠ округ ЖК «${l.district}»`,
    ]);
    const other = exp.zhks.find((z) => z.slug !== l.slug)!.slug;
    expect(one((f) => inOffer(f, l.id, `/_astro/${l.slug}-2.jpg`, `/_astro/${other}-2.jpg`)).filter((e) => e.includes('чужого'))).toEqual([
      `[yrl] ${at(l.id)}: кадр чужого ЖК: ${other}-2.jpg (ждём /_astro/${l.slug}-…)`,
    ]);
    expect(one((f) => inOffer(f, l.id, /<kitchen-space>[\s\S]*?<\/kitchen-space>/, ''))).toEqual([
      `[yrl] ${at(l.id)}: нет kitchen-space (по экспликации ${l.kitchen})`,
    ]);
  });
  it('YRL: тело описания — площадь, этаж, ЖК лота', () => {
    const l = exp.lots.find((x) => x.kind === 'apartment')!;
    const area = `${String(l.area).replace('.', ',')} м²`;
    expect(one((f) => inOffer(f, l.id, area, '99,9 м²'))).toEqual([`[price-sync] ${at(l.id)}: описание без «${area}» (данные лота)`]);
    expect(one((f) => inOffer(f, l.id, `${l.floor}-й этаж`, `${l.floor + 1}-й этаж`))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «${l.floor}-й этаж из ${l.floors}» (данные лота)`,
    ]);
  });
  it('YML строки-группы: Число комнат, Площадь (минимум), name = H1 T05', () => {
    const g = exp.yml.find((x) => x.kind === 'group' && x.rooms === 2)!;
    const Y = `/feeds/yml-realty.xml#${g.id}`;
    expect(one((f) => inYml(f, g.id, '<param name="Число комнат">2', '<param name="Число комнат">3'))).toEqual([
      `[price-sync] ${Y}: param «Число комнат» = «3» ≠ roomsLegal 2`,
    ]);
    expect(one((f) => inYml(f, g.id, `<param name="Площадь">${g.areaMin}`, '<param name="Площадь">99.9'))).toEqual([
      `[price-sync] ${Y}: param «Площадь» = «99.9» ≠ минимум выдачи ${g.areaMin}`,
    ]);
    const h1 = `${g.id} в ЖК «${g.zhkName}»`;
    expect(one((f) => inYml(f, g.id, `<name>${h1.replace(/«|»/g, (c) => c)}`, `<name>Другие квартиры в ЖК «${g.zhkName}»`))).toEqual([
      `[yml] ${Y}: name «Другие квартиры в ЖК «${g.zhkName}»» ≠ H1 страницы T05 «${h1}» (50 §50.10 «{h1} в {Z}»)`,
    ]);
  });
  it('YML строки-планировки: Число комнат, Площадь (номинал), Этажи, name с площадью', () => {
    const w = exp.yml.find((x) => x.kind === 'plan' && !x.townhouse && (x.floors?.length ?? 0) > 0)!;
    const Y = `/feeds/yml-realty.xml#${w.id}`;
    expect(one((f) => inYml(f, w.id, `<param name="Число комнат">${w.rooms}`, `<param name="Число комнат">${w.rooms! + 1}`))).toEqual([
      `[price-sync] ${Y}: param «Число комнат» = «${w.rooms! + 1}» ≠ roomsLegal ${w.rooms}`,
    ]);
    expect(one((f) => inYml(f, w.id, `<param name="Площадь">${w.areaNominal}`, `<param name="Площадь">${w.areaNominal! + 2}`))).toEqual([
      `[price-sync] ${Y}: param «Площадь» = «${w.areaNominal! + 2}» ≠ номинал планировки ${w.areaNominal}`,
    ]);
    expect(one((f) => inYml(f, w.id, '<param name="Этажи">', '<param name="Этажи">9')).some((e) => e.includes('param «Этажи»'))).toBe(true);
    expect(one((f) => inYml(f, w.id, `${w.areaNominal} м² в ЖК`, `${w.areaNominal! + 2} м² в ЖК`))).toEqual([
      `[price-sync] ${Y}: name «Планировка, ${w.areaNominal! + 2} м² в ЖК «${w.zhkName}»» без «${w.areaNominal} м²»`,
    ]);
    // name строки — «… в ЖК «{Z}»» (50 §50.10): площадь на месте, хвост — без «ЖК»
    expect(one((f) => inYml(f, w.id, `м² в ЖК «${w.zhkName}»`, `м² в «${w.zhkName}»`))).toEqual([
      `[yml] ${Y}: name «Планировка, ${w.areaNominal} м² в «${w.zhkName}»» не кончается «в ЖК «${w.zhkName}»»`,
    ]);
    const th = exp.yml.find((x) => x.kind === 'plan' && x.townhouse)!;
    expect(one((f) => inYml(f, th.id, `<param name="Этажи">1–${th.levels}`, '<param name="Этажи">1'))).toEqual([
      `[price-sync] /feeds/yml-realty.xml#${th.id}: param «Этажи» = «1» ≠ 1–${th.levels} (этажи, занятые свободными лотами)`,
    ]);
  });
  it('YML оффер ЖК: picture чужого ЖК', () => {
    expect(
      one((f) => inYml(f, 'zhk-tz', '/_astro/tihiy-zaton-3.jpg', '/_astro/olhovyy-yar-3.jpg')).filter((e) => e.includes('чужого')),
    ).toEqual(['[yml] /feeds/yml-realty.xml#zhk-tz: picture чужого ЖК: olhovyy-yar-3.jpg (ждём /_astro/tihiy-zaton-…)']);
  });
});

describe('feeds-assert: границы чисел спецификации (мутанты r2)', () => {
  const at = (id: string) => `/feeds/yrl-realty.xml#${id}`;
  const inOffer = (f: Files, id: string, from: RegExp, to: string) =>
    edit(f, YRL, new RegExp(`(<offer internal-id="${id}">[\\s\\S]*?)${from.source}`), `$1${to}`);
  const l = () => exp.lots.find((x) => x.kind === 'apartment')!;
  it('телефон: +7 и ровно 10 цифр', () => {
    expect(gate((f) => inOffer(f, l().id, /<phone>\+74950000000<\/phone>/, '<phone>+7495000000</phone>')).errors).toEqual([
      `[yrl] ${at(l().id)}: sales-agent/phone «+7495000000» — не +7 и 10 цифр`,
    ]);
  });
  it('JPEG ЖК 2–4: 4 — можно, 5 — нет', () => {
    const add = (n: number) => (f: Files) =>
      inOffer(
        f,
        l().id,
        /<description>/,
        `${Array.from({ length: n }, (_, i) => `<image>https://localhost/_astro/${l().slug}-${(i % 4) + 1}.jpg</image>`).join('')}<description>`,
      );
    expect(gate(add(2)).errors).toEqual([]);
    expect(gate(add(3)).errors).toEqual([`[yrl] ${at(l().id)}: JPEG ЖК 5 (2–4)`]);
  });
  it('PNG плана ≥ 1 200 px: 1 200 — можно, 1 199 — нет', () => {
    const at1 = (w: number) =>
      gate((f) => (f[l().png.slice(1)] = png(w, 900))).errors.filter((e) => e.startsWith(`[yrl] ${at(l().id)}: PNG`));
    expect(at1(1200)).toEqual([]);
    expect(at1(1199)).toEqual([`[yrl] ${at(l().id)}: PNG плана 1199 px < 1200`]);
  });
  it('без yrlDates() data (старый каталог) — last-update-date не раньше updatedAt (D93); с ней — сверка с ней', () => {
    const lot = l();
    const dates = lot.dates;
    const at1 = `[yrl] ${at(lot.id)}: last-update-date раньше updatedAt ${lot.updatedAt} (D93)`;
    const old = (to: string) => gate((f) => inOffer(f, lot.id, /<last-update-date>\d{4}-\d{2}-\d{2}/, `<last-update-date>${to}`)).errors;
    try {
      lot.dates = null;
      expect(old('2020-01-01')).toContain(at1);
      expect(old(lot.updatedAt.slice(0, 10))).not.toContain(at1);
    } finally {
      lot.dates = dates;
    }
    expect(old('2020-01-01')).not.toContain(at1);
  });
  it('creation-date — ровно T10:00:00+03:00, не «любое T10»; T00:05 — только у даты эпохи (D136)', () => {
    const c = l().dates!.creation;
    const errs = (to: string) =>
      gate((f) => inOffer(f, l().id, new RegExp(`<creation-date>${c.replace(/[+]/g, '\\+')}<`), `<creation-date>${to}<`)).errors;
    expect(errs(c.replace('T10:00:00', 'T10:30:00'))).toEqual([
      `[yrl] ${at(l().id)}: creation-date ${c.replace('T10:00:00', 'T10:30:00')}: время не T10:00:00+03:00 (T00:05 — только у даты эпохи, D136)`,
      `[yrl] ${at(l().id)}: creation-date ${c.replace('T10:00:00', 'T10:30:00')} ≠ yrlDates() ${c} (D136)`,
    ]);
    expect(errs(c.replace('T10:00:00', 'T00:05:00'))[0]).toMatch(/время не T10:00:00\+03:00/);
    // дата эпохи с временем фида — по времени не ошибка (сверка с yrlDates() — отдельно)
    expect(errs('2026-11-01T00:05:00+03:00').filter((e) => e.includes('время не'))).toEqual([]);
  });
});

describe('feeds-assert: границы правил r2 (живые мутанты прогона)', () => {
  it('ожидания: студия — 0 комнат, N-комнатные — N; кухня — из экспликации lotView, а не сырого Unit', async () => {
    const g = (id: string) => exp.yml.find((x) => x.id === id);
    expect([g('tz-studii')?.rooms, g('tz-2-komnatnye')?.rooms, g('oy-4-komnatnye')?.rooms]).toEqual([0, 2, 4]);
    // контракт: площади кухни и жилой — как в карточке лота (lotView, экспликация), не сырые поля Unit
    const data = await loadData();
    const bad = exp.lots.filter((l) => {
      const v = data.idx.lotView(l.id, data.cat);
      return l.kitchen !== (v.areaKitchen ?? null) || l.living !== (v.areaLiving ?? null);
    });
    expect(bad.map((l) => l.id)).toEqual([]);
  });
  it('Площадь строки-группы — минимум с точностью до 0,05: +0,1 м² — ✗', () => {
    const w = exp.yml.find((x) => x.kind === 'group')!;
    const r = gate((f) =>
      edit(f, YML, new RegExp(`(<offer id="${w.id}">[\\s\\S]*?<param name="Площадь">)${w.areaMin}`), `$1${(w.areaMin! + 0.1).toFixed(1)}`),
    );
    expect(r.errors).toEqual([
      `[price-sync] /feeds/yml-realty.xml#${w.id}: param «Площадь» = «${(w.areaMin! + 0.1).toFixed(1)}» ≠ минимум выдачи ${w.areaMin}`,
    ]);
  });
});

// десятки прогонов гейта по образцу в одном тесте: под нагрузкой полного verify (load 80+) 30 с не хватает (письмо qa 26.11)
describe('feeds-assert: ревью r1·10.11 — контракт фида (14 пропущенных мутаций), floors-total ТХ, Этажи', { timeout: 120_000 }, () => {
  const lotOf = (kind: string) => exp.lots.find((x) => x.kind === kind)!;
  const at = (id: string) => `/feeds/yrl-realty.xml#${id}`;
  const inOffer = (f: Files, id: string, from: string | RegExp, to: string) =>
    edit(
      f,
      YRL,
      new RegExp(
        `(<offer internal-id="${id}">[\\s\\S]*?)${typeof from === 'string' ? from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : from.source}`,
      ),
      `$1${to}`,
    );
  const one = (mut: (f: Files) => void) => gate(mut).errors;
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  it('ожидания: адрес, населённый пункт без «г. о.», корпус, отделка, строка вида и подпись отделки — у всех 627', () => {
    expect(exp.lots.every((l) => l.address && l.locality && !/г\.\s?о\./.test(l.locality) && l.section && l.renovation)).toBe(true);
    expect(exp.lots.every((l) => l.view && l.finishText)).toBe(true);
    expect(exp.company.phone).toMatch(/^\+7\d{10}$/);
  });
  it('YRL location: region, locality-name (населённый пункт), address — по данным', () => {
    const l = lotOf('apartment');
    expect(one((f) => inOffer(f, l.id, '<region>Московская область', '<region>Москва'))).toEqual([
      `[yrl] ${at(l.id)}: location/region «Москва» ≠ «Московская область»`,
    ]);
    expect(one((f) => inOffer(f, l.id, `<locality-name>${esc(l.locality!)}`, '<locality-name>Мытищинский г. о.'))).toEqual([
      `[yrl] ${at(l.id)}: locality-name «Мытищинский г. о.» — округ, не населённый пункт`,
      `[price-sync] ${at(l.id)}: locality-name «Мытищинский г. о.» ≠ населённый пункт ЖК «${l.locality}» (Project.feed.locality)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `<locality-name>${esc(l.locality!)}`, '<locality-name>Жуковка'))).toEqual([
      `[price-sync] ${at(l.id)}: locality-name «Жуковка» ≠ населённый пункт ЖК «${l.locality}» (Project.feed.locality)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `<address>${esc(l.address!)}`, '<address>ул. Другая, 1'))).toEqual([
      `[price-sync] ${at(l.id)}: location/address «ул. Другая, 1» ≠ адрес ЖК «${l.address}»`,
    ]);
  });
  it('YRL: building-section, renovation (словарь и отделка лота), sales-agent category и phone', () => {
    const l = lotOf('apartment');
    expect(one((f) => inOffer(f, l.id, `<building-section>${esc(l.section)}`, '<building-section>Корпус 99'))).toEqual([
      `[price-sync] ${at(l.id)}: building-section «Корпус 99» ≠ корпус лота «${l.section}»`,
    ]);
    expect(one((f) => inOffer(f, l.id, `<renovation>${l.renovation}`, '<renovation>дизайнерский'))).toEqual([
      `[yrl] ${at(l.id)}: renovation «дизайнерский» — не по словарю Вебмастера`,
      `[price-sync] ${at(l.id)}: renovation «дизайнерский» ≠ отделка лота «${l.renovation}»`,
    ]);
    const other = l.renovation === 'чистовая' ? 'под ключ' : 'чистовая';
    expect(one((f) => inOffer(f, l.id, `<renovation>${l.renovation}`, `<renovation>${other}`))).toEqual([
      `[price-sync] ${at(l.id)}: renovation «${other}» ≠ отделка лота «${l.renovation}»`,
    ]);
    expect(one((f) => inOffer(f, l.id, '<category>застройщик', '<category>агентство'))).toEqual([
      `[yrl] ${at(l.id)}: sales-agent/category «агентство» ≠ «застройщик» (organization — застройщик очереди)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `<phone>${exp.company.phone}`, '<phone>+79161234567'))).toEqual([
      `[yrl] ${at(l.id)}: sales-agent/phone «+79161234567» ≠ company.phone ${exp.company.phone}`,
    ]);
    // запись телефона с пробелами и скобками — тот же номер
    const pretty = exp.company.phone.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 ($1) $2-$3-$4');
    expect(one((f) => inOffer(f, l.id, `<phone>${exp.company.phone}`, `<phone>${pretty}`))).toEqual([]);
  });
  it('YRL: лишний тег оффера и location — ✗; описание — корпус, строка вида и отделка лота', () => {
    const l = lotOf('apartment');
    expect(one((f) => inOffer(f, l.id, '<deal-status>', '<mortgage>да</mortgage><deal-status>'))).toEqual([
      `[yrl] ${at(l.id)}: лишний тег <mortgage> — нет в контракте (50 §50.10)`,
    ]);
    expect(one((f) => inOffer(f, l.id, '<country>', '<metro>x</metro><country>'))).toEqual([
      `[yrl] ${at(l.id)}: лишний тег <location/metro>`,
    ]);
    const sec = `${l.section.charAt(0).toLowerCase()}${l.section.slice(1)}`;
    const wrong = sec.replace(/\d+/, (n) => String(Number(n) + 1));
    expect(one((f) => inOffer(f, l.id, `, ${sec}, ЖК`, `, ${wrong}, ЖК`))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «, ${sec}» (данные лота)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `${esc(l.view!)}.`, '12 ч солнца в марте.'))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «${l.view}» (данные лота)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `${l.finishText}.`, 'Отделка под ключ.'))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «${l.finishText}» (данные лота)`,
    ]);
  });
  it('floors-total ТХ — уровни дома (LotView.levels, ответ data r3); квартира — этажность корпуса', () => {
    const th = lotOf('townhouse');
    expect(th.floorsTotal).toBeGreaterThan(0);
    expect(one((f) => inOffer(f, th.id, `<floors-total>${th.floorsTotal}`, `<floors-total>${th.floorsTotal! + 1}`))).toEqual([
      `[price-sync] ${at(th.id)}: floors-total ${th.floorsTotal! + 1} ≠ ${th.floorsTotal} (уровни ТХ, LotView.levels)`,
    ]);
    const l = lotOf('apartment');
    expect(one((f) => inOffer(f, l.id, `<floors-total>${l.floorsTotal}`, `<floors-total>${l.floorsTotal! + 1}`))).toEqual([
      `[price-sync] ${at(l.id)}: floors-total ${l.floorsTotal! + 1} ≠ ${l.floorsTotal}`,
    ]);
  });
  it('XML-декларация — UTF-8 (оба фида)', () => {
    expect(
      one((f) => {
        edit(f, YRL, 'encoding="UTF-8"', 'encoding="windows-1251"');
        edit(f, YML, '<?xml version="1.0" encoding="UTF-8"?>\n', '');
      }),
    ).toEqual([
      '[xml] /feeds/yrl-realty.xml: XML-декларация ≠ <?xml version="1.0" encoding="UTF-8"?>',
      '[xml] /feeds/yml-realty.xml: XML-декларация ≠ <?xml version="1.0" encoding="UTF-8"?>',
    ]);
  });
  it('YML: currencies с RUR rate 1, без available="false", shop/name и shop/company — company.ts', () => {
    expect(one((f) => edit(f, YML, '<currency id="RUR" rate="1"/>', '<currency id="USD" rate="CB"/>'))).toEqual([
      '[yml] /feeds/yml-realty.xml: currencies без <currency id="RUR" rate="1">',
    ]);
    const w = exp.yml[0];
    for (const v of ['false', '0'])
      expect(one((f) => edit(f, YML, `<offer id="${w.id}">`, `<offer id="${w.id}" available="${v}">`))).toEqual([
        `[yml] /feeds/yml-realty.xml#${w.id}: available="${v}": в фиде — только то, что в продаже (true или без атрибута)`,
      ]);
    expect(one((f) => edit(f, YML, `<offer id="${w.id}">`, `<offer id="${w.id}" available="true">`))).toEqual([]);
    expect(one((f) => edit(f, YML, `<company>${esc(exp.company.legal)}</company>`, '<company>ООО «Рога и копыта»</company>'))).toEqual([
      `[yml] /feeds/yml-realty.xml: shop/company «ООО «Рога и копыта»» ≠ «${exp.company.legal}» (company.ts)`,
    ]);
    expect(one((f) => edit(f, YML, `<name>${esc(exp.company.brand)}</name>`, '<name>Другой бренд</name>'))).toEqual([
      `[yml] /feeds/yml-realty.xml: shop/name «Другой бренд» ≠ бренд «${exp.company.brand}» (company.ts)`,
    ]);
  });
  it('Этажи строки-планировки: этажи, занятые свободными лотами (этаж + уровни − 1)', () => {
    expect(floorsRange([[1, 3]])).toBe('1–3');
    expect(floorsRange([[1, 1]])).toBe('1');
    expect(
      floorsRange([
        [4, 1],
        [2, 1],
        [7, 1],
      ]),
    ).toBe('2–7');
    expect(
      floorsRange([
        [8, 2],
        [3, 1],
      ]),
    ).toBe('3–9'); // двухуровневый на 8-м — до 9-го
    expect(floorsRange([[5, 0]])).toBe('5'); // уровней нет — один этаж
  });
  it('описание (ревью r2·10.11): факты — целым словом, голова — целиком (корпус 14, 12-й этаж, 1146 м², Т22, 13,08 сот., лишний текст)', () => {
    const l = exp.lots.find((x) => x.kind === 'apartment' && x.floor < 10 && !/\d{2}/.test(x.section))!;
    const th = exp.lots.find((x) => x.kind === 'townhouse' && x.plot != null)!;
    const sec = `${l.section.charAt(0).toLowerCase()}${l.section.slice(1)}`;
    const area = String(l.area).replace('.', ',');
    const tsec = `${th.section.charAt(0).toLowerCase()}${th.section.slice(1)}`;
    const sot = String(Math.round(th.plot!) / 100).replace('.', ',');
    expect(one((f) => inOffer(f, l.id, `, ${sec}, ЖК`, `, ${sec}4, ЖК`))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «, ${sec}» (данные лота)`,
    ]);
    expect(one((f) => inOffer(f, l.id, ` ${l.floor}-й этаж`, ` 1${l.floor}-й этаж`))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «${l.floor}-й этаж из ${l.floors}» (данные лота)`,
    ]);
    expect(one((f) => inOffer(f, l.id, `, ${area} м²`, `, 1${area} м²`))).toEqual([
      `[price-sync] ${at(l.id)}: описание без «${area} м²» (данные лота)`,
    ]);
    expect(one((f) => inOffer(f, th.id, `, ${tsec}, ЖК`, `, ${tsec}2, ЖК`))).toEqual([
      `[price-sync] ${at(th.id)}: описание без «, ${tsec}» (данные лота)`,
    ]);
    expect(one((f) => inOffer(f, th.id, `участок ${sot} сот.`, `участок 1${sot} сот.`))).toEqual([
      `[price-sync] ${at(th.id)}: описание без «участок ${sot} сот.» (данные лота)`,
    ]);
    // все факты на месте, но лишний текст — голова целиком
    const extra = one((f) => inOffer(f, l.id, `${esc(l.view!)}.`, `${esc(l.view!)} и МКАД.`));
    expect(extra).toEqual([
      expect.stringMatching(
        new RegExp(`^\\[price-sync\\] ${at(l.id)}: голова описания «.*и МКАД\\..*» ≠ «.*» \\(данные лота, с \\d+-го знака\\)$`),
      ),
    ]);
  });
  it('XML-декларация: имя кодировки без учёта регистра (utf-8 — можно), прочая кодировка — ✗', () => {
    expect(one((f) => edit(f, YRL, 'encoding="UTF-8"', 'encoding="utf-8"'))).toEqual([]);
    expect(one((f) => edit(f, YRL, 'encoding="UTF-8"', 'encoding="UTF-16"'))).toEqual([
      '[xml] /feeds/yrl-realty.xml: XML-декларация ≠ <?xml version="1.0" encoding="UTF-8"?>',
    ]);
  });
  it('sales-agent/url — в контракте (у всех офферов настоящего фида); образец фида — как выход генератора', () => {
    const l = lotOf('apartment');
    expect(one((f) => inOffer(f, l.id, '<url>https://localhost/</url></sales-agent>', '</sales-agent>'))).toEqual([]);
    expect(String(feedFiles(exp)['feeds/yrl-realty.xml']).match(/<sales-agent>[\s\S]*?<\/sales-agent>/)?.[0]).toContain('<url>');
  });
});

describe('feeds-assert: feedExpect — поля из lotView, а не из сырого Unit (мутанты «кухня», floors-total ТХ)', () => {
  /** Данные-заглушка: один лот, у которого Unit и lotView расходятся — ожидание обязано взять lotView */
  const stub = (kind: 'apartment' | 'townhouse') => {
    const u = { id: 'z-k1-1', kind, phaseId: 'z-1', buildingId: 'z-b1', projectId: 'z', areaKitchen: 9, areaLiving: 20 };
    const v = {
      id: u.id,
      kind,
      url: '/zhk/zz/kvartira/k1-1/',
      zhk: { id: 'z', slug: 'zz' },
      price: 10_000_000,
      area: 50,
      floor: kind === 'townhouse' ? 1 : 4,
      building: { name: 'Корпус 1' },
      readyQuarter: '2027-Q2',
      roomsLegal: 2,
      studio: false,
      plotArea: null,
      plan: { png: '/plans/z-p.png' },
      updatedAt: '2026-10-01',
      areaKitchen: 12.5, // экспликация лота
      areaLiving: 25,
      levels: 2,
      floors: 3,
      finish: 'final',
      view: { horizonKm: 3 },
    };
    const cat = {
      asOf: '2026-11-01',
      phases: [{ id: 'z-1', state: 'unfinished', readyQuarter: '2027-Q2' }],
      buildings: [{ id: 'z-b1', floors: 3 }],
      projects: [
        { id: 'z', name: 'Зет', slug: 'zz', address: 'ул. Лесная, 1', locality: 'Округ г. о., Посёлок', feed: {}, seo: { okrug: 'Округ' } },
      ],
      company: { brand: 'Окоём', legal: { name: 'ООО «Окоём»' }, phone: '+7 (495) 000-00-00' },
    };
    const idx = { lotsOf: () => [u], lotView: () => v, feedDescription: () => 'Концовка.' };
    return feedExpect({ idx, cat, zhks: [] } as never, []);
  };
  it('кухня и жилая — из lotView (экспликация), не из Unit', () => {
    const l = stub('apartment').lots[0]!;
    expect([l.kitchen, l.living]).toEqual([12.5, 25]);
    expect(l.floorsTotal).toBe(3);
  });
  it('floors-total ТХ — уровни дома (LotView.levels), а не этажность блока; так у всех ТХ каталога', async () => {
    expect(stub('townhouse').lots[0]!.floorsTotal).toBe(2);
    const data = await loadData();
    for (const th of exp.lots.filter((x) => x.kind === 'townhouse'))
      expect(th.floorsTotal, th.id).toBe(data.idx.lotView(th.id, data.cat).levels);
    // населённый пункт — хвост locality, когда feed.locality нет
    expect(stub('apartment').lots[0]!.locality).toBe('Посёлок');
  });
});

describe('feeds-assert: сотки участка — округление до сотых (ревью r3·10.11, мутант F4)', () => {
  it('sot: м² → сотки с запятой, round, а не floor', () => {
    expect(sot(308)).toBe('3,08');
    expect(sot(308.6)).toBe('3,09'); // floor дал бы 3,08
    expect(sot(312.4)).toBe('3,12');
    expect(sot(1000)).toBe('10');
  });
});

describe('feeds-assert: правила SPEC 1.4 своей копией (ревью data r1 spec)', () => {
  const at = (f: string) => `/feeds/${f}-realty.xml`;
  const desc = (list: string[]) => list.filter((e) => e.startsWith('[feed-desc]'));
  it('tailRules: кадры ИИ — «Изображения — визуализация.»; солнце < 1 ч словами; дата с «года»', () => {
    const e = { ai: new Set(['sosnovaya-gryada-fasad']) };
    const ok = `Продавец — ООО «СЗ». Дом введён в эксплуатацию 20 декабря 2022 года. ${AI_NOTE}`;
    expect(tailRules(ok, ['/_astro/sosnovaya-gryada-fasad.TfX_UQFE.jpg'], e)).toEqual([]);
    expect(tailRules(ok.replace(AI_NOTE, ''), ['/_astro/sosnovaya-gryada-fasad.TfX_UQFE.jpg'], e)).toEqual([
      `кадры ИИ без «${AI_NOTE}» (D137 п. 7, ч. 7 ст. 28)`,
    ]);
    expect(tailRules(ok.replace(AI_NOTE, ''), ['/_astro/sosnovaya-gryada-dvor.x.jpg'], e)).toEqual([]); // кадр не ИИ
    expect(tailRules(ok.replace(' года', ''), [], e)).toEqual(['дата словами без «года» (D135: «1 ноября 2026 года»)']);
    expect(tailRules('Цена на 1 ноября 2026 г., не оферта.', [], e)).toEqual(['дата словами без «года» (D135: «1 ноября 2026 года»)']);
    expect(sunLine(0.49)).toBe('Без прямого солнца в марте');
    expect(sunLine(0.5)).toBe('Меньше 1 ч солнца в марте');
    expect(sunLine(0.99)).toBe('Меньше 1 ч солнца в марте');
    expect(sunLine(1)).toBeNull();
    expect(tailRules('Кв. 0 ч солнца в марте.', [], e, 0.2)).toEqual(['солнце < 1 ч без «Без прямого солнца в марте» (D134 п. 12)']);
    expect(tailRules('Кв. Меньше 1 ч солнца в марте.', [], e, 0.7)).toEqual([]);
    expect(tailRules('Кв. 0,7 ч солнца в марте.', [], e, 0.7)).toEqual(['солнце < 1 ч без «Меньше 1 ч солнца в марте» (D134 п. 12)']);
    // ветка не «солнце» (sun = null) — строку не ждём, но «0 ч» цифрами — ✗ всегда
    expect(tailRules('Кв. 0 ч солнца в марте.', [], e)).toEqual(['«0 ч солнца в марте» — меньше часа словами (D134 п. 12)']);
    expect(tailRules('Кв. 0,7 ч солнца в марте.', [], e)).toEqual(['«0 ч солнца в марте» — меньше часа словами (D134 п. 12)']);
    expect(tailRules('Кв. 10,5 ч солнца в марте.', [], e)).toEqual([]);
  });
  it('фид: кадры ИИ сданного ЖК без раскрытия — одна строка на фид с числом офферов; строящиеся — с раскрытием', () => {
    const ai = exp.ai;
    try {
      exp.ai = new Set(['sosnovaya-gryada-1', 'tihiy-zaton-1']);
      const sg = exp.lots.filter((l) => l.zhk === 'sg').map((l) => l.id);
      // data (D137 п. 7) уже пишет концовку у всех ЖК с ИИ-кадрами — у СГ её снимаем, ТЗ остаётся с раскрытием
      const noAi = (f: Files, rel: string, offer: RegExp) =>
        (f[rel] = String(f[rel]).replace(offer, (o) => o.replaceAll(` ${AI_NOTE}`, '').replaceAll(AI_NOTE, '')));
      const strip = (f: Files) => {
        noAi(f, YRL, /<offer internal-id="sg-[^"]*">[\s\S]*?<\/offer>/g);
        noAi(f, YML, /<offer id="zhk-sg">[\s\S]*?<\/offer>/g);
      };
      // концовка без ИИ ≠ feedDescription() — своё правило у каждого оффера; здесь — строка правила ИИ на фид
      expect(desc(gate(strip).errors).filter((e) => e.includes('кадры ИИ'))).toEqual([
        `[feed-desc] ${at('yrl')}: кадры ИИ без «${AI_NOTE}» (D137 п. 7, ч. 7 ст. 28): офферов ${sg.length} (${sg.slice(0, 3).join(', ')} …)`,
        `[feed-desc] ${at('yml')}: кадры ИИ без «${AI_NOTE}» (D137 п. 7, ч. 7 ст. 28): офферов 1 (zhk-sg)`,
      ]);
    } finally {
      exp.ai = ai;
    }
  });
  it('фид: дата без «года» и «0 ч солнца» в одном оффере — по строке на правило', () => {
    // после ревью data r1 (инсоляция ≥ 2 ч у всех квартир) лотов с солнцем < 0,5 ч в каталоге нет — часы задаём образцу
    const l = exp.lots.find((x) => x.sun !== null)!;
    const sun = l.sun;
    try {
      l.sun = 0.2;
      const r = gate((f) =>
        edit(
          f,
          YRL,
          new RegExp(
            `(<offer internal-id="${l.id}">[\\s\\S]*?)(?:Без прямого солнца|Меньше 1 ч солнца|\\d+(?:,\\d+)? ч солнца) в марте([\\s\\S]*?) года`,
          ),
          '$10 ч солнца в марте$2',
        ),
      );
      // одна строка на правило по фиду (концовку ≠ feedDescription() сверяет своё правило — у оффера)
      expect(desc(r.errors).filter((e) => e.startsWith(`[feed-desc] ${at('yrl')}:`))).toEqual([
        `[feed-desc] ${at('yrl')}: солнце < 1 ч без «Без прямого солнца в марте» (D134 п. 12): офферов 1 (${l.id})`,
        `[feed-desc] ${at('yrl')}: дата словами без «года» (D135: «1 ноября 2026 года»): офферов 1 (${l.id})`,
      ]);
    } finally {
      l.sun = sun;
    }
  });
});
