// Конвейер текстов: Markdown-подмножество, токены, ссылки-ключи, секции ЖК, словари данных.
import { describe, expect, it } from 'vitest';
import { LONG_CELL, htmlText, mdToHtml, upLinks } from './md.ts';
import { fill, n, t, tokenKeys, type Dict } from './tokens.ts';
import { publishedOrParent, renderMd, resolveRef, splitLead, wordsOf } from './render.ts';
import { splitSections, facetPageId } from './texts.ts';
import { companyTokens, landingTokens, listText, zhkTokens } from './dict.ts';
import { nowrapCodes } from './typo.ts';
import { ZHK_SECTIONS } from './schema.ts';

const md = (src: string) => mdToHtml(src, { source: 'тест', link: (r) => `/x/${r.slice(1)}/` });

describe('mdToHtml', () => {
  it('абзацы, списки, подзаголовки, ссылки, полужирный', () => {
    expect(md('Раз\nдва.\n\nТри.')).toBe('<p>Раз два.</p><p>Три.</p>');
    expect(md('- один\n- два')).toBe('<ul><li>один</li><li>два</li></ul>');
    expect(md('### Заголовок\n\nТекст')).toBe('<h3>Заголовок</h3><p>Текст</p>');
    expect(md('См. [каталог](@kvartiry) и **важное**')).toBe('<p>См. <a href="/x/kvartiry/">каталог</a> и <strong>важное</strong></p>');
  });
  it('экранирует HTML и пропускает токены', () => {
    expect(md('a < b & {zhk.name}')).toBe('<p>a &lt; b &amp; {zhk.name}</p>');
  });
  it('ошибки разметки — сборка падает', () => {
    expect(() => md('## H2')).toThrow(/только «### »/);
    expect(() => md('Текст\n- пункт')).toThrow(/смешаны/);
    expect(() => md('[незакрытая ссылка')).toThrow(/незакрытая/);
    expect(() => md('### Раз\nдва')).toThrow(/отдельным блоком/);
  });
  it('таблица: подпись последней строкой или отдельным блоком — имя таблицы', () => {
    const tail = md('| ЖК | Тариф |\n|---|---|\n| Яр | 65 |\n: Тарифы');
    const block = md('| ЖК    | Тариф |\n| ----- | ----- |\n| Яр    | 65    |\n\n: Тарифы\n\nТекст.');
    expect(block).toBe(`${tail}<p>Текст.</p>`);
    expect(tail).toContain('<figcaption id="tablica-1" class="prose__cap">Тарифы</figcaption>');
    expect(tail).toContain('<th scope="row" role="rowheader">Яр</th><td role="cell">65</td>');
    expect(() => md('| a | b |\n|---|---|\n| 1 | 2 |')).toThrow(/нет подписи/);
    expect(() => md('| a | b |\n|---|---|\n| 1 |\n: П')).toThrow(/не 2 ячеек/);
  });
  it('числовой столбец `|---:|` — prose__num у шапки и ячеек; первый столбец числовым не бывает', () => {
    const t = md('| ЖК | Потолки | Класс |\n|---|---:|---|\n| Яр | 3,1 м | бизнес |\n: Т');
    expect(t).toContain('<th scope="col" class="prose__num" role="columnheader">Потолки</th>');
    expect(t).toContain('<td class="prose__num" role="cell"><span class="prose__lbl" aria-hidden="true">Потолки</span> 3,1 м</td>');
    expect(t).toContain('<td role="cell"><span class="prose__lbl" aria-hidden="true">Класс</span> бизнес</td>');
    expect(() => md('| a | b |\n|---:|---|\n| 1 | 2 |\n: Т')).toThrow(/первый столбец/);
  });
  it('«Содержание ↑» — перед каждым разделом, кроме первого; ссылка на #main', () => {
    const html = '<p>а</p><h2 id="razdel-1">Раз</h2><p>б</p><h2 id="razdel-2">Два</h2><h2 id="razdel-3">Три</h2>';
    const out = upLinks(html, '/s.svg#chevron-down');
    expect(out.match(/class="prose__up" href="#main"/g)).toHaveLength(2);
    expect(out.indexOf('prose__up')).toBeGreaterThan(out.indexOf('razdel-1'));
    expect(out).toContain('<use href="/s.svg#chevron-down"></use></svg></a><h2 id="razdel-2">');
  });
  it('`код` — без разбора разметки внутри; незакрытый — ошибка', () => {
    expect(md('Ключи `_ym_*` и `fav.v1`')).toBe('<p>Ключи <code>_ym_*</code> и <code>fav.v1</code></p>');
    expect(() => md('Ключ `fav.v1')).toThrow(/незакрытая/);
  });
  it('ссылка с атрибутами (внешняя): атрибуты после href, HTML после подписи', () => {
    const ext = mdToHtml('[автор](@author)', {
      source: 'тест',
      link: () => ({
        href: 'https://example.org/',
        attrs: ' rel="noopener" target="_blank"',
        after: '<span class="vh"> (новая вкладка)</span>',
      }),
    });
    expect(ext).toBe(
      '<p><a href="https://example.org/" rel="noopener" target="_blank">автор<span class="vh"> (новая вкладка)</span></a></p>',
    );
    expect(htmlText(ext)).toBe('автор');
  });
  it('таблица-карточка: роли таблицы, подпись столбца в ячейке — только при > 2 столбцах', () => {
    const o = { source: 'тест', link: (r: string) => r };
    const three = mdToHtml('| Ключ | Зачем | Срок |\n|---|---|---|\n| а | б | в |\n: Т', o);
    expect(three).toContain('<table role="table" aria-labelledby="tablica-1"><thead role="rowgroup"><tr role="row">');
    expect(three).toContain(
      '<th scope="row" role="rowheader">а</th><td role="cell"><span class="prose__lbl" aria-hidden="true">Зачем</span> б</td>',
    );
    // не прокручивается — без области с фокусом: нет лишней остановки Tab (2.4.11)
    expect(three).toContain('<div class="prose__table"><table');
    expect(three).not.toMatch(/tabindex/);
    const two = mdToHtml('| Сведения | Значение |\n|---|---|\n| а | б |\n: Т', o);
    expect(two).toContain('<td role="cell">б</td>');
    // значение длиннее LONG_CELL (адрес ссылки не в счёт) — карточка в один столбец полей
    const long = mdToHtml(`| Цель | Основание | Срок |\n|---|---|---|\n| а | ${'б'.repeat(LONG_CELL + 1)} | в |\n: Т`, o);
    expect(long).toContain('<div class="prose__table prose__table--long"><table');
    const link = mdToHtml(`| Цель | Основание | Срок |\n|---|---|---|\n| а | [б](${'x'.repeat(80)}) | в |\n: Т`, o);
    expect(link).toContain('<div class="prose__table"><table');
  });
  it('версии «до / после даты» (D83): `:::before {token}` — атрибут у блока, без текста — ошибка', () => {
    expect(md(':::before {offer.endIso}\nДо конца.\n\n:::after {offer.endIso}\n- после')).toBe(
      '<p data-before="{offer.endIso}">До конца.</p><ul data-after="{offer.endIso}"><li>после</li></ul>',
    );
    expect(() => md(':::before {offer.endIso}')).toThrow(/без текста/);
    // prettier отделяет директиву перед списком пустой строкой — она относится к следующему блоку
    expect(md(':::before {x}\n\n- а\n- б')).toBe('<ul data-before="{x}"><li>а</li><li>б</li></ul>');
    expect(md(':::before 2026')).toBe('<p>:::before 2026</p>'); // не токен — обычный текст
  });
  it('ссылка без адреса (null) — подпись без <a>', () => {
    expect(mdToHtml('[автору демо](@author)', { source: 'тест', link: () => null })).toBe('<p>автору демо</p>');
    expect(renderMd('[автору демо](@author)', {}, 'тест').html).toBe('<p>автору демо</p>');
    expect(renderMd('[автору](@author)', {}, 'тест', { author: { href: 'https://a.example', attrs: ' target="_blank"' } }).html).toBe(
      '<p><a href="https://a.example" target="_blank">автору</a></p>',
    );
  });
  it('htmlText — видимый текст без тегов и word joiner', () => {
    expect(htmlText('<p>6\u2060–\u20609 этажей</p><ul><li>а&amp;б</li></ul>')).toBe('6–9 этажей а&б');
  });
});

describe('fill', () => {
  const dict: Dict = {
    'zhk.name': t('Тихий затон'),
    'zhk.buildings': n(6),
    'company.sales.bookingHours': n(72),
    cap: { text: '18 750 000 ₽', html: '<span data-price="18750000">18,75 млн ₽</span>' },
  };
  it('значения, формы, строчная первая буква, HTML-значение', () => {
    expect(fill('{zhk.name}', dict, 'т')).toBe('Тихий затон');
    expect(fill('{zhk.name:lc}', dict, 'т')).toBe('тихий затон');
    expect(fill('{zhk.buildings|корпус,корпуса,корпусов}', dict, 'т')).toBe('6 корпусов');
    expect(fill('{company.sales.bookingHours|час,часа,часов}', dict, 'т')).toBe('72 часа');
    expect(fill('до {cap}', dict, 'т')).toBe('до <span data-price="18750000">18,75 млн ₽</span>');
  });
  it('неизвестный ключ, формы у нечисла, модификатор у HTML — ошибка', () => {
    expect(() => fill('{zhk.nope}', dict, 'т')).toThrow(/неизвестный токен \{zhk\.nope\}/);
    expect(() => fill('{zhk.name|а,б,в}', dict, 'т')).toThrow(/формы у нечисла/);
    expect(() => fill('{cap:lc}', dict, 'т')).toThrow(/модификатор/);
    expect(() => fill('{zhk.buildings|а,б}', dict, 'т')).toThrow(/три через запятую/);
  });
  it('разряды — от 5 знаков (70 §70.17)', () => {
    expect(n(1121).text).toBe('1121');
    expect(n(100000).text).toBe('100\u202f000');
  });
  it('tokenKeys', () => {
    expect(tokenKeys('{a.b} и {c|x,y,z} и {d:lc}')).toEqual(['a.b', 'c', 'd']);
  });
});

describe('ссылки-ключи (50 §50.12)', () => {
  it('строит URL через url.*', () => {
    expect(resolveRef('@kvartiry', 'т')).toBe('/kvartiry/');
    expect(resolveRef('@zhk:tz', 'т')).toBe('/zhk/tihiy-zaton/');
    expect(resolveRef('@tip:oy:studii', 'т')).toBe('/zhk/olhovyy-yar/kvartiry/studii/');
    expect(resolveRef('@way:semeynaya-ipoteka#raschet', 'т')).toBe('/kak-kupit/semeynaya-ipoteka/#raschet');
    expect(resolveRef('@faq:18', 'т')).toBe('/faq/#q18');
    expect(resolveRef('@company:o-kompanii#sdannye', 'т')).toBe('/o-kompanii/#sdannye');
  });
  it('неопубликованная посадочная → родитель, якорь цели снимается', () => {
    expect(resolveRef('@tip:sg:s-terrasoy', 'т')).toBe('/zhk/sosnovaya-gryada/kvartiry/');
    expect(resolveRef('@facet:s-otdelkoy', 'т')).toBe('/kvartiry/');
    expect(resolveRef('@townhouses:sg', 'т')).toBe('/zhk/sosnovaya-gryada/kvartiry/');
    expect(publishedOrParent('/zhk/tihiy-zaton/kvartiry/2-komnatnye/')).toEqual({
      path: '/zhk/tihiy-zaton/kvartiry/2-komnatnye/',
      exact: true,
    });
  });
  it('пути руками, чужие якоря и неизвестные ЖК — ошибка', () => {
    expect(() => resolveRef('/kvartiry/', 'т')).toThrow(/только ключом/);
    expect(() => resolveRef('https://example.com', 'т')).toThrow(/только ключом/);
    expect(() => resolveRef('@kvartiry#zzz', 'т')).toThrow(/вне §7\.3 Д/);
    expect(() => resolveRef('@zhk:xx', 'т')).toThrow(/нет ЖК/);
  });
});

describe('renderMd и splitLead', () => {
  it('даты легенды, токены, типограф, слова', () => {
    const r = renderMd('Старт — {{d 2026-11-14}}, в квартале {zhk.buildings|корпус,корпуса,корпусов}.', zhkTokens('tz'), 'т');
    expect(r.html.replace(/[\u00a0\u202f]/g, ' ')).toBe('<p>Старт — 14 ноября 2026, в квартале 6 корпусов.</p>');
    expect(r.html).toContain('в\u00a0квартале'); // типограф: предлог не отрывается
    expect(r.words).toBe(wordsOf(r.text).length);
  });
  it('лид — первый абзац', () => {
    expect(splitLead('<p>а</p><h3>б</h3><p>в</p>')).toEqual({ lead: '<p>а</p>', body: '<h3>б</h3><p>в</p>' });
    expect(splitLead('<ul><li>а</li></ul>')).toEqual({ lead: '', body: '<ul><li>а</li></ul>' });
  });
});

describe('секции ЖК и файлы подборок', () => {
  const body = '## concept\nА\n\n## architecture\nБ\n## yard\nВ\n## finish\nГ\n## service\nД\n';
  it('пять секций в любом порядке', () => {
    expect(splitSections(body, 'т', ZHK_SECTIONS)).toEqual({ concept: 'А', architecture: 'Б', yard: 'В', finish: 'Г', service: 'Д' });
  });
  it('пропуск, повтор и текст до первой секции — ошибка', () => {
    expect(() => splitSections(body.replace('## service\nД\n', ''), 'т', ZHK_SECTIONS)).toThrow(/нет секций service/);
    expect(() => splitSections(`${body}## yard\nЕ`, 'т', ZHK_SECTIONS)).toThrow(/дважды/);
    expect(() => splitSections(`Вступление\n${body}`, 'т', ZHK_SECTIONS)).toThrow(/до первой секции/);
  });
  it('sdacha-{yyyy} — общий текст', () => {
    expect(facetPageId('sdacha-2027')).toBe('kvartiry/sdacha');
    expect(facetPageId('s-terrasoy')).toBe('kvartiry/s-terrasoy');
  });
});

describe('словари данных (D82, D100)', () => {
  it('компания — из companyFacts() и company.ts', () => {
    const c = companyTokens();
    expect(c['facts.handedOver']?.text).toBe('1121');
    expect(c['company.hours']?.text).toBe('ежедневно 10:00–21:00 по Москве');
  });
  it('ЖК: ВЛ — только 1-я очередь, сданные — годы ввода', () => {
    const vl = zhkTokens('vl');
    expect(vl['zhk.units']?.n).toBe(90);
    expect(vl['zhk.q2.ready']).toBeUndefined();
    expect(zhkTokens('sg')['zhk.q2.built']?.text).toBe('2024');
    expect(zhkTokens('tz')['zhk.spec.lifts']?.n).toBe(2);
  });
  it('лоты посадочной: диапазоны, по ЖК, порог семейной ипотеки', () => {
    const d = landingTokens({ t: 'T16', facet: 'studii' });
    expect(d['lots.zhkList']?.text).toBe('«Тихий затон» и «Ольховый яр»');
    expect(d['lots.tz.area']?.text).toMatch(/^35,8–36,2\u00a0м²$/);
    expect(d['lots.sg.area']).toBeUndefined();
    expect(landingTokens({ t: 'T16', facet: 'pod-semeynuyu-ipoteku' }).cap?.html).toContain('data-price="18750000"');
    expect(landingTokens({ t: 'T16', facet: 'sdacha-2027' }).year?.text).toBe('2027');
  });
  it('listText', () => {
    expect(listText([1])).toBe('1');
    expect(listText([1, 2, 3])).toBe('1, 2 и 3');
  });
});

describe('nowrapCodes — номера документов не рвутся по дефисам (SPEC §6.7)', () => {
  it('номер с ≥ 2 дефисами и буквой в конце — в .nowrap, дефис обычный', () => {
    expect(nowrapCodes('<p>РНС 50-00-000003-2026, выдано</p>')).toBe('<p>РНС <span class="nowrap">50-00-000003-2026</span>, выдано</p>');
    expect(nowrapCodes('№\u00a025-67381-01850-Р от 22.09.2026')).toBe('№\u00a0<span class="nowrap">25-67381-01850-Р</span> от 22.09.2026');
  });
  it('U+2011 типографа в номере — обратно в обычный дефис: номер копируется в поиск реестра как есть', () => {
    expect(nowrapCodes('<p>№ 50\u201100\u2011000003\u20112026.</p>')).toBe('<p>№ <span class="nowrap">50-00-000003-2026</span>.</p>');
    expect(nowrapCodes('Москвы\u2011реки, 2\u2011комнатная')).toBe('Москвы\u2011реки, 2\u2011комнатная');
  });
  it('не номера: один дефис, слова, даты и атрибуты — как есть', () => {
    for (const s of ['2-комнатная', 'Москвы-реки', 'на 3-4 этаже', '<span data-before="2026-11-14">x</span>', 'евро-2', 'ИНН 5032000000'])
      expect(nowrapCodes(s)).toBe(s);
  });
});
