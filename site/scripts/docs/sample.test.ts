// Образцы документов (D63, 10 §10.20, 70 §70.14, §70.15.4): страницы = doc.pages, колонтитул, сводка T14, лексика
// 70 §70.8–70.9, сдвиг эпохи; вёрстка — колонтитул на каждой странице, Lang и Title, без капса. Без Chrome.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { dateText } from '../../src/lib/format.ts';
import { getCatalog, isUnit, loadCatalog } from '../../src/lib/catalog/load.ts';
import {
  constructionOf,
  docRows,
  docTitle,
  docView,
  fileSize,
  housesText,
  pdfRows,
  progressAt,
  quarterEnd,
  queuesText,
  reportProgress,
  reportQuarter,
} from '../../src/lib/catalog/indexes.ts';
import type { DocFiles } from '../../src/types/catalog.ts';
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
    // после двоеточия — строчная; блоки ТХ — не многоквартирные дома, а блокированные (ВРИ, ГрК)
    expect(v('tz-rns', 'Объект')).toBe('Многоквартирные жилые дома (корпуса 1–6), ЖК «Тихий затон», 1-я и 2-я очереди');
    expect(v('vl-rns', 'Объект')).toBe(
      'Многоквартирные жилые дома (дома 1–3) и блокированные жилые дома (блоки Т1–Т3), ЖК «Высокий луг», 1-я очередь',
    );
    expect(v('sg-rve-1', 'Дата ввода в эксплуатацию')).toBe('20 декабря 2022 года');
    // подпись строки — по составу очереди: в sg-1 и sl-1 таунхаусов нет
    const rve = (id: string) =>
      docRows(
        cat.documents.find((d) => d.id === id)!,
        cat,
      ).map((r) => r.k);
    expect(rve('sg-rve-1')).toContain('Квартиры');
    expect(rve('sl-rve-1')).toContain('Квартиры');
    expect(rve('sg-rve-2')).toContain('Квартиры и таунхаусы');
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

  it('ИНН и ОГРН — только в PDF (D32, 70 §70.14.5, 10 §10.26): в docView ни в line, ни в summary, ни в rows', () => {
    const leak = cat.documents.flatMap((d) => {
      const x = docView(d, cat);
      const text = [x.title, x.line, x.issuer, ...x.summary.flatMap((r) => [r.k, r.v]), ...x.rows.flatMap((r) => [r.k, r.v])];
      return text.filter((t) => /ИНН|ОГРН|0{10}/u.test(t)).map((t) => `${d.id}: ${t}`);
    });
    expect(leak).toEqual([]);
    // в самом образце (юр. документ) нули с пометкой «(демо)» — у сторон 27 документов из 29 (акты — бланки без сторон)
    const inPdf = cat.documents.filter((d) => pdfRows(d, cat).some((r) => /ИНН 0{10}, ОГРН 0{13} \(демо\)/u.test(r.v)));
    expect(inPdf).toHaveLength(27);
    // кроме сторон, поля PDF и HTML совпадают
    for (const d of cat.documents)
      expect(
        pdfRows(d, cat).map((r) => r.k),
        d.id,
      ).toEqual(docRows(d, cat).map((r) => r.k));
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

describe('отчёт застройщика: период закончился до даты отчёта (D7)', () => {
  const raw = cat.documents.filter((d) => d.type === 'report');
  const next = (q: string) => {
    const [y, n] = q.split('-Q').map(Number) as [number, number];
    return n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`;
  };
  it('сетка эпох Δ 0…364: отчётный квартал — последний закончившийся к дате документа', () => {
    expect(raw.map((d) => d.id)).toEqual(['tz-report', 'oy-report']);
    const bad: string[] = [];
    for (let delta = 0; delta < 365; delta++) {
      const l = legendAt(new Date(Date.parse(`${ANCHOR}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10));
      for (const d of raw) {
        const date = l.d('2026-10-30'); // дата отчёта в documents.json до сдвига
        const q = reportQuarter({ type: d.type, date })!;
        if (!(quarterEnd(q) < date && date <= quarterEnd(next(q)))) bad.push(`${l.epoch}: ${q} от ${date}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('на эпохе 2026-12-17 (Δ mod 91 = 46): «за III кв. 2026 … от 15.12.2026» в названии, сводке и PDF', () => {
    const at = loadCatalog(legendAt('2026-12-17'));
    const d = at.documents.find((x) => x.id === 'tz-report')!;
    expect(d.date).toBe('2026-12-15');
    expect(sp(docTitle(d, at))).toBe('Отчёт застройщика за III кв. 2026');
    expect(sp(docView(d, at).summary.find((r) => r.k === 'Отчётный период')?.v)).toBe('III квартал 2026 года');
    expect(sp(sampleOf(d, at, { site: SITE }).title)).toBe('Отчёт застройщика за III кв. 2026');
  });
  it('в documents.json квартал в названии = reportQuarter() на якоре', () => {
    for (const d of raw) expect(d.title, d.id).toContain(`{{q ${reportQuarter(d)}}}`);
  });
  it('ход стройки и договоры — на конец квартала, не на asOf', () => {
    const d = cat.documents.find((x) => x.id === 'tz-report')!;
    const end = quarterEnd(reportQuarter(d)!);
    expect(end).toBe('2026-09-30');
    const sep = constructionOf('tz', cat).find((m) => m.month === '2026-09')!;
    const oct = constructionOf('tz', cat).find((m) => m.month === '2026-10')!;
    const ready = sp(docRows(d, cat).find((r) => r.k === 'Готовность корпусов')?.v);
    const line = (m: typeof sep) => m.progress.map((x) => `${x.building.name.toLowerCase()} — ${x.pct} %`).join(', ');
    expect(ready).toBe(line(sep));
    expect(line(oct)).not.toBe(line(sep)); // проба различает месяцы
    const units = cat.lots.filter(isUnit).filter((u) => d.phaseIds.includes(u.phaseId));
    const table = sampleOf(d, cat, { site: SITE })
      .pages.flatMap((p) => p.blocks)
      .find((b) => b.t === 'table' && b.head.includes('Заключено договоров'));
    if (table?.t !== 'table') throw new Error('нет таблицы договоров');
    const want = d.phaseIds.map((ph) => {
      const us = units.filter((u) => u.phaseId === ph);
      const sold = us.filter((u) => u.status === 'sold' && u.statusDate <= end).length;
      const held = us.filter((u) => (u.status === 'reserved' || u.status === 'closed') && u.statusDate <= end).length;
      return [us.length, sold, us.length - sold - held];
    });
    expect(table.rows.map((r) => r.slice(1).map((c) => Number(sp(c)!.replace(/\s/g, ''))))).toEqual(want);
    expect(units.some((u) => u.status === 'sold' && u.statusDate > end)).toBe(true); // октябрьские продажи — не в отчёте
  });
  it('сводка T14 и таблица PDF — одна проекция reportProgress(): месяц ≤ конца квартала, те же корпуса и проценты', () => {
    for (const at of [cat, loadCatalog(legendAt('2026-12-17')), loadCatalog(legendAt('2027-02-01'))])
      for (const d of at.documents.filter((x) => x.type === 'report')) {
        const r = reportProgress(d, at)!;
        expect(r.date && r.date <= r.end, `${at.asOf} ${d.id}`).toBe(true);
        const ready = sp(docRows(d, at).find((x) => x.k === 'Готовность корпусов')?.v);
        expect(ready).toBe(r.rows.map((x) => `${x.building.name.toLowerCase()} — ${x.pct} %`).join(', '));
        const blocks = sampleOf(d, at, { site: SITE }).pages.flatMap((p) => p.blocks);
        const table = blocks.find((b) => b.t === 'table' && b.head.includes('Этажей возведено'));
        if (table?.t !== 'table') throw new Error('нет таблицы хода стройки');
        expect(table.rows.map((row) => sp(row[2]))).toEqual(r.rows.map((x) => `${x.pct} %`));
        expect(blocks.some((b) => b.t === 'note' && sp(b.text) === `По данным застройщика на ${sp(dateText(r.date!))} года.`)).toBe(true);
      }
  });
  it('«Этажей возведено»: каркас закрыт (стадия после frame) — этажность корпуса, а не «—»', () => {
    const d = cat.documents.find((x) => x.id === 'tz-report')!;
    const r = reportProgress(d, cat)!;
    const floors = (id: string) => cat.buildings.find((b) => b.id === id)!.floors;
    expect(r.rows.map((x) => [x.building.id, x.stage, x.floorsDone])).toEqual([
      ['tz-k1', 'engineering', floors('tz-k1')],
      ['tz-k2', 'engineering', floors('tz-k2')],
      ['tz-k3', 'engineering', floors('tz-k3')],
      ['tz-k4', 'frame', 9],
      ['tz-k5', 'frame', 8],
      ['tz-k6', 'frame', 7],
    ]);
    const table = sampleOf(d, cat, { site: SITE })
      .pages.flatMap((p) => p.blocks)
      .find((b) => b.t === 'table' && b.head.includes('Этажей возведено'));
    expect(table?.t === 'table' && table.rows.some((row) => row[3] === '—')).toBe(false);
  });
  it('progressAt: месяцев не позже даты нет — null, а не более поздний месяц; отчёт тогда без таблицы', () => {
    const first = constructionOf('tz', cat).at(-1)!.date;
    expect(progressAt('tz', first, cat)?.date).toBe(first);
    expect(progressAt('tz', '2026-06-30', cat)).toBeNull();
    const doc = cat.documents.find((x) => x.id === 'tz-report')!;
    const early = { ...doc, date: '2026-07-15' as typeof doc.date }; // квартал II — до хода стройки
    expect(reportProgress(early, cat)).toEqual({ quarter: '2026-Q2', end: '2026-06-30', date: null, rows: [] });
    expect(docRows(early, cat).find((x) => x.k === 'Готовность корпусов')?.v).toBe('—');
    const blocks = sampleOf(early, cat, { site: SITE }).pages.flatMap((p) => p.blocks);
    expect(blocks.some((b) => b.t === 'table' && b.head.includes('Этажей возведено'))).toBe(false);
    expect(blocks).toContainEqual({ t: 'p', text: 'Сведений о ходе строительства на конец отчётного квартала нет.' });
  });
  it('основание отчёта — ст. 23 214-ФЗ (ст. 19 — проектная декларация)', () => {
    const lead = byId('tz-report').pages[0]!.blocks.find((b) => b.t === 'p');
    expect(lead?.t === 'p' && lead.text).toMatch(/статье 23 Федерального закона № 214-ФЗ/);
  });
});

describe('docView: размер PDF — только из манифеста той же эпохи и того же файла', () => {
  const d = cat.documents.find((x) => x.id === 'tz-rns')!;
  const manifest = (o: { epoch?: string; file?: string; id?: string } = {}): DocFiles => ({
    version: 2,
    epoch: o.epoch ?? cat.asOf,
    files: {
      [o.id ?? d.id]: { file: o.file ?? d.file, bytes: 76_878, pages: 3, sha256: '0'.repeat(64), html: '1'.repeat(64) },
    },
  });
  it('та же эпоха и файл — «75 КБ» и байты', () => {
    const v = docView(d, cat, manifest());
    expect([sp(v.size ?? ''), v.bytes]).toEqual(['75 КБ', 76_878]);
  });
  it('другая эпоха, чужой файл, нет записи, нет манифеста — размера нет', () => {
    expect(docView(d, cat, manifest({ epoch: '2026-10-31' }))).toMatchObject({ size: null, bytes: null });
    expect(docView(d, cat, manifest({ file: '/files/dokumenty/tz/tz-declaration.pdf' }))).toMatchObject({ size: null, bytes: null });
    expect(docView(d, cat, manifest({ id: 'tz-declaration' }))).toMatchObject({ size: null, bytes: null });
    expect(docView(d, cat, null)).toMatchObject({ size: null, bytes: null });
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
