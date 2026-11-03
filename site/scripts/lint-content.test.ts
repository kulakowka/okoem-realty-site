// lint-content: эталоны 70 §70.9 (D105) — ловит и не трогает; области полная и узкая; src-правила и отчёт [review].
// Здесь же qa/pdf-check (PDF — через оба линтера): scripts/qa/** по глобам — зона qa (просьба — inbox/qa.md).
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { legalFixture, page, zhkMain } from '../seo/fixtures/legal-page.mjs';
import { checkPage, checkSrc, contentHits, stripComments, writeReview } from './lint-content.mjs';
import { FOOTER, hasPdfTools, pdfIssues, pdfMeta, pdfPages, run as runPdf } from './qa/pdf-check.mjs';
import { Report, baseContext, parsePage } from './seo-assert.mjs';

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
    expect(rules('Форма работает с JavaScript. Вы выбрали: {choice}.')).toEqual([]);
    expect(rules('Smart home')).toEqual(['latin']);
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
  const lint = (html: string, path = '/zhk/tihiy-zaton/') => {
    const r = new Report();
    const review: [string, string][] = [];
    checkPage(parsePage(html, path), { ...baseContext({}), legal: legalFixture() }, r, review);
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
  it('заглушка зоны (D125) — предупреждение [stub], не [latin]', () => {
    const r = lint(page({ main: '<p>Формы появятся вместе с зоной convert. Пока — позвоните.</p>' }));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual(['[stub] /zhk/tihiy-zaton/: заглушка зоны convert (D125) — текст не проверен']);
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
    expect(src([{ rel: 'src/components/zhk/Hero.astro', src: '<p>от 11,8 млн ₽, 45 мин до МКАД</p>' }])).toHaveLength(2);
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
});

describe.skipIf(!hasPdfTools())('pdf-check: файлы (poppler)', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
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
});
