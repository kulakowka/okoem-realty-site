import { describe, expect, it } from 'vitest';
import { tp, tpAttr, tpHtml, tpMeta } from './typograf';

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
  it('«П-образная», «3D-проект» — U+2011 в тексте, обычный дефис в meta и alt', () => {
    expect(tp('П-образная кухня')).toBe(`П${NBHY}образная кухня`);
    expect(tp('Г-образная')).toBe(`Г${NBHY}образная`);
    expect(tp('3D-проект бесплатно')).toContain(`3D${NBHY}проект`);
    expect(tp('шкафы-купе')).toBe(`шкафы${NBHY}купе`); // раунд 3 (#29): короткие составные слова тоже
    expect(tpMeta('П-образная кухня от 42 000 ₽/п.м.')).toBe(`П-образная кухня от${NB}42${NN}000${NB}₽/п.м.`);
    expect(tpAttr('3D-проект')).toBe('3D-проект');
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
    expect(tp('РНС 50-00-000001-2024')).toContain('50-00-000001-2024');
  });
});
