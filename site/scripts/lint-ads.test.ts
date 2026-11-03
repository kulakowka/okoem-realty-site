// lint-ads: эталоны 70 §70.8 (ловит / не трогает), образцовая страница чиста, каждая поломка — свой код правила.
// Здесь же qa/iptc-check и qa/storage-check: scripts/qa/** по глобам — зона qa (просьба исключить их тесты — inbox/qa.md).
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DZ_SG, DZ_TZ, form, imgAi, legalFixture, page, zhkMain } from '../seo/fixtures/legal-page.mjs';
import { AD_RE, adHits, checkPage, formIdOf, frameOfSrc, normalize, oneHits, run, textSegments, zhkIssues } from './lint-ads.mjs';
import { jpeg } from '../seo/fixtures/mini-site.mjs';
import { AI_SOURCE, digitalSourceType, expectations, run as runIptc } from './qa/iptc-check.mjs';
import { compare, scanJs } from './qa/storage-check.mjs';
import { Report, baseContext, findAll, parseHtml, parsePage } from './seo-assert.mjs';

const ctx = (o: Record<string, unknown> = {}) => ({ ...baseContext({ demo: true, ...o }), legal: legalFixture() });
/** Ошибки правил на одной странице */
function lint(html: string, path = '/zhk/tihiy-zaton/', o: Record<string, unknown> = {}) {
  const r = new Report();
  checkPage(parsePage(html, path), ctx(o), r);
  return r;
}
const codes = (list: string[]) => [...new Set(list.map((e) => e.slice(1, e.indexOf(']'))))].sort();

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
    expect(adHits('от 120 039 ₽/мес').length).toBe(1);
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
    expect(normalize('ё­1 ₽⁠/‑')).toBe('ё1 ₽/-');
  });
});

describe('lint-ads: сегменты текста', () => {
  it('блоки не склеиваются, [data-ad] и [data-price] — свои сегменты, шаблон и .vh — с флагами', () => {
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
  });
  it('id формы: input[name=lead] → tpl-lead-{form} → lead--{form}', () => {
    /** Первая <form> разметки */
    const f = (html: string) => formIdOf(findAll(parseHtml(html), (n: { tag: string }) => n.tag === 'form')[0]);
    expect(f(form('waitlist'))).toBe('waitlist');
    expect(f('<template id="tpl-lead-callback"><form></form></template>')).toBe('callback');
    expect(f('<lead-form class="lead lead--quiz"><form></form></lead-form>')).toBe('quiz');
  });
  it('кадр по имени файла: id~кроп до первой точки, иначе базовый id', () => {
    const { frames } = legalFixture().manifest;
    expect(frameOfSrc('/_astro/tz-EXT~4x3.Abc_2.jpg', frames)?.ai).toBe(true);
    expect(frameOfSrc('/_astro/tz-EXT~21x9.Abc.avif', frames)?.ai).toBe(true);
    expect(frameOfSrc('/plans/tz-2e-48m.svg', frames)).toBeNull();
  });
});

describe('lint-ads: образцовая страница', () => {
  it('чиста: ни ошибок, ни предупреждений', () => {
    const r = lint(page({ main: zhkMain() }));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('pending-шаблон — предупреждение с причиной, не ошибка (D112)', () => {
    const r = lint(page({ main: zhkMain('<p>Ставка от 6 %</p>') }), '/zhk/tihiy-zaton/', { delivered: () => false });
    expect(r.errors).toEqual([]);
    expect(r.warnings.join()).toMatch(/\[ad\].*шаблон T03 не сдан/);
  });
});

describe('lint-ads: правила страницы', () => {
  const broken = (main: string, path?: string, head = '') => codes(lint(page({ main, head }), path).errors);
  it('[ad] — вне [data-ad] в тексте, alt, мете и JSON-LD; внутри [data-ad] можно', () => {
    expect(broken(zhkMain('<p>Ежемесячный платёж — небольшой</p>'))).toEqual(['ad']);
    expect(broken(zhkMain('<img src="/x.png" alt="ипотека под 6 %">'))).toEqual(['ad']);
    expect(broken(zhkMain(), undefined, '<meta property="og:description" content="Ставка от 6 % годовых">')).toEqual(['ad']);
    expect(
      broken(
        zhkMain(),
        undefined,
        '<script type="application/ld+json">{"@graph":[{"@type":"WebPage","description":"ПСК 6,3 %"}]}</script>',
      ),
    ).toEqual(['ad']);
    const ad =
      '<section id="raschet" data-ad="mortgage"><div class="ad-head"><p class="ad-psk">Полная стоимость кредита — 4,500–13,366 % годовых.</p></div><p>Платёж 45 000 ₽/мес</p><div class="ad-body"><p class="ad-warn">Изучите все условия кредита (займа)</p></div></section>';
    expect(broken(zhkMain(ad), '/kak-kupit/ipoteka/')).toEqual([]);
  });
  it('[one-price] — скидка за способ оплаты вне [data-ad]', () => {
    expect(broken(zhkMain('<p>Скидка 4 % при 100 % оплате</p>'))).toEqual(['one-price']);
  });
  it('[ad-dom] — два [data-ad="mortgage"], нет .ad-head, первая цифра не в .ad-psk, калькулятор на T03', () => {
    const sec = (head = '<div class="ad-head"><p class="ad-psk">Полная стоимость кредита — 4,500 % годовых.</p></div>') =>
      `<section id="raschet" data-ad="mortgage"><h3>Ипотека</h3>${head}<div class="ad-body"><p class="ad-warn">Оценивайте свои финансовые возможности и риски.</p></div></section>`;
    expect(broken(zhkMain(sec() + sec()), '/kak-kupit/ipoteka/')).toEqual(['ad-dom']);
    expect(broken(zhkMain(sec('<p>Ставка 6 %</p>')), '/kak-kupit/ipoteka/')).toEqual(['ad-dom']);
    expect(broken(zhkMain(sec()), '/zhk/tihiy-zaton/')).toEqual(['ad-dom']);
    expect(broken(zhkMain(sec() + '<template><div class="ad-head"></div></template>'), '/kak-kupit/ipoteka/')).toEqual([]);
  });
  it('[offers] — чип без ссылки на правила, истёкшая акция, цифры в мете T20', () => {
    expect(broken(zhkMain('<p><span class="badge badge--promo">−5 % · до 01.03.2027</span></p>'))).toEqual(['offers']);
    expect(broken(zhkMain('<p><a href="/akcii/tz-terrasy-5/" data-end="2027-03-01">−5 % · до 01.03.2027</a></p>'))).toEqual([]);
    expect(broken(zhkMain('<p><a href="/akcii/x/" data-end="2026-10-01">−5 % · до 01.10.2026</a></p>'))).toEqual(['offers']);
    const t20 = `<h1>Скидка на квартиры с террасой в «Тихом затоне»</h1><dl><dt>Размер</dt><dd>5 % от цены квартиры</dd></dl>
<section data-ad="offer" data-end="2027-03-01"><p class="disclaimer" data-disclaimer="offer">Скидка 5 % от цены квартиры с террасой в ЖК «Тихий затон» при подписании ДДУ в срок акции. Организатор — ООО «СЗ „Окоём Затон“».</p></section>`;
    expect(codes(lint(page({ title: 'Скидка на квартиры с террасой | Окоём · демо', main: t20 }), '/akcii/tz-terrasy-5/').errors)).toEqual(
      [],
    );
    expect(
      codes(lint(page({ title: 'Скидка 5 % на квартиры с террасой | Окоём · демо', main: t20 }), '/akcii/tz-terrasy-5/').errors),
    ).toEqual(['offers']);
  });
  it('[legal-zhk] — цена без Dz в своей section, без data-queue, в шапке; Dz без застройщика и с concept', () => {
    expect(broken('<section><p data-price data-queue="tz-1">от 11,8 млн ₽</p></section>')).toEqual(['legal-zhk']);
    expect(broken(`<section><p data-price>от 11,8 млн ₽</p>${DZ_TZ}</section>`)).toEqual(['legal-zhk']);
    expect(broken(`<section><p data-count data-queue="sg-1">10 в продаже</p>${DZ_TZ}</section>`)).toEqual(['legal-zhk']);
    expect(broken(`<section><p data-count data-queue="sg-1">10 в продаже</p>${DZ_SG}</section>`)).toEqual([]);
    expect(broken(zhkMain(DZ_TZ.replace('Застройщик — ООО «СЗ „Окоём Затон“». ', '')))).toEqual(['legal-zhk']);
    expect(broken(zhkMain(DZ_TZ.replace('tz-1 tz-2', 'tz-1 vl-2')))).toEqual(['legal-zhk']);
    expect(broken(zhkMain(DZ_SG.replace('№ 50-00-000101-2022', '№ 50-00-000999-2022')))).toEqual(['legal-zhk']);
    const html = page({ main: zhkMain() }).replace('<nav>', '<nav><span data-price data-queue="tz-1">от 11,8 млн ₽</span>');
    expect(codes(lint(html).errors)).toEqual(['legal-zhk']);
  });
  it('[price-attr] — «… ₽» вне [data-price] и [data-ad]; константы закона и юр. страницы — можно', () => {
    expect(broken(zhkMain('<p>Квартира за 19 450 000 ₽ у воды</p>'))).toEqual(['price-attr']);
    expect(broken(zhkMain('<p>Вклады застрахованы до 10 млн ₽</p>'))).toEqual([]);
    expect(broken(zhkMain('<p>Квартира за 19 450 000 ₽</p>'), '/pravovaya-informaciya/politika/')).toEqual([]);
  });
  it('[concept] и [concept-totals] — цены и годы в concept-блоке, лот concept, числа ВЛ с vl-2', () => {
    expect(broken(zhkMain('<section data-queue-status="concept"><h3>2-я очередь</h3><p>Ввод в 2029 году</p></section>'))).toEqual([
      'concept',
    ]);
    expect(
      broken(
        zhkMain(
          '<section data-queue-status="concept"><h3>2-я очередь</h3><p>Проект на стадии проектирования. Продажи не ведутся.</p></section>',
        ),
      ),
    ).toEqual([]);
    expect(broken(zhkMain('<p data-lot="vl-k4-1">Квартира</p>'))).toEqual(['concept']);
    expect(broken('<h1>ЖК «Высокий луг»</h1><p>5 домов и 148 квартир</p>', '/zhk/vysokiy-lug/')).toEqual(['concept-totals']);
    expect(broken('<h1>ЖК «Высокий луг»</h1><p>3 дома и 90 квартир</p>', '/zhk/vysokiy-lug/')).toEqual([]);
  });
  it('[presale] — ссылка на выдачу и лот у ЖК presale', () => {
    expect(broken(zhkMain('<p><a href="/zhk/vysokiy-lug/kvartiry/">Квартиры</a></p>'))).toEqual(['presale']);
    expect(broken(zhkMain('<p><a href="/zhk/vysokiy-lug/planirovki/">Планировки</a></p>'))).toEqual([]);
  });
  it('[built] — «эскроу» и «срок ввода» в блоке сданного дома', () => {
    expect(broken(zhkMain('<section data-queue-status="built"><p>Оплата через эскроу</p></section>'))).toEqual(['built']);
    expect(broken(zhkMain('<section data-queue-status="built"><p>Ключи сразу, договор купли-продажи</p></section>'))).toEqual([]);
  });
  it('[forms-consent] — отмеченный ПДн, ссылка в label, consent_ad обязателен только в subscribe/waitlist, partner', () => {
    expect(broken(`<section>${form('viewing', { pdChecked: true })}</section>`)).toEqual(['forms-consent']);
    expect(
      broken(
        `<section>${form('viewing').replace('Даю согласие на обработку персональных данных</label>', 'Даю согласие <a href="/x/">ПДн</a></label>')}</section>`,
      ),
    ).toEqual(['forms-consent']);
    expect(broken(`<section>${form('waitlist')}</section>`)).toEqual([]);
    expect(broken(`<section>${form('waitlist').replace('name="consent_ad" required', 'name="consent_ad"')}</section>`)).toEqual([
      'forms-consent',
    ]);
    expect(broken(`<section>${form('callback').replace('name="consent_ad"', 'name="consent_ad" required')}</section>`)).toEqual([
      'forms-consent',
    ]);
    expect(broken(`<section>${form('partner')}</section>`)).toEqual([]);
    expect(
      broken(
        `<section>${form('partner').replace(/<label><input type="checkbox" name="clientConsent" required>[^<]*<\/label>/, '')}</section>`,
      ),
    ).toEqual(['forms-consent']);
    expect(broken(`<section>${form('viewing').replace(/<p class="disclaimer" data-disclaimer="demo">[^<]*<\/p>/, '')}</section>`)).toEqual([
      'forms-consent',
    ]);
    expect(
      broken(
        `<template id="tpl-lead-callback">${form('callback').replace('<input type="hidden" name="lead" value="callback page">', '').replace('name="consent_pd" required', 'name="consent_pd"')}</template>`,
      ),
    ).toEqual(['forms-consent']);
  });
  it('[demo-first] — плашка не первая, ссылка до skip-link, нет #main; [demo-links] — t.me, кроме шаринга', () => {
    const html = page({ main: zhkMain() });
    expect(codes(lint(html.replace('<body>', '<body><a href="/">лого</a>')).errors)).toEqual(['demo-first']);
    expect(codes(lint(html.replace('<a class="skip-link" href="#main">Перейти к содержанию</a>', '')).errors)).toEqual(['demo-first']);
    expect(codes(lint(html.replace('<main id="main">', '<main>')).errors)).toEqual(['demo-first']);
    expect(broken(zhkMain('<p><a href="https://t.me/okoem">Telegram</a></p>'))).toEqual(['demo-links']);
    expect(broken(zhkMain('<p><a href="https://t.me/share/url?url=x">Поделиться</a></p>'))).toEqual([]);
  });
  it('[ai-badge], [ai-alt] — кадр ИИ без метки и с alt не «ИИ-»; стройка — «ИИ-изображение, не реальная съёмка»', () => {
    expect(broken(zhkMain(imgAi('ИИ-визуализация: двор', '')))).toEqual(['ai-badge']);
    expect(broken(zhkMain(imgAi('Дома у воды')))).toEqual(['ai-alt']);
    expect(broken(zhkMain(), undefined, '').length).toBe(0);
    expect(broken(imgAi(), '/zhk/tihiy-zaton/hod-stroitelstva/')).toEqual(['ai-badge']);
    const photo = imgAi(undefined, '<span class="badge badge--ai" aria-hidden="true">ИИ-изображение, не реальная съёмка</span>');
    expect(broken(photo, '/zhk/tihiy-zaton/hod-stroitelstva/')).toEqual([]);
  });
  it('[agent] — «Продавец — ГК» и футер без агента застройщиков (D81)', () => {
    expect(broken(zhkMain('<p>Продавец — ООО «ГК „Окоём“»</p>'))).toEqual(['agent']);
    const html = page({ main: zhkMain() }).replace('(агент застройщиков)', '');
    expect(codes(lint(html).errors)).toEqual(['agent']);
  });
  it('Dz: части по очередям (70 §70.3.3) — застройщики, декларация, демо-хвост, РВЭ', () => {
    const { queues } = legalFixture();
    const tz = [queues.get('tz-1'), queues.get('tz-2')];
    expect(
      zhkIssues(normalize('Застройщик — ООО «СЗ „Окоём Затон“». Проектная декларация — на наш.дом.рф ↗ (демо: юрлица вымышлены).'), tz),
    ).toEqual([]);
    expect(zhkIssues('Застройщик — ООО «СЗ „Окоём Затон“». Проектная декларация — на наш.дом.рф ↗.', tz)).toEqual([
      'нет «(демо: юрлица вымышлены)»',
    ]);
    expect(
      zhkIssues('Застройщик — ООО «СЗ „Окоём Затон“». ИНН 0000000000. Проектная декларация — на наш.дом.рф ↗.', tz, { demo: false }),
    ).toEqual(['ИНН/ОГРН в оговорке (D32)']);
  });
});

describe('lint-ads: файлы', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  it('llms.txt и фиды — [ad]; чистые файлы — без ошибок', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'lint-ads-'));
    dirs.push(dist);
    const put = (rel: string, s: string) => (mkdirSync(dirname(join(dist, rel)), { recursive: true }), writeFileSync(join(dist, rel), s));
    put('index.html', page({ main: zhkMain() }));
    put('llms.txt', '# Окоём\n\nДемо-проект.\n\nИпотека от 6 % годовых.');
    put(
      'feeds/yml-realty.xml',
      '<?xml version="1.0"?><yml_catalog><shop><offers><offer id="1"><name>Квартира</name><description>Платёж от 45 000 ₽</description></offer></offers></shop></yml_catalog>',
    );
    const res = await run({ ...ctx({ dist }), dist }, ['ad']);
    expect(res.errors.map((e) => e.split(':')[0])).toEqual(['[ad] /feeds/yml-realty.xml', '[ad] /llms.txt']);
    // og.config.mjs сдан media (a33bbbf): проверен вместе с файлами — ни ошибки выше, ни предупреждения «не сдала»
    expect(res.warnings.join()).not.toMatch(/og\.config/);
  });
});

// qa/iptc-check: XMP DigitalSourceType в JPEG/AVIF (вид exiftool Compact и элементом), ожидания по манифесту и OG.
/** JPEG с APP1 XMP: так пишет exiftool -api Compact=NoPadding,NoIndent,Shorthand */
const xmpAttr = (v: string) =>
  `<x:xmpmeta xmlns:x='adobe:ns:meta/'><rdf:RDF xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'><rdf:Description rdf:about=''\nxmlns:Iptc4xmpExt='http://iptc.org/std/Iptc4xmpExt/2008-02-29/'\nIptc4xmpExt:DigitalSourceType='${v}'/></rdf:RDF></x:xmpmeta>`;
function withXmp(xmp: string) {
  const base = jpeg(32, 32);
  const body = Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1'), Buffer.from(xmp, 'utf8')]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([base.subarray(0, 2), app1, base.subarray(2)]);
}
const frames = {
  'tz-EXT~4x3': { ai: true, src: '.cache/media-ph/tz-EXT~4x3.jpg' },
  team: { ai: false, src: 'src/assets/media/obshchee/okoem-team.jpg' },
};

describe('iptc-check', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  it('DigitalSourceType: атрибут (exiftool), элемент, rdf:resource; нет XMP — null', () => {
    expect(digitalSourceType(withXmp(xmpAttr(AI_SOURCE)))).toBe(AI_SOURCE);
    expect(digitalSourceType(Buffer.from(`<Iptc4xmpExt:DigitalSourceType>${AI_SOURCE}</Iptc4xmpExt:DigitalSourceType>`))).toBe(AI_SOURCE);
    expect(digitalSourceType(Buffer.from(`<Iptc4xmpExt:DigitalSourceType rdf:resource="${AI_SOURCE}"/>`))).toBe(AI_SOURCE);
    expect(digitalSourceType(jpeg(8, 8))).toBeNull();
  });
  it('ожидания: кадр ИИ — да, кадр без ai и план — нет, OG zhk-*/default — да, razdel-* — без требования', () => {
    const files = [
      '_astro/tz-EXT~4x3.Ab_1.avif',
      '_astro/okoem-team.Cd_2.jpg',
      '_astro/x.js',
      'og/zhk-tihiy-zaton.jpg',
      'og/razdel-kvartiry.jpg',
      'plans/tz-2e-48m.png',
    ];
    expect(expectations(files, frames)).toEqual([
      { file: '_astro/tz-EXT~4x3.Ab_1.avif', want: true },
      { file: '_astro/okoem-team.Cd_2.jpg', want: false },
      { file: 'og/zhk-tihiy-zaton.jpg', want: true },
      { file: 'og/razdel-kvartiry.jpg', want: null },
      { file: 'plans/tz-2e-48m.png', want: false },
    ]);
  });
  it('гейт: нет метки — ошибка [iptc]; до iptc-dist media — предупреждение; метка у плана — [iptc-extra]', () => {
    const dist = mkdtempSync(join(tmpdir(), 'iptc-'));
    dirs.push(dist);
    const put = (rel: string, b: Buffer) => (mkdirSync(dirname(join(dist, rel)), { recursive: true }), writeFileSync(join(dist, rel), b));
    put('_astro/tz-EXT~4x3.Ab_1.jpg', withXmp(xmpAttr(AI_SOURCE)));
    put('og/zhk-tihiy-zaton.jpg', jpeg(1200, 630));
    put('plans/tz-2e-48m.png', withXmp(xmpAttr(AI_SOURCE)));
    const siteDir = mkdtempSync(join(tmpdir(), 'iptc-site-'));
    dirs.push(siteDir);
    mkdirSync(join(siteDir, 'src/data'), { recursive: true });
    writeFileSync(join(siteDir, 'src/data/media-manifest.json'), JSON.stringify(frames));
    const ok = runIptc({ dist, siteDir, delivered: true });
    expect(ok.errors.map((e: string) => e.split(':')[0])).toEqual(['[iptc] /og/zhk-tihiy-zaton.jpg', '[iptc-extra] /plans/tz-2e-48m.png']);
    expect([ok.ai, ok.tagged]).toEqual([2, 1]);
    const wait = runIptc({ dist, siteDir, delivered: false });
    expect(wait.errors).toEqual([]);
    expect(wait.warnings.join()).toMatch(/media ещё не сдала iptc-dist/);
  });
});

// qa/storage-check: литеральные ключи setItem в JS и сверка с реестром STORAGE (70 §70.10.6) — ключ вне реестра и не та
// область — [storage-registry]; запись document.cookie находится.
const REG = [
  { key: 'fav.v1', area: 'local' },
  { key: 'form:draft', area: 'session' },
];

describe('storage-check', () => {
  it('scanJs: localStorage/sessionStorage.setItem, обёртка .setItem и шаблон без ${…}; cookie', () => {
    const js = `localStorage.setItem("fav.v1",x);sessionStorage?.setItem('form:draft',y);s.setItem(\`cmp.v1\`,z);s.setItem(\`k\${i}\`,1);s.setItem(k,v);document.cookie="_ym_uid=; max-age=0";a==document.cookie`;
    const r = scanJs(js, '/_astro/a.js');
    expect(r.sets).toEqual([
      { key: 'fav.v1', area: 'local', file: '/_astro/a.js' },
      { key: 'form:draft', area: 'session', file: '/_astro/a.js' },
      { key: 'cmp.v1', area: null, file: '/_astro/a.js' },
    ]);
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
});
