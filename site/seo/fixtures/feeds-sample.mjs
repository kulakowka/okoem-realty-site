// Образцовые фиды для тестов feeds-assert: YRL realty и YML «Квартиры в ЖК» из ожиданий feedExpect() (данные data),
// плюс файлы dist, на которые они ссылаются (страницы лотов, ЖК, посадочных и планировок, PNG планов, JPEG ЖК).
// Гейт принимает этот вывод без ошибок — образец разметки для pages/feeds/** (data, D92). Числа — из данных.
import { floorsRange } from '../../scripts/feeds-assert.mjs';
import { jpeg, png } from './mini-site.mjs';

const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const el = (name, body, attrs = '') => `<${name}${attrs}>${body}</${name}>`;
const HTML = '<!doctype html><html lang="ru"><head><title>x</title></head><body><main><h1>x</h1></main></body></html>';

const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
/** Голова описания оффера — формат генератора data (pages/feeds/_lib/feeds.ts lotDescription) */
const head = (l) => {
  const where =
    l.kind === 'townhouse'
      ? `участок ${String(Math.round(((l.plot ?? 0) / 100) * 100) / 100).replace('.', ',')} сот., ${lc(l.section)}`
      : `${l.floor}-й этаж из ${l.floors}, ${lc(l.section)}`;
  return `${l.title.replace(' · ', ', ')}, ${where}, ЖК «${l.zhkName}». ${l.view}. ${l.finishText}.`;
};

/** YRL realty: офферы — свободные лоты */
export function yrlXml(exp, { site = 'https://localhost', epoch = '2026-11-01' } = {}) {
  const offers = exp.lots.map((l) => {
    const rooms = l.kind === 'townhouse' ? '' : l.studio ? el('studio', '1') : el('rooms', l.roomsLegal);
    const year = l.readyQuarter.slice(0, 4);
    const q = Number(l.readyQuarter.slice(-1));
    return el(
      'offer',
      [
        el('type', 'продажа'),
        el('property-type', 'жилая'),
        el('category', l.kind === 'townhouse' ? 'таунхаус' : 'квартира'),
        el('url', `${site}${l.url}`),
        // даты — yrlDates() data (D136); без неё — старт продаж и updatedAt (дата, равная эпохе, — время фида 00:05)
        el('creation-date', l.dates?.creation ?? `${l.salesStart ?? '2026-01-15'}T10:00:00+03:00`),
        el(
          'last-update-date',
          l.dates?.lastUpdate ?? `${l.updatedAt.slice(0, 10)}T${l.updatedAt.slice(0, 10) === epoch ? '00:05' : '10:00'}:00+03:00`,
        ),
        el(
          'location',
          el('country', 'Россия') +
            el('region', 'Московская область') +
            (l.district ? el('district', x(l.district)) : '') +
            el('locality-name', x(l.locality ?? 'Пестово')) +
            el('address', x(l.address ?? 'Адрес ЖК')),
        ),
        // продавец — застройщик очереди (50 §50.10), телефон — company.phone; url — сайт (как у генератора data: у всех
        // 627 офферов настоящего фида)
        el(
          'sales-agent',
          el('phone', exp.company?.phone ?? '+74950000000') +
            el('category', 'застройщик') +
            el('organization', x(l.organization ?? 'ООО «СЗ»')) +
            el('url', `${site}/`),
        ),
        el('deal-status', l.dealStatus),
        el('price', el('value', l.price) + el('currency', 'RUB')),
        el('area', el('value', l.area) + el('unit', 'кв. м')),
        l.living != null ? el('living-space', el('value', l.living) + el('unit', 'кв. м')) : '',
        l.kitchen != null ? el('kitchen-space', el('value', l.kitchen) + el('unit', 'кв. м')) : '',
        rooms,
        l.kind === 'townhouse' ? el('lot-area', el('value', l.plot ?? 1) + el('unit', 'сотка')) : el('new-flat', 'да'),
        l.kind === 'townhouse' ? '' : el('floor', l.floor),
        l.floorsTotal ? el('floors-total', l.floorsTotal) : '',
        l.ceiling ? el('ceiling-height', l.ceiling) : '',
        l.renovation ? el('renovation', l.renovation) : '',
        el('building-name', x(l.zhkName)),
        el('building-section', x(l.section)),
        el('yandex-building-id', l.yandexBuildingId),
        el('yandex-house-id', l.yandexHouseId),
        el('building-state', l.buildingState),
        el('built-year', l.builtYear ?? year) + (l.buildingState === 'hand-over' ? '' : el('ready-quarter', q)),
        el('image', `${site}${l.png}`, ' tag="plan"'),
        el('image', `${site}/_astro/${l.slug}-1.jpg`), // кадры своего ЖК: /_astro/{slug ЖК}-…
        el('image', `${site}/_astro/${l.slug}-2.jpg`),
        // как lotDescription() генератора data: «{заголовок D21 через запятую}, {этаж из N | участок S сот.}, {корпус},
        // ЖК «…». {вид}. {отделка}.» + концовка feedDescription() обычными пробелами
        el('description', x(`${head(l)} ${l.description}`)),
      ].join(''),
      ` internal-id="${l.id}"`,
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<realty-feed xmlns="http://webmaster.yandex.ru/schemas/feed/realty/2010-06">${el('generation-date', `${epoch}T00:05:00+03:00`)}${offers.join('\n')}</realty-feed>\n`;
}

/** YML «Квартиры в ЖК»: оффер ЖК, строки-группы и строки-планировки */
export function ymlXml(exp, { site = 'https://localhost', epoch = '2026-11-01' } = {}) {
  const param = (n, v) => el('param', x(v), ` name="${n}"`);
  const cats =
    [['1', 'Квартира'], ['10', 'Студия', '1'], ['11', '1-комнатная', '1'], ['12', '2-комнатная', '1'], ['13', '3-комнатная', '1'], ['14', '4-комнатная и более', '1'], ['2', 'Таунхаус'], ['101', 'Жилой комплекс']] // prettier-ignore
      .map(([id, n, p]) => el('category', n, ` id="${id}"${p ? ` parentId="${p}"` : ''}`))
      .join('');
  const sets = [
    el('set', el('name', 'Жилые комплексы') + el('url', `${site}/zhk/`), ' id="zhk"'),
    ...exp.zhks.map((z) => el('set', el('name', x(`ЖК «${z.name}»`)) + el('url', `${site}/zhk/${z.slug}/`), ` id="${z.id}"`)),
  ].join('');
  const offers = exp.yml.map((w) => {
    const common = [
      el(
        'name',
        x(
          w.kind === 'zhk'
            ? 'ЖК'
            : w.kind === 'group'
              ? `${w.id} в ЖК «${w.zhkName}»`
              : `Планировка, ${w.areaNominal} м² в ЖК «${w.zhkName}»`,
        ),
      ),
      el('url', `${site}${w.url}`),
      el('price', w.price, ' from="true"'),
      el('currencyId', 'RUR'),
    ];
    const from = (Math.ceil(w.price / 1e5) / 10).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
    const facts = `Факты: ${w.count} в продаже от ${from} млн ₽ на 1 ноября 2026 года.`;
    const tail = [el('description', x(`${facts} ${exp.descZhk(w.zhk)}`)), param('Конверсия', '1'), param('Тип предложения', 'Продажа')];
    if (w.kind === 'zhk')
      return el(
        'offer',
        [
          ...common,
          el('categoryId', '101'),
          el('set-ids', 'zhk'),
          ...[1, 2, 3, 4].map((i) => el('picture', `${site}/_astro/${w.slug}-${i}.jpg`)),
          ...tail,
          ...[['Рынок жилья', 'Первичный'], ['Класс жилья', w.params['Класс жилья']], ['Адрес', `Московская область, ${[...w.address].reverse().join(', ')}`], ['Число этажей', w.params['Число этажей']], ['Сайт застройщика', `${site}/`], ['Отделка', w.params.Отделка]].map(([n, v]) => param(n, v)), // prettier-ignore
        ].join(''),
        ` id="${w.id}"`,
      );
    const floors = w.floors ? floorsRange(w.floors) : '1';
    const rows =
      w.kind === 'group'
        ? [
            ['Число комнат', String(w.rooms)],
            ['Площадь', String(w.areaMin)],
          ]
        : [
            ['Площадь', String(w.areaNominal)],
            ['Число комнат', String(w.rooms)],
            ['Этажи', floors],
          ];
    return el(
      'offer',
      [
        ...common,
        el('categoryId', w.category),
        el('set-ids', w.zhk),
        el('picture', `${site}${w.png}`),
        ...tail,
        ...rows.map(([n, v]) => param(n, v)),
        param('Число объявлений', w.count),
      ].join(''),
      ` id="${w.id}"`,
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<yml_catalog date="${epoch}T00:05:00+03:00"><shop>${el('name', x(exp.company?.brand ?? 'Окоём'))}${el('company', x(exp.company?.legal ?? 'ООО «ГК «Окоём»»'))}${el('url', `${site}/`)}<currencies><currency id="RUR" rate="1"/></currencies><categories>${cats}</categories><sets>${sets}</sets><offers>${offers.join('\n')}</offers></shop></yml_catalog>\n`;
}

/** Файлы dist под фиды: страницы (HTML-заглушки), PNG планов 2000 px, JPEG ЖК 1440 px */
export function feedFiles(exp, { site = 'https://localhost' } = {}) {
  /** @type {Record<string, string | Buffer>} */
  const files = { 'feeds/yrl-realty.xml': yrlXml(exp, { site }), 'feeds/yml-realty.xml': ymlXml(exp, { site }) };
  const pagesOf = [...exp.lots.map((l) => l.url), ...exp.yml.map((w) => w.url)];
  for (const u of pagesOf) files[`${u.slice(1)}index.html`] = HTML;
  // T05 строки-группы: name оффера = H1 страницы «{h1} в {Z}» (50 §50.10)
  for (const w of exp.yml.filter((r) => r.kind === 'group'))
    files[`${w.url.slice(1)}index.html`] = HTML.replace(
      '<h1>x</h1>',
      `<h1><span class="main">${w.id}</span> <span class="rest">в ЖК «${x(w.zhkName)}»</span></h1>`,
    );
  const plan = png(2000, 1400);
  for (const p of new Set([...exp.lots.map((l) => l.png), ...exp.yml.map((w) => w.png).filter(Boolean)])) files[p.slice(1)] = plan;
  const shot = jpeg(1440, 960);
  for (const z of exp.zhks) for (const i of [1, 2, 3, 4]) files[`_astro/${z.slug}-${i}.jpg`] = shot;
  return files;
}
