// lint-content: эталоны 70 §70.9 (D105) — ловит и не трогает; области полная и узкая; src-правила и отчёт [review].
// Здесь же qa/pdf-check (PDF — через оба линтера): scripts/qa/** по глобам — зона qa (просьба — inbox/qa.md).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { legalFixture, page, zhkMain } from '../seo/fixtures/legal-page.mjs';
import {
  TOKEN_LEFT,
  checkLegendSync,
  checkOffers,
  checkPage,
  checkPricing,
  checkSrc,
  checkWarranty,
  contentHits,
  run as runDist,
  stripComments,
  tokenHits,
  writeReview,
} from './lint-content.mjs';
import { FOOTER, hasPdfTools, pdfIssues, pdfMeta, pdfPages, pdfString, run as runPdf } from './qa/pdf-check.mjs';
import { Report, baseContext, deliveredFn, epochOf, normalize, pageOwnerFn, parsePage } from './seo-assert.mjs';
import { loadZones } from './zone-guard.mjs';

const rules = (s: string, o = { full: true, narrow: true }) =>
  [
    ...new Set(
      contentHits(s, o)
        .filter((h) => !h.warn)
        .map((h) => h.rule),
    ),
  ].sort();
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('lint-content: эталоны 70 §70.9', () => {
  const clean = [
    'спальня',
    'мастер-спальня',
    'Сколько нужно спален?'.replace('?', '.'),
    'Спасибо',
    'вьюер',
    'Образец · демо',
    'первые квартиры',
    'интервью',
  ];
  it.each(clean)('не трогает «%s»', (s) => expect(rules(s)).toEqual([]));
  it.each([
    ['спа-зона', 'd37'],
    ['вью на реку', 'd37'],
    ['Лобби с камином', 'd37'],
    ['ресепшен', 'd37'],
    ['трейд-ин', 'd37'],
    ['Лучшие планировки', 'ban'],
    ['Осталось 3 квартиры', 'ban'],
    ['самый тихий двор', 'ban'],
    ['0 % переплаты', 'ban'],
    ['в шаговой доступности', 'ban'],
    ['цены растут', 'ban'],
    ['первый застройщик района', 'ctx'],
    ['скидки до 10 %', 'ctx'],
    ['ОБРАЗЕЦ', 'caps'],
    ['Звоните!', 'bang'],
    ['Компания Окоем', 'yo'],
    ['лучший view', 'ban,latin'],
  ])('ловит «%s» → [%s]', (s, want) => expect(rules(s).join(',')).toBe(want));
  it('«(трейд-ин)» в скобках и капс-аббревиатуры закона — можно', () => {
    expect(rules('Обмен квартиры (трейд-ин)')).toEqual([]);
    expect(rules('Выписка из ЕГРЮЛ, СНИЛС и ЕИСЖС')).toEqual([]);
  });
  it('[latin]: URL, почта, домены, римские, MAX, VK, PDF, cookie, Google LLC — можно; <code> — вне правила', () => {
    expect(
      rules('Пишите на sales@okoem.ru или https://okoem.ru/; IV кв. 2027; MAX, VK Звонки, PDF, cookie; Firebase (Google LLC, США)'),
    ).toEqual([]);
    expect(rules('Хостинг получает IP-адрес.')).toEqual([]);
    // D135: «IP» — только в «IP-адрес»; «JavaScript» и «CRM» — латиница
    expect(rules('Форма работает с JavaScript.')).toEqual(['latin']);
    expect(rules('Роль: CRM.')).toEqual(['latin']);
    expect(rules('Ваш IP записан.')).toEqual(['latin']);
    expect(contentHits('Вы выбрали: {choice}.', { full: true, narrow: true, tpl: true })).toEqual([]);
    expect(rules('Вы выбрали: {choice}.')).toEqual(['latin', 'token']);
    expect(rules('Smart home')).toEqual(['latin']);
    expect(rules('IP телефония')).toEqual(['latin']);
    expect(contentHits('npm run build', { narrow: true, code: true })).toEqual([]);
  });
  it('«элитн» — только в p/li гайда (Г4)', () => {
    expect(rules('элитный класс', { full: true, narrow: true })).toEqual(['ban']);
    expect(contentHits('элитный класс', { full: true, guide: true })).toEqual([]);
  });
  it('[review] — пентхаус, таунхаус, сити-вилла: предупреждение', () => {
    const h = contentHits('Пентхаус и таунхаусы', { full: true });
    expect(h.map((x) => [x.rule, !!x.warn])).toEqual([
      ['review', true],
      ['review', true],
    ]);
  });
});

describe('lint-content: страница', () => {
  const lint = (html: string, path = '/zhk/tihiy-zaton/', o: Record<string, unknown> = {}) => {
    const r = new Report();
    const review: [string, string][] = [];
    checkPage(parsePage(html, path), { ...baseContext(o), legal: legalFixture() }, r, review);
    return { ...r, review };
  };
  it('образцовая страница чиста', () => {
    const r = lint(page({ main: zhkMain() }));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('полная область — с [data-ad], мета и JSON-LD; узкая — без `@type`, viewport и ключей JSON-LD', () => {
    const ad = '<section id="raschet" data-ad="mortgage"><p>Лучшая ставка</p></section>';
    expect(lint(page({ main: zhkMain(ad) })).errors.join()).toMatch(/\[ban\]/);
    const head =
      '<meta name="viewport" content="width=device-width"><meta property="og:type" content="website"><script type="application/ld+json">{"@graph":[{"@type":"Apartment","name":"Квартира"}]}</script>';
    expect(lint(page({ main: zhkMain(), title: 'ЖК «Тихий затон» | Окоём · демо' }).replace('</head>', `${head}</head>`)).errors).toEqual(
      [],
    );
    expect(lint(page({ main: '<h1>Элитный ЖК</h1>' })).errors.join()).toMatch(/\[ban\].*Элитный/);
    expect(
      lint(page({ main: '<article data-kind="guide"><h1>Классы новостроек</h1><p>Элитный класс — условное название.</p></article>' }))
        .errors,
    ).toEqual([]);
  });
  it('заглушка зоны (D125): до интеграции — △ [stub], на интеграции — ✗; остаток сегмента линтуется', () => {
    const html = page({ main: '<p>Формы появятся вместе с зоной convert. Пока — позвоните.</p>' });
    const r = lint(html, undefined, { integrated: false });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual(['[stub] /zhk/tihiy-zaton/: заглушка зоны convert (D125)']);
    expect(lint(html).errors).toEqual(['[stub] /zhk/tihiy-zaton/: заглушка зоны convert (D125) на интеграции — компонент не подключён']);
    const rest = lint(page({ main: '<p>Лучшие квартиры! Калькулятор появится вместе с зоной buy.</p>' }), undefined, { integrated: false });
    expect(rest.errors.map((e) => e.slice(0, e.indexOf(']') + 1))).toEqual(['[ban]', '[bang]']);
  });
  it('[stub] (r2): вырезается только фраза-метка — запретное слово того же предложения ловится', () => {
    const r = lint(page({ main: '<p>Лучшие квартиры появятся вместе с зоной buy.</p>' }), undefined, { integrated: false });
    expect(r.errors).toEqual([expect.stringMatching(/^\[ban\] \/zhk\/tihiy-zaton\/: «Лучшие» — запрет-лист/)]);
    expect(r.warnings).toEqual(['[stub] /zhk/tihiy-zaton/: заглушка зоны buy (D125)']);
  });
  it('pending по странице (r2): T27 делят convert, core, content — ошибка своей страницы не становится △', () => {
    const zones = loadZones();
    const t = [
      { t: 'T27', url: '/kontakty/', variant: 'kontakty', lcp: 'h1', pending: true, key: 'T27:kontakty' },
      { t: 'T27', url: '/faq/', variant: 'faq', lcp: 'h1', pending: true, key: 'T27:faq' },
      { t: 'T27', url: '/karta-sayta/', variant: 'karta-sayta', lcp: 'h1', pending: true, key: 'T27:karta-sayta' },
    ];
    const delivered = deliveredFn(t, { zone: 'convert', zones, ownerOf: pageOwnerFn(zones) });
    const bad = page({ main: '<h1>Контакты</h1><p>Лучшие квартиры, лобби и самый быстрый ответ!</p>' });
    const own = lint(bad, '/kontakty/', { delivered, integrated: false });
    expect(own.errors.map((e) => e.slice(0, e.indexOf(']') + 1))).toEqual(['[ban]', '[ban]', '[d37]', '[bang]']);
    expect(own.warnings).toEqual([]);
    // чужая несданная страница того же шаблона — △ с причиной
    const other = lint(bad, '/faq/', { delivered, integrated: false });
    expect(other.errors).toEqual([]);
    expect(other.warnings).toHaveLength(4);
    expect(other.warnings.every((w) => w.endsWith('(шаблон T27 не сдан)'))).toBe(true);
  });
  it('epochOf (r2): одна эпоха гейтов — LEGEND_EPOCH, затем seo/epoch.lock рабочей копии, затем 2026-11-01', () => {
    const root = mkdtempSync(join(tmpdir(), 'epoch-'));
    dirs.push(root);
    const env = process.env.LEGEND_EPOCH;
    try {
      delete process.env.LEGEND_EPOCH;
      expect(epochOf(root)).toBe('2026-11-01');
      mkdirSync(join(root, 'seo'));
      writeFileSync(join(root, 'seo/epoch.lock'), 'epoch 2026-12-05\n');
      expect(epochOf(root)).toBe('2026-12-05');
      process.env.LEGEND_EPOCH = '2027-01-10';
      expect(epochOf(root)).toBe('2027-01-10');
    } finally {
      if (env === undefined) delete process.env.LEGEND_EPOCH;
      else process.env.LEGEND_EPOCH = env;
    }
  });
  it('[latin] (r2): слово из двух алфавитов — гомоглиф; полная ширина ６％ — как 6 %', () => {
    expect(rules('Ипотека oт 6 %')).toEqual(['latin']);
    expect(contentHits('Ипотека oт 6 %', { narrow: true })[0].msg).toBe(
      'слово из двух алфавитов «oт» — латиница внутри кириллицы: «Ипотека oт 6 %»',
    );
    expect(rules('Квaртира у воды')).toEqual(['latin']);
    expect(rules('IP-адрес и IV кв. 2027, PDF-файл')).toEqual([]);
    expect(normalize('Ставка от ６％ и ﹪')).toBe('Ставка от 6% и %');
    expect(normalize('м² и № 5')).toBe('м² и № 5');
  });
  it('[token]: неразрешённые {…}, {{…}}, }} — в тексте и JSON-LD; {x} острова — только в <template>', () => {
    expect(lint(page({ main: '<p>Старт продаж — {{d 14.11.2026}}</p>' })).errors).toEqual([
      '[token] /zhk/tihiy-zaton/: неразрешённый токен «{{d 14.11.2026}}»: «Старт продаж — {{d 14.11.2026}}»',
    ]);
    expect(lint(page({ main: '<template><p>Вы выбрали: {choice}.</p></template>' })).errors).toEqual([]);
    expect(lint(page({ main: '<p>Вы выбрали: {choice}.</p>' })).errors.map((e) => e.slice(0, 7))).toEqual(['[latin]', '[token]']);
    const ld = '<script type="application/ld+json">{"@graph":[{"@type":"NewsArticle","headline":"Старт — {asOf}"}]}</script>';
    expect(lint(page({ main: zhkMain() }).replace('</head>', `${ld}</head>`)).errors).toContain(
      '[token] /zhk/tihiy-zaton/: неразрешённый токен «{asOf}»: «Старт — {asOf}» (JSON-LD headline)',
    );
    expect(tokenHits('a}} b{{').map((h) => h.m)).toEqual(['}}', '{{']);
    expect(TOKEN_LEFT.flags).toBe('gu');
  });
  it('[review] пишет legal-review.md: слова по страницам и документы review: legal', () => {
    const r = lint(page({ main: '<p>Пентхаус с террасой</p>' }));
    const dir = mkdtempSync(join(tmpdir(), 'lint-content-'));
    dirs.push(dir);
    const f = join(dir, 'legal-review.md');
    writeReview(f, r.review, ['src/content/legal/politika.md']);
    const md = readFileSync(f, 'utf8');
    expect(md).toContain('«пентхаус»');
    expect(md).toContain('/zhk/tihiy-zaton/');
    expect(md).toContain('`src/content/legal/politika.md`');
  });
});

describe('lint-content: src', () => {
  const src = (files: { rel: string; src: string }[]) => {
    const r = new Report();
    checkSrc({ files, reference: [728921.9] }, r);
    return r.errors;
  };
  it('[literals] — цены, проценты, минуты и даты литералами в .astro; комментарии — не в счёт', () => {
    expect(src([{ rel: 'src/components/zhk/Hero.astro', src: '<p>от 11,8 млн ₽, 45 мин до МКАД</p>' }])).toEqual([
      '[literals] src/components/zhk/Hero.astro:1: литерал «8 млн» в шаблоне — только из данных',
      '[literals] src/components/zhk/Hero.astro:1: литерал «5 мин» в шаблоне — только из данных',
    ]);
    expect(src([{ rel: 'src/components/zhk/Hero.astro', src: '<p>20 минут пешком</p>' }])).toEqual([
      '[literals] src/components/zhk/Hero.astro:1: литерал «0 мин» в шаблоне — только из данных',
    ]);
    expect(src([{ rel: 'src/components/zhk/Hero.astro', src: '---\n// 5 % — из данных\n---\n<!-- 12 % -->\n<p>{x}</p>' }])).toEqual([]);
    expect(src([{ rel: 'src/pages/x.astro', src: '<p>Действует до 15.12.2026</p>' }]).join()).toMatch(/\[literals\].*15\.12\.2026/);
  });
  it('[literals] в контенте: ₽ — только константы закона и market.reference', () => {
    expect(src([{ rel: 'src/content/faq.yaml', src: 'a: Вычет — до 2 млн ₽, маткапитал 728 921,9 ₽' }])).toEqual([]);
    expect(src([{ rel: 'src/content/faq.yaml', src: 'a: Квартиры от 9,8 млн ₽' }])).toHaveLength(1);
  });
  it('[legend-words] — «14 ноября», «ноябрь 2026» вне токенов; гайд market: true — можно', () => {
    expect(src([{ rel: 'src/content/zhk/tz.md', src: 'Старт продаж 14 ноября, сдача — ноябрь 2027.' }]).map((e) => e.slice(0, 14))).toEqual(
      ['[legend-words]', '[legend-words]'],
    );
    expect(src([{ rel: 'src/content/zhk/tz.md', src: 'Старт продаж {{d 2026-11-14}}.' }])).toEqual([]);
    expect(src([{ rel: 'src/content/guides/rynok.md', src: '---\nmarket: true\n---\nСтавка ЦБ с 23 октября 2026.' }])).toEqual([]);
  });
  it('[legend-dates] — dd.mm.20yy и 20yy-Qn вне данных и юр. документов', () => {
    expect(src([{ rel: 'src/lib/x.ts', src: "const q = '2027-Q2';" }]).join()).toMatch(/\[legend-dates\]/);
    expect(src([{ rel: 'src/data/projects.yaml', src: 'readyQuarter: 2027-Q2' }])).toEqual([]);
    expect(src([{ rel: 'src/content/legal/politika.md', src: 'Редакция от 01.11.2026' }])).toEqual([]);
    expect(src([{ rel: 'src/lib/x.test.ts', src: "'01.11.2026'" }])).toEqual([]);
  });
  it('stripComments: //, /* */, <!-- --> — прочь, URL в строке — остаётся', () => {
    expect(stripComments("a // 5 %\nb /* 6 % */ c <!-- 7 % --> 'https://x.ru/'").replace(/\s+/g, ' ')).toBe("a b c 'https://x.ru/'");
  });
});

// qa/pdf-check: колонтитул на каждой странице, Title и Lang, размер; текст страниц — через оба линтера. Образцы —
// seo/fixtures/legal/{ok,bad}.pdf (Chrome page.pdf, как make-pdf data): ok — по 70 §70.15.4, bad — без колонтитула,
// Title about:blank, «Ипотека под 6 %», «ЛУЧШИЙ», «!». Без poppler (pdftotext, pdfinfo) — тесты файлов пропускаются.
const FIX = fileURLToPath(new URL('../seo/fixtures/legal/', import.meta.url));
const ISSUER = 'ООО «СЗ „Окоём Затон“»';

describe('pdf-check: правила без файлов', () => {
  const page = `Разрешение № 1\n${FOOTER} ${ISSUER}. Действующие документы — на наш.дом.рф.\nhttps://okoem.demo.antonkulakov.com/zhk/tihiy-zaton/dokumenty/`;
  const ok = { size: 60_000, pages: [page, page], meta: { title: 'Разрешение на строительство', lang: 'ru' }, issuer: ISSUER };
  it('образцовый документ — без нарушений', () => expect(pdfIssues(ok)).toEqual([]));
  it('размер, Title, Lang, колонтитул капсом и без наш.дом.рф, документ компании с наш.дом.рф', () => {
    expect(pdfIssues({ ...ok, size: 200_000 }).map((i) => i.rule)).toEqual(['pdf-size']);
    expect(pdfIssues({ ...ok, meta: { title: 'about:blank', lang: null } }).map((i) => i.rule)).toEqual(['pdf-meta', 'pdf-meta']);
    expect(pdfIssues({ ...ok, pages: [page.replace(FOOTER, FOOTER.toUpperCase()), page] })[0]?.msg).toMatch(/не обычным регистром/);
    expect(pdfIssues({ ...ok, pages: [page.replace('Действующие документы — на наш.дом.рф.', ''), page] })[0]?.msg).toMatch(
      /нет «Действующие/,
    );
    expect(pdfIssues({ ...ok, company: true })[0]?.msg).toMatch(/у документа компании/);
  });
  it('издатель и адрес в колонтитуле; документ без текста', () => {
    expect(pdfIssues({ ...ok, pages: [page.replace(ISSUER, 'ООО «Другое»'), page] })).toEqual([
      { rule: 'pdf-footer', msg: `стр. 1: в колонтитуле нет издателя «${ISSUER}»` },
    ]);
    expect(pdfIssues({ ...ok, pages: [page.replace(/https:\/\/\S+/, ''), page] })).toEqual([
      { rule: 'pdf-footer', msg: 'стр. 1: в колонтитуле нет адреса {url}' },
    ]);
    expect(pdfIssues({ ...ok, pages: [] })).toEqual([{ rule: 'pdf-footer', msg: 'pdftotext: страниц с текстом нет' }]);
  });
  it('pdfString: escape \\n и перенос строки литерала', () => {
    expect(pdfString('(a\\nb)')).toBe('a\nb');
    expect(pdfString('(a\\qb)')).toBe('aqb');
    expect(pdfString('(a\\\nb)')).toBe('ab');
  });
});

describe('lint-content: файлы сборки', () => {
  it('llms.txt и фиды — те же правила: ошибка и предупреждение раз на файл', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'lc-files-'));
    dirs.push(dist);
    writeFileSync(join(dist, 'llms.txt'), '# Окоём\n\nЛучшие квартиры.\n\nПентхаус. Пентхаус.');
    writeFileSync(join(dist, 'index.html'), page({ main: zhkMain() }));
    const res = await runDist({ ...baseContext({ dist }), legal: legalFixture() });
    expect(res.errors).toEqual(['[ban] /llms.txt: «Лучшие» — запрет-лист (08 §2.8): «Лучшие квартиры.» (llms.txt)']);
    expect(res.warnings.filter((w) => w.startsWith('[review] /llms.txt'))).toEqual([
      '[review] /llms.txt: «Пентхаус» — на проверку юристу (D37)',
    ]);
  });
});

describe('pdf-check: без poppler', () => {
  it('PDF в сборке без pdftotext/pdfinfo — ✗ [pdf-tools]; PDF нет — тихо', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'pdf-'));
    const empty = mkdtempSync(join(tmpdir(), 'pdf-'));
    copyFileSync(join(FIX, 'ok.pdf'), join(dist, 'ok.pdf'));
    try {
      const no = await runPdf({ dist, mode: 'open' }, [], { tools: false });
      const tools = (x: { errors: string[] }) => x.errors.filter((e) => e.startsWith('[pdf-tools]'));
      expect(tools(no)).toEqual(['[pdf-tools] /: нет pdftotext/pdfinfo (brew install poppler) — PDF не проверены']);
      expect(tools(await runPdf({ dist: empty, mode: 'open' }, [], { tools: false }))).toEqual([]);
    } finally {
      for (const d of [dist, empty]) rmSync(d, { recursive: true, force: true });
    }
  });
});

describe.skipIf(!hasPdfTools())('pdf-check: файлы (poppler)', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  it('[review] в тексте PDF — предупреждение, не ошибка (как на страницах)', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'pdf-'));
    dirs.push(dist);
    copyFileSync(join(FIX, 'review.pdf'), join(dist, 'review.pdf'));
    const res = await runPdf({ dist, mode: 'open' });
    expect(res.warnings).toContain('[review] /review.pdf: стр. 1: «Таунхаус» — на проверку юристу (D37)');
    expect(res.errors.filter((e: string) => e.startsWith('[review]'))).toEqual([]);
  });
  it('pdftotext: страницы по \\f; pdfinfo: Title; /Lang из каталога', () => {
    const pages = pdfPages(join(FIX, 'ok.pdf'))!;
    expect(pages).toHaveLength(2);
    expect(pages.every((p) => p.replace(/\s+/g, ' ').includes(FOOTER))).toBe(true);
    expect(pdfMeta(join(FIX, 'ok.pdf'))).toEqual({ title: 'Разрешение на строительство № 50-00-000001-2024', pages: 2, lang: 'ru' });
  });
  it('гейт по сборке: ok чист, bad — колонтитул, Title, [ad], [ban], [caps], [bang]', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'pdf-'));
    dirs.push(dist);
    mkdirSync(join(dist, 'files/dokumenty/tz'), { recursive: true });
    copyFileSync(join(FIX, 'ok.pdf'), join(dist, 'files/dokumenty/tz/ok.pdf'));
    copyFileSync(join(FIX, 'bad.pdf'), join(dist, 'files/dokumenty/tz/bad.pdf'));
    const res = await runPdf({ dist, mode: 'open' });
    const by = (f: string) =>
      [...new Set(res.errors.filter((e: string) => e.includes(f)).map((e: string) => e.slice(1, e.indexOf(']'))))].sort();
    expect(by('/ok.pdf')).toEqual([]);
    expect(by('/bad.pdf')).toEqual(['ad', 'ban', 'bang', 'caps', 'pdf-footer', 'pdf-meta']);
  });
  it('noindex по hosting(); [review] — предупреждение; documents.json → файл (после make-pdf data — ошибка)', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'pdf-'));
    const root = mkdtempSync(join(tmpdir(), 'pdf-root-'));
    dirs.push(dist, root);
    copyFileSync(join(FIX, 'ok.pdf'), join(dist, 'ok.pdf')); // вне /files/** — без X-Robots-Tag
    mkdirSync(join(root, 'src/data'), { recursive: true });
    writeFileSync(
      join(root, 'src/data/documents.json'),
      JSON.stringify([{ file: '/files/dokumenty/tz/none.pdf', issuer: 'x', projectId: 'tz' }]),
    );
    const wait = await runPdf({ dist, mode: 'open', root });
    expect(wait.errors).toContain('[pdf-noindex] /ok.pdf: нет X-Robots-Tag: noindex (D63, FILES /files/**)');
    expect(wait.warnings).toContain('[pdf-docs] /files/dokumenty/tz/none.pdf: data ещё не сдала PDF (scripts/docs/make-pdf.mjs)');
    mkdirSync(join(root, 'scripts/docs'), { recursive: true });
    writeFileSync(join(root, 'scripts/docs/make-pdf.mjs'), '');
    expect((await runPdf({ dist, mode: 'open', root })).errors).toContain(
      '[pdf-docs] /files/dokumenty/tz/none.pdf: documents.json: файла нет в сборке',
    );
  });
});

describe('lint-content: данные (src)', () => {
  const offer = {
    id: 'x',
    title: 'Скидка на квартиры',
    seoTitle: 'Скидка',
    conditions: 'Скидка от цены квартиры.',
    organizer: 'sz-tz',
    end: '2027-03-01',
  };
  const run = (o: Partial<typeof offer>, epoch = '2026-11-01') => {
    const r = new Report();
    checkOffers([{ ...offer, ...o }], r, { epoch, devName: new Map([['sz-tz', 'ООО «СЗ „Окоём Затон“»']]) });
    return r.errors;
  };
  it('[offers]: цифры в title, seoTitle > 40, conditions с датой, > 600, с организатором; < 7 дней до конца', () => {
    expect(run({})).toEqual([]);
    expect(run({ title: 'Скидка 5 %' })).toEqual(['[offers] offers.yaml x: title «Скидка 5 %» с цифрой или «%» (70 §70.6.1)']);
    expect(run({ seoTitle: 'С'.repeat(41) })).toEqual(['[offers] offers.yaml x: seoTitle 41 > 40']);
    expect(run({ conditions: 'До 15 декабря.' })).toEqual(['[offers] offers.yaml x: conditions с датой — срок только из start/end']);
    expect(run({ conditions: 'С'.repeat(601) })).toEqual(['[offers] offers.yaml x: conditions 601 > 600 знаков (70 §70.6.1)']);
    expect(run({ conditions: 'Скидка. Организатор — ООО «СЗ „Окоём Затон“».' })).toEqual([
      '[offers] offers.yaml x: conditions с организатором — он из organizer (70 §70.6.1)',
    ]);
    expect(run({ end: '2026-11-07' })).toEqual([
      '[offers] offers.yaml x: end − эпоха = 6 дн. < 7 (2026-11-07, эпоха 2026-11-01, 70 §70.6.4)',
    ]);
    expect(run({ end: '2026-11-08' })).toEqual([]);
    expect(run({ end: '2026-10-01' }), 'истёкшая — не «активная»').toEqual([]);
  });
  it('[one-price] allowPaymentMethodDiscount; [warranty] lawMin; [legend-sync] — отсутствие контракта — ошибка', () => {
    const r = new Report();
    checkPricing({ allowPaymentMethodDiscount: false }, r);
    checkPricing({ allowPaymentMethodDiscount: true }, r);
    checkPricing({}, r);
    checkWarranty({ structureYears: 5, equipmentYears: 3, finishYears: 1, lawMin: [5, 3, 1] }, r);
    checkWarranty({ structureYears: 4, equipmentYears: 3, finishYears: 1, lawMin: [5, 3, 1] }, r);
    checkWarranty({ structureYears: 5, equipmentYears: 3, finishYears: 1 }, r);
    checkLegendSync({ legendSync: () => ['asOf ≠ epoch'] }, {}, r);
    checkLegendSync({}, {}, r);
    expect(r.errors).toEqual([
      '[one-price] src/lib/pricing.ts: allowPaymentMethodDiscount = true ≠ false (D11)',
      '[one-price] src/lib/pricing.ts: allowPaymentMethodDiscount = undefined ≠ false (D11)',
      '[warranty] company.ts: гарантии 4/3/1 < закона 5/3/1',
      '[warranty] company.ts: нет warranty.lawMin [конструктив, инженерия, отделка] — контракт data',
      '[legend-sync] data: asOf ≠ epoch',
      '[legend-sync] data: нет legendSync() в lib/catalog/indexes.ts — контракт data',
    ]);
  });
});

describe('lint-content: границы словарей и регулярок (мутанты r2)', () => {
  it('[ban] «окупаем…»; [caps] от 5 букв; ЕИСЖС и прочие из белого списка — можно', () => {
    expect(rules('Окупаемость за 5 лет')).toEqual(['ban']);
    expect(rules('Старт продаж АКЦИЯ')).toEqual(['caps']);
    expect(rules('Старт продаж АКЦИ')).toEqual([]);
    expect(rules('Данные ЕИСЖС')).toEqual([]);
  });
  it('[d37] «трейд-ин» — только в скобках после «обмен квартиры»: «(трейд-ин, зачёт)» — можно, «трейд-ин» — нет', () => {
    expect(rules('Обмен квартиры (трейд-ин, зачёт старой)')).toEqual([]);
    expect(rules('Обмен квартиры (трейд-ин)')).toEqual([]);
    expect(rules('Есть трейд-ин')).toEqual(['d37']);
  });
  it('[date-text] левая граница: «114 ноября 2026» — не дата', () => {
    const warn = (s: string) => contentHits(s, { narrow: true }).filter((h) => h.rule === 'date-text').length;
    expect(warn('Старт 14 ноября 2026')).toBe(1);
    expect(warn('Код 114 ноября 2026')).toBe(0);
    expect(warn('Старт 14 ноября 2026 года')).toBe(0);
  });
});

describe('lint-content CLI: legal-review.md (ревью r1·10.11)', () => {
  it('чужая сборка — без файла рядом с ней (и с --json --quiet); --review — по указанному пути', () => {
    const base = mkdtempSync(join(tmpdir(), 'okoem-lc-cli-'));
    const dist = join(base, 'zone');
    mkdirSync(dist);
    writeFileSync(join(dist, 'index.html'), page({ main: zhkMain('<p>Таунхаусы у воды</p>') }));
    const SITE = fileURLToPath(new URL('..', import.meta.url));
    const cli = (...extra: string[]) =>
      spawnSync(process.execPath, ['scripts/lint-content.mjs', '--dist', dist, '--only', 'review', ...extra], {
        cwd: SITE,
        encoding: 'utf8',
        timeout: 120_000,
      });
    try {
      cli('--json', join(base, 'r.json'), '--quiet');
      expect(existsSync(`${dist}.legal-review.md`)).toBe(false);
      const want = join(base, 'legal-review.md');
      cli('--review', want);
      expect(readFileSync(want, 'utf8')).toMatch(/аунхаус/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
