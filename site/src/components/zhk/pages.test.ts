// HTML страниц зоны тем же рендером Astro, что сборка (AstroContainer, без postbuild): подпись кадра — рядом со своим
// кадром (B04, B21), срок ввода по очередям, шторка M2 ≤ 6, ряд «трио» в Tab, лид T13 без склейки, LCP-карточка T02,
// дефис .rest T01 после postbuild, кадры «Сданы» T24 (ревью complex r2).
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { fixHyphens } from '../../../scripts/postbuild.mjs';
import { manifest } from '~/lib/images';
import { published } from '~/lib/published';
import { galleryCount, zhkBySlug } from '../layout/chrome-data';
import { FORMS, plural } from '~/lib/plural';
import type { ProjectId } from '~/types/catalog';
import T01 from '../../pages/index.astro';
import T02 from '../../pages/zhk/index.astro';
import T03 from '../../pages/zhk/[zhk]/index.astro';
import T13 from '../../pages/zhk/[zhk]/galereya.astro';
import T14 from '../../pages/zhk/[zhk]/dokumenty.astro';
import T24 from '../../pages/hod-stroitelstva/index.astro';

// Коллекции content (тексты ЖК B04, FAQ, новости) — с диска тем же разбором и схемами (content/fs.ts): хранилища контента
// Astro в vitest нет
vi.mock('astro:content', async () => {
  const fs = await import('../content/fs');
  const md = { zhk: fs.zhkEntries, pages: fs.pageEntries, news: fs.newsEntries, guides: fs.guideEntries, legal: fs.legalEntries };
  const all = (c: string) => (c === 'faq' ? fs.faqEntries().map((data) => ({ id: data.id, data })) : (md[c as keyof typeof md]?.() ?? []));
  return {
    getCollection: async (c: string) => all(c),
    getEntry: async (c: string, id: string) => all(c).find((e) => e.id === id),
  };
});

// Кодирование кадров — не предмет теста: render() без файлов (кропы пишет prebuild), записи манифеста — те же (frameOf
// бросает [img-crop] на кадр без записи, как в сборке)
vi.mock('~/lib/images', async (load) => {
  const m = await load<typeof import('~/lib/images')>();
  const render: typeof m.render = async (id, preset) => {
    const sources = preset.sources.map((s) => {
      const f = m.frameOf(id, s.crop);
      return { media: s.media, srcset: s.widths.map((w) => `/_x/${id}.${w}.avif ${w}w`).join(', '), width: f.w, height: f.h };
    });
    const main = m.frameOf(id.split('~')[0] ?? id);
    const preloads = sources.map((s) => ({ imagesrcset: s.srcset, imagesizes: preset.sizes, media: s.media }));
    return {
      frame: main,
      sources,
      img: { src: `/_x/${id}.jpg`, width: main.w, height: main.h },
      focus: main.focus,
      preloads,
      placeholder: false,
    };
  };
  return { ...m, render, jpeg: async (id: string) => `/_x/${id}.jpg` };
});

/** Только буквы и цифры, нижний регистр: tp() меняет пробелы, дефисы и кавычки — сравниваем слова */
const letters = (s: string) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^\p{L}\d]+/gu, '')
    .toLowerCase();
/** Текст без тегов: пробелы и переносы — как есть (ловит склейку слов через границу тега) */
const text = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\u2011/g, '-');
/** Блоки `<tag …>…</tag>` без вложенности того же тега */
const blocks = (html: string, tag: string) => html.match(new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, 'g')) ?? [];
/** Кадры-ссылки на T13 внутри блока: `…/galereya/#tz-INT1` */
const frameIds = (block: string) => [...block.matchAll(/href="[^"]*\/galereya\/#([^"]+)"/g)].map((m) => m[1]!);

/** Страницы с getStaticPaths — Props: never; контейнеру они те же фабрики компонентов */
type Page = Parameters<AstroContainer['renderToString']>[0];
const ZHK_PAGE = T03 as unknown as Page;
const GALLERY_PAGE = T13 as unknown as Page;
const DOCS_PAGE = T14 as unknown as Page;

const slugs = published()
  .filter((p) => p.t === 'T03')
  .map((p) => p.path.split('/')[2]!);
const pages = new Map<string, string>();
let c: AstroContainer;
beforeAll(async () => {
  c = await AstroContainer.create();
  for (const zhk of slugs) pages.set(zhk, await c.renderToString(ZHK_PAGE, { params: { zhk } }));
}, 120_000);

describe('T03: подпись — у своего кадра (90 §90.0 п. 8, ревью r2 spec P1-1)', () => {
  test('B04 и B21: у каждого показанного кадра с caption манифеста подпись — в той же figure / li, чужой нет', () => {
    let checked = 0;
    for (const [zhk, html] of pages) {
      const strip = /<section class="gal-strip[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
      for (const block of [...blocks(html, 'figure'), ...blocks(strip, 'li')]) {
        const ids = frameIds(block);
        if (ids.length !== 1) continue;
        const own = manifest[ids[0]!]?.caption;
        if (!own) continue;
        checked++;
        expect(letters(block), `${zhk}: ${ids[0]}`).toContain(letters(own));
      }
    }
    expect(checked).toBeGreaterThanOrEqual(10);
  });
  test('пара «Отделки» ВЛ: «Дизайн-проект за доплату» — под интерьером, «входит в стоимость» — под предчистовой', () => {
    const vl = pages.get('vysokiy-lug') ?? '';
    const otdelka = /<section[^>]+id="otdelka"[\s\S]*?<\/section>/.exec(vl)?.[0] ?? '';
    const figs = blocks(otdelka, 'figure');
    expect(figs).toHaveLength(2);
    expect(frameIds(figs[0]!)).toEqual(['vl-INT1']);
    expect(letters(figs[0]!)).toContain(letters('Дизайн-проект за доплату'));
    expect(letters(figs[0]!)).not.toContain(letters('входит в стоимость'));
    expect(letters(figs[1]!)).toContain(letters('Предчистовая отделка: входит в стоимость'));
  });
});

describe('T03: срок ввода, шторки, клавиатура', () => {
  test('ТЗ и ОЯ: hero и паспорт называют кварталы обеих очередей', () => {
    const tz = text(pages.get('tihiy-zaton') ?? '');
    expect(tz).toContain('Ввод — II и IV кв. 2027');
    expect(tz).toMatch(/по проектной декларации: 1-я очередь — II кв\. 2027, 2-я — IV кв\. 2027/);
    const oy = text(pages.get('olhovyy-yar') ?? '');
    expect(oy).toContain('Ввод — IV кв. 2027 и III кв. 2028');
  });
  test('СГ: hero и паспорт — все годы ввода, как T24 (ревью r3 spec P2-5)', () => {
    const sg = text(pages.get('sosnovaya-gryada') ?? '');
    expect(sg.match(/Сдан в 2022 и 2024/g)?.length).toBeGreaterThanOrEqual(2);
    expect(sg).not.toMatch(/Сдан в 2024(?! и)/);
  });
  test('hero: чип акции — под ◀ (DOM = экран), бейдж стадии без чипа (ревью media r3: колонка бейджей в небе)', () => {
    for (const [zhk, html] of pages) {
      const hero = /<section class="hero[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
      const stage = /<p class="hero__stage">[\s\S]*?<\/p>/.exec(hero)?.[0] ?? '';
      expect(stage, zhk).not.toContain('hero__promo');
      if (hero.includes('hero__offer')) expect(hero.indexOf('hero__offer'), zhk).toBeGreaterThan(hero.indexOf('hero__ctas'));
    }
  });
  test('линия горизонта у заголовков секций ≤ 6 (30 §30.1 п. 1, M27)', () => {
    for (const [zhk, html] of pages) {
      const all = html.match(/<header class="shead[^"]*"/g) ?? [];
      expect(all.filter((h) => !h.includes('shead--flat')).length, zhk).toBeLessThanOrEqual(6);
    }
  });
  test('H1 hero: перенос после «ЖК», имя ≤ 12 знаков — целиком, слово ≤ 3 букв — не сирота (ревью r3 design P2-2)', () => {
    for (const [zhk, html] of pages) {
      const main = /<h1 class="hero__h1">\s*<span class="main">([\s\S]*?)<\/span>\s*<\/h1>/.exec(html)?.[1] ?? '';
      const t = main.replace(/<[^>]+>/g, '');
      expect(main, zhk).toMatch(/^ЖК <span class="hero__h1-name">«/u);
      expect(t, zhk).not.toMatch(/ \p{L}{1,3}»/u);
      const name = /«([^»]+)»/u.exec(t)![1]!;
      if (name.length <= 12) expect(name, zhk).not.toContain(' ');
    }
  });
  test('M2 «frame» ≤ 6 на странице (40 §40.6.3, [motion-scope])', () => {
    for (const [zhk, html] of pages) expect(html.match(/data-reveal="frame"/g)?.length ?? 0, zhk).toBeLessThanOrEqual(6);
  });
  test('ряд «Архитектура · Отделка · Сервис» — region в Tab: карточка без кадра достижима стрелками (ревью r2 spec P2-5)', () => {
    for (const [zhk, html] of pages) expect(html, zhk).toMatch(/<section class="zhk-trio[^"]*" aria-label="[^"]+" tabindex="0"/);
  });
  test('«Архитектура» без {z}-EXT (кадр hero), лента без EXT', () => {
    for (const [zhk, html] of pages) {
      const arh = /<section[^>]+id="arhitektura"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
      expect(
        frameIds(arh).some((id) => id.endsWith('-EXT')),
        zhk,
      ).toBe(false);
    }
  });
});

describe('T03: блоки соседей (r3, D129, D134, D138)', () => {
  test('B13: Dz своих очередей и Dp — в секции цен, вне <details> (D89 п. 7, 70 §70.2.2 п. 2); вопросов 6 + свои ЖК ≤ 2', () => {
    for (const [zhk, html] of pages) {
      const faq = /<section class="section faq-block[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
      const items = blocks(faq, 'details');
      expect(items.length, zhk).toBeGreaterThanOrEqual(6);
      expect(items.length, zhk).toBeLessThanOrEqual(8);
      const q = /data-price="\d+" data-queue="([^"]+)"/.exec(items.join(''))?.[1];
      expect(q, zhk).toBe(zhkBySlug(zhk)?.queues.join(' '));
      for (const d of items) expect(d, zhk).not.toContain('data-disclaimer');
      const rest = items.reduce((t, d) => t.replace(d, ''), faq);
      expect(rest, zhk).toContain(`data-disclaimer="zhk" data-queues="${q}"`);
      expect(rest, zhk).toContain('data-disclaimer="price"');
    }
  });
  test('B07, B15 buy: buy.css после hero, B15 — секция с data-end = data-before, заглушек нет', () => {
    for (const [zhk, html] of pages) {
      // site.css каркаса и buy.css — оба после hero (в контейнере vitest адреса ?url пустые — считаем <link>)
      const after = html.slice(html.indexOf('</h1>'));
      expect(after.match(/<link rel="stylesheet"/g)?.length, zhk).toBe(2);
      expect(html, zhk).toContain('class="way-buy"');
      expect(html, zhk).not.toMatch(/zhk-buy__way\b|zhk-faq__list|zhk-offers__item/);
      const b15 = /<section class="zhk-offers[^>]*>/.exec(html)?.[0];
      if (b15) expect(/data-end="([^"]+)" data-before="\1"/.test(b15), zhk).toBe(true);
    }
  });
  test('B10: номер документа — span.nowrap с обычными дефисами, без U+2011 (D135: номер копируют в поиск наш.дом.рф)', () => {
    let n = 0;
    for (const [zhk, html] of pages)
      for (const m of html.matchAll(/<p class="docs__no num">([\s\S]*?)<\/p>/g)) {
        n++;
        expect(m[1], zhk).not.toContain('\u2011');
        expect(m[1], zhk).toMatch(/<span class="nowrap">[\d-]+<\/span>/);
      }
    expect(n).toBeGreaterThanOrEqual(10);
  });
  test('B13: номера разрешений в ответах — span.nowrap без U+2011 (D135, ревью final spec P2-4); ссылка «Ещё вопросы о покупке»', () => {
    let n = 0;
    for (const [zhk, html] of pages) {
      const faq = /<section class="section faq-block[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
      expect(text(faq), zhk).toContain('Ещё вопросы о покупке');
      // ответы — до оговорок под списком (номера в <Disclaimer> — core, D135)
      const answers = faq.split('zhk-faq__legal')[0] ?? '';
      for (const m of answers.matchAll(/№(?:\s|&nbsp;|\u00a0)*(<span class="nowrap">[^<]*<\/span>|[\d\u2011-]+)/g)) {
        n++;
        expect(m[1], zhk).toMatch(/^<span class="nowrap">[\d-]+<\/span>$/);
      }
    }
    expect(n).toBeGreaterThanOrEqual(2); // СЛ — одно разрешение, СГ — два
  });
  test('B04 «Читать полностью» < 37.5em (D131): трио — всегда, «Концепция» и «Двор» — кроме built; лид — вне <details>', () => {
    for (const [zhk, html] of pages) {
      const built = /hero--built/.test(html);
      for (const id of ['koncepciya', 'dvor', 'arhitektura', 'otdelka', 'servis']) {
        const sec = new RegExp(`<section[^>]+id="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] ?? '';
        const folded = sec.includes('<details class="zhk-more">');
        const want = !(built && (id === 'koncepciya' || id === 'dvor'));
        expect(folded, `${zhk} #${id}`).toBe(want);
        if (!folded) continue;
        const prose = /<div class="zhk-txt__prose">([\s\S]*?)<details/.exec(sec)?.[1] ?? '';
        expect(prose.match(/<p[\s>]/g)?.length, `${zhk} #${id}: лид`).toBe(1);
        expect(sec, `${zhk} #${id}`).toMatch(/<summary>[\s\S]*Читать полностью[\s\S]*<span class="vh"> — /);
      }
    }
  });
  test('B02: «Что за окном» — только если горизонт < 1 км на всех полосах (30 §30.11, D134 п. 8)', () => {
    for (const [zhk, html] of pages) {
      const hz = /<section[^>]+id="gorizont"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
      const bands = [...hz.matchAll(/class="zhk-hz__band">([^<]*)</g)].map((m) => m[1]!);
      const title = text(/<h2[\s\S]*?<\/h2>/.exec(hz)?.[0] ?? '');
      expect(title.includes('Что за окном'), zhk).toBe(bands.length === 0);
    }
  });
});

describe('T13, T02, T01, T24', () => {
  test('плиток T13 = galleryCount() = «Все N» B21 и чип «Все» (двойники same-as.json — без плиты, ревью r3 spec P1-1)', async () => {
    for (const [slug, t03] of pages) {
      const id = /\/galereya\/#([a-z]+)-/.exec(t03)?.[1] as ProjectId;
      const n = galleryCount(id);
      const t13 = await c.renderToString(GALLERY_PAGE, { params: { zhk: slug } });
      expect(t13.match(/<button class="gal__btn"/g)?.length, slug).toBe(n);
      const sp = (x: string) => text(x).replace(/[\s\u202f\u2009\u2060]+/gu, ' ');
      expect(sp(t13), slug).toContain(sp(`${plural(n, FORMS.image)} ЖК`));
      expect(sp(t03), slug).toContain(sp(`Все ${plural(n, FORMS.image)}`));
    }
  });
  test('T13: счётчик лайтбокса — «3 / 18» на экране, «Фото 3 из 18» — имя и текст живой области (D134 п. 8)', async () => {
    const html = await c.renderToString(GALLERY_PAGE, { params: { zhk: 'tihiy-zaton' } });
    expect(html).toMatch(
      /<p class="gal__count num" role="status" aria-label="Фото">\s*<span aria-hidden="true"><\/span>\s*<span class="vh"><\/span>\s*<\/p>/,
    );
  });
  test('T13: лид без склейки «изображенийЖК» (ревью r2 design P1-1); подсказка — до сетки', async () => {
    const html = await c.renderToString(GALLERY_PAGE, { params: { zhk: 'tihiy-zaton' } });
    const lede = /<p class="hero__lede">[\s\S]*?<\/p>/.exec(html)?.[0] ?? '';
    expect(text(lede)).toMatch(/изображений ЖК/);
    expect(text(lede)).not.toMatch(/[а-яё][А-ЯЁ]/u);
    expect(html.indexOf('gal__hint')).toBeLessThan(html.indexOf('gal__grid'));
  });
  test('T02: первая карточка — priority (eager, data-lcp, preload), шаблон viewing — только без inline-формы, чипы — в hero', async () => {
    const html = await c.renderToString(T02);
    const first = /<article class="zhk-card zhk-card--list[\s\S]*?<\/article>/.exec(html)?.[0] ?? '';
    expect(first).toMatch(/<img[^>]+loading="eager"[^>]+fetchpriority="high"[^>]+data-lcp/);
    expect(first).not.toMatch(/data-reveal="frame"/);
    expect(html.match(/data-lcp/g)).toHaveLength(1);
    // шаблон формы показа — только без inline-формы viewing (20 §20.2.1; каркас ставит его сам, страница — leadForms [])
    if (/<form[^>]*>[\s\S]*?name="lead"[^>]*value="viewing/.test(html)) expect(html).not.toContain('tpl-lead-viewing');
    expect(html.indexOf('name="stage"')).toBeLessThan(html.indexOf('class="zhk-pf'));
  });
  test('T14: номера в сводке DocCard full — span.nowrap без U+2011 (D135, ревью final spec P2-4); заголовки групп — номер с U+00A0', async () => {
    let n = 0;
    for (const zhk of slugs) {
      const html = await c.renderToString(DOCS_PAGE, { params: { zhk } });
      for (const m of html.matchAll(/<dd>([\s\S]*?)<\/dd>/g)) {
        if (!/\d[\d\u2011-]*[\u2011-]\d+[\u2011-]\d/.test(m[1]!)) continue;
        n++;
        expect(m[1], zhk).not.toMatch(/\d+(?:\u2011\d+){2,}/); // «1‑я» (U+2011 tp) — не номер
        expect(m[1], zhk).toMatch(/<span class="nowrap">[\d-]+<\/span>/);
      }
      for (const h of html.match(/\d-я очеред/g) ?? []) expect(h, zhk).toBe('never'); // «1-я очередь» — только через U+00A0
    }
    expect(n).toBeGreaterThanOrEqual(5);
  });
  test('T02: чипы стадий — с числом проектов (ревью final design P1-1: обратная связь фильтра без JS)', async () => {
    const html = await c.renderToString(T02);
    const hero = /<section[^>]*class="hero hero--text[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    const chips = [...hero.matchAll(/<label class="chip[^"]*">[\s\S]*?<\/label>/g)].map((m) => text(m[0]).replace(/\s+/g, ' ').trim());
    expect(chips[0]).toMatch(/^Все · 5$/);
    expect(chips.length).toBeGreaterThanOrEqual(3);
    expect(chips.every((t) => / · \d+$/.test(t))).toBe(true);
  });
  test('T02: в hero — строка «…у каждого проекта ниже» вместо Dz (D134 п. 7), Dz всех очередей сводки — у карточек и в «Сравнении»', async () => {
    const html = await c.renderToString(T02);
    const hero = /<section[^>]*class="hero hero--text[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    const legal = /<div class="hero__legal">[\s\S]*?<\/div>/.exec(hero)?.[0] ?? '';
    expect(text(legal).replace(/\s+/g, ' ')).toContain('Застройщики, декларации и разрешения — у каждого проекта ниже');
    expect(hero).not.toContain('data-disclaimer="zhk"');
    expect(legal).toContain('data-disclaimer="price"');
    const want = /data-count="\d+" data-queue="([^"]+)"/.exec(hero)?.[1]?.split(' ') ?? [];
    const rest = html.slice(html.indexOf('class="zhk-pf'));
    const got = new Set([...rest.matchAll(/data-disclaimer="zhk" data-queues="([^"]+)"/g)].flatMap((m) => m[1]!.split(' ')));
    expect(want.length).toBeGreaterThanOrEqual(5);
    for (const q of want) expect(got.has(q), q).toBe(true);
  });
  test('ZhkCard: перед «·» в фактах — один U+00A0, без пробела-узла (ревью r3 spec P2-6)', async () => {
    const htmls = [await c.renderToString(T01), await c.renderToString(T02), pages.get('tihiy-zaton') ?? ''];
    let n = 0;
    for (const html of htmls)
      for (const p of html.match(/<p class="zhk-card__facts[\s\S]*?<\/p>/g) ?? []) {
        const t = p.replace(/<[^>]+>/g, '');
        if (!t.includes('·')) continue;
        n++;
        expect(t).not.toMatch(/\s\u00a0·|[ \t\n]·/u);
        expect(t).toMatch(/[^\s]\u00a0· /u);
      }
    expect(n).toBeGreaterThanOrEqual(8);
  });
  test('T01: линий горизонта ≤ 6', async () => {
    const html = await c.renderToString(T01);
    const all = html.match(/<header class="shead[^"]*"/g) ?? [];
    expect(all.filter((h) => !h.includes('shead--flat')).length).toBeLessThanOrEqual(6);
  });
  test('T01: .rest после postbuild — «бизнес-» и обычный пробел (U+00A0 начинал строку на 320, ревью r2 design P2-5)', async () => {
    const h1 = /<h1[\s\S]*?<\/h1>/.exec(fixHyphens(await c.renderToString(T01)))?.[0] ?? '';
    expect(h1).toMatch(/бизнес-<\/span> и/);
    expect(h1).not.toMatch(/-<\/span> /);
  });
  test('T24 «Сданы»: у карточки с «Фото готового ЖК» есть кадр', async () => {
    const html = await c.renderToString(T24);
    const items = blocks(/<section class="build-done[\s\S]*?<\/section>/.exec(html)?.[0] ?? '', 'li');
    expect(items.length).toBeGreaterThan(0);
    for (const li of items.filter((x) => x.includes('Фото готового ЖК'))) expect(li).toMatch(/<img /);
  });
});
