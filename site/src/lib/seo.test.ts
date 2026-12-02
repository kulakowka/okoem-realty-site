import { describe, expect, it } from 'vitest';
import {
  AI_BOTS,
  B,
  CITY,
  INTENT_H1,
  canonical,
  crumbs,
  fitDesc,
  fitTitle,
  graphemes,
  h1Text,
  intentOf,
  llmsTxt,
  meta,
  ogFile,
  ogImage,
  robotsMeta,
  robotsTxt,
  sitemapXml,
  titleBudget,
} from './seo.ts';
import { published, type Pub } from './published.ts';
import { ROUTES, WAYS, url } from './routes.ts';
import { cleanParam } from './query.ts';
import { buildingsOf, feedDescription } from './catalog/indexes.ts';
import { getCatalog } from './catalog/load.ts';
import { formatNumber, quarterText, quartersText } from './format.ts';
import { parking } from './catalog/indexes.ts';
import { ZHK, queuesOf, zhkBySlug } from '../components/layout/chrome-data.ts';
import type { Way } from './routes.ts';

const MODES = ['closed', 'open', 'prod'] as const;
/** Проекции format.ts ставят U+00A0 и U+202F — сравниваем по обычным пробелам */
const sp = <T>(v: T): T => JSON.parse(JSON.stringify(v).replace(/[\u00a0\u202f]/g, ' '));
const pages = published();
const all = pages.map((p) => ({ p, m: meta(p.t, { path: p.path }) }));
const way = (p: Pub) => (p.t === 'T18' ? (p.path.split('/')[2] as Way) : undefined);

describe('seo: title (50 §50.8 п. 1, D33)', () => {
  it('первый влезший вариант; в open — база ≤ 53 + « · демо»', () => {
    const long = 'Новостройки бизнес- и премиум-класса в Подмосковье от застройщика | Окоём';
    expect(fitTitle([long, 'Новостройки в Подмосковье | Окоём'], 'closed')).toBe('Новостройки в Подмосковье | Окоём');
    expect(fitTitle(['Новостройки в Подмосковье | Окоём'], 'open')).toBe('Новостройки в Подмосковье | Окоём · демо');
    expect(titleBudget('open')).toBe(53);
  });
  it('вариант, равный H1 без « | Окоём», пропускается ([h1-title])', () => {
    expect(
      fitTitle(['Квартиры в ЖК «Тихий затон» | Окоём', 'Купить квартиру в ЖК «Тихий затон»'], 'prod', 'Квартиры в ЖК «Тихий затон»'),
    ).toBe('Купить квартиру в ЖК «Тихий затон»');
  });
  it('ни один не влез — ошибка сборки', () => {
    expect(() => fitTitle(['x'.repeat(61)], 'closed')).toThrow(/\[len\]/);
  });
  it('frontmatter (entry): ≤ 60 в любом режиме, « · демо» — только если итог ≤ 60 (50 §50.8)', () => {
    const t = (n: number) => `Новость ${'о'.repeat(n - 8)}`; // n графем
    expect(graphemes(t(60))).toBe(60);
    expect(fitTitle([t(60), 'Новости | Окоём'], 'open', undefined, { entry: true })).toBe(t(60));
    expect(fitTitle([t(54)], 'open', undefined, { entry: true })).toBe(t(54));
    expect(fitTitle([t(53)], 'open', undefined, { entry: true })).toBe(`${t(53)} · демо`);
    expect(fitTitle([t(60)], 'prod', undefined, { entry: true })).toBe(t(60));
    // без entry 54–60 графем в open — следующий вариант (база ≤ 53)
    expect(fitTitle([t(60), 'Новости | Окоём'], 'open')).toBe('Новости | Окоём · демо');
    // meta() помечает frontmatter: Head передаёт titleEntry в fitTitle
    expect(meta('T27', { path: '/o-kompanii/', entry: { title: t(60), h1: 'О компании', description: 'x'.repeat(120) } }).titleEntry).toBe(
      true,
    );
  });
  it('entry.h1Rest — .rest H1: name JSON-LD = видимый H1 ([jsonld-visible])', () => {
    const m = meta('T27', {
      path: '/o-kompanii/',
      entry: { title: 'О компании Окоём', h1: 'О компании «Окоём»', h1Rest: 'Кварталы у воды и леса', description: 'x'.repeat(120) },
    });
    expect(m.h1).toEqual({ main: 'О компании «Окоём»', rest: 'Кварталы у воды и леса' });
  });
});

describe('seo: description (50 §50.8 п. 4)', () => {
  const req = 'Пять жилых комплексов у леса и воды в Подмосковье: квартиры и таунхаусы бизнес- и премиум-класса.';
  it('«Демо-проект.» + обязательное + необязательное, 120–160; без U+00A0 ([nbsp])', () => {
    const d = fitDesc(req, ['Планировки и ход строительства.']);
    expect(d.startsWith('Демо-проект. Пять')).toBe(true);
    expect(graphemes(d)).toBeGreaterThanOrEqual(120);
    expect(graphemes(d)).toBeLessThanOrEqual(160);
    expect(d).not.toMatch(/[  ‑⁠]/);
  });
  it('короче 120 — филлеры; без демо — без префикса', () => {
    expect(fitDesc('Квартиры в ЖК «Тихий затон» у Пестовского водохранилища, 26 км по Дмитровскому шоссе.', [], { demo: false })).toContain(
      'Планировки, цены и бесплатная бронь.',
    );
  });
  it('префикс во входе запрещён; длиннее 160 — ошибка', () => {
    expect(() => fitDesc(`Демо-проект. ${req}`)).toThrow(/desc-all/);
    expect(() => fitDesc('слово '.repeat(40))).toThrow(/desc-all/);
  });
});

describe('seo: режимы (50 §50.6), canonical, OG (D62)', () => {
  it('bot-meta и robots по матрице', () => {
    expect(robotsMeta('i', 'closed')).toEqual({ bots: 'noindex, nofollow' });
    expect(robotsMeta('n', 'closed')).toEqual({ bots: 'noindex, nofollow' });
    expect(robotsMeta('i', 'open')).toEqual({ robots: 'max-image-preview:large' });
    expect(robotsMeta('c', 'open')).toEqual({});
    expect(robotsMeta('n', 'prod')).toEqual({ bots: 'noindex, follow' });
  });
  it('canonical: https, слэш, без query и hash', () => {
    expect(canonical('https://okoem.demo.antonkulakov.com', '/kvartiry?zhk=tz#x')).toBe('https://okoem.demo.antonkulakov.com/kvartiry/');
    expect(canonical('https://localhost', '/404.html')).toBe('https://localhost/404.html');
  });
  it('файл OG по шаблону', () => {
    expect(ogFile('T08', 'tihiy-zaton')).toBe('zhk-tihiy-zaton');
    expect(ogFile('T16')).toBe('razdel-kvartiry');
    expect(ogFile('T18')).toBe('razdel-kak-kupit');
    expect(ogFile('T23a')).toBe('razdel-novosti');
    expect(ogFile('T27')).toBe('razdel-o-kompanii');
    expect(ogFile('T01')).toBe('default');
    expect(ogFile('T28d')).toBe('default');
  });
  it('ogImage: 10 файлов, alt кадров ИИ — «ИИ-…» (D80), у разделов — текст', () => {
    const files = new Set(pages.map((p) => ogImage(p.t, p.ctx.zhk ? zhkBySlug(p.path.split('/')[2] ?? '') : undefined).path));
    expect([...files].sort()).toEqual(
      [
        'default',
        'razdel-kak-kupit',
        'razdel-kvartiry',
        'razdel-novosti',
        'razdel-o-kompanii',
        'zhk-olhovyy-yar',
        'zhk-sosnovaya-gryada',
        'zhk-starye-lipy',
        'zhk-tihiy-zaton',
        'zhk-vysokiy-lug',
      ]
        .map((f) => `/og/${f}.jpg`)
        .sort(),
    );
    expect(ogImage('T03', zhkBySlug('tihiy-zaton')).alt).toMatch(/^ИИ-визуализация: /);
    expect(ogImage('T01').alt).toMatch(/^ИИ-визуализация: /);
    expect(ogImage('T17').alt).toBe('Как купить квартиру в «Окоёме»');
  });
});

describe('meta(): все страницы published() (50 §50.8, D90, D97)', () => {
  it('у каждого шаблона §4.1 есть мета, страниц — ≈ 840', () => {
    const mvp = new Set(ROUTES.filter((r) => !r.prio).map((r) => r.t));
    for (const t of mvp) expect(() => meta(t, {}), t).not.toThrow(/нет шаблона/);
    expect(pages.length).toBeGreaterThan(800);
    expect(pages.filter((p) => p.t === 'T08' || p.t === 'T08t')).toHaveLength(670);
  });
  it.each(MODES)('%s: длины, title ≠ H1, « · демо» только в open', (mode) => {
    for (const { p, m } of all) {
      const h1 = h1Text(m.h1);
      const title = fitTitle(m.title, mode, p.ix === 'n' ? undefined : h1);
      expect(graphemes(title), p.path).toBeLessThanOrEqual(60);
      expect(title.endsWith(' · демо'), p.path).toBe(mode === 'open');
      if (p.ix !== 'n') expect(title.replace(' · демо', '').replace(B, ''), p.path).not.toBe(h1);
      const d = fitDesc(m.description, m.descOptional);
      expect(graphemes(d), p.path).toBeGreaterThanOrEqual(120);
      expect(graphemes(d), p.path).toBeLessThanOrEqual(160);
    }
  });
  it.each(MODES)('%s: title, H1 и description уникальны среди i и c — включая 670 лотов ([dup])', (mode) => {
    const ic = all.filter(({ p }) => p.ix !== 'n');
    const titles = ic.map(({ p, m }) => fitTitle(m.title, mode, h1Text(m.h1)) + p.ix.slice(0, 0));
    const h1s = ic.map(({ m }) => h1Text(m.h1));
    const descs = ic.map(({ m }) => fitDesc(m.description, m.descOptional));
    for (const [name, xs] of [
      ['title', titles],
      ['h1', h1s],
      ['description', descs],
    ] as const) {
      const seen = new Map<string, number>();
      for (const x of xs) seen.set(x, (seen.get(x) ?? 0) + 1);
      expect(
        [...seen].filter(([, n]) => n > 1).map(([x]) => x),
        `[dup] ${name}`,
      ).toEqual([]);
    }
  });
  it('ключ интента — в каждом варианте title и в H1 у T01, T02, T04–T09, T15, T16 ([intent-kw])', () => {
    for (const { p, m } of all) {
      const kw = intentOf(p.t, { facet: p.ctx.facet, way: way(p) });
      if (!kw) continue;
      for (const v of m.title) expect(kw.test(v), `${p.path}: «${v}»`).toBe(true);
      if (INTENT_H1.has(p.t)) expect(kw.test(h1Text(m.h1)), `${p.path}: H1`).toBe(true);
    }
  });
  it('без мусора, латиницы, «г. о.»; цены, %, ставок — нет в title и H1; у акций — ни одной цифры (D12, D54)', () => {
    for (const { p, m } of all) {
      const h1 = h1Text(m.h1);
      const text = [...m.title, h1, m.description, ...m.descOptional]
        .join(' | ')
        .replace(/cookie|\b[IVX]+(?=[\s\u00a0](?:и[\s\u00a0][IVX]+[\s\u00a0])?кв\.)/g, ''); // «Файлы cookie» — термин 70; «IV кв.» — римские цифры
      expect(text, p.path).not.toMatch(/undefined|NaN|null|\{|\}|г\. о\.|[A-Za-z]/);
      for (const x of [...m.title, h1]) expect(x, p.path).not.toMatch(/₽|%|ставк|взнос|\/мес/u);
      if (p.t === 'T19' || p.t === 'T20') expect([...m.title, h1, m.description].join(' '), p.path).not.toMatch(/\d/);
    }
  });
  it('«Застройщик — …» первым необязательным у ЖК sale и presale (обзор и каталог — всегда)', () => {
    const zhkPages = all.filter(({ p }) => p.path.startsWith('/zhk/') && p.ctx.zhk && ['tz', 'oy', 'vl'].includes(p.ctx.zhk));
    for (const { m } of zhkPages) expect(m.descOptional[0]).toMatch(/^Застройщик — ООО/);
    const missing = zhkPages.filter(({ m }) => !fitDesc(m.description, m.descOptional).includes('Застройщик — '));
    for (const t of ['T03', 'T04', 'T05', 'T06', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14'])
      expect(
        missing.filter(({ p }) => p.t === t).map(({ p }) => p.path),
        t,
      ).toEqual([]);
    expect(missing.length).toBeLessThanOrEqual(12); // отчёт: длинные планировки ВЛ (seo.test, 50 §50.14)
  });
  it('нормативные примеры 50 §50.8 и 20 §20.1', () => {
    const at = (path: string) => sp(meta(pages.find((p) => p.path === path)?.t ?? '', { path }));
    expect(at('/').h1).toEqual({
      main: 'Дом с горизонтом',
      rest: 'Новостройки бизнес- и премиум-класса в Подмосковье — у воды, леса и реки',
    });
    expect(at('/zhk/').h1.main).toBe('Жилые комплексы «Окоёма»');
    expect(at('/zhk/tihiy-zaton/').h1).toEqual({ main: 'ЖК «Тихий затон»' });
    expect(fitTitle(at('/zhk/starye-lipy/').title, 'prod', 'ЖК «Старые липы»')).toBe(
      'ЖК «Старые липы» на Рублёвке — официальный сайт застройщика',
    );
    expect(at('/zhk/tihiy-zaton/kvartiry/').h1.main).toBe('Квартиры в ЖК «Тихий затон»');
    expect(at('/zhk/sosnovaya-gryada/kvartiry/').h1.main).toBe('Квартиры и таунхаусы в ЖК «Сосновая гряда»');
    expect(at('/zhk/tihiy-zaton/kvartiry/1-komnatnye/').h1).toEqual({
      main: '1-комнатные квартиры и евродвушки',
      rest: 'в ЖК «Тихий затон»', // город — в title; H1 = имя фида YML (50 §50.10)
    });
    expect(at('/zhk/tihiy-zaton/planirovki/2e-44m/').h1).toEqual({
      main: 'Планировка 1-комнатной квартиры (евро-2) 43,8 м²',
      rest: 'в ЖК «Тихий затон»',
    });
    expect(at('/zhk/tihiy-zaton/kvartira/k4-118/').h1.main).toMatch(/^2-комнатная квартира \(евро-3\) № 118$/);
    expect(at('/zhk/sosnovaya-gryada/taunhaus/t2-1/').h1.rest).toMatch(/^236 м² · участок \d+,\d сот\. · блок 2, ЖК «Сосновая гряда»$/);
    expect(at('/zhk/tihiy-zaton/shahmatka/k4/').h1).toEqual({ main: 'Шахматка ЖК «Тихий затон»', rest: 'корпус 4' });
    expect(at('/kvartiry/pod-semeynuyu-ipoteku/').h1).toEqual({ main: 'Квартиры под семейную ипотеку' });
    expect(at('/kvartiry/pod-semeynuyu-ipoteku/').description).toMatch(/до 18,75 млн ₽ для покупки с семейной ипотекой/);
    expect(at('/kak-kupit/semeynaya-ipoteka/').h1.main).toBe('Семейная ипотека на новостройки в Подмосковье');
    expect(at('/akcii/tz-terrasy-5/').ogTitle).toBe('Скидка на квартиры с террасой');
    expect(at('/zhk/vysokiy-lug/').description).toMatch(/старт продаж — 14 ноября 2026/);
    expect(at('/zhk/tihiy-zaton/galereya/').description).toMatch(/Изображения созданы с помощью ИИ\./);
    expect(meta('T29e').description).toBe('');
  });
  it('T09k: «Сдача — …» — срок очереди корпуса, не ЖК (§6.4 «одна правда», 70 §70.7; ревью core r3 п. 2)', () => {
    const at = (path: string) => fitDesc(meta('T09k', { path }).description, meta('T09k', { path }).descOptional);
    const cat = getCatalog();
    for (const [slug, k] of [
      ['tihiy-zaton', 4],
      ['olhovyy-yar', 5],
    ] as const) {
      const z = zhkBySlug(slug);
      const b = buildingsOf(z!.id).find((x) => x.kind === 'house' && x.n === k);
      expect(b, `${slug} К${k}`).toBeDefined();
      // корпус второй очереди: срок ЖК (первая очередь) не его
      expect(b!.readyQuarter, `${slug} К${k}`).not.toBe(z!.readyQuarter);
      const d = sp(at(`/zhk/${slug}/shahmatka/k${k}/`));
      expect(d, `${slug} К${k}`).toContain(`Сдача — ${sp(quarterText(b!.readyQuarter))}.`);
      expect(d).not.toContain(`Сдача — ${sp(quarterText(z!.readyQuarter!))}.`);
    }
    expect(cat.buildings.length).toBeGreaterThan(0);
  });
  it('T20: участники по видам акции — у машино-мест не «квартиры-участники» (ревью buy r1 spec)', () => {
    const d = (slug: string) => sp(meta('T20', { path: `/akcii/${slug}/` }).description);
    expect(d('oy-parking-30')).toMatch(/условия, сроки и машино-места по акции\./);
    expect(d('tz-terrasy-5')).toMatch(/условия, сроки и квартиры-участники\./);
  });
  it('frontmatter content поверх значений по умолчанию; токены дат раскрываются (D7)', () => {
    const m = meta('T22', {
      path: '/novosti/start-prodazh-vysokiy-lug/',
      entry: {
        title: 'Старт продаж «Высокого луга» — {{d 2026-11-14}}',
        h1: 'Продажи «Высокого луга» начинаются {{d 2026-11-14}}',
        description:
          'Первая очередь «Высокого луга»: квартиры, таунхаусы и дома на крыше над долиной Москвы-реки. Как попасть в лист ожидания.',
        date: '2026-10-30',
      },
    });
    expect(sp(m.title[0])).toBe('Старт продаж «Высокого луга» — 14 ноября 2026');
    expect(sp(m.h1.main)).toBe('Продажи «Высокого луга» начинаются 14 ноября 2026');
    expect(m).toMatchObject({ ogType: 'article', published: '2026-10-30', modified: '2026-10-30' });
  });
  it('H1: знак между .main и .rest (ревью r1 seo № 2) — «.» перед прописной, «,» перед цифрой и не предлогом, с предлога — без', () => {
    expect(h1Text({ main: 'Дом с горизонтом', rest: 'Новостройки в Подмосковье' })).toBe('Дом с горизонтом. Новостройки в Подмосковье');
    expect(h1Text({ main: 'Квартира-студия № 3', rest: '35,8 м² · 3-й этаж' })).toBe('Квартира-студия № 3, 35,8 м² · 3-й этаж');
    expect(h1Text({ main: 'Шахматка ЖК «Тихий затон»', rest: 'корпус 4' })).toBe('Шахматка ЖК «Тихий затон», корпус 4');
    expect(h1Text({ main: 'Квартиры', rest: 'в\u00a0ЖК «Тихий затон»' })).toBe('Квартиры в\u00a0ЖК «Тихий затон»');
    expect(h1Text({ main: 'Вопросы и ответы', rest: 'о покупке' })).toBe('Вопросы и ответы о покупке');
    expect(h1Text({ main: 'Итоги года:', rest: 'Новое' })).toBe('Итоги года: Новое');
  });
  it('город — в title T03, T04, T05 (ревью r1 seo P1-1); у T05 — и в .rest H1', () => {
    const title = (t: string, path: string) => {
      const m = meta(t, { path });
      return fitTitle(m.title, 'open', h1Text(m.h1));
    };
    expect(title('T03', '/zhk/tihiy-zaton/')).toBe('ЖК «Тихий затон», Мытищи — сайт застройщика · демо');
    expect(title('T04', '/zhk/tihiy-zaton/kvartiry/')).toBe('Квартиры в ЖК «Тихий затон», Мытищи: цены и наличие · демо');
    expect(title('T05', '/zhk/tihiy-zaton/kvartiry/1-komnatnye/')).toBe('1-комнатные квартиры в ЖК «Тихий затон», Мытищи: цены · демо');
    for (const z of ZHK) expect(CITY[z.id], z.id).toMatch(/^\p{Lu}\p{Ll}+$/u);
  });
  it('T27, T28 по пути без entry — frontmatter pages/{id}.md: H1 = видимый (.main + .rest), как у страницы (интеграция r1)', () => {
    const h = (path: string, t: string) => sp(h1Text(meta(t, { path }).h1));
    expect(h('/o-kompanii/', 'T27')).toBe(
      `О компании «Окоём». Кварталы и клубные дома у воды и леса в Подмосковье — с ${getCatalog().company.founded} года`,
    );
    expect(h('/faq/', 'T27')).toMatch(/^Вопросы и ответы о покупке квартиры/);
    // хаб T28 — H1 без .rest, лид абзацем p.lede (D133, 70 §70.12.1; frontmatter content)
    expect(h('/pravovaya-informaciya/', 'T28')).toBe('Правовая информация');
    expect(meta('T27', { path: '/vladelcam/' }).h1.rest).toMatch(/^Управляющая компания/);
    // страницы без файла — значения по умолчанию 50 §50.8
    expect(meta('T27', { path: '/kontakty/' }).h1.main).toBe('Контакты');
  });
  it('T25 H1 (D134 п. 3), T26 без presale (ящик catalog 25.11), T13 — только рубрики с кадрами (ревью complex final)', () => {
    expect(meta('T25', { path: '/kommercheskaya-nedvizhimost/' }).h1.main).toBe('Коммерческие помещения в проектах «Окоёма»');
    const d26 = sp(meta('T26', { path: '/parking-i-kladovye/' }).description);
    const open = ZHK.filter((z) => z.saleState === 'sale' || z.saleState === 'built');
    const p = open.reduce((s, z) => s + parking(z.id).free, 0);
    expect(d26).toContain(`${formatNumber(p).replace(/\u202f/g, ' ')} машино-мест`);
    const sg = zhkBySlug('sosnovaya-gryada')!;
    const m13 = meta('T13', { path: `/zhk/${sg.slug}/galereya/` });
    expect([...m13.title, m13.description].join(' ')).not.toMatch(/холл/);
  });
  it('срок ЖК из ≥ 2 очередей с разными сроками (D134 п. 5): «Ввод — II и IV кв. 2027» в description T03, T04, T09, T10', () => {
    for (const z of ZHK) {
      const qs = [
        ...new Set(
          queuesOf(z.id)
            .filter((q) => q.saleState !== 'built')
            .map((q) => q.readyQuarter),
        ),
      ];
      if (qs.length < 2) continue;
      for (const t of ['T03', 'T04', 'T09', 'T10']) {
        const p = published().find((x) => x.t === t && x.ctx.zhk === z.id);
        if (!p) continue;
        const d = meta(t, { path: p.path });
        expect(sp([d.description, ...d.descOptional].join(' ')), `${t} ${z.id}`).toContain(sp(`Ввод — ${quartersText(qs)}.`));
      }
    }
  });
  it('часть проекции (форма contracts-v1: zhk {name, developerName}, lot {titleShort, number, building {n}}) — поверх pageCtx', () => {
    for (const p of published()
      .filter((x) => ['T03', 'T07', 'T08'].includes(x.t))
      .slice(0, 40)) {
      const full = meta(p.t, { path: p.path });
      const z = zhkBySlug(p.path.split('/')[2] ?? '');
      const part = meta(p.t, { path: p.path, label: p.label, ...(z ? { zhk: { name: z.name, developerName: z.developerName } } : {}) });
      expect(h1Text(part.h1), p.path).toBe(h1Text(full.h1));
      expect(part.title).toEqual(full.title);
    }
    const lot = published().find((x) => x.t === 'T08');
    if (lot) expect(() => meta('T08', { path: lot.path, lot: { building: { n: 99 } } })).not.toThrow();
  });
});

describe('crumbs() = BreadcrumbList (50 §50.12)', () => {
  it('лот: Главная › Жилые комплексы › ЖК › Планировки › {short} {S} › Кв. {num}, корп. {k}', () => {
    const c = crumbs('/zhk/tihiy-zaton/kvartira/k4-118/');
    expect(sp(c.map((x) => x.label))).toEqual([
      'Главная',
      'Жилые комплексы',
      'ЖК «Тихий затон»',
      'Планировки',
      'Евротрёшка 72 м²',
      'Кв. 118, корп. 4',
    ]);
    expect(c.at(-1)?.href).toBeUndefined();
    expect(c.slice(0, -1).every((x) => x.href)).toBe(true);
  });
  it('подборки — FACET.crumb, T18 — H1, T09k — «Корпус {k}», главная и 404 — без крошек', () => {
    expect(crumbs('/zhk/tihiy-zaton/kvartiry/1-komnatnye/').map((x) => x.label)).toEqual([
      'Главная',
      'Жилые комплексы',
      'ЖК «Тихий затон»',
      'Квартиры',
      '1-комнатные',
    ]);
    expect(crumbs('/kvartiry/s-terrasoy/').map((x) => x.label)).toEqual(['Главная', 'Квартиры', 'С террасой']);
    expect(crumbs('/kak-kupit/eskrou/').at(-1)?.label).toBe('Эскроу-счёт: как защищены деньги');
    expect(
      crumbs('/zhk/tihiy-zaton/shahmatka/k4/')
        .map((x) => x.label)
        .slice(-2),
    ).toEqual(['Шахматка', 'Корпус 4']);
    expect(crumbs('/karta-sayta/').map((x) => x.label)).toEqual(['Главная', 'Карта сайта']);
    expect(crumbs('/')).toEqual([]);
    expect(crumbs('/404.html')).toEqual([]);
  });
});

describe('файлы индексации (50 §50.11)', () => {
  const site = 'https://okoem.demo.antonkulakov.com';
  it('robots.txt: closed — ИИ-группа Disallow: /, общий агент открыт; open — Sitemap без ИИ-группы', () => {
    const closed = robotsTxt('closed', site, cleanParam());
    expect(closed).toContain(`${AI_BOTS.map((b) => `User-agent: ${b}`).join('\n')}\nDisallow: /\n`);
    expect(closed).toMatch(/User-agent: \*\nDisallow:\nClean-param: utm_source&/);
    expect(closed).not.toContain('Sitemap:');
    const open = robotsTxt('open', `${site}/`, cleanParam());
    expect(open).not.toContain('GPTBot');
    expect(open).toContain(`Sitemap: ${site}/sitemap.xml`);
    expect(open.match(/^Clean-param: /gm)).toHaveLength(2);
  });
  it('sitemap.xml: без changefreq и priority, lastmod — дата, ≤ 10 картинок', () => {
    const xml = sitemapXml([
      { loc: `${site}/`, lastmod: '2026-11-01', images: Array.from({ length: 12 }, (_, i) => `${site}/i${i}.jpg`) },
      { loc: `${site}/zhk/` },
    ]);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/);
    expect(xml).toContain('<url><loc>https://okoem.demo.antonkulakov.com/</loc><lastmod>2026-11-01</lastmod><image:image>');
    expect(xml.match(/<image:image>/g)).toHaveLength(10);
    expect(xml).not.toMatch(/changefreq|priority/);
  });
  it('llms.txt: демо-строка, 5 ЖК с концовкой feedDescription, только опубликованное, ≤ 8 192 байт (D140), без ставок', () => {
    const txt = llmsTxt(site, 'open', { feedDescription: (z) => feedDescription(z, { demo: true }) });
    expect(txt.startsWith('# Окоём\n\n> Демо-проект: компания, ЖК и цены вымышлены.\n')).toBe(true);
    expect(txt.match(/^- \[ЖК «/gm)).toHaveLength(5);
    expect(txt).toContain('Проектная декларация — на наш.дом.рф.');
    expect(txt).toMatch(/\[ЖК «Высокий луг»\]\([^)]+\): .*старт продаж 14 ноября 2026/);
    expect(Buffer.byteLength(txt, 'utf8')).toBeLessThanOrEqual(8192); // ≤ 8 КБ — байты (гейт [llms] qa-gates, D140), домен демо
    const local = llmsTxt('https://localhost', 'open', { feedDescription: (z) => feedDescription(z, { demo: true }) });
    // D37: «обмен квартиры (трейд-ин)»; одно число этажей — «по 4 этажа», диапазон — «7–9 этажей»
    expect(txt).toMatch(
      /\]\([^)]+\/kak-kupit\/\): ипотека, семейная ипотека, рассрочка, обмен квартиры \(трейд-ин\), эскроу, бронь, сделка дистанционно\n/,
    );
    expect(txt).toContain('3 дома по 4 этажа;');
    expect(txt).toContain('6 корпусов 7–9 этажей;');
    // необязательное — по важности, пока влезает (пояснения T17, T15, контакты, строки T18 и T16): на localhost — больше
    expect(Buffer.byteLength(local, 'utf8')).toBeLessThanOrEqual(8192);
    expect(local).toMatch(/\]\([^)]+\/kvartiry\/\): все в продаже; подборки по комнатам и сроку сдачи\n/);
    const subs = (s: string, re: RegExp) => [...s.matchAll(re)].map((m) => m[1]);
    for (const s of [txt, local]) {
      const ways = subs(s, /\]\([^)]+(\/kak-kupit\/[a-z-]+\/)\)$/gm);
      expect([...ways].sort()).toEqual(
        pages
          .filter((p) => p.t === 'T18' && ways.includes(p.path))
          .map((p) => p.path)
          .sort(),
      );
      // без перескока (ревью r2): строки T18 — префикс порядка WAYS, короткая «Рассрочка» не вытесняет «Семейную»
      const all = WAYS.map((w) => url.way(w)).filter((p) => pages.some((x) => x.path === p));
      expect(ways).toEqual(all.slice(0, ways.length));
      for (const f of subs(s, /\]\([^)]+(\/kvartiry\/[a-z0-9-]+\/)\)$/gm)) expect(pages.find((p) => p.path === f)?.t).toBe('T16');
    }
    expect(txt).not.toMatch(/%|\/мес|ставк|взнос|[  ‑]/);
    for (const [, href] of txt.matchAll(/\]\(([^)]+)\)/g))
      expect(
        pages.some((p) => `${site}${p.path}` === href),
        href,
      ).toBe(true);
  });
});
