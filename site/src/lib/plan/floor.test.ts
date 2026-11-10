// <FloorScheme> (30 §30.14.2, §30.3.3, 20 §20.10.2, D65, D77): схема каждого этажа каждой секции и каждого блока ТХ
// строится, позиции = лоты этажа, ячейки не пересекаются и лежат в контуре, номер влезает (и при --plan-k 1,16),
// текущая — одна (заливка pine-700, в имени схемы), aria-label — с видимого текста, до старта продаж — «не в продаже»,
// ряд B — по буквам L / R, ≈ 50 узлов. axe — в webkit.test.ts.
import { describe, expect, it } from 'vitest';
import { getCatalog, isUnit } from '../catalog/load.ts';
import { blockModel, FLOOR_BOX, floorModel, floorSvg, roomsShort, type FloorRect } from './floor.ts';
import { measure } from './fonts.ts';
import { esc } from './carto.ts';

const cat = getCatalog();
const nodes = (svg: string) => (svg.match(/<[a-z][a-zA-Z]*/g) ?? []).length;
const overlap = (a: FloorRect, b: FloorRect) =>
  a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const inside = (a: FloorRect, o: FloorRect) =>
  a.x >= o.x - 0.01 && a.y >= o.y - 0.01 && a.x + a.w <= o.x + o.w + 0.01 && a.y + a.h <= o.y + o.h + 0.01;

/** Все пары (секция, этаж) с квартирами — у сайта и в данных; concept — тоже (лот vl-2 страницы не имеет) */
const floors = [
  ...new Map(
    cat.lots.filter((l) => l.kind === 'apartment').map((l) => [`${l.sectionId}|${l.floor}`, [l.sectionId, l.floor] as const]),
  ).values(),
];

describe('схемы этажей', () => {
  it(`строятся все ${floors.length} этажей секций`, () => {
    expect(floors.length).toBeGreaterThan(300);
    for (const [s, f] of floors) expect(() => floorModel(s, f, undefined, cat), `${s} ${f}`).not.toThrow();
  });
  it('позиции = лоты этажа по pos; ячейки в контуре, без пересечений, не уже 30; номер влезает (Onest 600 12 px × 1,16)', () => {
    for (const [s, f] of floors) {
      const m = floorModel(s, f, undefined, cat);
      const lots = cat.lots.filter((l) => l.kind === 'apartment' && l.sectionId === s && l.floor === f);
      expect(m.cells.map((c) => c.lotId).sort()).toEqual(lots.map((l) => l.id).sort());
      for (const [i, a] of m.cells.entries()) {
        expect(inside(a, m.outline!), `${s} ${f} ${a.lotId}`).toBe(true);
        expect(a.w, `${s} ${f} ${a.lotId}`).toBeGreaterThanOrEqual(29.5);
        expect(measure(String(a.number), 12 * 1.16, 600).w + 4, a.lotId).toBeLessThanOrEqual(a.w);
        for (const b of m.cells.slice(i + 1)) expect(overlap(a, b), `${s} ${f} ${a.lotId}/${b.lotId}`).toBe(false);
        for (const c of m.core) expect(overlap(a, c), `${s} ${f} ${a.lotId} ядро`).toBe(false);
      }
      expect(m.core[0]!.w).toBeGreaterThanOrEqual(39.5);
    }
  });
  it('эталон T08 tz-k4-118: текущая одна (aria-current), свободные и бронь — ссылки, ≈ 50 узлов', () => {
    const svg = floorSvg('tz-k4-s3', 4, 'tz-k4-118');
    expect((svg.match(/aria-current="true"/g) ?? []).length).toBe(1);
    const m = floorModel('tz-k4-s3', 4, 'tz-k4-118', cat);
    for (const c of m.cells.filter((x) => !x.current)) {
      const lot = cat.lots.find((l) => l.id === c.lotId)!;
      expect(c.href !== null, c.lotId).toBe(lot.hasPage && (lot.status === 'free' || lot.status === 'reserved'));
      if (c.href) expect(svg).toContain(`aria-label="${c.aria}"`);
    }
    expect(nodes(svg)).toBeLessThanOrEqual(60);
    expect(svg).toMatch(
      /^<div class="plan-floor"><svg class="plan-fl" viewBox="0 0 296 164" role="(group|img)" aria-labelledby="fl-tz-k4-s3-4-t"/,
    );
    expect(svg).toContain('<title id="fl-tz-k4-s3-4-t">Схема 4-го этажа, секция 3, корпус 4, отмечена кв. 118; продано: кв. 116</title>');
    expect(floorSvg('tz-k4-s3', 4)).toContain('<title id="fl-tz-k4-s3-4-t">Схема 4-го этажа, секция 3, корпус 4; продано: кв. 116</title>');
  });
  it('проданные и закрытые (без ссылки) — в имени схемы: «; продано: кв. …; не в продаже: кв. …» (ревью plans r2 design P2-7)', () => {
    for (const [s, f] of floors) {
      const m = floorModel(s, f, undefined, cat);
      const list = (st: string) =>
        m.cells
          .filter((c) => !c.href && c.status === st)
          .map((c) => c.number)
          .sort((a, z) => a - z)
          .map((n) => `кв. ${n}`)
          .join(', ');
      const sold = list('sold');
      const closed = list('closed');
      expect(m.title.includes(`продано: ${sold}`), `${s}/${f}`).toBe(sold !== '');
      expect(m.title.includes(`не в продаже: ${closed}`), `${s}/${f}`).toBe(closed !== '');
    }
  });
  it('узлы: самый насыщенный этаж ≤ 70, только классы plan-*', () => {
    let max = 0;
    for (const [s, f] of floors) {
      const svg = floorSvg(s, f);
      max = Math.max(max, nodes(svg));
      const classes = [...svg.matchAll(/class="([^"]+)"/g)].flatMap((x) => (x[1] as string).split(' '));
      expect(classes.every((c) => c.startsWith('plan'))).toBe(true);
    }
    expect(max).toBeLessThanOrEqual(70);
  });
  it('бронь со второй строкой — плашка status-warn-bg под текстом (≥ 480 px, k 0,62), внутри ячейки (ревью plans r3 P2-9)', () => {
    let n = 0;
    for (const [s, f] of floors) {
      const svg = floorSvg(s, f);
      for (const c of floorModel(s, f, undefined, cat).cells) {
        if (c.status !== 'reserved' || c.current || !svg.includes(`>${esc(c.detail)}</text>`)) continue;
        const cell = new RegExp(`<a class="plan-fl-a" href="[^"]*" aria-label="${c.number} [^"]*">.*?</a>`).exec(svg)?.[0] ?? '';
        const pl = /<rect class="plan-fl-tb" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(cell);
        expect(pl, `${c.lotId}`).not.toBeNull();
        const [w, h] = [Number(pl?.[3]), Number(pl?.[4])];
        expect(w * 0.62, c.lotId).toBeLessThanOrEqual(c.w);
        expect(h * 0.62, c.lotId).toBeLessThanOrEqual(c.h);
        n++;
      }
    }
    expect(n).toBeGreaterThan(10);
  });
  it('вторая строка — комнаты по roomsLegal (D21): «1к» у евро-2, «ст» у студии, площадь с «м²» (все этажи)', () => {
    let euro = 0;
    for (const [s, f] of floors)
      for (const c of floorModel(s, f, undefined, cat).cells) {
        const u = cat.lots.find((l) => l.id === c.lotId);
        if (!u || !isUnit(u)) throw new Error(c.lotId);
        expect(c.detail, c.lotId).toMatch(new RegExp(`^${roomsShort(u.roomsLegal)} · [\\d,]+ м²$`));
        if (u.euro) euro++;
      }
    expect(euro).toBeGreaterThan(1000);
    const c114 = floorModel('tz-k4-s3', 4, undefined, cat).cells.find((x) => x.number === 114);
    expect(c114?.detail).toMatch(/^1к · /);
  });
  it('ссылка: кольцо фокуса под ячейкой (plan-fl-f — первым в <a>); порядок обхода — по месту (ряд, затем x)', () => {
    for (const [s, f] of floors.slice(0, 60)) {
      const svg = floorSvg(s, f);
      for (const a of svg.matchAll(/<a class="plan-fl-a"[^>]*>(<rect[^>]*>)/g)) expect(a[1]).toContain('class="plan-fl-f"');
      const m = floorModel(s, f, undefined, cat);
      const order = [...svg.matchAll(/<rect class="plan-fl-c[^"]*" x="([\d.]+)" y="([\d.]+)"/g)].map((x) => [Number(x[2]), Number(x[1])]);
      expect(order).toEqual([...order].sort((p, q) => (p[0] as number) - (q[0] as number) || (p[1] as number) - (q[1] as number)));
      expect(order).toHaveLength(m.cells.length);
    }
  });
  it('aria-label начинается с видимого текста (WCAG 2.5.3, ревью plans r2 P1-4): номер, ≥ 480 px — и вторая строка', () => {
    let wide = 0;
    for (const [s, f] of floors) {
      const svg = floorSvg(s, f);
      for (const a of svg.matchAll(/<a class="plan-fl-a"[^>]*aria-label="([^"]+)">(.*?)<\/a>/g)) {
        const shown = [...(a[2] as string).matchAll(/<text class="plan-fl-[nd]"[^>]*>([^<]+)<\/text>/g)].map((t) => t[1] as string);
        expect(a[1]?.startsWith(shown.map((t) => t.trim()).join(' · ')), `${a[1]} ← ${shown.join(' | ')}`).toBe(true);
        // видимый текст склеивается без разделителя: у номера перед второй строкой — пробел (axe, ревью plans r1 P1-1)
        if (shown.length > 1) {
          expect(shown[0], a[1]).toMatch(/^\d+ $/);
          wide++;
        }
      }
    }
    expect(wide).toBeGreaterThan(100);
    const m = floorModel('tz-k4-s3', 4, undefined, cat);
    const c114 = m.cells.find((x) => x.number === 114)!;
    expect(c114.aria).toMatch(/^114 · 1к · [\d,]+ м² — 1-комн\. \(евро-2\), (свободна|забронирована)$/);
    // регистр: «— студия, свободна», не «— Студия» (ревью plans r1 P2-4)
    for (const [s, f] of floors.slice(0, 80))
      for (const c of floorModel(s, f, undefined, cat).cells) expect(c.aria, c.lotId).not.toMatch(/ — \p{Lu}/u);
  });
  it('текущая — ячейка plan-fl-c--cur в группе aria-current, номер есть, флажка нет; кв. — в имени схемы', () => {
    const svg = floorSvg('tz-k4-s3', 4, 'tz-k4-118');
    const cur = svg.match(/<g class="plan-fl-cur" aria-current="true">(.*?)<\/g><\/g><\/g>/)?.[1] ?? '';
    expect(cur).toContain('plan-fl-c--cur');
    expect(cur).toMatch(/<text class="plan-fl-n"[^>]*>118 ?<\/text>/);
    expect(svg.match(/plan-fl-c--cur/g)).toHaveLength(1);
    expect(svg).not.toContain('plan-fl-m');
  });
  it('до старта продаж (presale, concept): свободные — «не в продаже», без номера, площади и ссылки (ревью plans r1 P2-9)', () => {
    const pre = cat.buildings.filter((b) => {
      const ph = cat.phases.find((p) => p.id === b.phaseId);
      return b.kind === 'townhouseBlock' && ph && ph.saleState !== 'sale' && ph.saleState !== 'built';
    });
    expect(pre.length).toBeGreaterThan(0);
    for (const b of pre) {
      const m = blockModel(b.id, undefined, cat);
      for (const c of m.cells) {
        expect(c.href, c.lotId).toBeNull();
        expect(c.status === 'closed' || c.status === 'sold', `${c.lotId} ${c.status}`).toBe(true);
      }
      const svg = floorSvg(b.id, 1);
      expect(svg).not.toMatch(/plan-fl-c--(free|reserved)/);
      expect(svg).not.toContain('class="plan-fl-n"');
    }
  });
  it('ряд B по буквам (вариант А data, 10 §10.5): угол BL — слева, BR — справа, остальные — по часовой', () => {
    const [sec, fl] = floors.find(([s, f]) => {
      const lots = cat.lots.filter((l) => l.kind === 'apartment' && l.sectionId === s && l.floor === f);
      return (
        lots.some((l) => l.kind === 'apartment' && l.at === 'TR') &&
        lots.filter((l) => l.kind === 'apartment' && !l.at.includes('T')).length >= 2
      );
    })!;
    const tr = cat.lots.find((l) => l.kind === 'apartment' && l.sectionId === sec && l.floor === fl && l.at === 'TR')!;
    const alt = { ...cat, lots: cat.lots.map((l) => (l === tr ? { ...l, at: 'BL' } : l)) } as typeof cat;
    const m = floorModel(sec, fl, undefined, alt);
    const rowB = m.cells.filter((c) => c.y > FLOOR_BOX.h / 2 && c.h < FLOOR_BOX.h / 2).sort((a, z) => a.x - z.x);
    expect(rowB[0]?.lotId).toBe(tr.id);
    const base = floorModel(sec, fl, undefined, cat);
    const was = base.cells
      .filter((c) => c.y > FLOOR_BOX.h / 2 && c.h < FLOOR_BOX.h / 2)
      .sort((a, z) => a.x - z.x)
      .map((c) => c.lotId);
    expect(rowB.slice(1).map((c) => c.lotId)).toEqual(was);
  });
});

describe('схема блока ТХ («Участок»)', () => {
  const blocks = cat.buildings.filter((b) => b.kind === 'townhouseBlock');
  it.each(blocks.map((b) => [b.id] as const))('%s: дом на участке, участки не пересекаются, всё в кадре', (id) => {
    const m = blockModel(id, undefined, cat);
    const box = { x: 0, y: 0, w: FLOOR_BOX.w, h: FLOOR_BOX.h };
    expect(m.cells).toHaveLength(cat.buildings.find((b) => b.id === id)!.units!.length);
    m.cells.forEach((c, i) => {
      const p = m.plots[i]!;
      expect(inside(c, p), c.lotId).toBe(true);
      expect(inside(p, box)).toBe(true);
      for (const q of m.plots.slice(i + 1)) expect(overlap(p, q)).toBe(false);
    });
  });
  it('lot передаёт id блока в section: sg-t2, текущий — участок и дом подсвечены', () => {
    const svg = floorSvg('sg-t2', 1, 'sg-t2-1');
    expect(svg).toContain('plan-fl-plot--cur');
    expect(svg).toContain('aria-current="true"');
    expect(svg).toContain('Схема блока Т2');
  });
});
