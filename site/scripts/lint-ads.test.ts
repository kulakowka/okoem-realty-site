// lint-ads: эталоны 70 §70.8 (ловит / не трогает), образцовая страница чиста; одна поломка — ровно одно подправило, и
// тест сверяет текст сообщения, а не только код (мутант, снявший одно подправило, тест роняет).
// Здесь же qa/iptc-check и qa/storage-check: scripts/qa/** по глобам — зона qa (просьба исключить их тесты — inbox/qa.md).
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { DZ_SG, DZ_TZ, form, imgAi, legalFixture, page, raschet, t20Main, zhkMain } from '../seo/fixtures/legal-page.mjs';
import {
  AD_RE,
  adHits,
  canonDz,
  checkJson,
  checkPage,
  formIdOf,
  frameOfSrc,
  hiddenBy,
  hiddenForNow,
  isLeadForm,
  carriesData,
  E2E_CLONES,
  loadStubs,
  normalize,
  oneHits,
  run,
  textSegments,
  xmlSegments,
  zhkIssues,
  zhkTextExpected,
} from './lint-ads.mjs';
import { jpeg } from '../seo/fixtures/mini-site.mjs';
import { AI_SOURCE, digitalSourceType, expectations, run as runIptc, xmpOf } from './qa/iptc-check.mjs';
import { pdfLang, pdfString } from './qa/pdf-check.mjs';
import { compare, inlineScripts, probeUrls, run as runStorage, scanJs, visit } from './qa/storage-check.mjs';
import { Report, baseContext, find, findAll, parseHtml, parsePage } from './seo-assert.mjs';

type Pub = { path: string; t: string; ix: string; canonical: string; ctx: Record<string, string> };
const PUBS = new Map<string, Pub>(
  [
    ['/zhk/tihiy-zaton/kvartira/k4-118/', 'T08', { zhk: 'tz', lot: 'tz-k4-118' }],
    ['/zhk/sosnovaya-gryada/kvartira/k2-25/', 'T08', { zhk: 'sg', lot: 'sg-k2-25' }],
    ['/zhk/vysokiy-lug/planirovki/3e-64m/', 'T07', { zhk: 'vl', plan: 'vl-3e-64m' }],
  ].map(([path, t, c]) => [
    path as string,
    { path: path as string, t: t as string, ix: 'i', canonical: path as string, ctx: c as Record<string, string> },
  ]),
);
const ctx = (o: Record<string, unknown> = {}) => ({ ...baseContext({ demo: true, pubs: PUBS, ...o }), legal: legalFixture() });
/** Нарушения правил на одной странице */
function lint(html: string, path = '/zhk/tihiy-zaton/', o: Record<string, unknown> = {}) {
  const r = new Report();
  checkPage(parsePage(html, path), ctx(o), r);
  return r;
}
/** Ровно эти ошибки, по порядку: строка — точное совпадение, RegExp — по тексту */
function expectErrors(list: string[], want: (string | RegExp)[]) {
  expect(list, list.join('\n')).toHaveLength(want.length);
  want.forEach((w, i) => (typeof w === 'string' ? expect(list[i]).toBe(w) : expect(list[i]).toMatch(w)));
}
const P = '/zhk/tihiy-zaton/';
/** Страница ЖК с вставкой в образцовый main */
const zhk = (extra: string, path = P, o: Record<string, unknown> = {}) => lint(page({ main: zhkMain(extra) }), path, o).errors;
const at = (path: string) => path.replace(/[/.]/g, (c) => `\\${c}`);

describe('lint-ads: AD_RE (70 §70.8)', () => {
  const caught = [
    'от 120 039 ₽/мес',
    'от 120 039 ₽/⁠мес',
    'от 98 тыс. ₽ в месяц',
    'платёж — 65 617 ₽',
    'ежемесячный платёж',
    'ипотека 6 %',
    'ставка от 4 %',
    'под 12 %',
    '4,5 % годовых',
    'взнос от 20 %',
    'ПВ 15 %',
    'без взноса',
    'Полная стоимость кредита — 4,500 %',
    'ПСК 6,3 %',
    'срок кредита до 30 лет',
    'ставки — 4–12 %',
    'сумма кредита до 18 млн ₽',
    'лимит семейной ипотеки 12 млн ₽',
    'Ипотека oт 6 %', // латинская o — гомоглиф (r2)
    'Ставка от 6％', // полная ширина
    'ставка от ６ %',
    'ПCК 6,3 %', // латинская C
  ];
  const clean = [
    'от 19,5 млн ₽',
    '302 490 ₽/м²',
    'ПВХ',
    'Рассчитать платёж',
    'ключевая ставка ЦБ — 14 %',
    '85–110 ₽/м² в месяц',
    'НДФЛ 13–22 %',
    'первый взнос',
    'скидка 5 %',
    'Скидка 3 % от цены',
    '−3 % · до 15.12.2026',
    'как при 100 % оплате',
    '1/300 ключевой ставки',
    'отклонение больше 5 %',
    'готовность работ 72 %',
    'Доля квартир с террасой — 18 %',
    'Ставка и лимит зависят от числа детей',
    'IV кв. 2027',
  ];
  it.each(caught)('ловит «%s»', (s) => expect(adHits(s).length).toBeGreaterThan(0));
  it.each(clean)('не трогает «%s»', (s) => expect(adHits(s)).toEqual([]));
  it('U+00A0, U+202F и U+00AD не прячут рекламу; флаги — giu', () => {
    expect(adHits('от 120 039 ₽/мес').length).toBe(1);
    expect(adHits('ста­вка от 4 %').length).toBe(1);
    expect(AD_RE.flags).toBe('giu');
  });
  it('[one-price] — вторая цена и скидка за способ оплаты; «как при 100 % оплате» можно', () => {
    expect(oneHits('при 100 % оплате — 18 900 000 ₽').length).toBe(1);
    expect(oneHits('скидка 4 % при 100 % оплате').length).toBe(1);
    expect(oneHits('без переплат и без удорожания').length).toBe(2);
    expect(oneHits('Цена в рассрочку — как при 100 % оплате.')).toEqual([]);
  });
  it('normalize: NFC, мягкий перенос и word joiner — прочь, пробелы типографа — пробел, U+2011 — дефис', () => {
    expect(normalize('ё­1 ₽⁠/‑')).toBe('ё1 ₽/-');
  });
});

describe('lint-ads: сегменты, видимость, формы', () => {
  it('блоки не склеиваются, смена флагов режет; adSegments режет только [data-ad]', () => {
    const doc = parseHtml(
      '<div><h3>Ставка</h3><p>4 % — <b>жирно</b></p><section data-ad="mortgage"><p>под 6 %</p></section><span data-price>от 1 млн ₽</span><template><p>t</p></template><a>x<span class="vh">скрыто</span></a></div>',
    );
    const s = textSegments(doc);
    expect(s.map((x) => x.text)).toEqual(['Ставка', '4 % — жирно', 'под 6 %', 'от 1 млн ₽', 't', 'x', 'скрыто']);
    expect(s.map((x) => [x.ad, x.price, x.tpl, x.vh])).toEqual([
      [false, false, false, false],
      [false, false, false, false],
      [true, false, false, false],
      [false, true, false, false],
      [false, false, true, false],
      [false, false, false, false],
      [false, false, false, true],
    ]);
    expect(s[1].node.tag).toBe('p');
    const glued = textSegments(parseHtml('<p>Платёж <span data-price>от 45 000 ₽</span>/мес<span class="vh"> и всё</span></p>'), ['ad']);
    expect(glued.map((x) => x.text)).toEqual(['Платёж от 45 000 ₽/мес и всё']);
  });
  it('hiddenBy: template, [hidden], aria-hidden, inert, display:none, закрытый details; summary и open — видны', () => {
    const doc = parseHtml(
      '<template><p id="a">x</p></template><div hidden><p id="b">x</p></div><div aria-hidden="true"><p id="c">x</p></div><div inert><p id="d">x</p></div><div style="display: none"><p id="e">x</p></div><details><summary id="s">x</summary><p id="f">x</p></details><details open><p id="g">x</p></details><div data-before="2026-11-14"><p id="h">x</p></div>',
    );
    const by = (id: string) => hiddenBy(find(doc, (n: { attrs: Record<string, string> }) => n.attrs.id === id));
    expect(['a', 'b', 'c', 'd', 'e', 's', 'f', 'g', 'h'].map(by)).toEqual([
      '<template>',
      '[hidden]',
      'aria-hidden',
      'inert',
      'display:none',
      null,
      'закрытый <details>',
      null,
      null,
    ]);
  });
  it('hiddenBy (r2): .vh, закрытый dialog, noscript, visibility, popover; предохранитель дат — на эпоху сборки', () => {
    const doc = parseHtml(
      '<p class="vh" id="vh">x</p><dialog id="m"><p id="dl">x</p></dialog><dialog open><p id="do">x</p></dialog><noscript><p id="ns">x</p></noscript>' +
        '<div style="visibility: hidden"><p id="vis">x</p></div><div popover><p id="pop">x</p></div>' +
        '<span data-after="2026-11-14"><p id="af">x</p></span><span data-after="2026-11-01"><p id="af0">x</p></span>' +
        '<span data-before="2026-11-01"><p id="bf0">x</p></span><span data-before="2026-11-14" hidden><p id="bfh">x</p></span>',
    );
    const node = (id: string) => find(doc, (n: { attrs: Record<string, string> }) => n.attrs.id === id);
    const by = (id: string, epoch = '2026-11-01') => hiddenBy(node(id), { epoch });
    expect(['vh', 'dl', 'do', 'ns', 'vis', 'pop', 'af', 'af0', 'bf0', 'bfh'].map((id) => by(id))).toEqual([
      '.vh',
      'закрытый <dialog>',
      null,
      '<noscript>',
      'visibility:hidden',
      '[popover]',
      'data-after 2026-11-14 позже эпохи 2026-11-01',
      null,
      'data-before 2026-11-01 не позже эпохи 2026-11-01',
      '[hidden]',
    ]);
    // после старта продаж — наоборот
    expect([by('af', '2026-11-14'), by('bfh', '2026-11-13')]).toEqual([null, '[hidden]']);
    // until: общий скрытый контейнер (диалог) не прячет одно от другого
    expect(hiddenBy(node('dl'), { until: node('m') })).toBeNull();
    expect(
      hiddenForNow('закрытый <dialog>') && hiddenForNow('<template>') && hiddenForNow('data-after 2026-11-14 позже эпохи 2026-11-01'),
    ).toBe(true);
    expect(hiddenForNow('.vh') || hiddenForNow('[hidden]') || hiddenForNow(null)).toBe(false);
  });
  it('id формы: input[name=lead] → tpl-lead-{form} → lead--{form}', () => {
    const f = (html: string) => formIdOf(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    expect(f(form('waitlist'))).toBe('waitlist');
    expect(f('<template id="tpl-lead-callback"><form></form></template>')).toBe('callback');
    expect(f('<lead-form class="lead lead--quiz"><form></form></lead-form>')).toBe('quiz');
  });
  it('форма заявки — поля ПДн, lead, consent_*; поиск и форма без ПДн — нет', () => {
    const f = (html: string) => isLeadForm(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    expect(f('<form><input type="tel" name="x"></form>')).toBe(true);
    expect(f('<form><input name="email"></form>')).toBe(true);
    expect(f('<form><input name="inn"></form>')).toBe(true);
    expect(f('<form><input autocomplete="given-name" name="q"></form>')).toBe(true);
    // поиск снимается только без признаков ПДн (ревью r2·10.11): name="name" в поиске — заявка, q «Поиск по ЖК» — нет
    expect(f('<form role="search"><input name="name"></form>')).toBe(true);
    expect(f('<form><input type="search" name="name"></form>')).toBe(true);
    expect(f('<form role="search"><input name="q" placeholder="Поиск по ЖК"><input type="hidden" name="lead"></form>')).toBe(false);
    expect(f('<form><input type="search" name="q" aria-label="Название ЖК"></form>')).toBe(false);
    expect(f('<form><input name="rooms"></form>')).toBe(false);
  });
  it('кадр по имени файла: id~кроп до первой точки, иначе базовый id', () => {
    const { frames } = legalFixture().manifest;
    expect(frameOfSrc('/_astro/tz-EXT~4x3.Abc_2.jpg', frames)?.ai).toBe(true);
    expect(frameOfSrc('/_astro/tz-EXT~21x9.Abc.avif', frames)?.ai).toBe(true);
    expect(frameOfSrc('/plans/tz-2e-48m.svg', frames)).toBeNull();
  });
});

describe('lint-ads: Dz по шаблонам 70 §70.3.3', () => {
  const { queues, projectPhases } = legalFixture();
  const q = (...ids: string[]) => ids.map((i) => queues.get(i)!);
  const phasesOf = (id: string) => projectPhases.get(id) ?? 1;
  it('А: один строящийся ЖК; «(1-я очередь)», если у ЖК есть очередь вне блока; без демо — без хвоста', () => {
    expect(zhkTextExpected(q('tz-1', 'tz-2'), { phasesOf })).toBe(
      'Застройщик — ООО «СЗ „Окоём Затон“». Проектная декларация — на наш.дом.рф ↗ (демо: юрлица вымышлены).',
    );
    expect(zhkTextExpected(q('tz-2'), { phasesOf })).toBe(
      'Застройщик (2-я очередь) — ООО «СЗ „Окоём Затон“». Проектная декларация — на наш.дом.рф ↗ (демо: юрлица вымышлены).',
    );
    expect(zhkTextExpected(q('vl-1'), { phasesOf, demo: false })).toBe(
      'Застройщик (1-я очередь) — ООО «СЗ „Окоём Луг“». Проектная декларация — на наш.дом.рф ↗.',
    );
  });
  it('Б и Г: несколько ЖК — «Застройщики: …», сданные — «Готовые дома: …»; В — продавец и РВЭ', () => {
    expect(zhkTextExpected(q('tz-1', 'tz-2', 'vl-1'), { phasesOf })).toBe(
      'Застройщики: ООО «СЗ „Окоём Затон“» (ЖК «Тихий затон»), ООО «СЗ „Окоём Луг“» (ЖК «Высокий луг», 1-я очередь). Проектные декларации — на наш.дом.рф ↗ (демо: юрлица вымышлены).',
    );
    expect(zhkTextExpected(q('tz-1', 'tz-2', 'sg-1'), { phasesOf })).toBe(
      'Застройщики: ООО «СЗ „Окоём Затон“» (ЖК «Тихий затон»). Проектные декларации — на наш.дом.рф ↗ (демо: юрлица вымышлены). Готовые дома: ЖК «Сосновая гряда» — продавец ООО «СЗ „Окоём Гряда“», введён в эксплуатацию, разрешение № 50-00-000101-2022.',
    );
    expect(zhkTextExpected(q('sg-1'), { phasesOf })).toBe(
      'Продавец — ООО «СЗ „Окоём Гряда“». Дом введён в эксплуатацию 20 декабря 2022, разрешение № 50-00-000101-2022.',
    );
  });
  it('строка Dz variant="line" (D139 п. 8, #cell-preview): один застройщик — «{застройщик} · проектная декларация…»; сданный и два застройщика — откат к А–Г', () => {
    expect(zhkTextExpected(q('tz-1', 'tz-2'), { phasesOf, line: true })).toBe(
      'ООО «СЗ „Окоём Затон“» · проектная декларация — на наш.дом.рф ↗ (демо: юрлица вымышлены)',
    );
    expect(zhkTextExpected(q('vl-1'), { phasesOf, line: true, demo: false })).toBe(
      'ООО «СЗ „Окоём Луг“» · проектная декларация — на наш.дом.рф ↗',
    );
    // сданный (В), сданный + строящийся (Б + Г), два застройщика (Б) — строки нет, полный шаблон как без line
    for (const ids of [['sg-1'], ['tz-1', 'tz-2', 'sg-1'], ['tz-1', 'tz-2', 'vl-1']])
      expect(zhkTextExpected(q(...ids), { phasesOf, line: true })).toBe(zhkTextExpected(q(...ids), { phasesOf }));
  });
  it('сверка: пробелы у ↗ и « года» не различаются; лишний застройщик, ИНН и иной текст — свои сообщения', () => {
    expect(canonDz('на наш.дом.рф (x)↗ (демо).')).toBe(canonDz('на наш.дом.рф (x) ↗(демо).'));
    const o = { phasesOf, developers: legalFixture().developers };
    const ok = 'Застройщик — ООО «СЗ „Окоём Затон“». Проектная декларация — на наш.дом.рф ↗ (демо: юрлица вымышлены).';
    expect(zhkIssues(ok, q('tz-1', 'tz-2'), o)).toEqual([]);
    expect(zhkIssues(`${ok} ООО «СЗ „Окоём Луг“».`, q('tz-1', 'tz-2'), o)[0]).toBe(
      'лишний застройщик «ООО «СЗ „Окоём Луг“»» — не из data-queues',
    );
    expect(zhkIssues(ok.replace('Затон“».', 'Затон“», ИНН 0000000000.'), q('tz-1', 'tz-2'), o)[0]).toBe('ИНН/ОГРН в оговорке (D32)');
    expect(zhkIssues(ok.replace(' (демо: юрлица вымышлены)', ''), q('tz-1', 'tz-2'), o)).toEqual([
      expect.stringMatching(/^текст ≠ шаблону 70 §70\.3\.3: «.*наш\.дом\.рф↗\.» ≠ «.*наш\.дом\.рф↗\(демо: юрлица вымышлены\)\.»$/),
    ]);
  });
});

describe('lint-ads: образцовая страница', () => {
  it('чиста: ни ошибок, ни предупреждений; T20, расчёт, сданный ЖК — тоже', () => {
    for (const r of [
      lint(page({ main: zhkMain() })),
      lint(page({ title: 'Скидка на квартиры с террасой | Окоём · демо', main: t20Main() }), '/akcii/tz-terrasy-5/'),
      lint(page({ main: zhkMain(raschet()) }), '/kak-kupit/ipoteka/'),
      lint(
        page({
          main: `<section><h1>ЖК «Сосновая гряда»</h1><p><span data-price data-queue="sg-1">от 15,8 млн ₽</span></p>${DZ_SG}</section>`,
        }),
        '/zhk/sosnovaya-gryada/',
      ),
    ]) {
      expect(r.errors).toEqual([]);
      expect(r.warnings).toEqual([]);
    }
  });
  it('pending-страница — предупреждение с причиной, не ошибка (D112)', () => {
    const r = lint(page({ main: zhkMain('<p>Ставка от 6 %</p>') }), P, { delivered: () => false });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([expect.stringMatching(/^\[ad\] \/zhk\/tihiy-zaton\/: «от 6 %» вне \[data-ad\].*\(шаблон T03 не сдан\)$/)]);
  });
});

describe('lint-ads: [ad] и [one-price]', () => {
  const R = '/kak-kupit/ipoteka/'; // не T03: расчёт там запрещён [ad-dom]
  const ad = (re: string) => new RegExp(`^\\[ad\\] ${at(R)}: «${re}» вне \\[data-ad\\]`);
  it.each([
    ['текст', '<p>Ежемесячный платёж — небольшой</p>', [ad('Ежемесячный плат')]],
    ['разметка цены не режет текст', '<p>Всего <span data-price data-queue="tz-1 tz-2">45 000 ₽</span>/мес</p>', [ad('₽/мес')]],
    ['.vh не режет текст', '<p>Ипотека от<span class="vh"> 6 %</span></p>', [ad('от 6 %')]],
    // строчные элементы HTML — пробел, не граница сегмента (r2)
    ['<br> не режет текст', '<p>Ипотека: ставка от<br>6 %</p>', [ad('от 6 %')]],
    ['<wbr> не режет текст', '<p>Ставка от 6<wbr> %</p>', [ad('от 6 %')]],
    ['<svg> не режет текст', '<p>ПСК <svg class="ic"><use href="#i"></use></svg> 6,3 %</p>', [ad('ПСК 6')]],
    ['<img> не режет текст', '<p>Ипотека под <img src="/i.png" alt=""> 6 %</p>', [ad('под 6 %')]],
    ['<button> не режет текст', '<p>Ипотека под <button type="button" aria-label="Справка"></button> 6 %</p>', [ad('под 6 %')]],
    ['<input> не режет текст', '<p>Взнос <input name="x"> от 20 %</p>', [ad('Взнос от 2')]],
    ['<ins>/<del> не режут текст', '<p>Ставка от <ins>6 %</ins> <del>8 %</del></p>', [ad('от 6 %')]],
    ['alt', '<img src="/x.png" alt="ипотека под 6 %">', [/^\[ad\] .*«под 6 %» вне \[data-ad\] \(img\[alt\]\)/]],
    [
      'value кнопки',
      '<form role="search"><input type="submit" value="Ставка от 6 %"></form>',
      [/«от 6 %» вне \[data-ad\] \(input\[value\]\)/],
    ],
    ['aria-description', '<p aria-description="взнос от 20 %">x</p>', [/«взнос от 2» вне \[data-ad\] \(p\[aria-description\]\)/]],
    [
      'aria-valuetext',
      '<div role="slider" aria-valuetext="ставка 6 %">x</div>',
      [/«ставка 6 %» вне \[data-ad\] \(div\[aria-valuetext\]\)/],
    ],
    [
      '[one-price]',
      '<p>Скидка 4 % при 100 % оплате</p>',
      [/^\[one-price\] .*«Скидка 4 % при 100 % оплат» — вторая цена или скидка за способ оплаты$/],
    ],
    [
      'внутри [data-ad] — можно',
      raschet({ body: '<div class="ad-body"><p>Платёж 45 000 ₽/мес</p><p class="ad-warn">a</p><p class="ad-warn">b</p></div>' }),
      [],
    ],
  ] as const)('%s', (_, html, want) => expectErrors(zhk(html, R), [...want]));
  it('<title> и атрибуты XML фидов', () => {
    expectErrors(lint(page({ main: zhkMain(), title: 'Ипотека от 6 % | Окоём · демо' })).errors, [/«от 6 %» вне \[data-ad\] \(<title>\)/]);
    expect(xmlSegments('<a><param name="Ставка от 6 %">1</param><b x="https://x.ru/">t</b></a>').map((x) => [x.text, x.where])).toEqual([
      ['1', '<param>'],
      ['Ставка от 6 %', '<param> @'],
      ['t', '<b>'],
    ]);
  });
  it('мета и JSON-LD', () => {
    expectErrors(lint(page({ main: zhkMain(), head: '<meta property="og:description" content="Ставка от 6 % годовых">' })).errors, [
      /«от 6 %» вне \[data-ad\] \(meta\[og:description\]\)/,
    ]);
    expectErrors(
      lint(
        page({
          main: zhkMain(),
          head: '<script type="application/ld+json">{"@graph":[{"@type":"WebPage","description":"ПСК 6,3 %"}]}</script>',
        }),
      ).errors,
      [/«ПСК 6» вне \[data-ad\] \(JSON-LD description\)/],
    );
  });
});

describe('lint-ads: [ad-dom]', () => {
  const R = '/kak-kupit/ipoteka/';
  const dom = (html: string, path = R) => zhk(html, path);
  it.each([
    ['два блока', raschet() + raschet(), ['[ad-dom] /kak-kupit/ipoteka/: [data-ad="mortgage"] × 2 (один на странице, D85 п. 2)']],
    [
      'нет .ad-head',
      raschet({ head: '' }),
      ['[ad-dom] /kak-kupit/ipoteka/: [data-ad="mortgage"]: .ad-head × 0 (ровно одна, 70 §70.2.2 п. 6)'],
    ],
    ['.ad-head в шаблоне не считается', raschet() + '<template><div class="ad-head"></div></template>', []],
    [
      'первая цифра не в .ad-psk',
      raschet({ head: '<div class="ad-head"><p>Ставка 6 %</p></div>' }),
      [/первая цифра в \[data-ad="mortgage"\] — не в \.ad-psk: «Ставка 6 %»/],
    ],
    ['одна .ad-warn', raschet({ body: '<div class="ad-body"><p class="ad-warn">Изучите</p></div>' }), [/\.ad-warn × 1 \(две полосы/]],
    [
      'не section#raschet',
      raschet({ tag: 'div' }),
      ['[ad-dom] /kak-kupit/ipoteka/: [data-ad="mortgage"] — не section#raschet/#rassrochka (<div#raschet>)'],
    ],
    [
      'вид вне канона',
      '<section data-ad="credit"><p>x</p></section>',
      ['[ad-dom] /kak-kupit/ipoteka/: [data-ad="credit"] вне канона (mortgage·installment·offer)'],
    ],
  ] as const)('%s', (_, html, want) => expectErrors(dom(html), [...want]));
  it('на T03 калькулятора нет; T16 «под семейную» — без [data-ad]', () => {
    expectErrors(dom(raschet(), P), ['[ad-dom] /zhk/tihiy-zaton/: на T03 калькулятора и [data-ad] нет (D85 п. 4)']);
    expectErrors(dom(raschet(), '/kvartiry/pod-semeynuyu-ipoteku/'), [
      '[ad-dom] /kvartiry/pod-semeynuyu-ipoteku/: T16 «под семейную ипотеку» — без [data-ad] (D85 п. 5)',
    ]);
  });
});

describe('lint-ads: [offers]', () => {
  const T20 = '/akcii/tz-terrasy-5/';
  const t20 = (o: Parameters<typeof t20Main>[0] = {}, title = 'Скидка на квартиры с террасой | Окоём · демо') =>
    lint(page({ title, main: t20Main(o) }), T20).errors;
  it.each([
    [
      'чип без ссылки',
      '<p><span class="badge badge--promo">−5 % · до 01.03.2027</span></p>',
      [/чип акции без ссылки на правила и data-end: «−5 % · до 01\.03\.2027»/],
    ],
    [
      'чип со ссылкой не на акцию',
      '<p><a href="/kvartiry/" data-end="2027-03-01">−5 % · до 01.03.2027</a></p>',
      [/чип акции без ссылки на правила/],
    ],
    ['чип без data-end', '<p><a href="/akcii/tz-terrasy-5/">−5 % · до 01.03.2027</a></p>', [/чип акции без ссылки на правила/]],
    ['чип по канону', '<p><a href="/akcii/tz-terrasy-5/" data-end="2027-03-01">−5 % · до 01.03.2027</a></p>', []],
    [
      'истёкшая вне T20',
      '<p><a href="/akcii/x/" data-end="2026-10-01">−5 % · до 01.10.2026</a></p>',
      ['[offers] /zhk/tihiy-zaton/: data-end 2026-10-01 < 2026-11-01: истёкшая акция вне T20'],
    ],
    [
      'offer без оговорки',
      '<section data-ad="offer" data-end="2027-03-01"><p>Условия</p></section>',
      ['[offers] /zhk/tihiy-zaton/: [data-ad="offer"]: оговорок offer × 0 (одна, 70 §70.2.2 п. 6)'],
    ],
    [
      'offer без data-end',
      '<section data-ad="offer"><p data-disclaimer="offer">Условия</p></section>',
      ['[offers] /zhk/tihiy-zaton/: [data-ad="offer"] без data-end (70 §70.6.3)'],
    ],
  ] as const)('%s', (_, html, want) => expectErrors(zhk(html), [...want]));
  it('T20: мета без цифр, H1 = title, срок, <dl> по канону', () => {
    expectErrors(t20({}, 'Скидка 5 % на квартиры с террасой | Окоём · демо'), [/^\[offers\] .*: <title> акции с цифрой или «%»/]);
    expectErrors(t20({ h1: 'Скидка на террасы' }), [
      '[offers] /akcii/tz-terrasy-5/: H1 ≠ title акции «Скидка на квартиры с террасой в «Тихом затоне»»',
    ]);
    expectErrors(t20({ term: 'Скоро' }), ['[offers] /akcii/tz-terrasy-5/: нет «Действует до 1 марта 2027» (70 §70.6.3)']);
    expectErrors(t20({ dl: '<dt>Срок</dt><dd>с 1 ноября 2026 по 1 марта 2027</dd><dt>Организатор</dt><dd>ООО «СЗ „Окоём Затон“»</dd>' }), [
      '[offers] /akcii/tz-terrasy-5/: <dl> акции: первая строка — «Размер — …» (70 §70.6.3)',
    ]);
    expectErrors(
      t20({
        dl: '<dt>Размер</dt><dd>7 % от цены</dd><dt>Срок</dt><dd>с 1 ноября 2026 по 1 марта 2027</dd><dt>Организатор</dt><dd>ООО «СЗ „Окоём Затон“»</dd>',
      }),
      ['[offers] /akcii/tz-terrasy-5/: <dl> акции: «Размер» без 5 % (70 §70.6.3)'],
    );
    expectErrors(t20({ dl: '<dt>Размер</dt><dd>5 % от цены</dd><dt>Организатор</dt><dd>ООО «СЗ „Окоём Затон“»</dd>' }), [
      '[offers] /akcii/tz-terrasy-5/: <dl> акции: срок без 1 ноября 2026 и 1 марта 2027 (start, end — 70 §70.6.3)',
    ]);
    expectErrors(t20({ dl: '<dt>Размер</dt><dd>5 % от цены</dd><dt>Срок</dt><dd>с 1 ноября 2026 по 1 марта 2027</dd>' }), [
      '[offers] /akcii/tz-terrasy-5/: нет организатора «ООО «СЗ „Окоём Затон“»»',
    ]);
  });
  it('T20 до старта: «Начнётся {start}»; условия обязательны', () => {
    const vl = (main: string) => lint(page({ title: 'Скидка на первые квартиры | Окоём · демо', main }), '/akcii/vl-pervye-20/').errors;
    const base = t20Main({
      h1: 'Скидка на первые квартиры «Высокого луга»',
      term: 'Начнётся 14 ноября 2026 года. Действует до 15 декабря 2026 года',
      dl: '<dt>Размер</dt><dd>3 % от цены</dd><dt>Срок</dt><dd>с 14 ноября 2026 по 15 декабря 2026</dd><dt>Организатор</dt><dd>ООО «СЗ „Окоём Луг“»</dd>',
    }).replace(
      'Скидка 5 % от цены квартиры с террасой в ЖК «Тихий затон» при подписании ДДУ в срок акции.',
      'Скидка 3 % от цены на 20 квартир 1-й очереди ЖК «Высокий луг» из списка акции.',
    );
    expectErrors(vl(base), []);
    expectErrors(vl(base.replace('Начнётся 14 ноября 2026 года. ', '')), [
      '[offers] /akcii/vl-pervye-20/: акция ещё не началась: нет «Начнётся 14 ноября 2026» (70 §70.6.4, D134 п. 4)',
    ]);
    // D134 п. 4: «Акция завершилась {end:text}» — без точки, с датой end (вариант data-after в SSR)
    const end = (t: string) => vl(base.replace('</h1>', `</h1><p><span data-after="2026-12-15">${t}</span></p>`));
    expectErrors(end('Акция завершилась 15 декабря 2026 года'), []);
    expectErrors(end('Акция завершилась 15 декабря 2026'), []);
    expectErrors(end('Акция завершилась 15 декабря 2026 года.'), [
      '[offers] /akcii/vl-pervye-20/: «Акция завершилась 15 декабря 2026 года. Начнётся» ≠ «Акция завершилась 15 декабря 2026» без точки (D134 п. 4)',
    ]);
    expectErrors(end('Акция завершилась 14 декабря 2026 года'), [
      /«Акция завершилась 14 декабря 2026 года Начнётся .*» ≠ «Акция завершилась 15 декабря 2026» без точки \(D134 п\. 4\)$/,
    ]);
    expectErrors(vl(base.replace('Скидка 3 % от цены на 20 квартир', 'Скидка')), [
      '[offers] /akcii/vl-pervye-20/: нет условий акции (conditions)',
    ]);
  });
});

/** Dz-строка превью шахматки (D139 п. 8, `<Disclaimer variant="line">`) — разметка сборки main */
const DZ_LINE = DZ_TZ.replace('disclaimer--zhk', 'disclaimer--zhk disclaimer--line')
  .replace('Застройщик — ООО «СЗ „Окоём Затон“». Проектная декларация — на', 'ООО «СЗ „Окоём Затон“» · проектная декларация — на')
  .replace('(демо: юрлица вымышлены).</p>', '(демо: юрлица вымышлены)</p>');
describe('lint-ads: [legal-zhk]', () => {
  const sec = (inner: string) => `<section>${inner}</section>`;
  const price = (q = 'tz-1 tz-2', t = 'от 11,8 млн ₽') => `<p><span data-price data-queue="${q}">${t}</span></p>`;
  const L = (re: string | RegExp) => (typeof re === 'string' ? `[legal-zhk] /zhk/tihiy-zaton/: ${re}` : re);
  it.each([
    ['Dz без data-queues', DZ_TZ.replace(' data-queues="tz-1 tz-2"', ''), [L('Dz без data-queues')]],
    [
      'Dz с concept-очередью',
      DZ_TZ.replace('tz-1 tz-2', 'tz-1 vl-2'),
      [L('Dz: очереди vl-2 нет среди sale·presale·built (concept — никогда)')],
    ],
    [
      'Dz без демо-хвоста',
      DZ_TZ.replace(' (демо: юрлица вымышлены)', ''),
      [/^\[legal-zhk\] .*: Dz «tz-1 tz-2»: текст ≠ шаблону 70 §70\.3\.3/],
    ],
    [
      'Dz с чужим застройщиком',
      DZ_TZ.replace('Затон“».', 'Затон“», ООО «СЗ „Окоём Луг“».'),
      [/лишний застройщик «ООО «СЗ „Окоём Луг“»»/, /текст ≠ шаблону/],
    ],
    ['Dz: РВЭ не тот', DZ_SG.replace('000101', '000999'), [/Dz «sg-1»: текст ≠ шаблону/]],
    [
      'Dz: ссылка не на declaration.url',
      DZ_TZ.replace('https://xn--80az8a.xn--d1aqf.xn--p1ai/', 'https://example.ru/'),
      [L('Dz: ссылка наш.дом.рф → https://example.ru/ ≠ https://xn--80az8a.xn--d1aqf.xn--p1ai/')],
    ],
    [
      'Dz: ссылка без noopener',
      DZ_TZ.replace(' rel="noopener"', ''),
      [L('Dz: ссылка наш.дом.рф без rel="noopener" target="_blank" (70 §70.2.2 п. 5)')],
    ],
    [
      'Dz: наш.дом.рф не ссылка',
      DZ_TZ.replace(/<a [^>]*>(наш\.дом\.рф)<span[^<]*<\/span><\/a>/, '$1'),
      [L('Dz «tz-1 tz-2»: «наш.дом.рф» — не ссылка на declaration.url')],
    ],
    ['Dz в [hidden]', `<div hidden>${DZ_TZ}</div>`, [L('Dz «tz-1 tz-2» скрыта ([hidden]) — оговорка не сворачивается (70 §70.2.2 п. 2)')]],
    ['Dz в aria-hidden', `<div aria-hidden="true">${DZ_TZ}</div>`, [/скрыта \(aria-hidden\)/]],
    ['Dz в закрытом details', `<details><summary>Оговорка</summary>${DZ_TZ}</details>`, [/скрыта \(закрытый <details>\)/]],
    ['Dz в шаблоне — не ошибка', `<template>${DZ_TZ}</template>`, []],
    // variant="line" (D139 п. 8): строка превью шахматки сверяется со своей формой; класс без формы и форма без класса — ✗
    ['Dz-строка .disclaimer--line — чисто', DZ_LINE, []],
    [
      'Dz-строка с полным текстом А',
      DZ_TZ.replace('disclaimer--zhk', 'disclaimer--zhk disclaimer--line'),
      [/Dz «tz-1 tz-2»: текст ≠ шаблону/],
    ],
    ['строка без класса --line', DZ_LINE.replace(' disclaimer--line', ''), [/Dz «tz-1 tz-2»: текст ≠ шаблону/]],
    ['Dz-строка у сданного — шаблон В', DZ_SG.replace('disclaimer--zhk', 'disclaimer--zhk disclaimer--line'), []],
    [
      'Dz-строка у двух застройщиков — шаблон Б, не строка',
      DZ_LINE.replace('tz-1 tz-2', 'tz-1 tz-2 vl-1'),
      [/Dz «tz-1 tz-2 vl-1»: текст ≠ шаблону 70 §70\.3\.3: «ООО .* · проектная декларация.*» ≠ «Застройщики: /],
    ],
  ] as const)('%s', (_, extra, want) => expectErrors(zhk(extra as string), [...want]));
  it.each([
    [
      'цена без Dz в своей section',
      sec(price('tz-1', '19 450 000 ₽')),
      [L('[data-price] «19 450 000 ₽» (tz-1): нет видимой Dz с этими очередями в своей <section>')],
    ],
    [
      'Dz не со всеми очередями цены (⊇)',
      sec(price('tz-1 tz-2') + DZ_TZ.replace('tz-1 tz-2', 'tz-1')),
      [/Dz «tz-1»: текст ≠ шаблону/, L('[data-price] «от 11,8 млн ₽» (tz-1 tz-2): нет видимой Dz с этими очередями в своей <section>')],
    ],
    ['цена без data-queue', sec(`<p data-price>от 11,8 млн ₽</p>${DZ_TZ}`), [L('[data-price] без data-queue: «от 11,8 млн ₽»')]],
    ['очередь — у карточки', sec(`<article data-lot="tz-k1-2" data-queue="tz-1"><p data-price>19 450 000 ₽</p></article>${DZ_TZ}`), []],
    [
      'счётчик сданного без Dz',
      sec(`<p data-count data-queue="sg-1">10 в продаже</p>${DZ_TZ}`),
      [L('[data-count] «10 в продаже» (sg-1): нет видимой Dz с этими очередями в своей <section>')],
    ],
    [
      'цену покрывает только скрытая Dz',
      sec(price() + `<div hidden>${DZ_TZ}</div>`),
      [/скрыта \(\[hidden\]\)/, /нет видимой Dz с этими очередями в своей <section>/],
    ],
    ['цена шаблона — Dz того же шаблона', `<template id="tpl-x">${sec(price() + DZ_TZ)}</template>`, []],
    [
      '«от X» ЖК в карточке — все очереди',
      `<article class="zhk-card">${price('tz-1')}</article>`,
      [L('«от 11,8 млн ₽» ЖК tihiy-zaton: в data-queue нет tz-2 (все продаваемые очереди)')],
    ],
  ] as const)('%s', (_, extra, want) => expectErrors(zhk(extra as string), [...want]));
  it('шапка, nav, #menu — без цен; бар — цена с Dz страницы', () => {
    const html = page({ main: zhkMain() });
    expectErrors(lint(html.replace('<nav>', '<nav><span data-price data-queue="tz-1 tz-2">от 11,8 млн ₽</span>')).errors, [
      L('[data-price] в шапке, nav или #menu (D89 п. 6)'),
    ]);
    expectErrors(
      lint(html.replace('</main>', '</main><dialog id="menu"><p data-count data-queue="tz-1 tz-2">612 в продаже</p></dialog>')).errors,
      [
        L('[data-count] в шапке, nav или #menu (D89 п. 6)'),
        L('[data-count] «612 в продаже» (tz-1 tz-2): нет видимой Dz с этими очередями в своей <dialog>'),
      ],
    );
    const bar = '<nav class="mobile-bar"><div class="bar__lot"><p data-price data-queue="tz-1 tz-2">от 11,8 млн ₽</p></div></nav>';
    expectErrors(lint(html.replace('</main>', `</main>${bar}`)).errors, []);
    expectErrors(lint(html.replace('</main>', `</main>${bar.replace('tz-1 tz-2', 'sg-1')}`)).errors, [
      L('[data-price] «от 11,8 млн ₽» (sg-1): нет видимой Dz с этими очередями в своей странице (бар)'),
    ]);
  });
  it('место Dz на /zhk/** (D89 п. 7): под H1 до первого H2; на лоте — сразу после цены', () => {
    const late = `<section><h1>ЖК «Тихий затон»</h1><p>${price().slice(3, -4)}</p></section><section><h2>Квартиры</h2>${DZ_TZ}</section>`;
    expectErrors(lint(page({ main: late })).errors, [
      L('[data-price] «от 11,8 млн ₽» (tz-1 tz-2): нет видимой Dz с этими очередями в своей <section>'),
      L('нет Dz в первом блоке страницы (под H1, D89 п. 7)'),
    ]);
    const LOT = '/zhk/tihiy-zaton/kvartira/k4-118/';
    const lotOk = `<section><h1>Квартира № 118</h1><p><span data-price data-queue="tz-2">19 450 000 ₽</span></p>${DZ_TZ.replace('tz-1 tz-2', 'tz-2').replace('Застройщик —', 'Застройщик (2-я очередь) —')}<h2>Планировка</h2></section>`;
    expectErrors(lint(page({ main: lotOk }), LOT).errors, []);
    const lotLate = lotOk.replace(/(<p class="disclaimer[^]*?<\/p>)(<h2>Планировка<\/h2>)/, '$2$1');
    expectErrors(lint(page({ main: lotLate }), LOT).errors, [
      `[legal-zhk] ${LOT}: нет Dz в первом блоке страницы (сразу после цены, D89 п. 7)`,
    ]);
  });
});

describe('lint-ads: [price-attr]', () => {
  it.each([
    [
      '₽ вне [data-price]',
      '<p>Квартира за 19 450 000 ₽ у воды</p>',
      [/^\[price-attr\] .*: «19 450 000 ₽» вне \[data-price\] и \[data-ad\]: «Квартира за 19 450 000 ₽ у воды»$/],
    ],
    ['константа закона', '<p>Вклады застрахованы до 10 млн ₽</p>', []],
    ['<br> не режет цену', '<p>Квартира от 12 000 000<br>₽</p>', [/«12 000 000 ₽» вне \[data-price\]/]],
    ['<svg> не режет цену', '<p>Квартира 12 000 000 <svg class="ic"></svg>₽</p>', [/«12 000 000 ₽» вне \[data-price\]/]],
    ['<img> не режет цену', '<p>Квартира 12 000 000<img src="/r.svg" alt="">₽</p>', [/«12 000 000 ₽» вне \[data-price\]/]],
    ['тыс. ₽ — умножение на 1 000 (market.reference)', '<p>Субсидия 500 тыс. ₽</p>', []],
    ['тыс. ₽ не из справочника', '<p>Субсидия 501 тыс. ₽</p>', [/«501 тыс\. ₽» вне \[data-price\]/]],
    [
      'оговорка — не исключение',
      '<p class="disclaimer" data-disclaimer="price">Квартира за 19 450 000 ₽</p>',
      [/«19 450 000 ₽» вне \[data-price\]/],
    ],
  ] as const)('%s', (_, html, want) => expectErrors(zhk(html), [...want]));
  it('цена в футере — тоже ошибка; юр. страницы — можно', () => {
    expectErrors(lint(page({ main: zhkMain(), footer: '<p>Квартиры от 9 800 000 ₽</p>' })).errors, [/«9 800 000 ₽» вне \[data-price\]/]);
    expectErrors(lint(page({ main: '<p>Квартира за 19 450 000 ₽</p>' }), '/pravovaya-informaciya/politika/').errors, []);
  });
  it('новость с акцией кончается offer и Dz (D105 п. 3)', () => {
    const N = '/novosti/skidka/';
    const art = (tail: string) =>
      page({ main: `<article><h1>Скидка</h1><p>Подробности — <a href="/akcii/tz-terrasy-5/">на странице акции</a>.</p>${tail}</article>` });
    const legal = `<div class="legal"><div data-disclaimer="offer"><p>Условия акции — на странице акции, не оферта.</p></div>${DZ_TZ}</div>`;
    expectErrors(lint(art(legal), N).errors, []);
    expectErrors(lint(art(`${legal}<p>Ещё абзац</p>`), N).errors, [
      `[price-attr] ${N}: новость с акцией: в конце нет Dz (D105 п. 3)`,
      `[price-attr] ${N}: новость с акцией: в конце нет <Disclaimer kind="offer"> (D105 п. 3)`,
    ]);
    expectErrors(lint(art(`<div class="legal">${DZ_TZ}</div>`), N).errors, [
      `[price-attr] ${N}: новость с акцией: в конце нет <Disclaimer kind="offer"> (D105 п. 3)`,
    ]);
  });
});

describe('lint-ads: [concept], [concept-totals], [presale], [built]', () => {
  const cb = (inner: string) => `<section data-queue-status="concept"><h3>2-я очередь</h3>${inner}</section>`;
  const C = (what: string) => `[concept] /zhk/tihiy-zaton/: ${what}`;
  it.each([
    ['год', cb('<p>Ввод в 2029 году</p>'), [C('в concept-блоке год: «2-я очередь Ввод в 2029 году»')]],
    ['₽', cb('<p>От 30 млн ₽</p>'), [C('в concept-блоке ₽: «2-я очередь От 30 млн ₽»')]],
    ['квартал', cb('<p>Ввод IV кв.</p>'), [C('в concept-блоке квартал: «2-я очередь Ввод IV кв.»')]],
    ['лот', cb('<p data-lot="x">Квартира</p>'), [C('в concept-блоке [data-lot]')]],
    ['Dz', cb(DZ_TZ), [C('в concept-блоке Dz')]],
    ['waitlist', cb('<p class="waitlist">Сообщить</p>'), [C('в concept-блоке waitlist')]],
    ['по канону', cb('<p>Проект на стадии проектирования. Продажи не ведутся.</p>'), []],
    ['лот concept-очереди', '<p data-lot="vl-k4-1">Квартира</p>', [C('лот concept-очереди vl-k4-1')]],
    ['data-queue concept', '<p data-queue="vl-2">2-я очередь</p>', [C('data-queue="vl-2" — concept-очередь')]],
  ] as const)('[concept] %s', (_, html, want) => expectErrors(zhk(html), [...want]));
  it('[concept] JSON-LD ссылается на лот concept-очереди', () => {
    const ld = '<script type="application/ld+json">{"@graph":[{"@type":"Thing","identifier":"lot/vl-k4-1"}]}</script>';
    expectErrors(lint(page({ main: zhkMain(), head: ld })).errors, [
      '[concept] /zhk/tihiy-zaton/: JSON-LD ссылается на лот concept-очереди (JSON-LD identifier)',
    ]);
  });
  it('[concept-totals] — числа ВЛ с vl-2', () => {
    expectErrors(lint(page({ main: '<h1>ЖК «Высокий луг»</h1><p>5 домов и 148 квартир</p>' }), '/zhk/vysokiy-lug/').errors, [
      '[concept-totals] /zhk/vysokiy-lug/: «5 дом…» у vysokiy-lug — число вместе с concept-очередью (D82)',
      '[concept-totals] /zhk/vysokiy-lug/: «148 квартир…» у vysokiy-lug — число вместе с concept-очередью (D82)',
    ]);
    expectErrors(lint(page({ main: '<h1>ЖК «Высокий луг»</h1><p>3 дома и 90 квартир</p>' }), '/zhk/vysokiy-lug/').errors, []);
  });
  it('[presale] — ссылки на выдачу (и абсолютные), лот и бронь очереди presale, рассрочка на T07 presale', () => {
    expectErrors(zhk('<p><a href="/zhk/vysokiy-lug/kvartiry/">Квартиры</a></p>'), [
      '[presale] /zhk/tihiy-zaton/: ссылка на /zhk/vysokiy-lug/kvartiry/ у presale-ЖК',
    ]);
    expectErrors(zhk('<p><a href="https://localhost/zhk/vysokiy-lug/shahmatka/">Шахматка</a></p>'), [
      '[presale] /zhk/tihiy-zaton/: ссылка на /zhk/vysokiy-lug/shahmatka/ у presale-ЖК',
    ]);
    expectErrors(zhk('<p><a href="/zhk/vysokiy-lug/planirovki/">Планировки</a></p>'), []);
    expectErrors(zhk('<p data-lot="vl-k1-1" data-queue="vl-1">Квартира</p>'), ['[presale] /zhk/tihiy-zaton/: лот у presale-очереди vl-1']);
    expectErrors(zhk('<button data-intent="book" data-queue="vl-1">Забронировать</button>'), [
      /нет видимой Dz/,
      '[presale] /zhk/tihiy-zaton/: бронь у presale-очереди vl-1',
    ]);
    const VL = '/zhk/vysokiy-lug/planirovki/3e-64m/';
    expectErrors(
      lint(
        page({
          main: '<h1>Планировка</h1><section id="rassrochka" data-ad="installment"><div class="ad-head">a</div><div class="ad-body">b</div></section>',
        }),
        VL,
      ).errors,
      [`[presale] ${VL}: рассрочка у presale-очереди: в <Raschet> — только ипотека (70 §70.3.1)`],
    );
  });
  it('[built] — эскроу в блоке сданного; лот сданной очереди целиком; рассрочка у сданного', () => {
    expectErrors(zhk('<section data-queue-status="built"><p>Оплата через эскроу</p></section>'), [
      '[built] /zhk/tihiy-zaton/: «эскроу» в блоке сданного дома',
    ]);
    expectErrors(zhk('<section data-queue-status="built"><p>Срок ввода — IV кв.</p></section>'), [
      '[built] /zhk/tihiy-zaton/: «Срок ввода» в блоке сданного дома',
    ]);
    expectErrors(zhk('<section data-queue-status="built"><p>Ключи сразу, договор купли-продажи</p></section>'), []);
    const SG = '/zhk/sosnovaya-gryada/kvartira/k2-25/';
    expectErrors(lint(page({ main: '<h1>Квартира</h1><p>Проектная декларация опубликована</p>' }), SG).errors, [
      `[built] ${SG}: «Проектная деклараци» в блоке сданного дома`,
    ]);
    expectErrors(
      lint(
        page({
          main: '<h1>Квартира</h1><section id="rassrochka" data-ad="installment"><div class="ad-head">a</div><div class="ad-body">b</div></section>',
        }),
        SG,
      ).errors,
      [`[built] ${SG}: рассрочка у сданного дома: только ипотека, «Условия рассрочки по ДКП — у менеджера» (70 §70.5)`],
    );
  });
  it('клиентский JSON: concept и лоты presale — ошибки', () => {
    const dist = mkdtempSync(join(tmpdir(), 'json-'));
    mkdirSync(join(dist, '_astro'));
    writeFileSync(
      join(dist, '_astro/catalog.a.json'),
      JSON.stringify({
        b: [
          ['vl-k4', 0],
          ['tz-k1', 1],
        ],
        rows: [['vl-k1-1']],
      }),
    );
    const r = new Report();
    checkJson({ ...ctx(), dist }, ['_astro/catalog.a.json'], r);
    expect(r.errors).toEqual([
      '[concept] /_astro/catalog.a.json: concept в клиентском JSON: vl-k4 (70 §70.3.6)',
      '[presale] /_astro/catalog.a.json: лоты presale в клиентском JSON: vl-k1-1 (D9)',
    ]);
    rmSync(dist, { recursive: true, force: true });
  });
});

describe('lint-ads: [forms-consent]', () => {
  const F = (re: string) => `[forms-consent] /zhk/tihiy-zaton/: форма ${re}`;
  const f = (html: string) => zhk(`<section>${html}</section>`);
  it.each([
    ['ПДн отмечен', form('viewing', { pdChecked: true }), [F('viewing: consent_pd отмечен по умолчанию')]],
    [
      'ссылка в label',
      form('viewing').replace('персональных данных</label>', 'персональных <a href="/x/">данных</a></label>'),
      [F('viewing: ссылка внутри <label> consent_pd')],
    ],
    [
      'подпись согласия не по D86',
      form('viewing').replace('Даю согласие на обработку персональных данных', 'Согласен с обработкой данных'),
      [
        F(
          'viewing: подпись consent_pd «Согласен с обработкой данных» ≠ «Даю согласие на обработку персональных данных» (70 §70.10.3, D86)',
        ),
      ],
    ],
    [
      'подпись рекламы без каналов',
      form('viewing').replace(' по телефону, в СМС, письмах и мессенджере', ''),
      [/^\[forms-consent\] .*: форма viewing: подпись consent_ad «Даю согласие получать рекламу и предложения» ≠ /],
    ],
    [
      'clientConsent без имени агента',
      form('partner').replace(/ ООО «ГК „Окоём“» для фиксации/, ' для фиксации'),
      [/: форма partner: подпись clientConsent «Клиент разрешил передать его имя и телефон для фиксации» ≠ /],
    ],
    ['waitlist по канону', form('waitlist'), []],
    [
      'waitlist без обязательной рекламы',
      form('waitlist').replace('name="consent_ad" required', 'name="consent_ad"'),
      [F('waitlist: consent_ad без required (обязателен только в subscribe и waitlist)')],
    ],
    [
      'callback с обязательной рекламой',
      form('callback').replace('name="consent_ad"', 'name="consent_ad" required'),
      [F('callback: consent_ad с required (обязателен только в subscribe и waitlist)')],
    ],
    [
      'ПДн не обязателен',
      form('callback').replace('name="consent_pd" required', 'name="consent_pd"'),
      [F('callback: consent_pd без required')],
    ],
    [
      'не checkbox',
      form('callback').replace('type="checkbox" name="consent_pd"', 'type="radio" name="consent_pd"'),
      [F('callback: consent_pd — не checkbox')],
    ],
    ['partner по канону', form('partner'), []],
    [
      'partner без clientConsent',
      form('partner').replace(/<label><input type="checkbox" name="clientConsent" required>[^<]*<\/label>/, ''),
      [F('partner: нет обязательного clientConsent')],
    ],
    [
      'partner: clientConsent необязателен',
      form('partner').replace('name="clientConsent" required', 'name="clientConsent"'),
      [F('partner: нет обязательного clientConsent')],
    ],
    [
      'без демо-строки',
      form('viewing').replace(/<p class="disclaimer" data-disclaimer="demo">[^<]*<\/p>/, ''),
      [F('viewing: нет демо-строки «Это демо: заявка никуда не уйдёт.»')],
    ],
    [
      'без Политики',
      form('viewing').replace('/pravovaya-informaciya/politika/', '/x/'),
      [F('viewing: нет ссылки /pravovaya-informaciya/politika/ (Политика у кнопки)')],
    ],
    [
      '«Вы принимаете Политику»',
      form('viewing').replace('Как мы обрабатываем данные — в', 'Вы принимаете Политику, см.'),
      [F('viewing: «Вы принимаете Политику» — нельзя')],
    ],
    [
      'форма с ПДн без согласий',
      '<form method="post"><label>Телефон <input type="tel" name="tel"></label><button>Отправить</button></form>',
      [
        F('?: согласия — (нужны ровно consent_pd и consent_ad)'),
        F('?: нет ссылки /pravovaya-informaciya/soglasie-pd/ (текст согласия на ПДн)'),
        F('?: нет ссылки /pravovaya-informaciya/soglasie-reklama/ (текст согласия на рекламу)'),
        F('?: нет ссылки /pravovaya-informaciya/politika/ (Политика у кнопки)'),
        F('?: нет демо-строки «Это демо: заявка никуда не уйдёт.»'),
      ],
    ],
    ['поиск без ПДн — не форма заявки', '<form role="search"><input type="search" name="q" aria-label="Поиск по ЖК"></form>', []],
  ] as const)('%s', (_, html, want) => expectErrors(f(html), [...want]));
  it('шаблон формы tpl-lead-*', () => {
    expectErrors(
      zhk(
        `<template id="tpl-lead-callback">${form('callback').replace('<input type="hidden" name="lead" value="callback page">', '').replace('name="consent_pd" required', 'name="consent_pd"')}</template>`,
      ),
      [F('callback (шаблон): consent_pd без required')],
    );
  });
});

describe('lint-ads: [demo-first], [demo-links], [agent]', () => {
  const html = page({ main: zhkMain() });
  const D = (m: string) => `[demo-first] /zhk/tihiy-zaton/: ${m}`;
  it.each([
    ['ссылка до плашки', html.replace('<body>', '<body><a href="/">лого</a>'), [D('первый ребёнок body — не .demo-bar')]],
    [
      'нет skip-link',
      html.replace('<a class="skip-link" href="#main">Перейти к содержанию</a>', ''),
      [D('первый ребёнок .demo-bar — не a.skip-link[href="#main"]'), D('первый фокусируемый — <a>, не skip-link')],
    ],
    ['skip-link не на #main', html.replace('href="#main"', 'href="#top"'), [D('первый ребёнок .demo-bar — не a.skip-link[href="#main"]')]],
    [
      'skip-link не первый фокусируемый',
      html.replace('<a class="skip-link" href="#main"', '<a class="skip-link" href="#main" tabindex="-1"'),
      [D('первый фокусируемый — <a>, не skip-link')],
    ],
    ['нет #main', html.replace('<main id="main">', '<main>'), [D('нет #main — цели skip-link')]],
    [
      'футер без демо-строки',
      html.replace(/<p class="disclaimer" data-disclaimer="demo">Демо-проект: компания[^<]*<\/p>/, ''),
      [D('в футере нет [data-disclaimer="demo"]')],
    ],
  ] as const)('[demo-first] %s', (_, h, want) => expectErrors(lint(h).errors, [...want]));
  it('[demo-first] футер статьи — не футер сайта', () => {
    expectErrors(lint(page({ main: zhkMain('<article><p>Текст</p><footer><p>Подпись</p></footer></article>') })).errors, []);
  });
  it.each([
    ['t.me', 'https://t.me/okoem', ['[demo-links] /zhk/tihiy-zaton/: https://t.me/okoem: в демо мессенджеры → /o-proekte/#messendzhery']],
    ['telegram.me', 'https://telegram.me/okoem', [/telegram\.me\/okoem: в демо мессенджеры/]],
    ['tg://', 'tg://resolve?domain=okoem', [/tg:\/\/resolve\?domain=okoem: в демо мессенджеры/]],
    ['max.ru', 'https://max.ru/okoem', [/max\.ru\/okoem: в демо/]],
    ['шаринг можно', 'https://t.me/share/url?url=x', []],
  ] as const)('[demo-links] %s', (_, href, want) => expectErrors(zhk(`<p><a href="${href}">Канал</a></p>`), [...want]));
  it('[agent] — «Продавец — ГК» и футер без агента застройщиков (D81)', () => {
    expectErrors(zhk('<p>Продавец — ООО «ГК „Окоём“»</p>'), [
      '[agent] /zhk/tihiy-zaton/: «Продавец — ГК»: продаёт застройщик, ГК — агент (D81)',
    ]);
    expectErrors(lint(html.replace('(агент застройщиков)', '')).errors, [
      '[agent] /zhk/tihiy-zaton/: футер: нет «Сайт и офис продаж — ООО «ГК „Окоём“» (агент застройщиков)»',
    ]);
    expectErrors(lint(page({ main: zhkMain() }), '/kontakty/').errors, [
      '[agent] /kontakty/: страница: нет «Сайт и офис продаж — ООО «ГК „Окоём“» (агент застройщиков)»',
    ]);
  });
});

describe('lint-ads: [ai-badge], [ai-alt]', () => {
  const A = (m: string) => `[ai-badge] /zhk/tihiy-zaton/: ${m}`;
  const build = (badge: string, width = 1440) =>
    `<span class="img"><img src="/_astro/tz-BUILD-1.Ab_1.jpg" width="${width}" alt="ИИ-изображение: стройка">${badge}</span>`;
  const b = (t: string) => `<span class="badge badge--ai" aria-hidden="true">${t}</span>`;
  it.each([
    ['без метки', imgAi('ИИ-визуализация: двор', ''), [A('кадр ИИ tz-EXT~4x3.Abc_2.jpg без .badge--ai')]],
    [
      'метка без aria-hidden',
      imgAi(undefined, '<span class="badge badge--ai">Визуализация · ИИ</span>'),
      [A('.badge--ai tz-EXT~4x3.Abc_2.jpg без aria-hidden="true"')],
    ],
    [
      '«ИИ» у большого кадра',
      imgAi(undefined, b('ИИ')),
      [A('метка tz-EXT~4x3.Abc_2.jpg «ИИ» ≠ «Визуализация · ИИ»; «ИИ» — только у кадра < 160 px (70 §70.15.3)')],
    ],
    ['«ИИ» у кадра < 160 px (width)', imgAi(undefined, b('ИИ')).replace('width="1440"', 'width="120"'), []],
    ['«ИИ» у кадра < 160 px (sizes)', imgAi(undefined, b('ИИ')).replace('srcset=', 'sizes="(min-width:64em) 120px, 96px" srcset='), []],
    [
      '«ИИ» у кадра sizes 18vw — большой',
      imgAi(undefined, b('ИИ')).replace('srcset=', 'sizes="(min-width:100em) 269px, 18vw" srcset='),
      [A('метка tz-EXT~4x3.Abc_2.jpg «ИИ» ≠ «Визуализация · ИИ»; «ИИ» — только у кадра < 160 px (70 §70.15.3)')],
    ],
    [
      'стройка — «photo»',
      build(b('Визуализация · ИИ')),
      [
        A(
          'метка tz-BUILD-1.Ab_1.jpg «Визуализация · ИИ» ≠ «ИИ-изображение, не реальная съёмка»; «ИИ» — только у кадра < 160 px (70 §70.15.3)',
        ),
      ],
    ],
    ['стройка по канону', build(b('ИИ-изображение, не реальная съёмка')), []],
    [
      'постер видео без метки',
      '<div class="img"><video poster="/_astro/tz-EXT~4x3.Pq_1.jpg"></video></div>',
      [A('кадр ИИ tz-EXT~4x3.Pq_1.jpg (постер видео) без .badge--ai')],
    ],
    ['alt не «ИИ-»', imgAi('Дома у воды'), ['[ai-alt] /zhk/tihiy-zaton/: alt кадра ИИ tz-EXT~4x3.Abc_2.jpg не с «ИИ-»: «Дома у воды»']],
  ] as const)('%s', (_, html, want) => expectErrors(zhk(html), [...want]));
  it('стройка T11: текст «В демо кадры стройки созданы нейросетью.»', () => {
    const T11 = '/zhk/tihiy-zaton/hod-stroitelstva/';
    const main = `<h1>Ход строительства</h1>${build(b('ИИ-изображение, не реальная съёмка'))}`;
    expectErrors(lint(page({ main }), T11).errors, [
      `[ai-badge] ${T11}: стройка: нет «В демо кадры стройки созданы нейросетью. …» (70 §70.15.3)`,
    ]);
    expectErrors(
      lint(page({ main: `${main}<p>В демо кадры стройки созданы нейросетью. В настоящем проекте здесь — фото.</p>` }), T11).errors,
      [],
    );
  });
  it('og:image:alt кадра ИИ — «ИИ-»', () => {
    expectErrors(lint(page({ main: zhkMain() }).replace('ИИ-визуализация: ЖК «Тихий затон»', 'ЖК «Тихий затон»')).errors, [
      '[ai-alt] /zhk/tihiy-zaton/: og:image:alt кадра ИИ не с «ИИ-»: «ЖК «Тихий затон»»',
    ]);
  });
});

describe('lint-ads: правки r2 — [built], заглушки D125, шаблоны, T20, Tab, кадры, формы', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const SG = '/zhk/sosnovaya-gryada/kvartira/k2-25/';
  const dzOf = (ids: string, text: string) =>
    `<p class="disclaimer disclaimer--zhk lot-legal" data-disclaimer="zhk" data-queues="${ids}">${text.replace('наш.дом.рф', `<a href="${NASH}" rel="noopener" target="_blank">наш.дом.рф</a>`)}</p>`;
  const NASH = 'https://xn--80az8a.xn--d1aqf.xn--p1ai/';
  const L = legalFixture();
  const dzSimilar = dzOf(
    'tz-1 oy-1',
    zhkTextExpected([L.queues.get('tz-1'), L.queues.get('oy-1')] as never, { phasesOf: (id: string) => L.projectPhases.get(id) ?? 1 }),
  );
  const sgLot = (similar: string) =>
    page({
      main: `<section><h1>Квартира № 25</h1><p><span data-price data-queue="sg-1">19 450 000 ₽</span></p>${DZ_SG}<h2>Планировка</h2></section>${similar}`,
    });
  const similar = `<section class="similar"><h2>Похожие квартиры</h2>
<article class="lot-card" data-lot="tz-k1-2" data-queue="tz-1"><p data-price>19 450 000 ₽</p><p>Ввод — IV кв. 2027, оплата через эскроу</p></article>
<article class="lot-card" data-lot="oy-k1-3" data-queue="oy-1"><p data-price>21 000 000 ₽</p></article>${dzSimilar}</section>`;
  it('[built]: сданный лот с похожими ТЗ и ОЯ — Dz «Б» и карточки строящихся вне блока built (0 ✗)', () => {
    expect(dzSimilar).toContain('Проектные декларации');
    expectErrors(lint(sgLot(similar), SG).errors, []);
    // свой текст сданного дома по-прежнему проверяется
    expectErrors(lint(sgLot(`<section><h2>Оплата</h2><p>Расчёты через эскроу</p></section>${similar}`), SG).errors, [
      `[built] ${SG}: «эскроу» в блоке сданного дома`,
    ]);
    // [data-queue-status="built"] внутри — тоже без чужих карточек
    expectErrors(zhk(`<section data-queue-status="built"><p>Ключи сразу</p>${similar}</section>`), []);
  });
  it('заглушки D125: файл с меткой зоны z — △ «заглушка z», на интеграции — ✗; своя метка — не заглушка', () => {
    const TODO = ['TODO', '('].join(''); // метка §7.4 из частей: zone-guard считает их в файлах зоны
    const root = mkdtempSync(join(tmpdir(), 'stubs-'));
    dirs.push(root);
    const put = (rel: string, body: string) => {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), body);
    };
    put('src/components/zhk/ZhkCard.astro', `---\n// ${TODO}complex): заглушка ZhkCard\n---\n<article class="zhk-card"></article>`);
    put('src/components/buy/Raschet.astro', '---\n// Raschet buy\n---');
    put('src/components/lot/PlanCard.astro', `---\n// ${TODO}lot): заглушка\n---`);
    expect(loadStubs(root, 'catalog').map((x: { owner: string; file: string }) => `${x.owner} ${x.file}`)).toEqual([
      'complex src/components/zhk/ZhkCard.astro',
      'lot src/components/lot/PlanCard.astro',
    ]);
    expect(loadStubs(root, 'complex').map((x: { owner: string }) => x.owner)).toEqual(['lot']);
    const html = page({
      main: zhkMain('<section><article class="zhk-card zhk-card--grid"><p data-price>от 11,8 млн ₽</p></article></section>'),
    });
    const legal = { ...legalFixture(), stubs: loadStubs(root, 'catalog') };
    const r = new Report();
    checkPage(parsePage(html, P), { ...ctx({ integrated: false }), legal }, r);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      '[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «от 11,8 млн ₽» (заглушка complex (D125, zhk/ZhkCard.astro))',
    ]);
    const r2 = new Report();
    checkPage(parsePage(html, P), { ...ctx({ integrated: true }), legal }, r2);
    expect(r2.errors).toEqual(['[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «от 11,8 млн ₽»']);
    // нарушение вне заглушки — ✗ и до интеграции
    const r3 = new Report();
    checkPage(
      parsePage(page({ main: zhkMain('<section><p data-price>от 11,8 млн ₽</p></section>') }), P),
      { ...ctx({ integrated: false }), legal },
      r3,
    );
    expect(r3.errors).toEqual(['[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «от 11,8 млн ₽»']);
  });
  it('[legal-zhk]: цена в <template> без очереди — △ (очередь клона — e2e); вне шаблона — ✗', () => {
    const r = lint(page({ main: zhkMain('<template id="tpl-cmp-h"><p data-price></p></template>') }));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      '[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «» (<template id="tpl-cmp-h">: очередь клона — e2e/legal/clones.spec после наполнения)',
    ]);
  });
  it('[legal-zhk]: цена в <template> вне E2E_CLONES (фильтры, квиз) — △ до интеграции, на ней ✗ (ревью r2·10.11)', () => {
    const html = page({ main: zhkMain('<template id="tpl-quiz-step"><p data-price>от 9,8 млн ₽</p></template>') });
    const r = new Report();
    checkPage(parsePage(html, P), { ...ctx({ integrated: false }) }, r);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      '[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «от 9,8 млн ₽» (<template id="tpl-quiz-step">) (<template id="tpl-quiz-step">: клон вне e2e/legal/clones.spec — на интеграции ✗)',
    ]);
    const r2 = new Report();
    checkPage(parsePage(html, P), { ...ctx({ integrated: true }) }, r2);
    expect(r2.errors).toEqual([
      '[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «от 9,8 млн ₽» (<template id="tpl-quiz-step">)',
    ]);
    expect([...E2E_CLONES].sort()).toEqual(['tpl-cmp-h', 'tpl-flt-sum', 'tpl-lot-tile']);
  });
  it('[legal-zhk]: Dz в .vh, закрытом диалоге или с датой старта в будущем цену не покрывает; общий диалог — покрывает', () => {
    const price = '<p><span data-price data-queue="tz-1 tz-2">от 11,8 млн ₽</span></p>';
    const no = /нет видимой Dz с этими очередями в своей <section>/;
    for (const dz of [
      DZ_TZ.replace('class="disclaimer', 'class="vh disclaimer'),
      `<dialog>${DZ_TZ}</dialog>`,
      `<noscript>${DZ_TZ}</noscript>`,
      `<span data-after="2026-11-14">${DZ_TZ}</span>`,
      `<span data-before="2026-11-14" hidden>${DZ_TZ}</span>`,
      `<div style="visibility:hidden">${DZ_TZ}</div>`,
    ]) {
      const errs = zhk(`<section>${price}${dz}</section>`);
      expect(
        errs.some((e) => no.test(e)),
        `${dz.slice(0, 60)}\n${errs.join('\n')}`,
      ).toBe(true);
    }
    // сама Dz в диалоге или с датой — не «скрыта»: покажется вместе со своим контейнером
    expectErrors(zhk(`<dialog id="lead"><section>${price}${DZ_TZ}</section></dialog>`), []);
    expectErrors(zhk(`<section><span data-after="2026-11-14">${price}${DZ_TZ}</span></section>`), []);
    expectErrors(zhk(`<section>${price}<span data-before="2026-11-14">${DZ_TZ}</span></section>`), []);
  });
  it('[offers] T20: акции нет в publishedOffers — ✗; «Акция начнётся …» — ✗ (D134 п. 4: «Начнётся {start:text}»)', () => {
    expectErrors(lint(page({ title: 'Скидка | Окоём · демо', main: '<h1>Скидка</h1>' }), '/akcii/net-takoy/').errors, [
      '[offers] /akcii/net-takoy/: акции «net-takoy» нет в publishedOffers() — страница T20 без правил в данных',
    ]);
    const base = t20Main({
      h1: 'Скидка на первые квартиры «Высокого луга»',
      term: 'Акция начнётся 14 ноября 2026 года. Действует до 15 декабря 2026 года',
      dl: '<dt>Размер</dt><dd>3 % от цены</dd><dt>Срок</dt><dd>с 14 ноября 2026 по 15 декабря 2026</dd><dt>Организатор</dt><dd>ООО «СЗ „Окоём Луг“»</dd>',
    }).replace(
      'Скидка 5 % от цены квартиры с террасой в ЖК «Тихий затон» при подписании ДДУ в срок акции.',
      'Скидка 3 % от цены на 20 квартир 1-й очереди ЖК «Высокий луг» из списка акции.',
    );
    expectErrors(lint(page({ title: 'Скидка на первые квартиры | Окоём · демо', main: base }), '/akcii/vl-pervye-20/').errors, [
      '[offers] /akcii/vl-pervye-20/: акция ещё не началась: нет «Начнётся 14 ноября 2026» (70 §70.6.4, D134 п. 4)',
      '[offers] /akcii/vl-pervye-20/: «Акция начнётся …» — по D134 п. 4 статус «Начнётся {start:text}»',
    ]);
    // «перенача­тся» и прочие слова с «начнётся» внутри — не старт
    expectErrors(
      lint(
        page({ title: 'Скидка на первые квартиры | Окоём · демо', main: base.replace('Акция начнётся', 'Акция неначнётся') }),
        '/akcii/vl-pervye-20/',
      ).errors,
      ['[offers] /akcii/vl-pervye-20/: акция ещё не началась: нет «Начнётся 14 ноября 2026» (70 §70.6.4, D134 п. 4)'],
    );
  });
  it('[demo-first]: tabindex > 0 где угодно — ✗ (порядок Tab, не DOM); 0 и −1 — можно', () => {
    const html = page({
      main: zhkMain(),
      footer: '<a href="/karta-sayta/" tabindex="1">Карта</a><span tabindex="0">x</span><span tabindex="-1">y</span>',
    });
    expectErrors(lint(html).errors, ['[demo-first] /zhk/tihiy-zaton/: tabindex="1" у <a> — Tab придёт сюда раньше skip-link']);
  });
  it('[ai-badge]: растр /_astro/ вне манифеста — △ до интеграции, ✗ на интеграции; чужие пути — не кадры', () => {
    const img = '<section><img src="/_astro/neizvestnyy-kadr.Abc_9.jpg" alt="Кадр"><img src="/plans/tz-2e.png" alt="План"></section>';
    const before = lint(page({ main: zhkMain(img) }), P, { integrated: false });
    expect(before.errors).toEqual([]);
    expect(before.warnings).toEqual([
      '[ai-badge] /zhk/tihiy-zaton/: кадр neizvestnyy-kadr.Abc_9.jpg вне манифеста fixture: метку ИИ не проверить (кадр вне манифеста до интеграции)',
    ]);
    expect(lint(page({ main: zhkMain(img) })).errors).toEqual([
      '[ai-badge] /zhk/tihiy-zaton/: кадр neizvestnyy-kadr.Abc_9.jpg вне манифеста fixture: метку ИИ не проверить',
    ]);
  });
  it('формы: ПДн по name, inputmode и подписи; поле ПДн вне <form>; [forms-no-pii-url] — method и action', () => {
    const f = (html: string) => isLeadForm(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    expect(f('<form><input name="contact"></form>')).toBe(true);
    expect(f('<form><input name="phone_number"></form>')).toBe(true);
    expect(f('<form><input name="x" inputmode="tel"></form>')).toBe(true);
    expect(f('<form><label for="q1">Телефон</label><input id="q1" name="q"></form>')).toBe(true);
    expect(f('<form><label>Ваше имя <input name="q"></label></form>')).toBe(true);
    expect(f('<form><label>Площадь <input name="q"></label><input type="checkbox" name="phone"></form>')).toBe(false);
    expectErrors(zhk('<section><div class="lead"><label>Телефон <input name="q"></label><button>Позвонить</button></div></section>'), [
      '[forms-consent] /zhk/tihiy-zaton/: поле ПДн <input name="q"> вне <form> — согласия D86 не проверить',
    ]);
    const N = (m: string) => `[forms-no-pii-url] /zhk/tihiy-zaton/: форма viewing: ${m}`;
    expectErrors(zhk(form('viewing').replace(' method="post"', '')), [N('method="— (get)" — поля ПДн уйдут в URL')]);
    expectErrors(zhk(form('viewing').replace('method="post"', 'method="GET"')), [N('method="GET" — поля ПДн уйдут в URL')]);
    expectErrors(zhk(form('viewing').replace('action="/spasibo/"', 'action="/spasibo/?src=lot"')), [
      N('action «/spasibo/?src=lot» с query или hash'),
    ]);
    expectErrors(zhk(form('viewing').replace('<button type="submit">', '<button type="submit" formmethod="get">')), [
      N('кнопка formmethod="get"'),
    ]);
  });
  it('run: сборка без PDF при записях documents.json — [pdf-docs] ✗ (verify не зовёт pdf-check отдельно)', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'lint-ads-nopdf-'));
    const root = mkdtempSync(join(tmpdir(), 'lint-ads-docs-'));
    dirs.push(dist, root);
    writeFileSync(join(dist, 'index.html'), page({ main: zhkMain() }));
    mkdirSync(join(root, 'src/data'), { recursive: true });
    mkdirSync(join(root, 'scripts/docs'), { recursive: true });
    writeFileSync(
      join(root, 'src/data/documents.json'),
      JSON.stringify([{ file: '/files/dokumenty/tz/tz-rns-1.pdf', projectId: 'tz', issuer: 'x' }]),
    );
    writeFileSync(join(root, 'scripts/docs/make-pdf.mjs'), '');
    const c = ctx({ dist });
    const res = await run({ ...c, dist, legal: { ...c.legal, root } }, ['pdf-docs']);
    expect(res.errors).toEqual(['[pdf-docs] /files/dokumenty/tz/tz-rns-1.pdf: documents.json: файла нет в сборке']);
  });
});

describe('lint-ads: границы чисел и регулярок спецификации (мутанты r2)', () => {
  const b = (t: string) => `<span class="badge badge--ai" aria-hidden="true">${t}</span>`;
  const small = (sizes: string) => imgAi(undefined, b('ИИ')).replace('srcset=', `sizes="${sizes}" srcset=`);
  const BIG = /«ИИ» — только у кадра < 160 px/;
  it('«ИИ» — только у кадра < 160 px: 159 — можно, 160 — нет; vw — от 1 920 (10vw = 192 px)', () => {
    expectErrors(zhk(small('159px')), []);
    expectErrors(zhk(small('160px')), [BIG]);
    expectErrors(zhk(small('8vw')), []); // 153,6 px
    expectErrors(zhk(small('10vw')), [BIG]); // 192 px; от 1 440 было бы 144
  });
  it('«Цена со старта продаж от X» — тоже «от X» ЖК: все продаваемые очереди', () => {
    expectErrors(
      zhk('<article class="zhk-card"><p><span data-price data-queue="tz-1">Цена со старта продаж от 11,8 млн ₽</span></p></article>'),
      [/ЖК tihiy-zaton: в data-queue нет tz-2 \(все продаваемые очереди\)/],
    );
  });
  it('юр.-страницы без [price-attr]: /pravovaya-informaciya/** и /vladelcam/', () => {
    for (const path of ['/vladelcam/', '/pravovaya-informaciya/oferta/'])
      expectErrors(
        lint(page({ main: '<p>Гарантийный ремонт до 19 450 000 ₽</p>' }), path).errors.filter((e) => e.startsWith('[price-attr]')),
        [],
      );
    expectErrors(
      lint(page({ main: '<p>Гарантийный ремонт до 19 450 000 ₽</p>' }), '/vladeltsam/').errors.filter((e) => e.startsWith('[price-attr]')),
      [/«19 450 000 ₽» вне \[data-price\]/],
    );
  });
  it('[demo-links]: ВКонтакте vk.com — тоже мессенджер D84; шаринг vk.com/share.php и t.me/share/url — можно', () => {
    const D = (u: string) => `[demo-links] /zhk/tihiy-zaton/: ${u}: в демо мессенджеры → /o-proekte/#messendzhery`;
    expectErrors(zhk('<p><a href="https://vk.com/okoem">ВКонтакте</a></p>'), [D('https://vk.com/okoem')]);
    expectErrors(
      zhk('<p><a href="https://vk.com/share.php?url=x">Поделиться</a><a href="https://t.me/share/url?url=x">Telegram</a></p>'),
      [],
    );
  });
  it('Dz «А»: «(n-я очередь)» — только если у ЖК есть очередь вне блока (у ОЯ одна — без)', () => {
    const L = legalFixture();
    const phasesOf = (id: string) => L.projectPhases.get(id) ?? 1;
    expect(zhkTextExpected([L.queues.get('oy-1')] as never, { phasesOf })).toBe(
      'Застройщик — ООО «СЗ „Окоём Яр“». Проектная декларация — на наш.дом.рф ↗ (демо: юрлица вымышлены).',
    );
    expect(zhkTextExpected([L.queues.get('tz-1')] as never, { phasesOf })).toMatch(/^Застройщик \(1-я очередь\) — /);
  });
  it('[ad] в value кнопок submit, button и reset', () => {
    for (const type of ['submit', 'button', 'reset'])
      expectErrors(zhk(`<form role="search"><input type="${type}" value="Ставка от 6 %"></form>`), [
        /«от 6 %» вне \[data-ad\] \(input\[value\]\)/,
      ]);
  });
  it('[offers] data-end: = эпохе — ещё действует, на день раньше — истекла', () => {
    expectErrors(zhk('<p data-end="2026-11-01">Акция до 1 ноября</p>'), []);
    expectErrors(zhk('<p data-end="2026-10-31">Акция до 31 октября</p>'), [
      '[offers] /zhk/tihiy-zaton/: data-end 2026-10-31 < 2026-11-01: истёкшая акция вне T20',
    ]);
  });
  it('[concept] год любого десятилетия 20xx и квартал', () => {
    const c = (t: string) => zhk(`<section data-queue-status="concept"><p>${t}</p></section>`);
    expectErrors(c('Старт в 2031'), [/в concept-блоке год/]);
    expectErrors(c('Старт в IV кв.'), [/в concept-блоке квартал/]);
    expectErrors(c('Вторая очередь — позже'), []);
  });
  it('[ad-dom]: первая цифра расчёта — в .ad-psk, не в .ad-body; data-ad вне канона', () => {
    const body =
      '<div class="disclaimer ad-body"><p>Кредитор 1 — АО «Банк-партнёр» (демо).</p><p class="ad-warn">Изучите все условия кредита (займа): они приведены в этом блоке.</p><p class="ad-warn">Оценивайте свои финансовые возможности и риски.</p></div>';
    const R = '/kak-kupit/ipoteka/';
    const bodyFirst = raschet({ head: '', body: '' }).replace(
      '<h3>Ипотека</h3>',
      `<h3>Ипотека</h3>${body}<div class="disclaimer ad-head"><p class="ad-psk">Полная стоимость кредита — 4,500–13,366 % годовых.</p></div>`,
    );
    expect(lint(page({ main: bodyFirst }), R).errors.filter((e) => e.startsWith('[ad-dom]'))).toEqual([
      `[ad-dom] ${R}: первая цифра в [data-ad="mortgage"] — не в .ad-psk: «Кредитор 1 — АО «Банк-партнёр» (демо).»`,
    ]);
    expect(zhk('<section data-ad="promo"><p>x</p></section>').filter((e) => e.startsWith('[ad-dom]'))).toEqual([
      '[ad-dom] /zhk/tihiy-zaton/: [data-ad="promo"] вне канона (mortgage·installment·offer)',
    ]);
  });
  it('[forms-consent] «Вы принимаете Политику» — без регистра и с переносами', () => {
    expectErrors(zhk(`<section>${form('viewing').replace('Как мы обрабатываем данные — в', 'вы  принимаете\nполитику, см.')}</section>`), [
      '[forms-consent] /zhk/tihiy-zaton/: форма viewing: «Вы принимаете Политику» — нельзя',
    ]);
  });
});

describe('lint-ads: файлы', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  it('llms.txt и фиды — [ad]; без входов OG — предупреждение media; PDF — не здесь', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'lint-ads-'));
    dirs.push(dist);
    const put = (rel: string, s: string) => (mkdirSync(dirname(join(dist, rel)), { recursive: true }), writeFileSync(join(dist, rel), s));
    put('index.html', page({ main: zhkMain() }));
    put('llms.txt', '# Окоём\n\nДемо-проект.\n\nИпотека от 6 % годовых.');
    put(
      'feeds/yml-realty.xml',
      '<?xml version="1.0"?><yml_catalog><shop><offers><offer id="1"><name>Квартира</name><description>Платёж от 45 000 ₽</description></offer></offers></shop></yml_catalog>',
    );
    const root = mkdtempSync(join(tmpdir(), 'lint-ads-root-'));
    dirs.push(root);
    const c = ctx({ dist });
    const res = await run({ ...c, dist, legal: { ...c.legal, root } }, ['ad']);
    expect(res.errors).toEqual([
      expect.stringMatching(/^\[ad\] \/feeds\/yml-realty\.xml: «Платёж от 4» \(<description>\)/),
      expect.stringMatching(/^\[ad\] \/llms\.txt: «от 6 %» \(llms\.txt\)/),
    ]);
    expect(res.warnings).toEqual(['[ad] scripts/media/og.config.mjs: media ещё не сдала входы OG (scripts/media/og.config.mjs)']);
  });
});

// qa/iptc-check: XMP DigitalSourceType только из места в контейнере (JPEG APP1, PNG iTXt, WebP XMP, AVIF mime-item).
const xmpAttr = (v: string) =>
  `<x:xmpmeta xmlns:x='adobe:ns:meta/'><rdf:RDF xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'><rdf:Description rdf:about=''\nxmlns:Iptc4xmpExt='http://iptc.org/std/Iptc4xmpExt/2008-02-29/'\nIptc4xmpExt:DigitalSourceType='${v}'/></rdf:RDF></x:xmpmeta>`;
function withXmp(xmp: string) {
  const base = jpeg(32, 32);
  const body = Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1'), Buffer.from(xmp, 'utf8')]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([base.subarray(0, 2), app1, base.subarray(2)]);
}
/** JPEG с XMP не там: в COM-сегменте и после EOI */
const jpegCom = (xmp: string) => {
  const base = jpeg(32, 32);
  const body = Buffer.from(xmp, 'utf8');
  const com = Buffer.concat([Buffer.from([0xff, 0xfe, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([base.subarray(0, 2), com, base.subarray(2), Buffer.from(xmp)]);
};
const box = (type: string, body: Buffer) => {
  const h = Buffer.alloc(8);
  h.writeUInt32BE(8 + body.length);
  h.write(type, 4, 'latin1');
  return Buffer.concat([h, body]);
};
const full = (type: string, v: number, body: Buffer) => box(type, Buffer.concat([Buffer.from([v, 0, 0, 0]), body]));
/** Минимальный AVIF: ftyp + meta(iinf: infe mime rdf+xml, iloc: смещение в файле) + mdat с XMP */
function avif(xmp: string, contentType = 'application/rdf+xml') {
  const data = Buffer.from(xmp, 'utf8');
  const infe = full(
    'infe',
    2,
    Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from('mime\0', 'latin1'), Buffer.from(`${contentType}\0`, 'latin1')]),
  );
  const iinf = full('iinf', 0, Buffer.concat([Buffer.from([0, 1]), infe]));
  const ftyp = box('ftyp', Buffer.from('avifmif1miafavif', 'latin1'));
  const ilocBody = (off: number) => {
    const b = Buffer.alloc(2 + 2 + 2 + 2 + 2 + 4 + 4);
    b.writeUInt16BE(0x4400, 0); // offset 4, length 4, base 0
    b.writeUInt16BE(1, 2);
    b.writeUInt16BE(1, 4); // item 1
    b.writeUInt16BE(0, 6); // data_reference_index
    b.writeUInt16BE(1, 8); // extents
    b.writeUInt32BE(off, 10);
    b.writeUInt32BE(data.length, 14);
    return b;
  };
  const metaLen = (off: number) => full('meta', 0, Buffer.concat([iinf, full('iloc', 0, ilocBody(off))])).length;
  const off = ftyp.length + metaLen(0) + 8;
  return Buffer.concat([ftyp, full('meta', 0, Buffer.concat([iinf, full('iloc', 0, ilocBody(off))])), box('mdat', data)]);
}
const webp = (xmp: string) => {
  const chunk = Buffer.concat([Buffer.from('XMP ', 'latin1'), Buffer.alloc(4), Buffer.from(xmp, 'utf8')]);
  chunk.writeUInt32LE(Buffer.byteLength(xmp), 4);
  const head = Buffer.concat([Buffer.from('RIFF', 'latin1'), Buffer.alloc(4), Buffer.from('WEBP', 'latin1')]);
  head.writeUInt32LE(4 + chunk.length, 4);
  return Buffer.concat([head, chunk]);
};
const frames = {
  'tz-EXT~4x3': { ai: true, src: '.cache/media-ph/tz-EXT~4x3.jpg' },
  team: { ai: false, src: 'src/assets/media/obshchee/okoem-team.jpg' },
};

describe('iptc-check', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  it('XMP по контейнеру: JPEG APP1, AVIF mime-item, WebP XMP; элемент и rdf:resource; нет XMP — null', () => {
    expect(digitalSourceType(withXmp(xmpAttr(AI_SOURCE)))).toBe(AI_SOURCE);
    expect(digitalSourceType(avif(xmpAttr(AI_SOURCE)))).toBe(AI_SOURCE);
    expect(digitalSourceType(webp(`<Iptc4xmpExt:DigitalSourceType>${AI_SOURCE}</Iptc4xmpExt:DigitalSourceType>`))).toBe(AI_SOURCE);
    expect(digitalSourceType(withXmp(`<Iptc4xmpExt:DigitalSourceType rdf:resource="${AI_SOURCE}"/>`))).toBe(AI_SOURCE);
    expect(digitalSourceType(jpeg(8, 8))).toBeNull();
  });
  it('метка не на своём месте — не метка: COM, после EOI, AVIF без mime rdf+xml', () => {
    expect(xmpOf(jpegCom(xmpAttr(AI_SOURCE)))).toBeNull();
    expect(digitalSourceType(avif(xmpAttr(AI_SOURCE), 'text/plain'))).toBeNull();
  });
  it('ожидания: все растры dist — кадры ИИ по манифесту, OG zhk-*/default, планы — без метки; фавиконы — вне', () => {
    const files = [
      '_astro/tz-EXT~4x3.Ab_1.avif',
      '_astro/tz-EXT~4x3.Ab_1.webp',
      '_astro/okoem-team.Cd_2.jpg',
      '_astro/x.js',
      'video/tz-EXT~4x3.Pq_1.jpg',
      'og/zhk-tihiy-zaton.jpg',
      'og/razdel-kvartiry.jpg',
      'plans/tz-2e-48m.png',
      'favicon-120.png',
    ];
    expect(expectations(files, frames)).toEqual([
      { file: '_astro/tz-EXT~4x3.Ab_1.avif', want: true },
      { file: '_astro/tz-EXT~4x3.Ab_1.webp', want: true },
      { file: '_astro/okoem-team.Cd_2.jpg', want: false },
      { file: 'video/tz-EXT~4x3.Pq_1.jpg', want: true },
      { file: 'og/zhk-tihiy-zaton.jpg', want: true },
      { file: 'og/razdel-kvartiry.jpg', want: null },
      { file: 'plans/tz-2e-48m.png', want: false },
    ]);
  });
  it('гейт: нет метки — [iptc]; до iptc-dist media — предупреждение; метка у плана — [iptc-extra]', () => {
    const dist = mkdtempSync(join(tmpdir(), 'iptc-'));
    dirs.push(dist);
    const put = (rel: string, b: Buffer) => (mkdirSync(dirname(join(dist, rel)), { recursive: true }), writeFileSync(join(dist, rel), b));
    put('_astro/tz-EXT~4x3.Ab_1.jpg', withXmp(xmpAttr(AI_SOURCE)));
    put('og/zhk-tihiy-zaton.jpg', jpeg(1200, 630));
    put('plans/tz-2e-48m.png', withXmp(xmpAttr(AI_SOURCE)));
    put('_astro/unknown.Zz_1.jpg', jpeg(8, 8));
    const siteDir = mkdtempSync(join(tmpdir(), 'iptc-site-'));
    dirs.push(siteDir);
    mkdirSync(join(siteDir, 'src/data'), { recursive: true });
    writeFileSync(join(siteDir, 'src/data/media-manifest.json'), JSON.stringify(frames));
    const ok = runIptc({ dist, siteDir, delivered: true });
    expect(ok.errors).toEqual([
      '[iptc] /og/zhk-tihiy-zaton.jpg: нет XMP DigitalSourceType = trainedAlgorithmicMedia (APP1 / mime-item / XMP-чанк)',
      '[iptc-extra] /plans/tz-2e-48m.png: метка ИИ у плана или кадра без ai (70 §70.15.3)',
    ]);
    expect([ok.ai, ok.tagged]).toEqual([2, 1]);
    expect(ok.warnings).toEqual([
      '[iptc-manifest] /_astro/unknown.Zz_1.jpg: кадра нет в src/data/media-manifest.json — метку ИИ не проверить (до интеграции)',
    ]);
    // на интеграции кадр вне манифеста — ошибка (r2)
    expect(runIptc({ dist, siteDir, delivered: true, integrated: true }).errors).toContain(
      '[iptc-manifest] /_astro/unknown.Zz_1.jpg: кадра нет в src/data/media-manifest.json — метку ИИ не проверить',
    );
    mkdirSync(join(siteDir, 'scripts/media'), { recursive: true });
    writeFileSync(join(siteDir, 'scripts/media/iptc-dist.sh'), '#!/bin/sh');
    expect(
      runIptc({ dist, siteDir }).warnings.filter((w: string) => w.endsWith('(core ещё не подключила iptc-dist в postbuild)')),
    ).toHaveLength(2);
    writeFileSync(join(siteDir, 'package.json'), '{"scripts":{"postbuild":"bash scripts/media/iptc-dist.sh"}}');
    expect(runIptc({ dist, siteDir }).errors).toHaveLength(2);
    const wait = runIptc({ dist, siteDir, delivered: false });
    expect(wait.errors).toEqual([]);
    expect(wait.warnings).toHaveLength(3);
    expect(wait.warnings.filter((w: string) => w.endsWith('(media ещё не сдала iptc-dist)'))).toHaveLength(2);
  });
});

// qa/pdf-check: /Lang из словаря каталога (в теле и в потоке объектов), строки PDF.
describe('pdf-check: /Lang каталога', () => {
  it('строки PDF: литерал с escape, hex, UTF-16BE', () => {
    expect(pdfString('(ru)')).toBe('ru');
    expect(pdfString('(a\\)b\\101)')).toBe('a)bA');
    expect(pdfString('<7275>')).toBe('ru');
    expect(pdfString('<FEFF00720075>')).toBe('ru');
  });
  it('/Root → объект каталога; чужой /Lang в другом объекте не считается; каталог в /ObjStm', () => {
    const plain = Buffer.from(
      '%PDF-1.7\n5 0 obj\n<< /Lang (en) >>\nendobj\n1 0 obj\n<< /Type /Catalog /Lang <7275> >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n',
      'latin1',
    );
    expect(pdfLang(plain)).toBe('ru');
    const objs = '<< /Type /Catalog /Lang (ru) >>';
    const header = '1 0 ';
    const stream = deflateSync(Buffer.from(header + objs, 'latin1'));
    const packed = Buffer.concat([
      Buffer.from(
        `%PDF-1.7\n7 0 obj\n<< /Type /ObjStm /N 1 /First ${header.length} /Filter /FlateDecode /Length ${stream.length} >>\nstream\n`,
        'latin1',
      ),
      stream,
      Buffer.from('\nendstream\nendobj\n9 0 obj\n<< /Type /XRef /Root 1 0 R >>\nendobj\n', 'latin1'),
    ]);
    expect(pdfLang(packed)).toBe('ru');
    expect(pdfLang(Buffer.from('%PDF-1.7\ntrailer\n<< /Size 1 >>', 'latin1'))).toBeNull();
  });
});

// qa/storage-check: ключи записи в JS (литерал, свойство, скобки), ключи-переменные, cookie; сверка с реестром STORAGE.
const REG = [
  { key: 'fav.v1', area: 'local' },
  { key: 'form:draft', area: 'session' },
];

describe('storage-check', () => {
  it('run: нет реестра STORAGE (src/lib/storage.ts) — △ с ключами JS; есть — сверка', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'st-'));
    const root = mkdtempSync(join(tmpdir(), 'st-root-'));
    try {
      mkdirSync(join(dist, '_astro'), { recursive: true });
      writeFileSync(join(dist, '_astro/a.js'), 'localStorage.setItem("fav.v1","[]")');
      const r = await runStorage({ dist, root });
      expect(r.errors).toEqual([]);
      expect(r.warnings).toEqual(['[storage-registry] src/lib/storage.ts: convert ещё не сдала реестр STORAGE; ключей в JS: fav.v1']);
    } finally {
      for (const d of [dist, root]) rmSync(d, { recursive: true, force: true });
    }
  });
  it('инлайн-<script> страниц тоже читаются; JSON-LD, importmap и внешние — нет (r2)', () => {
    const html =
      '<script>localStorage.setItem("fav.v1","[]")</script><script type="application/ld+json">{"a":1}</script><script src="/x.js"></script><script type="module">sessionStorage.setItem("form:draft","1")</script>';
    const js = inlineScripts(html);
    expect(js).toHaveLength(2);
    expect(js.flatMap((x: string) => scanJs(x, '/').sets.map((k: { key: string }) => k.key))).toEqual(['fav.v1', 'form:draft']);
  });
  it('scanJs: setItem литералом, свойством и скобками; ключ-переменная и шаблон с ${…}; cookie', () => {
    const js = `localStorage.setItem("fav.v1",x);sessionStorage?.setItem('form:draft',y);s.setItem(\`cmp.v1\`,z);s.setItem(\`k\${i}\`,1);s.setItem(k,v);localStorage.quiz=1;sessionStorage['msg:code']=2;localStorage[key]=3;a==localStorage.x;document.cookie="_ym_uid=; max-age=0";a==document.cookie`;
    const r = scanJs(js, '/_astro/a.js');
    expect(r.sets).toEqual([
      { key: 'fav.v1', area: 'local', file: '/_astro/a.js' },
      { key: 'form:draft', area: 'session', file: '/_astro/a.js' },
      { key: 'cmp.v1', area: null, file: '/_astro/a.js' },
      { key: 'quiz', area: 'local', file: '/_astro/a.js' },
      { key: 'msg:code', area: 'session', file: '/_astro/a.js' },
    ]);
    expect(r.dynamic.map((d) => d.expr)).toEqual(['k', '`k${i}`', 'localStorage[key]']);
    expect(r.cookies).toHaveLength(1);
  });
  it('compare: вне реестра и не та область — ошибки; повтор — один раз; область неизвестна — только ключ', () => {
    const r = new Report();
    compare(
      [
        { key: 'fav.v1', area: 'local', file: 'a' },
        { key: 'fav.v1', area: 'local', file: 'b' },
        { key: 'form:draft', area: 'local', file: 'c' },
        { key: 'cmp.v1', area: null, file: 'd' },
        { key: 'form:draft', area: null, file: 'e' },
      ],
      REG,
      r,
    );
    expect(r.errors).toEqual([
      '[storage-registry] c: ключ «form:draft»: localStorage, в реестре — session',
      '[storage-registry] d: ключ «cmp.v1» (область ?) не в реестре STORAGE (lib/storage.ts)',
    ]);
  });
  it('visit: таймаут goto — повтор тем же пределом, второй — причина строкой; иная ошибка — без повтора; HTTP ≥ 400 (интеграция r2)', async () => {
    const timeout = Object.assign(new Error('page.goto: Timeout 30000ms exceeded.\nCall log: …'), { name: 'TimeoutError' });
    const fake = (...steps: (Error | number)[]) => {
      const calls: { timeout: number }[] = [];
      return {
        calls,
        goto: async (u: string, o: { timeout: number }) => {
          if (u === 'about:blank') return null; // снятие зависшего перехода перед повтором
          calls.push(o);
          const s = steps.shift();
          if (s instanceof Error) throw s;
          return { status: () => s ?? 200 };
        },
      };
    };
    const once = fake(timeout, 200);
    expect(await visit(once, '/a/', 30_000)).toBeNull();
    expect(once.calls.map((c) => c.timeout)).toEqual([30_000, 30_000]);
    const twice = fake(timeout, timeout, 200);
    expect(await visit(twice, '/a/')).toBe('page.goto: Timeout 30000ms exceeded. (попыток 2)');
    expect(twice.calls).toHaveLength(2);
    const refused = fake(new Error('net::ERR_CONNECTION_REFUSED'), 200);
    expect(await visit(refused, '/a/')).toBe('net::ERR_CONNECTION_REFUSED');
    expect(refused.calls).toHaveLength(1);
    expect(await visit(fake(404), '/a/')).toBe('HTTP 404');
  });
  it('зонд в Chromium: страница не ответила или 404 — ✗ [storage-probe] строкой, прогон идёт дальше; открытая — ключи сверены (интеграция r2)', async () => {
    const srv = createServer((req, res) => {
      if (req.url === '/ok/') res.end('<!doctype html><script>localStorage.setItem("zzz.v9","1")</script>');
      else if (req.url === '/net/') res.writeHead(404).end('<!doctype html><p>нет</p>');
      // прочее — молчит (сон машины): goto ждёт до таймаута; сокет снимается потом, чтобы не держать закрытие Chrome
      else setTimeout(() => req.socket.destroy(), 2_000);
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const dist = mkdtempSync(join(tmpdir(), 'st-probe-'));
    try {
      const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
      const r = await runStorage({ dist, base, urls: ['/spit/', '/net/', '/ok/'], timeout: 400 });
      expect(r.errors).toEqual([
        '[storage-probe] /spit/: зонд не открыл страницу — page.goto: Timeout 400ms exceeded. (попыток 2); её записи не проверены',
        '[storage-probe] /net/: зонд не открыл страницу — HTTP 404; её записи не проверены',
        '[storage-registry] /ok/: ключ «zzz.v9» (local) не в реестре STORAGE (lib/storage.ts)',
      ]);
      expect(r.probed).toBe(1);
    } finally {
      srv.closeAllConnections();
      srv.close();
      rmSync(dist, { recursive: true, force: true });
    }
  }, 60_000);
  it('URL зонда: эталоны templates.json из сборки — первыми, затем прочие', () => {
    const files = ['a/index.html', 'kvartiry/index.html', 'zhk/index.html', 'index.html'];
    const t = [
      { key: 'T15', t: 'T15', url: '/kvartiry/', variant: 'main', lcp: 'h1' },
      { key: 'T15q', t: 'T15q', url: '/kvartiry/?zhk=tz', variant: 'q', lcp: 'h1' },
      { key: 'T03', t: 'T03', url: '/zhk/tihiy-zaton/', variant: 'tz', lcp: 'h1' },
    ];
    expect(probeUrls(files, t, 3)).toEqual(['/kvartiry/', '/kvartiry/?zhk=tz', '/a/']);
  });
});

describe('флаги гейтов (r2): опечатка — exit 2, а не ✓ при нуле проверок', () => {
  const SITE = fileURLToPath(new URL('..', import.meta.url));
  const cli = (script: string, args: string[]) =>
    spawnSync(process.execPath, [script, '--dist', 'dist-nope', ...args], { cwd: SITE, encoding: 'utf8' });
  it.each([
    'scripts/qa/iptc-check.mjs',
    'scripts/qa/pdf-check.mjs',
    'scripts/qa/storage-check.mjs',
    'scripts/lint-ads.mjs',
    'scripts/lint-content.mjs',
  ])('%s: --only опечатка и --zone опечатка — exit 2', (script) => {
    const only = cli(script, ['--only', 'iptc-manifst,storage-registy,pdf-dcs,forms-consnt,latn']);
    expect(only.status, only.stdout).toBe(2);
    expect(only.stdout).toMatch(/--only: неизвестные коды/);
    const zone = cli(script, ['--zone', 'convrt']);
    expect(zone.status, zone.stdout).toBe(2);
    expect(zone.stdout).toMatch(/--zone «convrt»/);
  });
});

describe('lint-ads: ревью r1 (10.11) — корень LeadForm, владелец заглушки, формы, порядок согласий, JSON', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  const TODO = ['TODO', '('].join(''); // метка §7.4 из частей: zone-guard считает их в файлах зоны
  /** Рабочая копия с файлами компонентов: rel → тело */
  const rootWith = (files: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), 'stubs-r1-'));
    dirs.push(root);
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), body);
    }
    return root;
  };
  const withStubs = (html: string, root: string, zone: string, o: Record<string, unknown> = {}, path = P) => {
    const r = new Report();
    checkPage(
      parsePage(html, path),
      { ...ctx({ integrated: false, ...o }), legal: { ...legalFixture(), stubs: loadStubs(root, zone) } },
      r,
    );
    return r;
  };
  const leadStub = rootWith({
    'src/components/forms/LeadForm.astro': `---\n// ${TODO}convert): заглушка\n---\n<section class="form"></section>`,
  });
  it('своя <form> зоны (фильтр, поиск, dock) при заглушке LeadForm — ✗; нарушение в section.form заглушки — △', () => {
    const own = withStubs(
      page({
        main: zhkMain(
          '<section><form class="flt-form" role="search"><p>Ипотека от 6 % годовых</p><button>Показать</button></form></section>',
        ),
      }),
      leadStub,
      'catalog',
    );
    expect(own.errors).toEqual(['[ad] /zhk/tihiy-zaton/: «от 6 %» вне [data-ad]: «Ипотека от 6 % годовых»']);
    const stub = withStubs(page({ main: zhkMain('<section class="form"><p>Ипотека от 6 % годовых</p></section>') }), leadStub, 'catalog');
    expect(stub.errors).toEqual([]);
    expect(stub.warnings).toEqual([expect.stringMatching(/^\[ad\] .*\(заглушка convert \(D125, forms\/LeadForm\.astro\)\)$/)]);
  });
  it('владелец заглушки — зона файла по zones.json и её метка: TODO третьей зоны в настоящем компоненте — не заглушка', () => {
    const root = rootWith({
      'src/components/zhk/ZhkCard.astro': `---\n// ${TODO}media): кроп 3x2 ещё не в манифесте\n---\n<article class="zhk-card"></article>`,
      'src/components/lot/PlanCard.astro': `---\n// ${TODO}lot): заглушка\n// ${TODO}media): план\n---`,
      'src/components/buy/Raschet.astro': `---\n// ${TODO}buy): заглушка\n---`,
    });
    expect(loadStubs(root, 'catalog').map((x: { owner: string; file: string }) => `${x.owner} ${x.file}`)).toEqual([
      'lot src/components/lot/PlanCard.astro',
      'buy src/components/buy/Raschet.astro',
    ]);
    expect(loadStubs(root, 'lot').map((x: { owner: string }) => x.owner)).toEqual(['buy']);
    // настоящая ZhkCard с меткой media: её нарушение — ✗ и до интеграции
    const r = withStubs(
      page({ main: zhkMain('<section><article class="zhk-card"><p data-price>от 11,8 млн ₽</p></article></section>') }),
      root,
      'catalog',
    );
    expect(r.errors).toEqual(['[legal-zhk] /zhk/tihiy-zaton/: [data-price] без data-queue: «от 11,8 млн ₽»']);
  });
  it('корень Raschet — section#raschet и section#rassrochka; источник — по шаблону: <Raschet> на лоте, не на T03 (ревью r3·10.11)', () => {
    const root = rootWith({ 'src/components/buy/Raschet.astro': `---\n// ${TODO}buy): заглушка\n---` });
    const html = page({ main: zhkMain('<section id="rassrochka"><p>Ипотека от 6 % годовых</p></section>') });
    const lot = withStubs(html, root, 'lot', {}, '/zhk/tihiy-zaton/kvartira/k4-101/');
    expect(lot.errors).toEqual([]);
    expect(lot.warnings).toEqual([expect.stringMatching(/\(заглушка buy \(D125, buy\/Raschet\.astro\)\)$/)]);
    // на T03 <Raschet> не стоит: такая секция — своя разметка страницы, ✗
    expect(withStubs(html, root, 'lot').errors).toEqual(['[ad] /zhk/tihiy-zaton/: «от 6 %» вне [data-ad]: «Ипотека от 6 % годовых»']);
  });
  it('Г1: блок расчёта — content/GuideRaschet.astro с меткой buy — заглушка buy по факту (вместо buy/MortgageSection)', () => {
    const root = rootWith({ 'src/components/content/GuideRaschet.astro': `---\n// ${TODO}buy): заглушка MortgageSection\n---` });
    const G1 = '/zhurnal/semeynaya-ipoteka-s-1-oktyabrya-2026/';
    const r = withStubs(page({ main: zhkMain('<section id="raschet"><p>Ипотека от 6 % годовых</p></section>') }), root, 'content', {}, G1);
    expect(r.errors.filter((e) => e.startsWith('[ad]'))).toEqual([]);
    expect(r.warnings).toEqual([
      expect.stringMatching(/\(заглушка buy \(D125, content\/GuideRaschet\.astro вместо buy\/MortgageSection\.astro\)\)$/),
    ]);
  });
  it('[forms-consent] порядок согласий по DOM — ПДн, реклама, клиент (70 §70.10.2)', () => {
    const swap = (html: string) => {
      const pd = /<div class="consent"><label><input type="checkbox" name="consent_pd"[\s\S]*?<\/div>/.exec(html)![0];
      const ad = /<div class="consent"><label><input type="checkbox" name="consent_ad"[\s\S]*?<\/div>/.exec(html)![0];
      return html.replace(pd, '@@').replace(ad, pd).replace('@@', ad);
    };
    expectErrors(zhk(swap(form('viewing'))), [
      '[forms-consent] /zhk/tihiy-zaton/: форма viewing: порядок согласий consent_ad → consent_pd ≠ consent_pd → consent_ad (ПДн, реклама, клиент — 70 §70.10.2)',
    ]);
    const partner = form('partner');
    const cc = /<label><input type="checkbox" name="clientConsent"[\s\S]*?<\/label>/.exec(partner)![0];
    expectErrors(zhk(partner.replace(cc, '').replace('<div class="consent">', `${cc}<div class="consent">`)), [
      '[forms-consent] /zhk/tihiy-zaton/: форма partner: порядок согласий clientConsent → consent_pd → consent_ad ≠ consent_pd → consent_ad → clientConsent (ПДн, реклама, клиент — 70 §70.10.2)',
    ]);
    expectErrors(zhk(partner), []);
  });
  it('форма заявки: tel и email — всегда (и в поиске); имя поля по частям; aria-label и placeholder — как подпись', () => {
    const f = (html: string) => isLeadForm(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    expect(f('<form role="search" method="get"><input type="search" name="q"><input type="tel" name="x"></form>')).toBe(true);
    expect(f('<form><input type="search" name="q"><input type="EMAIL" name="x"></form>')).toBe(true);
    expect(f('<form role="search"><input name="q" inputmode="tel"></form>')).toBe(true);
    for (const html of [
      '<form><input name="q" aria-label="Телефон"></form>',
      '<form><input name="q" placeholder="Ваш телефон"></form>',
      '<form><input name="user_phone"></form>',
      '<form><input name="clientEmail"></form>',
      '<form><input name="contact-tel2"></form>',
      '<form><label>Номер для связи <input name="q"></label></form>',
      '<form><label>Как к вам обращаться <input name="q"></label></form>',
      '<form><label>ИНН агентства <input name="q"></label></form>',
      '<form><input name="q" autocomplete="Family-Name"></form>',
    ])
      expect(f(html), html).toBe(true);
    for (const html of [
      '<form><label>Номер квартиры <input name="q"></label></form>',
      '<form><input name="price_min" placeholder="Цена от"></form>',
      '<form><label>Поиск по имени ЖК <input name="zhkq"></label></form>',
      '<form><input name="hotel"></form>',
    ])
      expect(f(html), html).toBe(false);
    // проба ревью: role=search + tel + method=get — и согласия, и метод
    const probe =
      '<form role="search" method="get" action="/poisk/"><input type="search" name="q"><input type="tel" name="x"><button>Найти</button></form>';
    const errs = zhk(`<section>${probe}</section>`);
    expect(errs.filter((e) => e.startsWith('[forms-no-pii-url]'))).toEqual([
      '[forms-no-pii-url] /zhk/tihiy-zaton/: форма ?: method="get" — поля ПДн уйдут в URL',
    ]);
    expect(errs.filter((e) => e.startsWith('[forms-consent]')).length).toBeGreaterThan(0);
  });
  it('форма заявки r2·10.11: «поиск» снимается только без ПДн; «Ваш номер», мессенджеры, «+7 …», autocomplete с префиксами', () => {
    const f = (html: string) => isLeadForm(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    for (const html of [
      // 7 проб ревью на /kontakty/
      '<form role="search" method="get"><input name="phone" placeholder="Телефон"></form>',
      '<form method="get"><input type="search" name="q" aria-label="Ваш телефон"></form>',
      '<form><input name="q" aria-label="Ваш номер"></form>',
      '<form><input name="q" placeholder="Номер WhatsApp"></form>',
      '<form><label>Ник в Telegram <input name="q"></label></form>',
      '<form><input type="number" name="q" placeholder="+7 (999) 000-00-00"></form>',
      '<form><input name="q" autocomplete="section-x tel"></form>',
      '<form><input name="q" autocomplete="billing tel"></form>',
      '<form><input name="q" autocomplete="section-a shipping mobile tel-national"></form>',
      // границы мутантов r2·10.11: textarea с inputmode, цифры в конце части имени, фамилия и отчество, additional-name
      '<form><textarea name="q" inputmode="tel"></textarea></form>',
      '<form><input name="phone2"></form>',
      '<form><input name="q_tel2"></form>',
      '<form><label>Фамилия <input name="q"></label></form>',
      '<form><label>Отчество <input name="q"></label></form>',
      '<form><input name="q" autocomplete="additional-name"></form>',
      '<form><input name="whatsapp"></form>',
    ])
      expect(f(html), html).toBe(true);
    for (const html of [
      '<form><input name="q" autocomplete="off"></form>',
      '<form><input name="q" autocomplete="section-x street-address"></form>',
      '<form><input type="number" name="floor" placeholder="7"></form>',
      // type=search в любом регистре — поиск: скрытый lead его заявкой не делает
      '<form><input type="SEARCH" name="q"><input type="hidden" name="lead" value="x"></form>',
    ])
      expect(f(html), html).toBe(false);
    // телефон в поиске уходит в URL: GET — [forms-no-pii-url]
    const errs = zhk(
      '<section><form role="search" method="get"><input name="phone" placeholder="Телефон"><button>Найти</button></form></section>',
    );
    expect(errs.filter((e) => e.startsWith('[forms-no-pii-url]'))).toEqual([
      '[forms-no-pii-url] /zhk/tihiy-zaton/: форма ?: method="get" — поля ПДн уйдут в URL',
    ]);
  });
  it('carriesData (D84, e2e forms): статика той же сборки — нет; beacon, не GET, чужой origin, query — да', () => {
    const O = 'https://localhost:4412';
    const req = (url: string, method: string, type: string) => carriesData({ url, method, type }, O);
    expect(req(`${O}/fonts/ss4-48-400-cyr.c9a1bbd2.woff2`, 'GET', 'font')).toBe(false);
    expect(req(`${O}/_astro/tz-EXT.avif`, 'GET', 'image')).toBe(false);
    expect(req(`${O}/_astro/index.css`, 'GET', 'stylesheet')).toBe(false);
    expect(req(`${O}/spasibo/`, 'GET', 'document')).toBe(false);
    expect(req('data:image/svg+xml,<svg/>', 'GET', 'image')).toBe(false);
    // GET fetch/xhr своего origin без query и ПДн — не передача (JSON каталога при загрузке; ревью r3·10.11)
    expect(req(`${O}/data/catalog.json`, 'GET', 'fetch')).toBe(false);
    expect(req(`${O}/api/lead?x=1`, 'GET', 'fetch')).toBe(true);
    expect(req(`${O}/api/lead`, 'POST', 'xhr')).toBe(true);
    expect(req(`${O}/api/lead`, 'POST', 'ping')).toBe(true); // sendBeacon
    expect(req(`${O}/spasibo/`, 'POST', 'document')).toBe(true);
    expect(req(`${O}/spasibo/?phone=9000000000`, 'GET', 'document')).toBe(true);
    expect(req('https://mc.yandex.ru/watch/1', 'GET', 'image')).toBe(true);
    expect(req('wss://localhost:4412/ws', 'GET', 'websocket')).toBe(true);
    expect(req(`${O}/events`, 'GET', 'eventsource')).toBe(true);
  });
  it('carriesData r3·10.11: любой query — данные (пиксель, скрипт своего origin); ПДн теста в пути — данные; about: — не сеть', () => {
    const O = 'https://localhost:4412';
    const PII = ['9000000000', 'test@example.ru', 'Тест'];
    const req = (url: string, method = 'GET', type = 'image') => carriesData({ url, method, type }, O, PII);
    expect(req(`${O}/px.gif?phone=%2B7%20(900)%20000-00-00`)).toBe(true);
    expect(req(`${O}/x.js?name=x`, 'GET', 'script')).toBe(true);
    expect(req(`${O}/_astro/a.css?v=1`, 'GET', 'stylesheet')).toBe(true); // у статики сборки query нет
    expect(req(`${O}/p/9000000000.gif`)).toBe(true); // ПДн в пути
    expect(req(`${O}/p/900-000-00-00.gif`)).toBe(true); // цифры номера с разделителями
    expect(req(`${O}/u/test%40example.ru.png`)).toBe(true);
    expect(req(`${O}/u/%D0%A2%D0%B5%D1%81%D1%82/`, 'GET', 'document')).toBe(true); // «Тест» в кодировке
    expect(req(`${O}/_astro/tz-EXT.avif`)).toBe(false);
    expect(req(`${O}/api/ping`, 'GET', 'other')).toBe(false); // без данных: путь без ПДн и без query
    expect(req('about:blank', 'GET', 'document')).toBe(false); // L8
    expect(carriesData({ url: `${O}/p/9000000000.gif`, method: 'GET', type: 'image' }, O)).toBe(false); // без списка ПДн — путь не сверяем
    // ПДн в заголовке (cookie из JS, свой заголовок fetch) — передача
    expect(
      carriesData({ url: `${O}/x.png`, method: 'GET', type: 'image', headers: { cookie: 'lead=%2B7%20900%20000-00-00' } }, O, PII),
    ).toBe(true);
    expect(carriesData({ url: `${O}/x.png`, method: 'GET', type: 'image', headers: { accept: 'image/avif' } }, O, PII)).toBe(false);
  });
  it('признак ПДн r3·10.11: номер в подсказке — маска 3-3-2-2 или «+7»; цена — нет; е-mail кириллицей, «связаться», @ник', () => {
    const f = (html: string) => isLeadForm(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    const hint = (ph: string) => f(`<form><input name="q" placeholder="${ph}"></form>`);
    for (const ph of ['+7 (999) 123-45-67', '+7 (___) ___-__-__', '8 916 123-45-67', '8 (916) 1234567', '+7', '+7 (', '+7 (9xx) xxx-xx-xx'])
      expect(hint(ph), ph).toBe(true); // L1: «8 9xx» — номер с восьмёркой
    for (const ph of ['8 950 000', '89000', '+7 000 ₽', '9,8', '11,8', 'от 8 000 000', '8 900 000 – 15 000 000', 'Этаж 8'])
      expect(hint(ph), ph).toBe(false);
    for (const ph of [
      'Ваш е-mail',
      'Ваш e-mаil',
      'Ваш емейл',
      'Как с вами связаться',
      'Способ связи',
      '@username',
      '@ivan_p',
      'Ник',
      'Номер в вайбере',
    ])
      expect(hint(ph), ph).toBe(true); // L14 — «вайбер»
    expect(f('<form><input name="patronymic"></form>')).toBe(true); // L11
    expect(f('<form><input name="q" autocomplete="impp"></form>')).toBe(true); // L3
    expect(f('<form><input name="q" placeholder="Техник"></form>')).toBe(false); // «ник» — словом
  });
  it('[legal-zhk] сводка портфеля T02 (hero) — все очереди в продаже; счётчик ZhkCard — все очереди ЖК (ревью r3·10.11)', () => {
    const sum = (html: string) => lint(page({ main: html }), '/zhk/').errors.filter((e) => /сводка портфеля|все продаваемые/.test(e));
    // zhkMain: hero со счётчиком «tz-1 tz-2» — на T02 это сводка портфеля, sg-1 и oy-1 в продаже
    expect(sum(zhkMain())).toEqual([
      '[legal-zhk] /zhk/: сводка портфеля «612 в продаже»: в data-queue нет sg-1, oy-1 (все очереди в продаже)',
    ]);
    expect(
      sum(zhkMain().replace('<span data-count data-queue="tz-1 tz-2">', '<span data-count data-queue="tz-1 tz-2 sg-1 oy-1">')),
    ).toEqual([]);
    // на T03 тот же hero — счётчик ЖК, не портфель; на T02 счётчик ЖК ниже hero (вне карточки) — тоже не портфель
    expect(lint(page({ main: zhkMain() })).errors.filter((e) => e.includes('сводка портфеля'))).toEqual([]);
    const full = zhkMain().replace('<span data-count data-queue="tz-1 tz-2">', '<span data-count data-queue="tz-1 tz-2 sg-1 oy-1">');
    expect(
      sum(full.replace('</section>', '</section><section><h2>ТЗ</h2><p><span data-count data-queue="tz-1 tz-2">236 в продаже</span></p>')),
    ).toEqual([]);
    const card = (q: string) =>
      `<article class="zhk-card"><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a><p><span data-count data-queue="${q}">236 в продаже</span></p>${DZ_TZ}</article>`;
    expect(sum(`<h1>Жилые комплексы</h1>${card('tz-1')}`)).toEqual([
      '[legal-zhk] /zhk/: «236 в продаже» ЖК tihiy-zaton: в data-queue нет tz-2 (все продаваемые очереди)',
    ]);
    expect(sum(`<h1>Жилые комплексы</h1>${card('tz-1 tz-2')}`)).toEqual([]);
  });
  it('[legal-zhk] hero T02 — строка «…у каждого проекта ниже» (D134 п. 7): без шаблона А–Г, сводку покрывают Dz ниже вместе', () => {
    const LINE = '<p class="disclaimer disclaimer--line">Застройщики, декларации и разрешения&nbsp;— у&nbsp;каждого проекта ниже</p>';
    const DZ_OY = DZ_TZ.replace('data-queues="tz-1 tz-2"', 'data-queues="oy-1"').replace('Окоём Затон', 'Окоём Яр');
    const t02 = (legal: string, below = `${DZ_TZ}${DZ_SG}${DZ_OY}`) =>
      lint(
        page({
          main:
            '<section class="hero"><h1>Жилые комплексы «Окоёма»</h1>' +
            `<p><span data-count="612" data-queue="tz-1 tz-2 sg-1 oy-1">612 в продаже</span></p>${legal}</section>` +
            `<section class="zhk-cmp"><h2>Сравнение проектов</h2><table><tr><td>ЖК</td></tr></table>${below}</section>`,
        }),
        '/zhk/',
      ).errors.filter((e) => e.startsWith('[legal-zhk]'));
    expect(t02(LINE)).toEqual([]);
    // строка — с data-disclaimer (вариант Disclaimer): тоже не Dz по шаблону и не покрытие
    expect(t02(LINE.replace('<p class', '<p data-disclaimer="zhk" data-queues="tz-1" class'))).toEqual([]);
    // Dz проектов ниже вместе не покрывают sg-1
    expect(t02(LINE, `${DZ_TZ}${DZ_OY}`)).toEqual([
      '[legal-zhk] /zhk/: [data-count] «612 в продаже» (tz-1 tz-2 sg-1 oy-1): нет видимой Dz с этими очередями в своей <main> (Dz карточек и «Сравнения», D134 п. 7)',
    ]);
    // полная Dz в hero вместо строки (как до D134)
    const FULL = DZ_TZ.replace('data-queues="tz-1 tz-2"', 'data-queues="tz-1 tz-2 sg-1 oy-1"');
    expect(t02(FULL).filter((e) => e.includes('D134'))).toEqual([
      '[legal-zhk] /zhk/: сводка hero «612 в продаже»: нет строки «Застройщики, декларации и разрешения — у каждого проекта ниже» (D134 п. 7)',
      '[legal-zhk] /zhk/: полная Dz в hero T02 — там одна строка «…у каждого проекта ниже», Dz — у карточек и в «Сравнении» (D134 п. 7)',
    ]);
    expect(t02(`${LINE}${FULL}`).filter((e) => e.includes('D134'))).toEqual([
      '[legal-zhk] /zhk/: полная Dz в hero T02 — там одна строка «…у каждого проекта ниже», Dz — у карточек и в «Сравнении» (D134 п. 7)',
    ]);
    // строка скрыта — не строка; другой текст — не строка
    expect(t02(LINE.replace('<p class', '<p hidden class'))[0]).toBe(
      '[legal-zhk] /zhk/: сводка hero «612 в продаже»: строка скрыта «Застройщики, декларации и разрешения — у каждого проекта ниже» (D134 п. 7)',
    );
    expect(t02(LINE.replace('ниже', 'выше'))[0]).toMatch(/нет строки/);
    // вне T02 строка ничего не покрывает: на T03 счётчик ждёт Dz своей секции
    const t03 = lint(
      page({
        main: `<section class="hero"><h1>ЖК</h1><p><span data-count data-queue="tz-1 tz-2">236 в продаже</span></p>${LINE}</section>${DZ_TZ}`,
      }),
    ).errors.filter((e) => e.startsWith('[legal-zhk]'));
    expect(t03).toContain(
      '[legal-zhk] /zhk/tihiy-zaton/: [data-count] «236 в продаже» (tz-1 tz-2): нет видимой Dz с этими очередями в своей <section>',
    );
  });
  it('[forms-no-pii-url]: method и formmethod — без регистра; action с # — ✗; звёздочка в конце подписи согласия снимается', () => {
    const N = (m: string) => `[forms-no-pii-url] /zhk/tihiy-zaton/: форма viewing: ${m}`;
    expectErrors(zhk(form('viewing').replace('method="post"', 'method="POST"')), []);
    expectErrors(zhk(form('viewing').replace('method="post"', 'method="Dialog"')), []);
    expectErrors(zhk(form('viewing').replace('<button type="submit">', '<button type="submit" formmethod="GET">')), [
      N('кнопка formmethod="get"'),
    ]);
    expectErrors(zhk(form('viewing').replace('action="/spasibo/"', 'action="/spasibo/#ok"')), [
      N('action «/spasibo/#ok» с query или hash'),
    ]);
    expectErrors(zhk(form('viewing').replace('персональных данных</label>', 'персональных данных *</label>')), []);
  });
  it('hiddenBy: visibility:collapse — скрыт; [popover] — скрыт до события (hiddenForNow)', () => {
    const doc = parseHtml('<div style="visibility: collapse"><p id="c">x</p></div>');
    expect(hiddenBy(find(doc, (n: { attrs: Record<string, string> }) => n.attrs.id === 'c'))).toBe('visibility:hidden');
    expect(hiddenForNow('[popover]')).toBe(true);
    expect(hiddenForNow('visibility:hidden')).toBe(false);
  });
  it('checkJson: нечитаемый _astro/*.json — ✗ (concept не проверить), а не молчаливый пропуск', () => {
    const dist = mkdtempSync(join(tmpdir(), 'lint-ads-json-'));
    dirs.push(dist);
    mkdirSync(join(dist, '_astro'));
    writeFileSync(join(dist, '_astro/catalog.b.json'), '{"lots": ["vl-k4"');
    const r = new Report();
    checkJson({ ...ctx(), dist }, ['_astro/catalog.b.json'], r);
    expect(r.errors).toEqual([
      expect.stringMatching(
        /^\[concept\] \/_astro\/catalog\.b\.json: клиентский JSON не разобран \(.+\) — concept и presale не проверить$/,
      ),
    ]);
  });
});
