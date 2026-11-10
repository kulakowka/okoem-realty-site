// Самопроверка фидов spec.ts — таблица «поломка → ошибка» на каждое правило (ревью data r2: удаление любого из 12
// правил не ловил ни один тест). Таблицы — свои, не из spec.ts: удалённое правило, ослабленная проверка или req,
// ставший необязательным, валят свою строку; покрытие YRL_OFFER и YML_VALUES сверяется по именам.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../../lib/legend.ts';
import { loadCatalog } from '../../../lib/catalog/load.ts';
import { PROJECT_IDS } from '../../../types/catalog.ts';
import { FEED_FRAMES, forbiddenInYml, yml, yrl, type FeedCtx } from './feeds.ts';
import { DESCRIPTION_MAX, YML_PICTURES_MAX, YML_VALUES, YRL_NS, YRL_OFFER, checkYml, checkYrl } from './spec.ts';
import { child, kids, parse, serialize, text, x, type XNode } from './xml.ts';

const SITE = 'https://okoem.example';
const cat = loadCatalog(legendAt(ANCHOR));
const ctx: FeedCtx = {
  cat,
  site: SITE,
  demo: true,
  pictures: Object.fromEntries(PROJECT_IDS.map((z) => [z, FEED_FRAMES.map((k) => `/_astro/${z}-${k}.jpg`)])),
  isPublished: () => true,
};

/** Первый узел по предикату (в глубину, сам узел — тоже) заменить на f(узел): null — удалить, массив — несколько */
function edit(root: XNode, match: (n: XNode) => boolean, f: (n: XNode) => XNode | XNode[] | null): XNode {
  let done = false;
  const walk = (n: XNode): XNode[] => {
    if (!done && match(n)) {
      done = true;
      const r = f(n);
      return r === null ? [] : Array.isArray(r) ? r : [r];
    }
    return [{ ...n, children: n.children.flatMap((c): (XNode | string)[] => (typeof c === 'string' ? [c] : walk(c))) }];
  };
  const [out] = walk(root);
  if (!done || !out) throw new Error('edit: узел не найден');
  return out;
}
const tag = (name: string) => (n: XNode) => n.name === name;
const setText = (v: string) => (n: XNode) => ({ ...n, children: [v] });
const drop = () => null;
const twice = (n: XNode) => [n, n];
const offerId = (id: string) => (n: XNode) => n.name === 'offer' && (n.attrs.id === id || n.attrs['internal-id'] === id);
/** Поправка внутри оффера: тег (первый) → f */
const inOffer = (root: XNode, id: string, name: string, f: (n: XNode) => XNode | XNode[] | null) =>
  edit(root, offerId(id), (o) => edit(o, (n) => n !== o && n.name === name, f));
/** Оффер без всех детей-тегов `name` */
const without = (root: XNode, id: string, name: string) =>
  edit(root, offerId(id), (o) => ({ ...o, children: o.children.filter((c) => typeof c === 'string' || c.name !== name) }));

// ── YRL: мини-фид из трёх офферов разных веток — квартира строящаяся, ТХ сданный, студия ──

const full = parse(yrl(ctx));
const pick = (id: string) => kids(full, 'offer').find((o) => o.attrs['internal-id'] === id)!;
const A = 'tz-k4-118'; // квартира, unfinished, rooms
const T = 'sg-t2-1'; // таунхаус, hand-over, lot-area
const S = kids(full, 'offer').find((o) => child(o, 'studio'))!.attrs['internal-id']!; // студия
const base = x('realty-feed', { xmlns: YRL_NS }, child(full, 'generation-date')!, [A, T, S].map(pick));
const yrlErrors = (root: XNode) => checkYrl(serialize(root));
const big = 'а'.repeat(DESCRIPTION_MAX + 1);

/** Значение не по формату: [тег, оффер, поломка] → «<тег> = … не по формату» */
const YRL_FORMAT: Record<string, [id: string, f: (o: XNode) => XNode]> = {
  type: [A, (o) => edit(o, tag('type'), setText('аренда'))],
  'property-type': [A, (o) => edit(o, tag('property-type'), setText('нежилая'))],
  category: [A, (o) => edit(o, tag('category'), setText('дом'))],
  url: [A, (o) => edit(o, (n) => n.name === 'url' && n !== o, setText('http://okoem.example/x/'))],
  'creation-date': [A, (o) => edit(o, tag('creation-date'), setText('2026-11-01'))],
  'last-update-date': [A, (o) => edit(o, tag('last-update-date'), setText('2026-11-01T10:00:00Z'))],
  location: [A, (o) => edit(o, tag('locality-name'), drop)],
  'sales-agent': [A, (o) => edit(o, tag('phone'), setText('84950000000'))],
  'deal-status': [A, (o) => edit(o, tag('deal-status'), setText('ДДУ'))],
  price: [A, (o) => edit(o, tag('currency'), setText('USD'))],
  area: [A, (o) => edit(o, tag('area'), (n) => edit(n, tag('unit'), setText('м2')))],
  'living-space': [A, (o) => edit(o, tag('living-space'), (n) => edit(n, tag('value'), setText('27,6')))],
  'kitchen-space': [A, (o) => edit(o, tag('kitchen-space'), (n) => edit(n, tag('unit'), setText('м²')))],
  'lot-area': [T, (o) => edit(o, tag('lot-area'), (n) => edit(n, tag('unit'), setText('га')))],
  image: [A, (o) => edit(o, (n) => n.name === 'image' && !n.attrs.tag, setText('http://okoem.example/a.jpg'))],
  renovation: [A, (o) => edit(o, tag('renovation'), setText('евроремонт'))],
  description: [A, (o) => edit(o, tag('description'), setText(big))],
  'new-flat': [A, (o) => edit(o, tag('new-flat'), setText('нет'))],
  rooms: [A, (o) => edit(o, tag('rooms'), setText('0'))],
  studio: [S, (o) => edit(o, tag('studio'), setText('нет'))],
  floor: [A, (o) => edit(o, tag('floor'), setText('0'))],
  'floors-total': [A, (o) => edit(o, tag('floors-total'), setText('девять'))],
  'ceiling-height': [A, (o) => edit(o, tag('ceiling-height'), setText('2,9'))],
  'yandex-building-id': [A, (o) => edit(o, tag('yandex-building-id'), setText('нет'))],
  'yandex-house-id': [A, (o) => edit(o, tag('yandex-house-id'), setText('нет'))],
  'building-state': [A, (o) => edit(o, tag('building-state'), setText('ready'))],
  'built-year': [A, (o) => edit(o, tag('built-year'), setText('1999'))],
  'ready-quarter': [A, (o) => edit(o, tag('ready-quarter'), setText('5'))],
};
/** Обязательные: [тег, оффер, где он обязателен] → «нет <тег>» */
const YRL_REQUIRED: [string, string][] = [
  ...['type', 'property-type', 'category', 'url', 'creation-date', 'last-update-date', 'location', 'sales-agent'].map((t) => [t, A]),
  ...['deal-status', 'price', 'area', 'image', 'description', 'floors-total', 'building-name'].map((t) => [t, A]),
  ...['yandex-building-id', 'yandex-house-id', 'building-state', 'built-year'].map((t) => [t, A]),
  ['new-flat', A], // квартира
  ['floor', A],
  ['ready-quarter', A], // unfinished
  ['lot-area', T], // таунхаус
] as [string, string][];
/** Необязательные (или не для этой ветки): удаление — без ошибки */
const YRL_OPTIONAL: [string, string][] = [
  ['living-space', A],
  ['kitchen-space', A],
  ['renovation', A],
  ['ceiling-height', A],
  ['building-section', A],
  ['ready-quarter', T], // hand-over: квартала нет и не нужно
];

describe('spec.ts YRL: каждое правило ловит свою поломку', () => {
  it('база — три оффера (квартира, ТХ, студия) — без ошибок', () => {
    expect(yrlErrors(base)).toEqual([]);
    expect([A, T, S].map((id) => text(child(pick(id), 'category')))).toEqual(['квартира', 'таунхаус', 'квартира']);
  });
  it('таблица покрывает все правила YRL_OFFER (значение или «есть ли»)', () => {
    const covered = new Set([...Object.keys(YRL_FORMAT), ...YRL_REQUIRED.map(([t]) => t), ...YRL_OPTIONAL.map(([t]) => t)]);
    expect(Object.keys(YRL_OFFER).filter((t) => !covered.has(t))).toEqual([]);
    expect(Object.keys(YRL_OFFER).sort()).toEqual([...covered].sort());
  });
  it.each(Object.entries(YRL_FORMAT))('значение <%s> не по формату', (name, [id, f]) => {
    const root = edit(base, offerId(id), f);
    expect(yrlErrors(root)).toContainEqual(expect.stringMatching(new RegExp(`^offer ${id}: <${name}> = .* не по формату$`)));
  });
  it.each(YRL_REQUIRED)('нет обязательного <%s> (%s)', (name, id) => {
    expect(yrlErrors(without(base, id, name))).toContainEqual(`offer ${id}: нет <${name}>`);
  });
  it.each(YRL_OPTIONAL)('без необязательного <%s> (%s) — без ошибок', (name, id) => {
    expect(yrlErrors(without(base, id, name))).toEqual([]);
  });
  it('повтор одиночного тега — ошибка, картинок может быть несколько', () => {
    for (const name of ['price', 'building-section', 'description'])
      expect(yrlErrors(inOffer(base, A, name, twice)), name).toContainEqual(`offer ${A}: <${name}> ×2`);
    const jpegTwice = edit(base, offerId(A), (o) => edit(o, (n) => n.name === 'image' && !n.attrs.tag, twice));
    expect(kids(child(parse(serialize(jpegTwice)), 'offer')!, 'image')).toHaveLength(5);
    expect(yrlErrors(jpegTwice)).toEqual([]);
  });
  it('картинки: план PNG первым и один, затем 2–4 JPEG ЖК (50 §50.10)', () => {
    const jpeg = x('image', null, `${SITE}/_astro/tz-INT1.jpg`);
    const six = inOffer(base, A, 'image', (n) => [n, jpeg, jpeg]); // план + 2 новых + 3 ЖК = 6
    expect(yrlErrors(six)).toContainEqual(`offer ${A}: кадров ЖК после плана 5, нужно 2–4`);
    // кадры, которых нет в манифесте media, эндпоинт отбрасывает молча — один кадр ловит сборка, не только feeds-assert
    const one = edit(base, offerId(A), (o) => ({ ...o, children: o.children.filter((c) => typeof c === 'string' || c.name !== 'image') }));
    const plan = kids(pick(A), 'image')[0]!;
    const withOne = edit(one, offerId(A), (o) => ({ ...o, children: [...o.children, plan, jpeg] }));
    expect(yrlErrors(withOne)).toContainEqual(`offer ${A}: кадров ЖК после плана 1, нужно 2–4`);
    expect(yrlErrors(edit(one, offerId(A), (o) => ({ ...o, children: [...o.children, plan, jpeg, jpeg] })))).toEqual([]);
    expect(yrlErrors(inOffer(base, A, 'image', setText(`${SITE}/plans/tz-x.svg`)))).toContainEqual(`offer ${A}: план — не PNG`);
    const webp = edit(base, offerId(A), (o) => edit(o, (n) => n.name === 'image' && !n.attrs.tag, setText(`${SITE}/_astro/tz.webp`)));
    expect(yrlErrors(webp)).toContainEqual(`offer ${A}: кадр ЖК — не JPEG`);
    const plans = inOffer(base, A, 'image', (n) => [n, n]);
    expect(yrlErrors(plans)).toContainEqual(`offer ${A}: план — один`);
    expect(yrlErrors(inOffer(base, A, 'image', (n) => ({ ...n, attrs: {} })))).toContainEqual(`offer ${A}: первым — <image tag="plan">`);
  });
  it('квартира: ровно один из rooms и studio; ТХ — ни одного', () => {
    expect(yrlErrors(inOffer(base, A, 'rooms', drop))).toContainEqual(`offer ${A}: нужен ровно один из <rooms>, <studio>`);
    expect(yrlErrors(inOffer(base, S, 'studio', (n) => [n, x('rooms', null, 1)]))).toContainEqual(
      `offer ${S}: нужен ровно один из <rooms>, <studio>`,
    );
  });
  it('prod: ID Яндекса ненулевые (10 §10.25) — демо «0» в prod ошибка, вне prod нет', () => {
    const ids = (v: string) =>
      edit(
        edit(base, offerId(A), (o) => edit(o, tag('yandex-building-id'), setText(v))),
        offerId(A),
        (o) => edit(o, tag('yandex-house-id'), setText(v)),
      );
    expect(yrlErrors(base)).toEqual([]);
    expect(checkYrl(serialize(base), { prod: true })).toEqual(
      [A, T, S].flatMap((id) => [
        `offer ${id}: <yandex-building-id> = «0» — в prod нужен ID Яндекса`,
        `offer ${id}: <yandex-house-id> = «0» — в prod нужен ID Яндекса`,
      ]),
    );
    expect(checkYrl(serialize(ids('2051337')), { prod: true }).filter((e) => e.startsWith(`offer ${A}:`))).toEqual([]);
    expect(checkYrl(serialize(ids('012')), { prod: true })).toContainEqual(
      `offer ${A}: <yandex-house-id> = «012» — в prod нужен ID Яндекса`,
    );
  });
  it('корень, xmlns, дата фида, internal-id, лишний тег, координаты', () => {
    expect(yrlErrors({ ...base, name: 'feed' })).toContainEqual('корень <feed>, ждали <realty-feed>');
    expect(yrlErrors({ ...base, attrs: {} })).toContainEqual(`xmlns ≠ ${YRL_NS}`);
    expect(yrlErrors(edit(base, tag('generation-date'), setText('2026-11-01')))).toContainEqual('generation-date: не ISO с +03:00');
    expect(yrlErrors({ ...base, children: [child(base, 'generation-date')!] })).toContainEqual('нет <offer>');
    expect(yrlErrors(edit(base, offerId(T), (o) => ({ ...o, attrs: {} })))).toContainEqual('offer ?: нет internal-id');
    expect(yrlErrors(inOffer(base, A, 'type', (n) => [n, x('commission', null, 2)]))).toContainEqual(`offer ${A}: лишний <commission>`);
    const geo = inOffer(base, A, 'country', (n) => [n, x('latitude', null, '55.9')]);
    expect(yrlErrors(geo)).toContainEqual(`offer ${A}: координаты вне prod`);
    expect(checkYrl(serialize(geo), { coords: true })).toEqual([]);
  });
  it('управляющие символы XML 1.0 — и в тексте, и в атрибутах: serialize бросает, parse и checkYrl — ошибка', () => {
    const bad = edit(base, offerId(A), (o) => ({ ...o, attrs: { 'internal-id': 'a\u0001b' } }));
    expect(() => serialize(bad)).toThrow(/управляющий символ в атрибуте internal-id <offer>/);
    expect(() => serialize(inOffer(base, A, 'type', setText('прод\u000bажа')))).toThrow(/управляющий символ в <type>/);
    // руками собранный XML: самопроверка фида не пропускает то, что отвергнет xmllint
    const xml = serialize(base);
    for (const [from, to, why] of [
      [`internal-id="${A}"`, `internal-id="${A}\u0001"`, /управляющий символ в атрибуте internal-id/],
      [`internal-id="${A}"`, `internal-id="${A}\uFFFE"`, /управляющий символ в атрибуте internal-id/],
      [`internal-id="${A}"`, `internal-id="${A}<"`, /«<» в атрибуте internal-id/],
      ['<type>продажа</type>', '<type>прод\u0008ажа</type>', /управляющий символ около/],
    ] as const) {
      expect(xml).toContain(from);
      expect(checkYrl(xml.replace(from, to)), to).toEqual([expect.stringMatching(why)]);
    }
    // допустимые пробельные \t \n \r в атрибуте — не ошибка
    expect(() => parse(xml.replace(`internal-id="${A}"`, `internal-id="${A}\t"`))).not.toThrow();
  });
});

// ── YML: весь фид (26 офферов) ──

const ymlBase = parse(yml(ctx));
const ymlErrors = (root: XNode) => checkYml(serialize(root), { forbid: forbiddenInYml(SITE) });
const Z = 'zhk-tz';
const G = 'tz-studii';
const P = kids(child(child(ymlBase, 'shop')!, 'offers')!, 'offer').find((o) => /\/planirovki\//.test(text(child(o, 'url')) ?? ''))!.attrs
  .id!;
const paramOf = (name: string) => (n: XNode) => n.name === 'param' && n.attrs.name === name;
/** Значения param не по справке: [имя, оффер с этим param, плохое значение] */
const YML_BAD: Record<string, [id: string, bad: string]> = {
  Конверсия: [Z, 'Звонок'],
  'Тип предложения': [Z, 'Квартира'],
  'Рынок жилья': [Z, 'Новостройка'],
  'Класс жилья': [Z, 'Люкс'],
  'Число этажей': [Z, '7–9'],
  Отделка: [Z, 'Предчистовая'],
  'Число комнат': [G, 'студия'],
  Площадь: [G, '25,4'],
  'Число объявлений': [G, '1.5'],
  Этажи: [P, '1-2'],
};

describe('spec.ts YML: каждое правило ловит свою поломку', () => {
  it('база — фид каталога — без ошибок; в нём оффер ЖК, группа и планировка', () => {
    expect(ymlErrors(ymlBase)).toEqual([]);
    expect(P).toMatch(/^(sg|sl)-/);
  });
  it('корень, дата, магазин, валюта', () => {
    expect(ymlErrors({ ...ymlBase, name: 'yml' })).toContainEqual('корень <yml>, ждали <yml_catalog>');
    expect(ymlErrors({ ...ymlBase, attrs: { date: '2026-11-01 00:05' } })).toContainEqual('yml_catalog@date: не ISO с +03:00');
    expect(
      ymlErrors(
        edit(
          ymlBase,
          (n) => n.name === 'shop',
          (s) => edit(s, (n) => n !== s && n.name === 'name', drop),
        ),
      ),
    ).toContainEqual('shop: нет <name>');
    expect(ymlErrors(edit(ymlBase, tag('company'), drop))).toContainEqual('shop: нет <company>');
    expect(
      ymlErrors(
        edit(
          ymlBase,
          (n) => n.name === 'shop',
          (s) => edit(s, (n) => n !== s && n.name === 'url', setText('http://x/')),
        ),
      ),
    ).toContainEqual('shop/url: не https');
    expect(ymlErrors(edit(ymlBase, tag('currency'), (n) => ({ ...n, attrs: { id: 'RUR', rate: '2' } })))).toContainEqual(
      'currencies: нет RUR rate="1"',
    );
    expect(ymlErrors(edit(ymlBase, tag('offers'), (n) => ({ ...n, children: [] })))).toContainEqual('нет <offer>');
  });
  it('категории и сеты: id, родитель, повтор, name и url сета', () => {
    expect(ymlErrors(edit(ymlBase, tag('category'), (n) => ({ ...n, attrs: { id: 'a' } })))).toContainEqual(
      'category id «a»: не целое или повтор',
    );
    expect(
      ymlErrors(
        edit(
          ymlBase,
          (n) => n.name === 'category' && n.attrs.id === '10',
          (n) => ({ ...n, attrs: { id: '10', parentId: '99' } }),
        ),
      ),
    ).toContainEqual('category 10: нет родителя');
    expect(
      ymlErrors(
        edit(
          ymlBase,
          (n) => n.name === 'set' && n.attrs.id === 'sl',
          (n) => ({ ...n, attrs: { id: 'sg' } }),
        ),
      ),
    ).toContainEqual('set id «sg»: пусто или повтор');
    expect(
      ymlErrors(
        edit(
          ymlBase,
          (n) => n.name === 'set' && n.attrs.id === 'tz',
          (s) => edit(s, (n) => n !== s && n.name === 'url', drop),
        ),
      ),
    ).toContainEqual('set tz: нужны <name> и https <url>');
  });
  it.each(['name', 'url', 'price', 'currencyId', 'categoryId', 'set-ids', 'description'])('у оффера ровно один <%s>', (name) => {
    expect(ymlErrors(inOffer(ymlBase, G, name, drop))).toContainEqual(`offer ${G}: <${name}> ×0, нужен 1`);
    expect(ymlErrors(inOffer(ymlBase, G, name, twice))).toContainEqual(`offer ${G}: <${name}> ×2, нужен 1`);
  });
  it('оффер: id, лишний тег, url, price, currencyId, description, картинки, set-ids', () => {
    expect(ymlErrors(edit(ymlBase, offerId(G), (o) => ({ ...o, attrs: { id: 'TZ_studii' } })))).toContainEqual(
      'offer TZ_studii: id пустой, не [a-z0-9-] или повтор',
    );
    expect(ymlErrors(inOffer(ymlBase, G, 'name', (n) => [n, x('vendor', null, 'Окоём')]))).toContainEqual(`offer ${G}: лишний <vendor>`);
    expect(ymlErrors(inOffer(ymlBase, G, 'url', setText('http://okoem.example/zhk/')))).toContainEqual(`offer ${G}: url не https`);
    expect(ymlErrors(inOffer(ymlBase, G, 'price', setText('1.5')))).toContainEqual(
      `offer ${G}: <price> — целое, from="true" или без атрибута`,
    );
    expect(ymlErrors(inOffer(ymlBase, G, 'price', (n) => ({ ...n, attrs: { from: 'false' } })))).toContainEqual(
      `offer ${G}: <price> — целое, from="true" или без атрибута`,
    );
    expect(ymlErrors(inOffer(ymlBase, G, 'currencyId', setText('RUB')))).toContainEqual(`offer ${G}: currencyId ≠ RUR`);
    expect(ymlErrors(inOffer(ymlBase, G, 'description', setText(big)))).toContainEqual(
      `offer ${G}: description пусто или > ${DESCRIPTION_MAX}`,
    );
    expect(ymlErrors(inOffer(ymlBase, G, 'picture', drop))).toContainEqual(`offer ${G}: picture 0 (1–${YML_PICTURES_MAX})`);
    const pic = (i: number) => x('picture', null, `${SITE}/_astro/tz-x${i}.jpg`);
    const eleven = inOffer(ymlBase, Z, 'picture', (n) => [n, ...Array.from({ length: YML_PICTURES_MAX }, (_, i) => pic(i))]);
    expect(ymlErrors(eleven).some((e) => e.startsWith(`offer ${Z}: picture `) && e.includes(`(1–${YML_PICTURES_MAX})`))).toBe(true);
    expect(ymlErrors(inOffer(ymlBase, G, 'picture', setText('http://okoem.example/a.png')))).toContainEqual(`offer ${G}: picture не https`);
    expect(ymlErrors(inOffer(ymlBase, G, 'set-ids', setText('xx')))).toContainEqual(`offer ${G}: set-ids «xx» вне <sets>`);
  });
  it('param: имя из таблицы, непустой, без unit', () => {
    expect(ymlErrors(edit(ymlBase, offerId(G), (o) => edit(o, paramOf('Площадь'), setText(''))))).toContainEqual(
      `offer ${G}: пустой param «Площадь»`,
    );
    expect(
      ymlErrors(edit(ymlBase, offerId(G), (o) => edit(o, paramOf('Площадь'), (n) => ({ ...n, attrs: { name: 'Ипотека' } })))),
    ).toContainEqual(`offer ${G}: param «Ипотека» вне YML_PARAMS`);
  });
  it('таблица значений покрывает YML_VALUES', () => {
    expect(Object.keys(YML_VALUES).sort()).toEqual(Object.keys(YML_BAD).sort());
  });
  it.each(Object.entries(YML_BAD))('param «%s» не по справке', (name, [id, bad]) => {
    const root = edit(ymlBase, offerId(id), (o) => edit(o, paramOf(name), setText(bad)));
    expect(ymlErrors(root)).toContainEqual(`offer ${id}: param «${name}» = «${bad}» — не по справке`);
  });
});
