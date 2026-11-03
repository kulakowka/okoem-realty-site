// Образцовые страницы для тестов юр.-гейтов (lint-ads, lint-content): каркас D80 (плашка, skip-link, #main), футер с
// агентом D81 и демо-оговоркой, блок цены с Dz (70 §70.3.3), форма с согласиями D86, кадр ИИ с меткой и alt «ИИ-» (D80).
// Данные — legalFixture(): та же форма, что loadLegal() из data. Тест ломает одну деталь и ждёт свой код правила.

export const AGENT = 'ООО «ГК „Окоём“»';
export const NASH_DOM = 'https://xn--80az8a.xn--d1aqf.xn--p1ai/';

/** Контекст данных: очереди sale (tz), built (sg), presale (vl-1), concept (vl-2) */
export function legalFixture() {
  const q = (id, projectId, n, saleState, developerName, commercialName, rve = null) => ({
    id,
    projectId,
    n,
    saleState,
    developerName,
    commercialName,
    declarationUrl: saleState === 'built' ? null : NASH_DOM,
    rve,
  });
  const queues = new Map(
    [
      q('tz-1', 'tz', 1, 'sale', 'ООО «СЗ „Окоём Затон“»', 'Тихий затон'),
      q('tz-2', 'tz', 2, 'sale', 'ООО «СЗ „Окоём Затон“»', 'Тихий затон'),
      q('sg-1', 'sg', 1, 'built', 'ООО «СЗ „Окоём Гряда“»', 'Сосновая гряда', { number: '50-00-000101-2022', date: '2022-12-20' }),
      q('vl-1', 'vl', 1, 'presale', 'ООО «СЗ „Окоём Луг“»', 'Высокий луг'),
      q('oy-1', 'oy', 1, 'sale', 'ООО «СЗ „Окоём Яр“»', 'Ольховый яр'),
    ].map((x) => [x.id, x]),
  );
  return {
    asOf: '2026-11-01',
    queues,
    concept: new Set(['vl-2']),
    presale: new Set(['vl-1']),
    conceptBuildings: new Set(['vl-k4']),
    conceptLots: new Set(['vl-k4-1']),
    presaleLots: new Set(['vl-k1-1']),
    /** очередей у ЖК всего, с concept: у ВЛ vl-2 — «1-я очередь» в Dz */
    projectPhases: new Map([
      ['tz', 2],
      ['sg', 1],
      ['vl', 2],
      ['oy', 1],
    ]),
    lotQueue: new Map([
      ['tz-k4-118', 'tz-2'],
      ['sg-k2-25', 'sg-1'],
      ['vl-k1-1', 'vl-1'],
    ]),
    planQueues: new Map([
      ['tz-3e-72m', new Set(['tz-1', 'tz-2'])],
      ['vl-3e-64m', new Set(['vl-1'])],
      ['sg-5e-148m', new Set(['sg-1'])],
    ]),
    zhk: new Map([
      ['tihiy-zaton', { id: 'tz', slug: 'tihiy-zaton', name: 'Тихий затон', queueIds: ['tz-1', 'tz-2'], presale: false }],
      ['sosnovaya-gryada', { id: 'sg', slug: 'sosnovaya-gryada', name: 'Сосновая гряда', queueIds: ['sg-1'], presale: false }],
      ['vysokiy-lug', { id: 'vl', slug: 'vysokiy-lug', name: 'Высокий луг', queueIds: ['vl-1'], presale: true }],
    ]),
    totals: new Map([
      [
        'vysokiy-lug',
        [
          { word: 'дом', n: 5 },
          { word: 'квартир', n: 148 },
        ],
      ],
    ]),
    offers: [
      {
        id: 'tz-terrasy-5',
        title: 'Скидка на квартиры с террасой в «Тихом затоне»',
        seoTitle: 'Скидка на квартиры с террасой',
        start: '2026-11-01',
        end: '2027-03-01',
        organizer: 'ООО «СЗ „Окоём Затон“»',
        conditions: 'Скидка 5 % от цены квартиры с террасой в ЖК «Тихий затон» при подписании ДДУ в срок акции.',
        value: 5,
      },
      {
        id: 'vl-pervye-20',
        title: 'Скидка на первые квартиры «Высокого луга»',
        seoTitle: 'Скидка на первые квартиры',
        start: '2026-11-14',
        end: '2026-12-15',
        organizer: 'ООО «СЗ „Окоём Луг“»',
        conditions: 'Скидка 3 % от цены на 20 квартир 1-й очереди ЖК «Высокий луг» из списка акции.',
        value: 3,
      },
    ],
    agent: AGENT,
    developers: ['ООО «СЗ „Окоём Затон“»', 'ООО «СЗ „Окоём Гряда“»', 'ООО «СЗ „Окоём Луг“»', 'ООО «СЗ „Окоём Яр“»'],
    reference: [10_000_000, 2_000_000, 3_000_000, 728_921.9, 500_000],
    manifest: {
      file: 'fixture',
      frames: {
        'tz-EXT': { ai: true, alt: 'ИИ-визуализация: дома у воды', kind: 'ext' },
        'tz-EXT~4x3': { ai: true, alt: 'ИИ-визуализация: дома у воды', kind: 'ext' },
        'tz-BUILD-1': { ai: true, alt: 'ИИ-изображение: стройка', kind: 'build' },
        'okoem-team': { ai: false, alt: 'Команда', kind: 'photo' },
      },
    },
    /** заглушки чужих зон (D125): loadStubs() рабочей копии; в фикстуре — нет */
    stubs: [],
    root: undefined,
  };
}

/** Dz «А» для ТЗ (70 §70.3.3) — как рисует <Disclaimer kind="zhk"> */
export const DZ_TZ =
  '<p class="disclaimer disclaimer--zhk" data-disclaimer="zhk" data-queues="tz-1 tz-2">Застройщик — ООО «СЗ „Окоём Затон“». Проектная декларация — на&nbsp;' +
  `<a href="${NASH_DOM}" rel="noopener" target="_blank">наш.дом.рф<span class="vh"> (откроется в новой вкладке)</span></a> ↗ (демо: юрлица вымышлены).</p>`;
/** Dz «В» для СГ */
export const DZ_SG =
  '<p class="disclaimer disclaimer--zhk" data-disclaimer="zhk" data-queues="sg-1">Продавец — ООО «СЗ „Окоём Гряда“». Дом введён в эксплуатацию 20 декабря 2022 года, разрешение № 50-00-000101-2022.</p>';

/** Форма заявки (D86): ПДн обязательно, реклама — нет; ссылки вне <label>; Политика; демо-строка */
export function form(id = 'viewing', o = {}) {
  const adReq = id === 'subscribe' || id === 'waitlist' ? ' required' : '';
  return `<form class="lead__form" method="post" action="/spasibo/" novalidate data-place="page">
<input type="hidden" name="lead" value="${id} page">
<label for="f-name">Имя</label><input id="f-name" name="name" autocomplete="name">
<label for="f-phone">Телефон</label><input id="f-phone" name="phone" type="tel" required>
<div class="consent"><label><input type="checkbox" name="consent_pd" required${o.pdChecked ? ' checked' : ''}> Даю согласие на обработку персональных данных</label>
<a href="/pravovaya-informaciya/soglasie-pd/" target="_blank" rel="noopener">Текст согласия ↗</a></div>
<div class="consent"><label><input type="checkbox" name="consent_ad"${adReq}> Даю согласие получать рекламу и предложения по телефону, в СМС, письмах и мессенджере</label>
<a href="/pravovaya-informaciya/soglasie-reklama/" target="_blank" rel="noopener">Текст согласия ↗</a></div>
${id === 'partner' ? `<label><input type="checkbox" name="clientConsent" required> Клиент разрешил передать его имя и телефон ${AGENT} для фиксации</label>` : ''}
<button type="submit">Записаться на показ</button>
<p>Как мы обрабатываем данные — в <a href="/pravovaya-informaciya/politika/" target="_blank" rel="noopener">Политике</a></p>
<p class="disclaimer" data-disclaimer="demo">Это демо: заявка никуда не уйдёт.</p>
</form>`;
}

/** Кадр <Img> с меткой ИИ (Img.astro: span.img > picture > img + .badge--ai) */
export const imgAi = (
  alt = 'ИИ-визуализация: дома у воды',
  badge = '<span class="badge badge--ai" aria-hidden="true">Визуализация · ИИ</span>',
) =>
  `<span class="img"><picture><source type="image/avif" srcset="/_astro/tz-EXT~4x3.Abc_1.avif 768w" width="768" height="576"><img src="/_astro/tz-EXT~4x3.Abc_2.jpg" width="1440" height="1080" alt="${alt}" loading="lazy"></picture>${badge}</span>`;

/** Образцовая страница: плашка → шапка → main → футер с Dz «Г», агентом и демо-оговоркой */
export function page({ title = 'ЖК «Тихий затон» — квартиры у воды | Окоём · демо', main = '', head = '', footer = '' } = {}) {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${title}</title>
<meta name="description" content="Демо-проект. ЖК «Тихий затон» у воды: квартиры с отделкой, террасы, двор без машин, офис продаж рядом с Москвой.">
<meta property="og:title" content="ЖК «Тихий затон» — квартиры у воды"><meta property="og:image" content="https://localhost/og/zhk-tihiy-zaton.jpg">
<meta property="og:image:alt" content="ИИ-визуализация: ЖК «Тихий затон»">${head}</head>
<body><div class="demo-bar"><a class="skip-link" href="#main">Перейти к содержанию</a><p class="disclaimer" data-disclaimer="demo">Демо-проект · компания вымышленная · <a href="/o-proekte/">О проекте</a></p></div>
<header><a href="/">Окоём</a><nav><a href="/zhk/">Жилые комплексы</a></nav></header>
<main id="main">${main}</main>
<footer><p class="disclaimer disclaimer--footer">Сайт и офис продаж — ${AGENT} (агент застройщиков), 123000, Москва, Ольшаный бульвар, 12, ежедневно 10:00–21:00. Договоры заключают застройщики, указанные выше.</p>
${footer}<p class="disclaimer" data-disclaimer="demo">Демо-проект: компания, ЖК, цены и документы вымышлены, изображения созданы с помощью ИИ.</p></footer>
</body></html>`;
}

/** Образцовый блок ЖК: цена и счётчик с очередями + Dz в той же section, кадр ИИ, форма */
export const zhkMain = (extra = '') => `<section class="hero"><h1>ЖК «Тихий затон»</h1>
<p><span data-price data-queue="tz-1 tz-2">от 11,8 млн ₽</span> · <span data-count data-queue="tz-1 tz-2">612 в продаже</span></p>
${DZ_TZ}${imgAi()}</section>
<section><h2>Запись на показ</h2>${form('viewing')}</section>${extra}`;

/**
 * Страница акции T20 tz-terrasy-5 (70 §70.6.3): H1 = title → срок → <dl> → организатор → conditions → offer → Dz
 * @param {{ h1?: string, term?: string, dl?: string }} [o]
 */
export const t20Main = ({
  h1 = 'Скидка на квартиры с террасой в «Тихом затоне»',
  term = 'Действует до 1 марта 2027 года',
  dl = undefined,
} = {}) =>
  `<section><h1>${h1}</h1><p>${term}</p>
<dl>${dl ?? '<dt>Размер</dt><dd>5 % от цены квартиры</dd><dt>Срок</dt><dd>с 1 ноября 2026 года по 1 марта 2027 года</dd><dt>Организатор</dt><dd>ООО «СЗ „Окоём Затон“»</dd>'}</dl>
<p>Скидка 5 % от цены квартиры с террасой в ЖК «Тихий затон» при подписании ДДУ в срок акции.</p>
<section data-ad="offer" data-end="2027-03-01"><p class="disclaimer" data-disclaimer="offer">Срок акции — с 1 ноября 2026 года по 1 марта 2027 года включительно.</p></section>
${DZ_TZ}</section>`;

/**
 * Mortgage-блок по канону 70 §70.4.2: head (.ad-psk), поля, body (две .ad-warn)
 * @param {{ head?: string, body?: string, attrs?: string, tag?: string }} [o]
 */
export const raschet = ({ head = undefined, body = undefined, attrs = 'id="raschet" data-ad="mortgage"', tag = 'section' } = {}) =>
  `<${tag} ${attrs}><h3>Ипотека</h3>${head ?? '<div class="disclaimer ad-head"><p class="ad-psk">Полная стоимость кредита — 4,500–13,366 % годовых.</p></div>'}` +
  `${body ?? '<div class="disclaimer ad-body"><p>Кредитор — АО «Банк-партнёр» (демо).</p><p class="ad-warn">Изучите все условия кредита (займа): они приведены в этом блоке.</p><p class="ad-warn">Оценивайте свои финансовые возможности и риски.</p></div>'}</${tag}>`;
