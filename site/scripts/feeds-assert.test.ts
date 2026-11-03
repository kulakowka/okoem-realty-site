// feeds-assert на настоящем каталоге (627 свободных лотов): образцовые YRL и YML проходят, каждая поломка — свой код.
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { writeSite } from '../seo/fixtures/mini-site.mjs';
import { feedFiles } from '../seo/fixtures/feeds-sample.mjs';
import { SITE_DIR, baseContext, loadData } from './seo-assert.mjs';
import { categoryOf, feedExpect, run, sampleParams } from './feeds-assert.mjs';

type Files = Record<string, string | Buffer>;
type Exp = ReturnType<typeof feedExpect>;
let exp: Exp;
let base: Files;
const dirs: string[] = [];
beforeAll(async () => {
  const landings = JSON.parse(readFileSync(join(SITE_DIR, 'seo/landings.json'), 'utf8')).pages;
  exp = feedExpect(await loadData(), landings);
  base = feedFiles(exp);
});
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function gate(mut?: (f: Files) => void, o: Parameters<typeof baseContext>[0] = {}, profile = 'realty') {
  const files = { ...base };
  mut?.(files);
  const dist = writeSite(files);
  dirs.push(dist);
  return run(baseContext({ dist, ...o }), { profile, exp });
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
      edit(f, YML, '<picture>https://localhost/_astro/tz-4.jpg</picture>', '');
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
