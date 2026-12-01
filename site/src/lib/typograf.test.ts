import { describe, expect, it } from 'vitest';
import { nowrapCodes, tp, tpAttr, tpHtml, tpMeta } from './typograf';

const NN = ' '; // разряды
const NB = ' ';
const NBHY = '‑';
const WJ = '⁠';

describe('typograf: числа и единицы', () => {
  it('диапазон: оба числа с разрядами, перед ₽ — U+00A0, перед тире — U+2060 (перенос только после тире)', () => {
    expect(tp('70 000–140 000 ₽')).toBe(`70${NN}000${WJ}–140${NN}000${NB}₽`);
    expect(tp('70000–140000 ₽')).toBe(`70${NN}000${WJ}–140${NN}000${NB}₽`);
    expect(tp('от 15 до 20 000 ₽')).toContain(`20${NN}000${NB}₽`);
    expect(tp('415 000 – 535 000 ₽')).toContain(`535${NN}000${NB}₽`);
  });
  it('«₽/п.м.» и «₽/м²» не рвутся', () => {
    expect(tp('от 42 000 ₽/п.м.')).toBe(`от${NB}42${NN}000${NB}₽/${WJ}п.м.`);
    expect(tp('от 15 000 ₽/м² фасада')).toContain(`₽/${WJ}м²`);
  });
  it('U+00A0 перед единицами', () => {
    expect(tp('цех 2 500 м²')).toContain(`2${NN}500${NB}м²`);
    expect(tp('скидка 10 %')).toContain(`10${NB}%`);
    expect(tp('415–535 тыс. ₽')).toContain(`тыс.${NB}₽`);
    expect(tp('столешница 38 мм и 3 м, шаг 60 см')).toBe(`столешница 38${NB}мм и${NB}3${NB}м, шаг 60${NB}см`);
  });
  it('реквизиты, телефоны и годы не группируются', () => {
    expect(tp('ИНН 7700000000')).toBe(`ИНН${NB}7700000000`);
    expect(tp('ОГРН 1027700000000, КПП 770001001')).toBe(`ОГРН${NB}1027700000000, КПП${NB}770001001`);
    expect(tp('р/с 40702810000000000000')).toBe(`р/с${NB}40702810000000000000`);
    expect(tp('+7 (495) 000-00-00')).toBe('+7 (495) 000-00-00');
    expect(tp('с 2011 года, 2011–2026')).not.toContain(NN);
  });
});

describe('typograf: дефисы и короткие слова', () => {
  it('«Евро-4 108 м²» — не число «4 108»: после «буква-цифра» разряда нет', () => {
    expect(tp('Евро-4 108 м²')).toBe(`Евро${NBHY}4${NB}108${NB}м²`);
    expect(tp('от 1 250 000 ₽')).toBe(`от${NB}1${NN}250${NN}000${NB}₽`);
  });
  it('доменные имена не рвутся пробелом после точки', () => {
    expect(tp('Проектная декларация — на наш.дом.рф.')).toBe(`Проектная декларация${NB}— на${NB}наш.дом.рф.`);
    expect(tpMeta('Пишите на sales@okoem.example или на наш.дом.рф')).toContain('sales@okoem.example или на наш.дом.рф');
  });
  it('«П-образная», «3D-проект» — U+2011 в тексте, обычный дефис в meta и alt', () => {
    expect(tp('П-образная кухня')).toBe(`П${NBHY}образная кухня`);
    expect(tp('Г-образная')).toBe(`Г${NBHY}образная`);
    expect(tp('3D-проект бесплатно')).toContain(`3D${NBHY}проект`);
    expect(tp('шкафы-купе')).toBe(`шкафы${NBHY}купе`); // раунд 3 (#29): короткие составные слова тоже
    expect(tpMeta('П-образная кухня от 42 000 ₽/п.м.')).toBe('П-образная кухня от 42 000 ₽/п.м.'); // [nbsp]: обычные пробелы
    expect(tpAttr('3D-проект')).toBe('3D-проект');
  });
  it('tpMeta: нет U+00A0, U+202F, U+2011, U+00AD, U+2060 ([nbsp] seo-assert, 50 §50.7)', () => {
    const out = tpMeta('Квартиры в ЖК «Тихий затон» от 11,8 млн ₽ · 2‑комнатные · пере­нос⁠');
    expect(out).not.toMatch(/[  ‑­⁠]/);
    expect(out).toContain('2-комнатные · перенос');
  });
  it('неразрывный пробел после коротких слов', () => {
    for (const w of ['в', 'с', 'к', 'до', 'на', 'по', 'за', 'от', 'из', 'под', 'для', 'и', 'а']) {
      const c = w === 'а' ? ',' : ''; // перед «а» движок ставит запятую
      expect(tp(`текст${c} ${w} слово`)).toBe(`текст${c} ${w}${NB}слово`);
    }
  });
  it('HTML: атрибуты и code не трогаем', () => {
    const html = '<p><a href="/kuhni/p-obraznye/" class="x-y">П-образные</a> от 70 000–140 000 ₽ <code>3D-x 10 000</code></p>';
    const out = tpHtml(html);
    expect(out).toContain('href="/kuhni/p-obraznye/"');
    expect(out).toContain('class="x-y"');
    expect(out).toContain(`>П${NBHY}образные<`);
    expect(out).toContain(`140${NN}000${NB}₽`);
    expect(out).toContain('<code>3D-x 10 000</code>');
  });
});

describe('typograf: раунд 2 — диапазоны, частицы, реквизиты', () => {
  it('короткий диапазон — U+2060 с обеих сторон (не рвётся)', () => {
    expect(tp('Звонки ежедневно 9:00–21:00 (МСК)')).toContain(`9:00${WJ}–${WJ}21:00`);
    expect(tp('за 1–2 часа')).toBe(`за${NB}1${WJ}–${WJ}2 часа`);
    expect(tp('70 000–140 000 ₽')).toBe(`70${NN}000${WJ}–140${NN}000${NB}₽`);
    expect(tp('с 2011 года, 2011–2026')).toContain(`2011${WJ}–${WJ}2026`);
    expect(tp('срок 14–25 раб. дн.')).toContain(`14${WJ}–${WJ}25`);
    expect(tp('125 000–165 000 ₽')).toBe(`125${NN}000${WJ}–165${NN}000${NB}₽`);
    expect(tp('кухни — от 3 м')).not.toContain(WJ); // тире между словами не трогаем
    expect(tpMeta('9:00–21:00')).toBe('9:00–21:00');
  });
  it('частицы и «кое-»: U+2011 в тексте, обычный дефис в meta', () => {
    expect(tp('Что делать, если что-то сломалось?')).toContain(`что${NBHY}то`);
    expect(tp('Что-то')).toBe(`Что${NBHY}то`);
    expect(tp('кое-что')).toBe(`кое${NBHY}что`);
    expect(tp('Кое-где')).toBe(`Кое${NBHY}где`);
    expect(tp('какой-либо материал')).toContain(`какой${NBHY}либо`);
    expect(tp('что-нибудь')).toBe(`что${NBHY}нибудь`);
    expect(tp('Замер и 3D-проект бесплатно')).toContain(`3D${NBHY}проект`);
    expect(tp('шкафы-купе и то-сё')).toContain(`шкафы${NBHY}купе`); // раунд 3 (#29)
    expect(tpAttr('что-то')).toBe('что-то');
  });
  it('индекс перед «, г.» и в начале адреса — без разрядов', () => {
    expect(tp('ООО «Яндекс», 119021, г. Москва, ул. Льва Толстого, д. 16')).toContain('119021, г.');
    expect(tp('141100, Московская обл., г. Щёлково')).toMatch(/^141100,/);
    expect(tp('кухня за 155 000 ₽')).toContain(`155${NN}000`); // обычные числа группируются
  });
  it('реквизиты: заглушки нулей и число в соседней ячейке', () => {
    expect(tp('ИНН 0000000000, КПП 000000000')).toBe(`ИНН${NB}0000000000, КПП${NB}000000000`);
    expect(tp('индекс 000000')).toContain('000000');
    expect(tp('БИК 044525000')).toBe(`БИК${NB}044525000`);
    const table = tpHtml('<table><tr><td>ИНН / ОГРН / КПП</td><td>0000000000 / 0000000000000 / 000000000</td></tr></table>');
    expect(table).toContain('<td>0000000000 / 0000000000000 / 000000000</td>');
    const dl = tpHtml('<dl><dt>ИНН</dt><dd>7712345678</dd><dt>Площадь</dt><dd>12500 м²</dd></dl>');
    expect(dl).toContain('<dd>7712345678</dd>');
    expect(dl).toContain(`<dd>12${NN}500${NB}м²</dd>`);
    expect(tp('1 000 000 ₽')).toContain(`1${NN}000${NN}000`); // не заглушка: разряды остаются
  });
});
describe('typograf: раунд 3 — короткие составные слова (#29)', () => {
  it('U+2011 в словах «часть-часть» (каждая часть ≤ 10 букв или цифр)', () => {
    for (const w of [
      'шкаф-купе',
      'ТВ-зона',
      '3D-проект',
      'столешница-подоконник',
      'чек-лист',
      'компакт-плита',
      'комфорт-класса',
      'бизнес-класса',
      'профиль-ручка',
      'фартук-панель',
      'дизайнер-замерщик',
      'Tip-On',
      '152-ФЗ',
    ]) {
      expect(tp(`Есть ${w}, да`)).toContain(w.replace(/-/g, NBHY));
    }
    expect(tp('Сколько стоит шкаф-купе на заказ?')).toContain(`шкаф${NBHY}купе`);
    expect(tp('Гостиные и ТВ-зоны')).toContain(`ТВ${NBHY}зоны`);
    expect(tp('Шкафы-купе')).toBe(`Шкафы${NBHY}купе`);
  });
  it('три части — тоже; четыре и части длиннее 10 знаков — нет (их ведёт postbuild: span.hy)', () => {
    expect(tp('точь-в-точь')).toBe(`точь${NBHY}в${NBHY}точь`);
    expect(tp('раз-два-три-четыре')).toBe('раз-два-три-четыре');
    expect(tp('столешницей-подоконником')).toBe('столешницей-подоконником'); // 11 и 12 знаков
    expect(tp('Стеллажи-перегородки')).toBe('Стеллажи-перегородки'); // неразрывное не влезало в плитку на 320
    expect(tp('Онлайн-калькулятор')).toBe('Онлайн-калькулятор'); // и в H1 на 320
    expect(tp('партнёр-камнеобработчик')).toBe('партнёр-камнеобработчик');
  });
  it('числа, диапазоны, даты и телефоны — обычный дефис', () => {
    expect(tp('размер 10-20 см')).toContain('10-20');
    expect(tp('артикул 12-345-67')).toContain('12-345-67');
    expect(tp('звоните 000-00-00')).toContain('000-00-00');
  });
  it('URL и e-mail не трогаем', () => {
    expect(tp('Пишите на sales@okoem-dom.ru')).toContain('sales@okoem-dom.ru');
    expect(tp('сайт okoem-dom.ru')).toContain('okoem-dom.ru');
    expect(tp('страница /kuhni/s-ostrovom/ и https://example.com/shkaf-kupe')).toContain('/kuhni/s-ostrovom/'); // и короткий префикс
    expect(tp('https://example.com/shkaf-kupe')).toContain('/shkaf-kupe');
  });
  it('HTML: атрибуты не трогаем, текст — да; meta и alt — обычный дефис', () => {
    const out = tpHtml('<p><a href="/shkafy-kupe/" data-x="чек-лист" title="шкаф-купе">Шкаф-купе</a> и чек-лист</p>');
    expect(out).toContain('href="/shkafy-kupe/"');
    expect(out).toContain('data-x="чек-лист"');
    expect(out).toContain('title="шкаф-купе"');
    expect(out).toContain(`>Шкаф${NBHY}купе<`);
    expect(out).toContain(`чек${NBHY}лист`);
    expect(tpMeta('Шкаф-купе на заказ: чек-лист')).toMatch(/^Шкаф-купе на.заказ: чек-лист$/);
    expect(tpAttr('ТВ-зона')).toBe('ТВ-зона');
  });
  it('идемпотентность', () => {
    for (const s of ['шкаф-купе и ТВ-зона', 'точь-в-точь', 'столешница-подоконник, 3D-проект']) {
      const once = tp(s);
      expect(tp(once)).toBe(once);
      expect(tpMeta(tpMeta(s))).toBe(tpMeta(s));
    }
  });
});

describe('typograf: идемпотентность', () => {
  it('повторный прогон ничего не меняет', () => {
    for (const s of [
      '70 000–140 000 ₽',
      'от 42 000 ₽/п.м.',
      'ИНН 7700000000',
      'П-образная кухня, 3D-проект',
      'в доме 2 500 м², 40 %',
      'ежедневно 9:00–21:00, за 1–2 часа',
      'что-то, кое-что, какой-либо',
      '119021, г. Москва',
      'ИНН 0000000000',
    ]) {
      const once = tp(s);
      expect(tp(once)).toBe(once);
      expect(tpHtml(`<p>${once}</p>`)).toBe(`<p>${once}</p>`);
      expect(tpMeta(tpMeta(s))).toBe(tpMeta(s));
    }
  });
});

describe('typograf: недвижимость (30 §30.4.3)', () => {
  it('«2‑комнатная», «евро‑2», «214‑ФЗ» — U+2011 в тексте, обычный дефис в meta', () => {
    expect(tp('2-комнатная квартира')).toBe(`2${NBHY}комнатная квартира`);
    expect(tp('2-комнатная (евро-3)')).toContain(`евро${NBHY}3`);
    expect(tp('по 214-ФЗ')).toContain(`214${NBHY}ФЗ`);
    expect(tpMeta('2-комнатная (евро-3)')).toBe('2-комнатная (евро-3)');
  });
  it('цены и площади: разряды и U+00A0', () => {
    expect(tp('от 11 800 000 ₽')).toBe(`от${NB}11${NN}800${NN}000${NB}₽`);
    expect(tp('площадь 64,8 м²')).toContain(`64,8${NB}м²`);
    expect(tp('390 тыс. ₽/м²')).toContain(`тыс.${NB}₽/${WJ}м²`);
  });
  it('часы и номер РНС не рвутся и не группируются', () => {
    expect(tp('ежедневно 10:00–21:00')).toContain(`10:00${WJ}–${WJ}21:00`);
    // D135: дефисы номера — обычные (поиск по номеру на наш.дом.рф), не рвёт его span.nowrap (nowrapCodes, postbuild)
    expect(tp('РНС 50-00-000001-2024')).toContain('50-00-000001-2024');
    expect(tp('РНС 50-00-000001-2024')).not.toContain(NBHY);
    expect(tpMeta('разрешение № 50-00-000103-2025')).toBe('разрешение № 50-00-000103-2025');
    expect(tp('звоните 000-00-00 или 2026-11-01')).toContain('000-00-00'); // три группы — не номер документа
  });
  it('имя в кавычках из 1–2 слов не рвётся внутри (футер, мега-меню, карта сайта)', () => {
    expect(tp('Квартиры в ЖК «Ольховый яр»')).toContain(`«Ольховый${NB}яр»`);
    expect(tp('ООО «СЗ „Окоём Затон“»')).toContain(`„Окоём${NB}Затон“`);
    expect(tp('акция «Скидка на машино-место при покупке квартиры»')).not.toContain(`«Скидка${NB}`);
    expect(tpMeta('ЖК «Тихий затон»')).toBe('ЖК «Тихий затон»');
  });
  it('D135: после запятой перед числом — обычный пробел (перечисления переносятся), «корпус 4» — U+00A0', () => {
    expect(tp('52 студии, 166 однокомнатных, 229 двухкомнатных')).not.toContain(`,${NB}166`);
    expect(tp('Москва, Ольшаный бульвар, 12')).not.toContain(`,${NB}12`);
    expect(tp('цена 11,8 млн')).toContain('11,8');
    for (const w of ['корпус', 'Корпус', 'секция', 'этаж', 'блок', 'кв.', 'эт.']) expect(tp(`${w} 4 рядом`), w).toContain(`${w}${NB}4`);
  });
  it('D135: nowrapCodes — номера документов в span.nowrap с обычным дефисом, с «№» и без, с буквой в конце', () => {
    expect(nowrapCodes('<p>РНС 50-00-000003-2026, выдано</p>')).toBe('<p>РНС <span class="nowrap">50-00-000003-2026</span>, выдано</p>');
    expect(nowrapCodes('№\u00a025-67381-01850-Р от 22.09.2026')).toBe('№\u00a0<span class="nowrap">25-67381-01850-Р</span> от 22.09.2026');
    expect(nowrapCodes('№ 50\u201100\u2011000003\u20112026.')).toBe('№ <span class="nowrap">50-00-000003-2026</span>.');
    expect(nowrapCodes('<a href="/x-1-2-3/">2\u2011комнатная</a>')).toBe('<a href="/x-1-2-3/">2\u2011комнатная</a>');
  });
});

describe('typograf: ревью r2 — метки движка и кавычки в HTML', () => {
  it('20 000 тегов: метки safeTags не уходят в текст («tf10 000»)', () => {
    const p = '<p>На 3 этаже <b>№ 12</b> и <a href="/x/">ссылка</a> 3</p>';
    const once = tpHtml(p);
    for (let i = 0; i < 6_000; i++) expect(tpHtml(p)).toBe(once); // 18 000 меток в одном процессе
    expect(once).not.toMatch(/tf\d/);
    // один вызов: 5 000 блоков (20 000 тегов) и 12 000 инлайн-тегов в одном блоке
    const blocks = tpHtml(Array.from({ length: 5_000 }, (_, i) => `<p>${i} <b>x</b></p>`).join(''));
    const inline = tpHtml(`<p>${Array.from({ length: 6_000 }, (_, i) => `<i>${i}</i>`).join(' и ')}</p>`);
    for (const out of [blocks, inline]) expect(out).not.toMatch(/tf\d|/);
    expect(blocks.match(/<b>x<\/b>/g)).toHaveLength(5_000);
    expect(inline.match(/<i>\d+<\/i>/g)).toHaveLength(6_000);
  });
  it('вложенные кавычки у конца элемента верны, состояние не течёт в соседний узел', () => {
    const [a, b, c] = ['ООО «ГК „Окоём“»', 'ООО «СЗ „Окоём Затон“»', 'тема «Персональные данные»'];
    expect(tp(a)).toMatch(/„Окоём“»$/);
    expect(tpHtml(`<td>${a}</td><td>${b}</td><p>${c}</p>`)).toBe(`<td>${tp(a)}</td><td>${tp(b)}</td><p>${tp(c)}</p>`);
  });
  it('пробелы у блочных тегов и инлайн-разметка внутри блока сохраняются', () => {
    expect(tpHtml('<ul>\n  <li>Цена от 70000 ₽ <b>в «Окоём»</b></li>\n</ul>')).toBe(
      `<ul>\n  <li>Цена от${NB}70${NN}000${NB}₽ <b>в${NB}«Окоём»</b></li>\n</ul>`,
    );
    expect(tpHtml('<pre>"a" - b</pre><p>"a" - b</p>')).toBe(`<pre>"a" - b</pre><p>«a»${NB}— b</p>`);
  });
});

describe('typograf: ревью core r2 (10.11) — 70 §70.17 «после ч.», «перед п. п.»', () => {
  it('U+00A0 после «ч.» и «гл.» (как у «ст.» и «п.»); в tp и tpHtml', () => {
    expect(tp('ч. 7, п. 3 ст. 6')).toBe(`ч.${NB}7, п.${NB}3${NB}ст.${NB}6`);
    expect(tp('Ч. 2, гл. 3')).toBe(`Ч.${NB}2, гл.${NB}3`);
    expect(tpHtml('<p>по ч. 1 ст. 9 Закона</p>')).toBe(`<p>по${NB}ч.${NB}1${NB}ст.${NB}9${NB}Закона</p>`);
    expect(tp('ночь. 7 дней')).toBe(`ночь. 7${NB}дней`);
  });
  it('«0,5 п. п.» — число и «п. п.» не рвутся; идемпотентно', () => {
    expect(tp('на 0,5 п. п.')).toBe(`на${NB}0,5${NB}п.${NB}п.`);
    expect(tp(tp('ч. 7, на 0,5 п. п.'))).toBe(tp('ч. 7, на 0,5 п. п.'));
  });
});
