// Образцы документов (D63, 10 §10.20, 70 §70.14, §70.15.4): страницы = doc.pages, колонтитул, сводка T14, лексика
// 70 §70.8–70.9, сдвиг эпохи; вёрстка — колонтитул на каждой странице, Lang и Title, без капса. Без Chrome.
import { describe, expect, it } from 'vitest';
import { legendAt } from '../../src/lib/legend.ts';
import { getCatalog, loadCatalog } from '../../src/lib/catalog/load.ts';
import { docRows, docView, fileSize, housesText, queuesText } from '../../src/lib/catalog/indexes.ts';
import { loadAssets, renderHtml } from './html.ts';
import { lexicon } from './lexicon.ts';
import { footerText, sampleOf, sampleText, STAMP } from './sample.ts';

const SITE = 'https://okoem.demo.antonkulakov.com';
/** Неразрывные пробелы набора → обычные (сравнение текста) */
const sp = (s: string | undefined) => s?.replace(/[\u00a0\u202f]/g, ' ');
const cat = getCatalog();
const samples = cat.documents.map((d) => sampleOf(d, cat, { site: SITE }));
const byId = (id: string) => samples.find((s) => s.id === id)!;

describe('образцы: состав и колонтитул (10 §10.20, 70 §70.15.4)', () => {
  it('29 документов, у каждого страниц ровно doc.pages', () => {
    expect(samples).toHaveLength(29);
    for (const d of cat.documents) expect(byId(d.id).pages, d.id).toHaveLength(d.pages);
  });

  it('колонтитул: «Образец · демо…», эмитент; наш.дом.рф — только у документов ЖК', () => {
    expect(footerText({ issuer: 'Экспертная организация (демо)', projectId: 'tz' })).toBe(
      'Образец · демо. Документ вымышлен: номера, даты и реквизиты — заглушки. Экспертная организация (демо). ' +
        'Действующие документы — на наш.дом.рф.',
    );
    for (const d of cat.documents) {
      const s = byId(d.id);
      expect(s.footer.startsWith(`${STAMP}. Документ вымышлен`), d.id).toBe(true);
      expect(s.footer, d.id).toContain(d.issuer);
      expect(s.footer.includes('наш.дом.рф'), d.id).toBe(d.projectId !== null);
    }
  });

  it('URL колонтитула — страница документа: T14 ЖК или /dokumenty/', () => {
    expect(byId('tz-rns').url).toBe(`${SITE}/zhk/tihiy-zaton/dokumenty/`);
    expect(byId('booking-sample').url).toBe(`${SITE}/dokumenty/`);
  });

  it('Title PDF: название, номер, дата и «Образец · демо»; токены легенды раскрыты', () => {
    expect(byId('tz-rns').pdfTitle).toBe('Разрешение на строительство № 50-00-000001-2024 от 18.03.2024 · Образец · демо');
    expect(sp(byId('tz-report').title)).toBe('Отчёт застройщика за III кв. 2026');
    for (const s of samples) expect(s.pdfTitle, s.id).not.toMatch(/\{\{|\{[a-z]/);
  });
});

describe('таблица полей и сводка T14 (70 §70.14)', () => {
  it('сводка — 3–5 строк, значения непустые, без undefined/NaN', () => {
    for (const d of cat.documents) {
      const rows = docRows(d, cat);
      const brief = rows.filter((r) => r.brief);
      expect(brief.length, d.id).toBeGreaterThanOrEqual(3);
      expect(brief.length, d.id).toBeLessThanOrEqual(5);
      for (const r of rows) {
        expect(r.v.trim(), `${d.id} · ${r.k}`).not.toBe('');
        expect(`${r.k} ${r.v}`, d.id).not.toMatch(/undefined|NaN|null|\[object/);
      }
    }
  });

  it('данные — из каталога: РНС, сроки, банк, корпуса', () => {
    const v = (id: string, k: string) =>
      sp(
        docRows(
          cat.documents.find((d) => d.id === id)!,
          cat,
        ).find((r) => r.k === k)?.v,
      );
    expect(v('tz-declaration', 'Разрешение на строительство')).toBe('№ 50-00-000001-2024 от 18.03.2024');
    expect(v('tz-declaration', 'Очереди')).toBe('1-я — корпуса 1–3; 2-я — корпуса 4–6');
    expect(v('tz-declaration', 'Срок ввода по проектной декларации')).toBe(
      '1-я очередь — II квартал 2027 года; 2-я очередь — IV квартал 2027 года',
    );
    expect(v('oy-land', 'Срок аренды')).toBeDefined(); // ОЯ — аренда (projects.yaml)
    expect(v('tz-land', 'Вид права')).toBe('Собственность');
    expect(v('vl-rns', 'Объект')).toBe('Многоквартирные жилые дома: Дома 1–3 и блоки Т1–Т3, ЖК «Высокий луг», 1-я очередь');
    expect(v('sg-rve-1', 'Дата ввода в эксплуатацию')).toBe('20 декабря 2022 года');
    expect(v('vl-ddu-sample', 'Передача квартиры по договору')).toBe('Не позднее I квартала 2029 года');
    expect(v('tz-zos', 'Проектная декларация')).toBe('от 22.03.2024');
    expect(v('booking-sample', 'Срок брони')).toBe('72 часа после звонка менеджера, продление — ещё на 72 часа');
    expect(v('tz-ddu-sample', 'Гарантийный срок')).toBe('5 лет на дом, 3 года на оборудование, 2 года на отделку');
  });

  it('housesText и queuesText сворачивают номера', () => {
    const b = (...names: string[]) => names.map((name) => ({ name }));
    expect(housesText(b('Корпус 1', 'Корпус 2', 'Корпус 3'))).toBe('корпуса 1–3');
    expect(housesText(b('Корпус 1', 'Корпус 2'))).toBe('корпуса 1 и 2');
    expect(housesText(b('Корпус 4'))).toBe('корпус 4');
    expect(housesText(b('Корпус 1', 'Корпус 3', 'Корпус 5'))).toBe('корпуса 1, 3 и 5');
    expect(housesText(b('Дом 1', 'Дом 2', 'Дом 3', 'Блок Т1', 'Блок Т2', 'Блок Т3'))).toBe('дома 1–3 и блоки Т1–Т3');
    expect(queuesText([1])).toBe('1-я очередь');
    expect(queuesText([1, 2])).toBe('1-я и 2-я очереди');
  });

  it('fileSize: КБ целыми, МБ с одной цифрой', () => {
    expect(sp(fileSize(300))).toBe('1 КБ');
    expect(sp(fileSize(84 * 1024 + 300))).toBe('84 КБ');
    expect(sp(fileSize(2.44 * 1024 * 1024))).toBe('2,4 МБ');
  });

  it('docView: строка DocCard и сводка = brief первой страницы', () => {
    const d = docView(
      cat.documents.find((x) => x.id === 'tz-rns')!,
      cat,
    );
    expect(d.line).toBe('Разрешение на строительство № 50-00-000001-2024 от 18.03.2024');
    expect(d.zhk).toEqual({ id: 'tz', slug: 'tihiy-zaton', name: 'Тихий затон' });
    expect(d.summary).toEqual(d.rows.filter((r) => r.brief));
    expect(d.pages).toBe(3);
  });
});

describe('лексика 70 §70.8–70.9', () => {
  it('ни одного нарушения lint-ads и lint-content во всех образцах', () => {
    const bad = samples.flatMap((s) => lexicon(sampleText(s)).map((e) => `${s.id}: ${e}`));
    expect(bad).toEqual([]);
  });

  it('проверщик ловит запрещённое', () => {
    expect(lexicon('Ставка от 4 % и ежемесячный платёж')).toEqual(expect.arrayContaining(['[lint-ads] ежемесячный плат']));
    expect(lexicon('ОБРАЗЕЦ')).toEqual(['[caps] ОБРАЗЕЦ']);
    expect(lexicon('Окоем — лучший!')).toHaveLength(3);
    expect(lexicon('Неустойка — 1/300 ключевой ставки; ЕИСЖС; https://okoem.demo.antonkulakov.com/')).toEqual([]);
  });
});

describe('эпоха (D7)', () => {
  it('на 2027-02-01 даты и квартал отчёта сдвинуты, страниц столько же', () => {
    const later = loadCatalog(legendAt('2027-02-01'));
    const s = later.documents.map((d) => sampleOf(d, later, { site: SITE }));
    expect(sp(s.find((x) => x.id === 'tz-report')!.title)).toBe('Отчёт застройщика за IV кв. 2026');
    expect(s.find((x) => x.id === 'tz-rns')!.date).toBe('18.06.2024');
    for (const x of s) expect(x.pages.length, x.id).toBe(later.documents.find((d) => d.id === x.id)!.pages);
  });
});

describe('вёрстка (html.ts)', () => {
  const assets = loadAssets(process.cwd());
  const html = renderHtml(byId('tz-declaration'), assets);

  it('lang="ru", <title> = Title PDF, noindex', () => {
    expect(html).toMatch(/^<!doctype html><html lang="ru">/);
    expect(html).toContain('<title>Проектная декларация № 00-0000-2024 от 22.03.2024 · Образец · демо</title>');
    expect(html).toContain('<meta name="robots" content="noindex">');
  });

  it('колонтитул и «стр. N из M» на каждой странице, содержание на первой', () => {
    expect(html.match(/<section class="page">/g)).toHaveLength(6);
    expect(html.match(/<footer class="foot"><p><b>Образец · демо<\/b>/g)).toHaveLength(6);
    expect(sp(html)).toContain('стр. 6 из 6');
    expect(html.match(/<nav class="toc"/g)).toHaveLength(1);
  });

  it('домен наш.дом.рф не режется типографом, капса и text-transform нет', () => {
    expect(sp(html)).toContain('на наш.дом.рф.');
    expect(html).not.toContain('наш. дом');
    expect(html).not.toMatch(/text-transform|font-variant-caps|small-caps/);
  });

  it('шрифты — только статические TTF (вариативный woff2 Chrome кладёт Type 3)', () => {
    expect(html).not.toContain('font/woff2');
    expect(html.match(/@font-face/g)).toHaveLength(3);
  });
});
