import { describe, expect, it } from 'vitest';
import { buildingView, lotsOf, lotView } from '../../lib/catalog/indexes.ts';
import { published } from '../../lib/published.ts';
import type { LotView } from '../../types/catalog.ts';
import { cellText, cellType, cellVh, modeOf, previewTitle, typeLong, type CellData } from './cell.ts';
import { cellData, cellMln, chessPage, sectionGrid, spans } from './chess.ts';

const pages = published().filter((p) => p.t === 'T09' || p.t === 'T09k');
const korpusOf = (path: string) => Number(/\/k(\d+)\/$/.exec(path)?.[1] ?? 1);

describe('spans: ширины ячеек этажа (20 §20.11 «широкие — colspan»)', () => {
  it('k = n — по одной; k < n — по весам, каждой ≥ 1, сумма = n', () => {
    expect(spans([50, 60, 70], 3)).toEqual([1, 1, 1]);
    expect(spans([80, 80, 45], 6)).toEqual([2, 2, 2]);
    expect(spans([186, 76, 186], 6).reduce((s, x) => s + x, 0)).toBe(6);
    expect(spans([200, 40, 40, 40], 6)).toEqual([3, 1, 1, 1]);
    for (const w of [[1], [5, 1], [1, 1, 1, 1, 1], [100, 1, 1]]) {
      const s = spans(w, 7);
      expect(s.every((x) => x >= 1)).toBe(true);
      expect(s.reduce((a, b) => a + b, 0)).toBe(7);
    }
  });
  it('квартир больше стояков — ошибка данных', () => {
    expect(() => spans([1, 1, 1], 2)).toThrow(/3 квартир/);
  });
});

describe('sectionGrid: этажи сверху вниз, двухуровневые — rowspan в строке верхнего этажа', () => {
  const lot = (id: string, floor: number, pos: number, area: number, floorTo: number | null = null) =>
    ({ id, floor, floorTo, pos, area, number: Number(id.slice(1)), status: 'sold', url: '', view: {} }) as unknown as LotView;
  it('ПХ на 3–4 этаже: в строке 4 — rowspan 2, строка 3 делит остаток', () => {
    const g = sectionGrid([lot('a1', 3, 1, 150, 4), lot('a2', 4, 2, 50), lot('a3', 3, 2, 50), lot('a4', 2, 1, 60), lot('a5', 2, 2, 60)]);
    expect(g.cols).toBe(2);
    expect(g.rows.map((r) => r.floor)).toEqual([4, 3, 2]);
    expect(g.rows[0]?.cells.map((c) => [c.lotId, c.rowspan, c.colspan])).toEqual([
      ['a1', 2, 1],
      ['a2', 1, 1],
    ]);
    expect(g.rows[1]?.cells.map((c) => c.lotId)).toEqual(['a3']);
    // каждая строка с учётом rowspan сверху занимает ровно cols колонок
    expect(g.rows[2]?.cells.reduce((s, c) => s + c.colspan, 0)).toBe(2);
  });
});

describe('ячейка: тексты SSR = тексты острова (cell.ts)', () => {
  const d: CellData = [118, 7, '2к', '64,2', '18,4', '18 412 000 ₽', 'tz-3e-72m-m', 'waves', 'Вода в 300 м'];
  it('видимый текст — две строки; .vh — единицы, номер, второе число, статус', () => {
    expect(cellText(d, 'price')).toBe('2к\n18,4');
    expect(cellText(d, 'area')).toBe('2к\n64,2');
    expect(cellVh(d, 'price', 'free')).toBe(' млн ₽, кв. 118, 64,2 м², свободна');
    expect(cellVh(d, 'area', 'reserved')).toBe(' м², кв. 118, 18,4 млн ₽, забронирована');
    expect(previewTitle(d)).toBe('№\u00a0118\u00a0· 2\u2011комн.\u00a0· 64,2\u00a0м²\u00a0· эт.\u00a07');
  });
  it('тип по roomsLegal: студия — «ст»; query cell — только price · area', () => {
    expect(cellType(null)).toBe('ст');
    expect(cellType(3)).toBe('3к');
    expect(typeLong('ст')).toBe('Студия');
    expect(modeOf('?cell=area&rooms=2')).toBe('area');
    expect(modeOf('?cell=ppm')).toBe('price');
    expect(modeOf('')).toBe('price');
  });
  it('cellData из проекции: цена, план с -m у зеркальных, строка вида', () => {
    const v = lotView('tz-k4-118');
    const c = cellData(v);
    expect(c[0]).toBe(118);
    expect(c[5]).toMatch(/₽$/);
    expect(c[6]).toBe(`tz-${v.plan.slug}${v.plan.mirrored ? '-m' : ''}`);
    expect(c[8].length).toBeGreaterThan(3);
  });
});

describe('chessPage (T09, T09k, D44)', () => {
  it('12 страниц: tz, oy × корпуса; корпус 1 — shahmatka/, прочие — k{n}/ при свободных', () => {
    expect(pages).toHaveLength(12);
    expect(
      pages
        .filter((p) => p.t === 'T09')
        .map((p) => p.path)
        .sort(),
    ).toEqual(['/zhk/olhovyy-yar/shahmatka/', '/zhk/tihiy-zaton/shahmatka/']);
  });

  it('спайк c: ТЗ К4 — 146 ячеек, 3 секции по 6 стояков; на каждом этаже Σ colspan = стояки', () => {
    const m = chessPage('tz', 4);
    expect(m.cells).toBe(146);
    expect(m.sections.map((s) => s.cols)).toEqual([6, 6, 6]);
    for (const s of m.sections) for (const r of s.rows) expect(r.cells.reduce((a, c) => a + c.colspan, 0)).toBe(s.cols);
  });

  it('у каждой страницы: ячейки = все лоты корпуса, ссылки — только free/reserved, список — свободные', () => {
    let total = 0;
    for (const p of pages) {
      const zhk = p.ctx.zhk === 'tz' ? 'tz' : 'oy';
      const m = chessPage(zhk, korpusOf(p.path));
      const all = lotsOf({ buildingId: m.building.id, scope: 'all' });
      expect(m.cells).toBe(all.length);
      const cells = m.sections.flatMap((s) => s.rows.flatMap((r) => r.cells));
      for (const c of cells) {
        expect(!!c.link).toBe(c.status === 'free' || c.status === 'reserved');
        if (!c.link) expect(c.vh).toMatch(/^кв\. \d+, (продана|не в продаже)$/);
      }
      expect(m.list).toHaveLength(m.building.counts.free);
      expect(m.houses.find((h) => h.current)?.href).toBe(p.path);
      expect(m.preview?.status).toMatch(/^(free|reserved)$/);
      total += m.cells;
    }
    expect(total).toBe(1252); // SPEC §5: 1 252 ячейки
  });

  it('чипы корпусов: «К{n} · {free}» со ссылкой на шахматку (D44)', () => {
    const m = chessPage('tz', 1);
    for (const h of m.houses) {
      const b = buildingView(`tz-k${h.n}`);
      expect(h.href).toBe(b.chess);
      expect(h.label).toBe(h.href ? `К${h.n} · ${b.counts.free}` : `К${h.n} · продано`);
    }
  });

  it('«О корпусе» ≥ 80 слов (50 §50.13): факты корпуса и как читать шахматку', () => {
    for (const p of pages) {
      const m = chessPage(p.ctx.zhk === 'tz' ? 'tz' : 'oy', korpusOf(p.path));
      const words = m.about
        .flat()
        .map((x) => (typeof x === 'string' ? x : 'price' in x ? x.price : x.after))
        .join(' ')
        .split(/[^\p{L}\d]+/u)
        .filter(Boolean).length;
      expect(words).toBeGreaterThanOrEqual(80);
      expect(m.about[0]?.[0]).toMatch(/^Корпус \d+: /);
    }
  });

  it('ЖК без шахматки и чужой корпус — ошибка', () => {
    expect(() => chessPage('sg', 1)).toThrow(/шахматки нет/);
    expect(() => chessPage('tz', 9)).toThrow(/нет корпуса 9/);
  });

  it('форматы (ревью lot r1 P2-10, P2-25): площадь как везде — «64», «64,2»; цена ячейки — «25,0» рядом с «25,4»', () => {
    expect(cellMln(25_000_000)).toBe('25,0');
    expect(cellMln(25_350_000)).toBe('25,4');
    expect(cellMln(16_310_000)).toBe('16,4');
    for (const p of pages) {
      const m = chessPage(p.ctx.zhk === 'tz' ? 'tz' : 'oy', korpusOf(p.path));
      for (const r of m.list) {
        expect(r.text, r.label).not.toMatch(/,0\u00A0м²/u);
        expect(r.text, r.label).not.toMatch(/·\s*$/u); // цена — колонкой справа, хвостового «·» нет
        expect(r.text, r.label).not.toMatch(/ ·/u); // «·» не начинает строку: перед ним — U+00A0
      }
      for (const c of m.sections.flatMap((s) => s.rows.flatMap((x) => x.cells))) {
        if (!c.link) continue;
        expect(c.link.data[3]).toMatch(/^\d+(,\d)?$/);
        expect(c.link.data[3]).not.toMatch(/,0$/);
        expect(c.link.data[4]).toMatch(/^\d+,\d$/);
      }
    }
  });
});
