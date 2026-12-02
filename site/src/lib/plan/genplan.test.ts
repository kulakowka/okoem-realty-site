// genplan.test (10 §10.24, 30 §30.14.2–30.14.3, D65, D77, D82): данные генпланов и локаций — исходник, полигоны у
// каждого корпуса и секции очередей не concept, секция внутри корпуса, нормаль первого ребра = азимут ± 5°, участки
// у каждого ТХ (площадь = plotArea), POI и пины в viewBox, пин каждого ЖК в portfolio; рендер — бюджеты, классы,
// ссылки и подсветка; файлы — только атрибуты.
import { brotliCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildingView, buildingsOf } from '../catalog/indexes.ts';
import { getCatalog, isUnit } from '../catalog/load.ts';
import { bearingDiff, centroid, edgeBearing, inBox, n1, polyArea, type Box, type XY } from './carto.ts';
import { readGenplan, readLocation } from './files.ts';
import { buildGenplan, GENPLAN_IDS, SITES } from './genplan-src.ts';
import { measure } from './fonts.ts';
import {
  blockLink,
  FILE_BOX,
  fileBar,
  fileLayout,
  fileMarks,
  filePins,
  foreignFigures,
  GATE_LEN,
  genplanGates,
  genplanAlt,
  genplanFileRefs,
  genplanMarks,
  genplanModel,
  genplanSvg,
  hasGenplanFile,
  structures,
  hasPin,
  lowerFirst,
  markLink,
  ownShare,
  PIN_GAP,
  pinW,
  PREVIEW_SIZE,
  previewLayout,
  previewView,
  WIDE_STEPS,
  type Marks,
} from './genplan.ts';
import { pointInPoly } from './geometry.ts';
import { collisions, LABEL_STEPS, LABELS_FROM, MAP_STEPS, markBox, overlap, PIN_STEPS, polyInBox, segHitsBox } from './markers.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildLocation, LOCATION_IDS } from './location-src.ts';
import type { Placed } from './markers.ts';
import {
  FILE_PIN as LOC_PIN,
  FILE_STEPS as LOC_STEPS,
  locationAlt,
  locationFilePins,
  locationLayout,
  locationPins,
  locationSvg,
  mapFrame,
  mapLines,
  roadLines,
  WIDE_BAND,
  WIDE_CY,
  WIDE_H,
} from './location.ts';

/** Плашка, видимая на ступени s: в широком кадре — своё место, если есть (ревью plans r3 P2-7) */
const pillAt = (x: Marks, s: number): Placed => (x.pillWide && WIDE_STEPS.includes(s) ? x.pillWide : x.pill);
const cat = getCatalog();
const rectPts = (b: { x0: number; x1: number; y0: number; y1: number }): XY[] => [
  [b.x0, b.y0],
  [b.x1, b.y0],
  [b.x1, b.y1],
  [b.x0, b.y1],
];
const nodes = (svg: string) => (svg.match(/<[a-z][a-zA-Z]*/g) ?? []).length;
const br = (s: string) => brotliCompressSync(Buffer.from(s)).length;
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const phaseState = (phaseId: string) => cat.phases.find((p) => p.id === phaseId)?.saleState;
/** точка внутри или на границе многоугольника (допуск округления до целых — 1,5 единицы) */
const near = (p: XY, poly: readonly XY[]) =>
  pointInPoly(p, poly) ||
  poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length] as XY;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) <= 1.5;
  });

describe('данные: файлы = исходник (scripts/plans/genplan.mjs)', () => {
  it.each(SITES.map((s) => [s.zk, s] as const))('genplan/%s.json', (zk, spec) => {
    expect(readGenplan(zk)).toEqual(plain(buildGenplan(spec, cat)));
  });
  it.each(LOCATION_IDS.map((id) => [id] as const))('location/%s.json', (id) => {
    expect(readLocation(id)).toEqual(plain(buildLocation(id, cat)));
  });
});

describe.each(GENPLAN_IDS.map((zk) => [zk] as const))('генплан %s (10 §10.24)', (zk) => {
  const f = readGenplan(zk)!;
  const project = cat.projects.find((p) => p.id === zk)!;
  const [, , W, H] = f.viewBox;
  const view = { x0: 0, y0: 0, x1: W, y1: H };
  it('полигон у каждого корпуса и секции очередей не concept, секция внутри корпуса', () => {
    const live = cat.buildings.filter((b) => b.projectId === zk && phaseState(b.phaseId) !== 'concept');
    for (const b of live) {
      const g = f.buildings.find((x) => x.buildingId === b.id);
      expect(g, b.id).toBeDefined();
      expect(g!.sections.map((s) => s.sectionId)).toEqual(cat.sections.filter((s) => s.buildingId === b.id).map((s) => s.id));
      for (const s of g!.sections) for (const p of s.poly) expect(near(p as XY, g!.poly as XY[]), `${s.sectionId} ${p}`).toBe(true);
    }
  });
  it('нормаль первого ребра секции (у блока ТХ — корпуса) = азимут фасада T ± 5°', () => {
    for (const g of f.buildings) {
      const b = cat.buildings.find((x) => x.id === g.buildingId)!;
      const az = b.azimuthDeg ?? project.views.azimuthDeg;
      const polys = g.sections.length ? g.sections.map((s) => s.poly as XY[]) : [g.poly as XY[]];
      for (const poly of polys) {
        const bearing = edgeBearing(poly[0] as XY, poly[1] as XY, centroid(poly));
        expect(bearingDiff(bearing, az - f.northDeg), g.buildingId).toBeLessThanOrEqual(5);
      }
    }
  });
  it('участок у каждого ТХ очередей не concept, площадь = plotArea ± 1 %', () => {
    const th = cat.lots.filter((l) => isUnit(l) && l.kind === 'townhouse' && l.projectId === zk && l.saleState !== 'concept');
    const plots = new Map((f.plots ?? []).map((p) => [p.lotId, p.poly as XY[]]));
    expect([...plots.keys()].sort()).toEqual(th.map((l) => l.id).sort());
    const m2 = (f.scaleM / 100) ** 2;
    for (const l of th) {
      if (l.kind !== 'townhouse') continue;
      expect(Math.abs(polyArea(plots.get(l.id)!) * m2 - l.plotArea) / l.plotArea, l.id).toBeLessThan(0.01);
    }
  });
  it('всё в viewBox, север вверху, масштаб и пропорция кадра', () => {
    expect(f.northDeg).toBe(0);
    expect(W).toBe(1000);
    expect(W / H).toBeGreaterThanOrEqual(0.99);
    expect(W / H).toBeLessThanOrEqual(1.61);
    for (const g of f.buildings) for (const p of [...g.poly, g.label]) expect(inBox(p as XY, view), g.buildingId).toBe(true);
    for (const r of [...f.roads, ...(f.water ?? []), ...(f.green ?? [])]) for (const p of r) expect(inBox(p as XY, view)).toBe(true);
    expect(f.scaleM).toBeGreaterThan(20);
    expect(f.scaleM).toBeLessThan(90);
  });
});

/** Расстояние от отрезка ab до многоугольника (0 — пересекает или внутри) */
function segPolyDist(a: XY, b: XY, poly: readonly XY[]): number {
  if (pointInPoly(a, poly) || pointInPoly(b, poly)) return 0;
  const ps = (p: XY, q: XY, r: XY) => {
    const [dx, dy] = [r[0] - q[0], r[1] - q[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - q[0] - t * dx, p[1] - q[1] - t * dy);
  };
  const cr = (o: XY, p: XY, q: XY) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const c = poly[i] as XY;
    const e = poly[(i + 1) % poly.length] as XY;
    if (cr(a, b, c) * cr(a, b, e) < 0 && cr(c, e, a) * cr(c, e, b) < 0) return 0;
    d = Math.min(d, ps(a, c, e), ps(b, c, e), ps(c, a, b), ps(e, a, b));
  }
  return d;
}

describe.each(GENPLAN_IDS.map((zk) => [zk] as const))('генплан %s: подписи и проезды (ревью plans r1 P2-6, P2-7)', (zk) => {
  const f = readGenplan(zk)!;
  const [, , W, H] = f.viewBox;
  it('подписи природы — в кадре: строка 13 px на ступени 600 px не выходит за viewBox', () => {
    const s = MAP_STEPS.find((x) => x.min === LABELS_FROM)!.s;
    for (const l of f.labels ?? []) {
      const hw = (measure(l.text, 13, 500).w / 2) * s;
      expect(l.xy[0] - hw, l.text).toBeGreaterThanOrEqual(0);
      expect(l.xy[0] + hw, l.text).toBeLessThanOrEqual(W);
      expect(l.xy[1] - 10 * s, l.text).toBeGreaterThanOrEqual(0);
      expect(l.xy[1], l.text).toBeLessThanOrEqual(H);
    }
  });
  it('корпуса и дома ТХ не стоят на проездах (ось проезда дальше его полуширины)', () => {
    const half = (7 * 100) / f.scaleM / 2;
    const m = genplanModel(zk);
    const polys = m.buildings.flatMap((b) => [{ id: b.id, poly: b.poly }, ...b.units.map((u) => ({ id: u.lotId, poly: u.poly }))]);
    for (const { id, poly } of polys)
      for (const r of f.roads)
        for (let i = 0; i + 1 < r.length; i++)
          expect(segPolyDist(r[i] as XY, r[i + 1] as XY, poly), `${id} · проезд ${r[0]}`).toBeGreaterThanOrEqual(half - 0.5);
  });
});

describe('ВЛ (D10, D82): 2-я очередь — пунктиром, без ссылок, чисел и участков', () => {
  const m = genplanModel('vl');
  it('дома и блоки vl-2 — concept, у них нет подписей и ссылок', () => {
    const concept = m.buildings.filter((b) => b.state === 'concept').map((b) => b.id);
    expect(concept.sort()).toEqual(['vl-k4', 'vl-k5', 'vl-t4', 'vl-t5']);
    const svg = genplanSvg('vl', { mode: 'inline' });
    for (const id of concept) expect(svg).not.toContain(`Д${id.slice(4)} ·`);
    expect(readGenplan('vl')!.plots!.some((p) => /^vl-t[45]-/.test(p.lotId))).toBe(false);
  });
  it('у пунктира — фраза D10 в [data-queue-status=concept], без цифр (20 §20.12, 70 §70.3.5)', () => {
    const svg = genplanSvg('vl', { mode: 'inline' });
    const g = svg.match(/<g data-queue-status="concept">(.*?)<\/g><\/g><\/g>/)?.[1] ?? '';
    expect(g).toContain('plan-gp-b--concept');
    expect(g).toContain('>Проект на стадии проектирования.</text>');
    expect(g).toContain('>Продажи не ведутся.</text>');
    expect(g.replace(/d="[^"]*"|transform="[^"]*"|y="[^"]*"/g, '')).not.toMatch(/\d/);
  });
  it('ТХ vl-1 до старта продаж — cedar-100, не «проданы» (30 §30.14.2)', () => {
    const svg = genplanSvg('vl', { mode: 'inline' });
    expect(m.buildings.flatMap((b) => b.units).every((u) => u.status !== 'sold')).toBe(true);
    expect(svg).not.toContain('plan-gp-u--sold');
  });
  it('presale vl-1: счётчиков нет, корпус — ссылка на #k{n}', () => {
    const k1 = m.buildings.find((b) => b.id === 'vl-k1')!;
    expect(k1.state).toBe('presale');
    expect(k1.text).toMatch(/^Д1 · 4\sэтажа$/u);
    expect(k1.href).toBe('#k1');
  });
  it('presale: в разметке нет дат легенды — у атрибутов нет предохранителя D83 (ревью plans r3 P2-2)', () => {
    expect(m.buildings.find((b) => b.id === 'vl-k1')?.aria).toMatch(/^Д1 · 4\sэтажа, дом 1$/u);
    for (const mode of ['inline', 'file'] as const) expect(genplanSvg('vl', { mode })).not.toMatch(/\d{1,2}\s[а-я]+\s20\d{2}/u);
  });
});

describe.each(GENPLAN_IDS.map((zk) => [zk] as const))('рендер генплана %s', (zk) => {
  const svg = genplanSvg(zk, { mode: 'inline' });
  const m = genplanModel(zk);
  it('инлайн: ≈ 7 КБ br (30 §30.14), ≤ 260 узлов, только классы plan-* и zhk--*, без style', () => {
    expect(br(svg)).toBeLessThanOrEqual(7 * 1024);
    expect(nodes(svg)).toBeLessThanOrEqual(260);
    const classes = [...svg.matchAll(/class="([^"]+)"/g)].flatMap((x) => (x[1] as string).split(' '));
    expect(classes.every((c) => c.startsWith('plan'))).toBe(true);
    expect(svg).not.toMatch(/style[=>]/);
    expect(svg).toMatch(
      /^<div class="plan-map plan-map--gp"><svg class="plan-gp" viewBox="0 0 1000 \d+" role="group" aria-labelledby="gp-\w+-t"/,
    );
  });
  it('корпус в продаже — <a> на шахматку или #k{n}, aria-label начинается с видимой подписи', () => {
    for (const b of m.buildings.filter((x) => x.kind === 'house' && x.state === 'sale')) {
      const v = buildingView(b.id, cat);
      expect(b.href).toBe(v.chess ?? `#k${b.n}`);
      expect(b.aria.startsWith(b.text)).toBe(true);
      expect(svg).toContain(`href="${b.href}" aria-label="${b.aria}"`);
    }
    for (const b of m.buildings.filter((x) => x.state === 'sold')) expect(b.href).toBeNull();
  });
  it('пины (< 600) и плашки (≥ 600) не наезжают друг на друга и на подписи природы на всех ступенях --map-s', () => {
    const marks = [...genplanMarks(m).values()];
    // пин с полем 1 px (в раскладке — PIN_GAP: зазор проверяет тест ниже)
    const pins = marks.flatMap((x) => (x.pin ? [{ ...x.pin, w: x.pin.w - 2 * PIN_GAP + 2, h: x.pin.h - 2 * PIN_GAP + 2 }] : []));
    expect(collisions(pins, PIN_STEPS)).toEqual([]);
    for (const s of LABEL_STEPS)
      expect(
        collisions(
          marks.map((x) => pillAt(x, s)),
          [s],
        ),
      ).toEqual([]);
    const f = readGenplan(zk)!;
    const [, , W, H] = f.viewBox;
    for (const s of [...PIN_STEPS, ...LABEL_STEPS])
      for (const x of marks) {
        const p = PIN_STEPS.includes(s) ? x.pin : pillAt(x, s);
        if (!p) continue;
        const b = markBox(p, s);
        expect(b.x0 >= -1 && b.y0 >= -1 && b.x1 <= W + 1 && b.y1 <= H + 1, `${zk} s=${s}`).toBe(true);
      }
  });
  it('пины < 600 px — не ближе 4 px друг к другу на экране, в боксе 288 — 2 px (тач, ревью plans r3 P2-8)', () => {
    const pins = [...genplanMarks(m).entries()].flatMap(([id, x]) => {
      const b = m.buildings.find((y) => y.id === id)!;
      return x.pin ? [{ p: x.pin, w: pinW(b.short) }] : [];
    });
    for (const s of PIN_STEPS)
      pins.forEach((a, i) =>
        pins.slice(i + 1).forEach((b) => {
          const [ca, cb] = [a, b].map(({ p }) => [p.at[0] + s * p.off[0], p.at[1] + s * p.off[1]]) as [number[], number[]];
          const gx = Math.abs((ca[0] as number) - (cb[0] as number)) / s - (a.w + b.w) / 2;
          const gy = Math.abs((ca[1] as number) - (cb[1] as number)) / s - 28;
          expect(Math.max(gx, gy), `${zk} s=${s}`).toBeGreaterThanOrEqual(s > 3.1 ? 2 : 2 * PIN_GAP - 0.2);
        }),
      );
  });
  it('ссылки — по месту (полосы сверху вниз, слева направо); у каждой — кольцо фокуса первым', () => {
    const links = [...svg.matchAll(/<a class="plan-gp-a"[^>]*><path class="([^"]+)"/g)];
    for (const a of links) expect(a[1]).toBe('plan-gp-f');
  });
  it('регистр: имена корпусов и блоков — с заглавной в середине (ревью plans r1 P2-8)', () => {
    expect(svg).not.toMatch(/блок т\d/);
    expect(lowerFirst('Блок Т2')).toBe('блок Т2');
    expect(lowerFirst('Набережная у Пестовского водохранилища')).toBe('набережная у Пестовского водохранилища');
  });
  it('ТХ в продаже — ссылки на лоты, проданные — без ссылок', () => {
    for (const u of m.buildings.flatMap((b) => b.units)) {
      const lot = cat.lots.find((l) => l.id === u.lotId)!;
      expect(u.href !== null, u.lotId).toBe(lot.hasPage && (lot.status === 'free' || lot.status === 'reserved'));
      expect(u.poly.length).toBeGreaterThanOrEqual(4);
    }
  });
  it('файлы: только атрибуты, без ссылок; из текста — номера корпусов, «С» и «50 м»', () => {
    for (const r of genplanFileRefs().filter((x) => x.zk === zk)) {
      const file = genplanSvg(zk, { mode: 'file', ...(r.highlight ? { highlight: r.highlight } : {}) });
      // превью — корень без размеров (окно = бокс 4:3, метки в px; ревью сайта r1 desktop P1-4), файл корпуса — по viewBox
      if (r.highlight)
        expect(file).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1000 \d+" width="\d+" height="\d+">/);
      else
        expect(file).toMatch(
          /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" font-family="Arial, sans-serif" font-weight="600" text-anchor="middle"><svg viewBox="[-\d. ]+" preserveAspectRatio="none">/,
        );
      expect(file).not.toMatch(/class=|style|<a |href|url\(/);
      for (const t of [...file.matchAll(/<text[^>]*>([^<]+)</g)].map((x) => x[1] as string)) expect(t).toMatch(/^(?:[КДТ]\d{1,2}|С|50 м)$/);
      expect(br(file)).toBeLessThanOrEqual(7 * 1024);
      if (r.highlight) {
        const b = m.buildings.find((x) => x.id === r.highlight)!;
        expect(file).toContain(`fill="#2A4535"`); // pine-700
        expect(file).toContain(`>${b.short}</text>`);
        // alt — полным названием, без сокращений «К4», «Д7» (ревью plans r2 spec P2-2)
        const alt = genplanAlt(zk, r.highlight);
        expect(alt).toMatch(/: (корпус|дом|блок таунхаусов) \d+ выделен$/);
        expect(alt).not.toContain(b.short);
      }
    }
  });
});

describe('СГ: блоки ТХ (ревью plans r1 P1-5, P2-5)', () => {
  const m = genplanModel('sg');
  const svg = genplanSvg('sg', { mode: 'inline' });
  it('блок с бронью без свободных — «Т3 · 1 забронирован», не «продан»', () => {
    const t3 = m.buildings.find((b) => b.id === 'sg-t3')!;
    expect(t3.state).toBe('reserved');
    expect(t3.text).toBe('Т3 · 1 забронирован');
  });
  it('пин и плашка блока с единственным домом со страницей — внутри его <a> (цель ≥ 28 px)', () => {
    for (const b of m.buildings.filter((x) => x.kind === 'townhouseBlock' && x.units.some((u) => u.href))) {
      const u = blockLink(b)!;
      expect(u, b.id).not.toBeNull();
      const a = svg.match(new RegExp(`<a class="plan-gp-a" href="${u.href}" aria-label="([^"]+)">(.*?)</a>`));
      expect(a?.[1]?.startsWith(b.text), b.id).toBe(true);
      expect(a?.[2]).toContain('plan-gp-pin');
      expect(a?.[2]).toContain('plan-gp-pl');
    }
  });
});

describe('файлы корпусов для вкладки «Генплан» лота (D65, D141 п. 4)', () => {
  it('у каждого корпуса очередей не concept есть /plans/genplan-{zhk}-k{n}.svg', () => {
    for (const zk of GENPLAN_IDS)
      for (const b of buildingsOf(zk, cat).filter((x) => x.kind === 'house')) expect(hasGenplanFile(b.genplanFile!), b.id).toBe(true);
    expect(hasGenplanFile('/plans/genplan-vl-k4.svg')).toBe(false);
  });
  it('у каждого блока ТХ очередей не concept — /plans/genplan-{zhk}-t{n}.svg: блок залит pine-700, номер «Т{n}»', () => {
    const blocks = GENPLAN_IDS.flatMap((zk) =>
      buildingsOf(zk, cat)
        .filter((x) => x.kind === 'townhouseBlock')
        .map((b) => [zk, b] as const),
    );
    expect(blocks.length).toBeGreaterThan(0);
    for (const [zk, b] of blocks) {
      expect(hasGenplanFile(`/plans/genplan-${zk}-t${b.n}.svg`), b.id).toBe(true);
      // поле data `genplanFile` у блока — после правки data (indexes.ts); есть — то же имя
      if (b.genplanFile) expect(b.genplanFile).toBe(`/plans/genplan-${zk}-t${b.n}.svg`);
      const file = genplanSvg(zk, { mode: 'file', highlight: b.id });
      expect(file).toContain(`fill="#2A4535"`);
      expect(file).toContain(`>Т${b.n}</text>`);
      expect(genplanAlt(zk, b.id)).toMatch(new RegExp(`: блок таунхаусов ${b.n} выделен$`));
    }
    expect(genplanFileRefs().filter((r) => /-t\d+$/.test(r.file))).toHaveLength(blocks.length);
    expect(genplanFileRefs()).toHaveLength(5 + 31 + blocks.length);
  });
});

describe('локация (10 §10.24, 30 §30.14.3, D64)', () => {
  it('POI и пины — в viewBox 1000 × 750; у каждого ЖК — пин в portfolio, там же офис продаж', () => {
    const view = { x0: 0, y0: 0, x1: 1000, y1: 750 };
    for (const id of LOCATION_IDS) {
      const f = readLocation(id)!;
      expect(f.viewBox).toEqual([0, 0, 1000, 750]);
      for (const p of f.pins) expect(inBox(p.xy as XY, view), `${id} ${p.id}`).toBe(true);
    }
    for (const p of cat.projects) for (const poi of p.poi) expect(inBox(poi.xy as XY, view), poi.id).toBe(true);
    const pins = readLocation('portfolio')!.pins.map((p) => p.id);
    for (const p of cat.projects) expect(pins).toContain(p.id);
    expect(pins).toContain('office-main');
    expect(readLocation('portfolio')!.mkad.length).toBeGreaterThan(20);
  });
  it.each(LOCATION_IDS.filter((id) => id !== 'portfolio').map((id) => [id] as const))(
    'инлайн %s: пины без наложений на всех ступенях, подписи и шоссе — на ступенях ≥ 600; ЖК — последним (поверх)',
    (id) => {
      const lay = locationLayout(id, cat);
      expect(collisions(lay.small, PIN_STEPS)).toEqual([]);
      expect(collisions(lay.pins, LABEL_STEPS)).toEqual([]);
      expect(collisions([...lay.pins, ...lay.labels, ...lay.roads], LABEL_STEPS)).toEqual([]);
      const svg = locationSvg(id, { mode: 'inline' });
      expect(svg.lastIndexOf('plan-loc-zhk')).toBeGreaterThan(svg.lastIndexOf('plan-loc-poi'));
      // север и линейка — пара для 4:3 и пара для 21:9 (location.css)
      expect(svg.match(/class="plan-loc-ns plan-loc-w"/g)).toHaveLength(1);
      expect(svg.match(/class="plan-loc-bar plan-loc-w"/g)).toHaveLength(1);
      // alt: имена собственные с заглавной (ревью plans r1 P2-8)
      expect(locationAlt(id, cat)).not.toMatch(/пестовского|москвы-реки|«апрелевка»|звенигорода/);
    },
  );
  it('номера пинов портфеля 1…5 — по порядку ЖК, alt их называет', () => {
    const pins = locationPins('portfolio').filter((p) => p.n);
    expect(pins.map((p) => p.n)).toEqual([1, 2, 3, 4, 5]);
    expect(locationAlt('portfolio')).toContain('1 — ЖК «Сосновая гряда»');
  });
  it.each(LOCATION_IDS.map((id) => [id] as const))('файл %s: только атрибуты, ≤ 8 КБ br; текст — номера пинов и масштаб', (id) => {
    const svg = locationSvg(id, { mode: 'file' });
    expect(svg).not.toMatch(/class=|style|<a |href|url\(/);
    expect(br(svg)).toBeLessThanOrEqual(8 * 1024);
    for (const t of [...svg.matchAll(/<text[^>]*>([^<]+)</g)].map((x) => x[1] as string)) expect(t).toMatch(/^(?:\d|С|\d+ км)$/);
    // метки — в px при любой ширине бокса (ревью сайта r1 desktop P1-3: файл рос с боксом — пин 72 px на 1440): корень
    // без размеров и viewBox, карта — вложенный <svg> 1000 × 750 без сохранения пропорций, линии — non-scaling-stroke
    expect(svg).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" font-family="Arial, sans-serif" font-weight="600" text-anchor="middle"><rect width="100%" height="100%" [^>]*\/><svg viewBox="0 0 1000 750" preserveAspectRatio="none">/,
    );
    const map = svg.slice(0, svg.indexOf('</svg>'));
    for (const st of map.matchAll(/stroke-width="([\d.]+)"[^>]*>/g)) {
      expect(st[0], id).toContain('vector-effect="non-scaling-stroke"');
      expect(Number(st[1])).toBeLessThanOrEqual(2);
    }
    // кегль номеров, «С» и «1 км» — ≥ 12 px (ревью plans r1 P2-6), пин ЖК — 30, круг POI и офиса — 26 (≥ 22)
    const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((x) => Number(x[1]));
    expect(sizes.length).toBeGreaterThanOrEqual(2);
    for (const fs of sizes) expect(fs, id).toBeGreaterThanOrEqual(12);
    expect(2 * LOC_PIN.poi).toBeGreaterThanOrEqual(22);
    for (const r of [...svg.matchAll(/<circle [^>]*r="([\d.]+)" fill="#(?:FFFFFF|33362F)" stroke="#33362F"/g)].map((x) => Number(x[1])))
      expect(2 * r, id).toBe(2 * LOC_PIN.poi);
    // пины и подписи не обрезаны краем бокса ни на одной ступени (ревью сайта r1 desktop P1-3: круг «3» срезан на T01)
    for (const st of LOC_STEPS)
      for (const q of locationFilePins(id)) {
        const b = markBox(q, st);
        expect(b.x0 >= -0.5 && b.y0 >= -0.5 && b.x1 <= 1000.5 && b.y1 <= 750.5, `${id} s=${st}`).toBe(true);
      }
    // пины — круги: центры не ближе суммы радиусов (габариты-квадраты могут касаться углами)
    const fp = locationFilePins(id);
    for (const st of LOC_STEPS)
      fp.forEach((a, i) =>
        fp.slice(i + 1).forEach((b) => {
          const [pa, pb] = [markBox(a, st), markBox(b, st)];
          const d = Math.hypot((pa.x0 + pa.x1 - pb.x0 - pb.x1) / 2, (pa.y0 + pa.y1 - pb.y0 - pb.y1) / 2);
          expect(d + 0.5, `${id} s=${st}`).toBeGreaterThanOrEqual(((a.w + b.w) / 2) * st);
        }),
      );
  });
  it('офис продаж — один вид в инлайне и файле: ink-800 с иконкой chalk-0 (ревью plans r1 P2-7)', () => {
    const inline = locationSvg('vl', { mode: 'inline' });
    expect(inline).toMatch(/<g class="plan-loc-poi plan-loc-office plan-loc-s"/);
    const css = readFileSync(fileURLToPath(new URL('../../styles/plans/critical/location.css', import.meta.url)), 'utf8');
    expect(css).toMatch(/\.plan-loc-office circle:not\(\.plan-loc-tip\) \{\s*fill: var\(--ink-800\);/);
    expect(css).toMatch(/\.plan-loc-office path:not\(\.plan-loc-lead\) \{\s*stroke: var\(--chalk-0\);/);
    expect(locationSvg('vl', { mode: 'file' })).toMatch(/fill="#33362F" stroke="#33362F"[^>]*\/><path [^>]*stroke="#FFFFFF"/);
  });
  it.each(LOCATION_IDS.filter((id) => id !== 'portfolio').map((id) => [id] as const))(
    'инлайн T12 %s: ≤ 8 КБ br, role="img", POI с иконками, офис продаж — пином',
    (id) => {
      const svg = locationSvg(id, { mode: 'inline' });
      expect(br(svg)).toBeLessThanOrEqual(8 * 1024);
      expect(nodes(svg)).toBeLessThanOrEqual(120);
      expect(svg).toMatch(
        new RegExp(`^<div class="plan-map plan-map--loc zhk--${id}"><svg class="plan-loc" viewBox="0 0 1000 750" role="img"`),
      );
      const project = cat.projects.find((p) => p.id === id)!;
      const offices = locationPins(id).filter((p) => p.kind === 'office');
      for (const o of offices) expect(svg).toContain(`>${o.name}</text>`);
      // POI на месте офиса не дублируется (ВЛ: «Демонстрационный зал» — офис продаж, просьба data r3)
      for (const poi of project.poi) {
        const atOffice = offices.some((o) => Math.hypot(o.xy[0] - (poi.xy[0] as number), o.xy[1] - (poi.xy[1] as number)) < 2);
        if (atOffice) expect(svg).not.toContain(`>${poi.name}</text>`);
        else expect(svg).toContain(`>${poi.name}</text>`);
      }
      const classes = [...svg.matchAll(/class="([^"]+)"/g)].flatMap((x) => (x[1] as string).split(' '));
      expect(classes.every((c) => c.startsWith('plan') || c === `zhk--${id}`)).toBe(true);
    },
  );
});

describe('метки генплана не на чужих фигурах (ревью plans r2 P1-2, r1 P1-3)', () => {
  it.each(GENPLAN_IDS)('%s: пин (< 600) и плашка (≥ 600) не заходят ни на один чужой корпус, блок и дом ТХ — на всех ступенях', (zk) => {
    const m = genplanModel(zk);
    const marks = genplanMarks(m);
    let checked = 0;
    for (const b of m.buildings.filter((x) => marks.has(x.id))) {
      const mk = marks.get(b.id)!;
      const figs = foreignFigures(m, b).map((poly) => ({ poly, b: boxOfPts(poly) }));
      // все корпуса и блоки, кроме своего (проданные, presale и concept — тоже)
      expect(figs.length).toBeGreaterThanOrEqual(m.buildings.length - 1);
      for (const f of figs)
        for (const [at, steps] of [
          [() => mk.pin, PIN_STEPS],
          [(st: number) => pillAt(mk, st), LABEL_STEPS],
        ] as const)
          for (const st of steps) {
            const p = at(st);
            if (!p) continue;
            expect(polyInBox(f.poly, f.b, markBox(p, st)), `${b.short} s=${st}`).toBeLessThanOrEqual(0.01);
            checked++;
          }
    }
    expect(checked).toBeGreaterThan(0);
  });
  it.each(GENPLAN_IDS)('%s: < 600 px пина у проданного без ссылки нет, у остальных — есть', (zk) => {
    const m = genplanModel(zk);
    const marks = genplanMarks(m);
    for (const b of m.buildings.filter((x) => x.state !== 'concept')) {
      expect(marks.get(b.id)?.pin !== null, b.short).toBe(b.state !== 'sold' || markLink(b) !== null);
      expect(hasPin(b)).toBe(marks.get(b.id)?.pin !== null);
    }
    if (zk === 'sg') expect([...marks.values()].filter((x) => !x.pin).length).toBeGreaterThanOrEqual(9);
  });
  it.each(GENPLAN_IDS)('%s: подписи природы не на корпусах (≥ 600 px)', (zk) => {
    const f = readGenplan(zk)!;
    for (const l of f.labels ?? []) {
      const w = measure(l.text, 13, 500).w / 2;
      for (const st of LABEL_STEPS) {
        const box = { x0: l.xy[0] - w * st, x1: l.xy[0] + w * st, y0: l.xy[1] - 10 * st, y1: l.xy[1] + 4 * st };
        for (const b of f.buildings) expect(polyInBox(b.poly as XY[], boxOfPts(b.poly as XY[]), box), `${l.text} s=${st}`).toBe(0);
      }
    }
  });
  it('плашка у своего корпуса или ровно на нём, не наполовину (r2 P2-6: Д7, Д8 СГ были под плашкой на 36–62 %)', () => {
    // все чужие фигуры — жёсткие препятствия: в тесноте СГ (600–919 px) у Д7 и Д10 места рядом нет — плашка встаёт
    // в центр своего корпуса и читается его подписью; сбоку наполовину — нет
    let centered = 0;
    for (const zk of GENPLAN_IDS) {
      const m = genplanModel(zk);
      const marks = genplanMarks(m);
      for (const b of m.buildings.filter((x) => marks.has(x.id))) {
        const mk = marks.get(b.id)!;
        const p = mk.pill;
        const bb = boxOfPts(b.poly);
        const onCenter =
          !p.lead && p.off[0] === 0 && p.off[1] === 0 && Math.hypot(p.at[0] - (bb.x0 + bb.x1) / 2, p.at[1] - (bb.y0 + bb.y1) / 2) < 1;
        if (onCenter) centered++;
        else
          for (const st of LABEL_STEPS.filter((x) => !mk.pillWide || !WIDE_STEPS.includes(x))) {
            const own = polyInBox(b.poly, bb, markBox(p, st)) / polyArea(b.poly);
            expect(own, `${zk} ${b.short} s=${st}`).toBeLessThan(0.1);
          }
      }
    }
    expect(centered).toBeLessThanOrEqual(3);
  });
  it('≥ 920 px плашка не лежит на своём корпусе: в широком кадре место рядом есть (ревью plans r3 P2-7)', () => {
    let wide = 0;
    for (const zk of GENPLAN_IDS) {
      const m = genplanModel(zk);
      const marks = genplanMarks(m);
      for (const b of m.buildings.filter((x) => marks.has(x.id))) {
        const mk = marks.get(b.id)!;
        if (mk.pillWide) wide++;
        expect(ownShare(b.poly, mk.pillWide ?? mk.pill, WIDE_STEPS), `${zk} ${b.short}`).toBeLessThanOrEqual(0.02);
      }
      const svg = genplanSvg(zk, { mode: 'inline' });
      expect(svg.match(/plan-gp-pl--w/g)?.length ?? 0).toBe([...marks.values()].filter((x) => x.pillWide).length);
    }
    expect(wide).toBeGreaterThanOrEqual(2); // СГ: Д7, Д10
  });
});

describe('статусы генплана: штриховка проданного и брони (40 §40.7.4, 30 §30.3.3; ревью plans r2 P2-2, P2-6)', () => {
  it.each(GENPLAN_IDS)('%s: проданные корпуса и ТХ — под штриховкой, без пина; бронь ТХ — status-warn + штриховка', (zk) => {
    const m = genplanModel(zk);
    const svg = genplanSvg(zk, { mode: 'inline' });
    const sold = m.buildings.filter((b) => b.state === 'sold' && b.kind === 'house');
    const res = m.buildings.flatMap((b) => b.units).filter((u) => u.status === 'reserved' && !u.presale);
    if (sold.length || res.length) {
      expect(svg).toMatch(new RegExp(`<pattern id="gp-${zk}-x"`));
      expect(svg).toContain(`class="plan-gp-hx"`);
    }
    if (sold.length) {
      // пина у проданного нет (ревью plans r1 P1-3), плашка ≥ 600 — «Д6 · продан»
      expect(svg).not.toMatch(/plan-gp-pin plan-gp-k--sold|-xp\)/);
      expect(svg.match(/plan-gp-pl plan-gp-k--sold/g)).toHaveLength(m.buildings.filter((b) => b.state === 'sold').length);
      const file = genplanSvg(zk, { mode: 'file' });
      expect(file).toMatch(/<path d="[^"]+" fill="none" stroke="#A9A497"/);
    }
    if (res.length) expect(svg).toContain('plan-gp-u plan-gp-u--res');
    for (const u of res.filter((x) => x.href))
      expect(svg.match(new RegExp(`<a class="plan-gp-a" href="${u.href}"[^>]*>(.*?)</a>`))?.[1], u.lotId).toContain('plan-gp-u--res');
  });
  it('СГ: Т3-1 в брони — status-warn-bg со штриховкой, не как свободный (эталон D111)', () => {
    const svg = genplanSvg('sg', { mode: 'inline' });
    const a = svg.match(/<a class="plan-gp-a" href="[^"]*t3-1[^"]*"[^>]*>(.*?)<\/a>/)?.[1] ?? '';
    expect(a).toContain('plan-gp-u plan-gp-u--res');
    expect(a).toContain('class="plan-gp-hx"');
  });
});

describe('номера файлов генплана (ревью plans r1 P1-4, P2-5)', () => {
  /** доля круга (cx, cy, r), лежащая в многоугольнике: сетка 25 × 25 */
  const discIn = (cx: number, cy: number, r: number, poly: readonly XY[]) => {
    let [n, hit] = [0, 0];
    for (let i = 0; i <= 24; i++)
      for (let j = 0; j <= 24; j++) {
        const [x, y] = [cx - r + (2 * r * i) / 24, cy - r + (2 * r * j) / 24];
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        n++;
        if (pointInPoly([x, y], poly as XY[])) hit++;
      }
    return hit / n;
  };
  it.each(GENPLAN_IDS)('%s: в превью номера только у непроданных; номер не на чужих фигурах, на своей — только в центре', (zk) => {
    const m = genplanModel(zk);
    const file = genplanSvg(zk, { mode: 'file' });
    const pins = filePins(m);
    expect(pins.every((b) => b.state !== 'sold' && b.state !== 'concept')).toBe(true);
    const texts = [...file.matchAll(/<text[^>]*>([^<]+)</g)].map((x) => x[1] as string).filter((t) => /^[КДТ]\d/.test(t));
    expect(texts.sort()).toEqual(pins.map((b) => b.short).sort());
    // файл корпуса — раскладка в единицах файла (одна ступень), превью — в px на ступенях бокса 288 … 800
    const prev = previewLayout(m);
    const sets = [
      ...genplanFileRefs()
        .filter((x) => x.zk === zk && x.highlight)
        .map((r) => ({
          file: r.file,
          steps: [1],
          ...fileLayout(
            m,
            m.buildings.find((b) => b.id === r.highlight),
          ),
        })),
      { file: `genplan-${zk}`, ...prev },
    ];
    for (const r of sets)
      r.targets.forEach((b, i) => {
        const p = r.placed[i]!;
        for (const st of r.steps) {
          const box = markBox(p, st);
          const [cx, cy] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
          const rad = (Math.min(p.w, p.h) / 2) * st;
          for (const o of m.buildings.filter((x) => x.id !== b.id)) {
            const hit = r.plain
              ? polyInBox(o.poly, boxOfPts(o.poly), box) / ((box.x1 - box.x0) * (box.y1 - box.y0))
              : discIn(cx, cy, rad, o.poly);
            expect(hit, `${r.file}: ${b.short} на ${o.short} s=${st}`).toBeLessThanOrEqual(0.1);
          }
          const centered = !p.lead && p.off[0] === 0 && p.off[1] === 0;
          if (!centered)
            expect(polyInBox(b.poly, boxOfPts(b.poly), box) / polyArea(b.poly), `${r.file}: ${b.short} на своём`).toBeLessThanOrEqual(0.1);
        }
      });
  });
  it.each(GENPLAN_IDS)(
    '%s: превью — окно 4:3, номера в кадре и без наложений на всех ступенях (ревью сайта r1 desktop P1-4: «К6» срезан)',
    (zk) => {
      const m = genplanModel(zk);
      const v = previewView(m.file);
      expect((v.x1 - v.x0) / (v.y1 - v.y0)).toBeCloseTo(PREVIEW_SIZE.w / PREVIEW_SIZE.h, 2);
      const lay = previewLayout(m);
      // номера — без наложений между собой и на север, линейку и въезды
      expect(collisions(lay.placed, lay.steps)).toEqual([]);
      for (const st of lay.steps)
        for (const p of lay.placed)
          for (const q of lay.frame) expect(overlap(markBox(p, st), markBox(q, st)), `s=${st}`).toBeLessThanOrEqual(0.5);
      for (const st of lay.steps)
        for (const p of lay.placed) {
          const b = markBox(p, st);
          expect(b.x0 >= v.x0 - 0.5 && b.y0 >= v.y0 - 0.5 && b.x1 <= v.x1 + 0.5 && b.y1 <= v.y1 + 0.5, `s=${st}`).toBe(true);
        }
      // природа на краю данных продлена до края окна: ни одной вершины между краем данных и краем окна не теряется
      const file = genplanSvg(zk, { mode: 'file' });
      expect(file).toContain(`preserveAspectRatio="none"`);
      expect(file).not.toMatch(/<circle[^>]* r="(?:[3-9]\d|\d{3})/); // пин — 28 px, не десятки единиц файла
    },
  );
  it('СГ: в превью 11 номеров без кругов (25 пинов закрывали план); в центре своего дома — не больше одного', () => {
    const m = genplanModel('sg');
    const { targets, placed, plain } = previewLayout(m);
    expect(targets).toHaveLength(11);
    expect(plain).toBe(true);
    expect(placed.filter((p) => !p.lead && p.off[0] === 0 && p.off[1] === 0).length).toBeLessThanOrEqual(1);
    expect(genplanSvg('sg', { mode: 'file' })).not.toMatch(/<circle/);
  });
  it.each(GENPLAN_IDS)('%s: линейка файла корпуса — в углу без корпусов (ТЗ: «50 м» лежала на К6)', (zk) => {
    const m = genplanModel(zk);
    for (const building of [false, true]) {
      const bar = fileBar(m, building).box;
      for (const b of m.buildings) expect(polyInBox(b.poly, boxOfPts(b.poly), bar), `${zk} ${b.short}`).toBeLessThanOrEqual(0.01);
    }
  });
  it.each(GENPLAN_IDS)('%s: въезд — стрелка внутрь (инлайн и файл), ≥ 600 — подпись «Въезд» (точки больше нет)', (zk) => {
    const f = readGenplan(zk)!;
    const gates = genplanGates(genplanModel(zk));
    expect(gates).toHaveLength(f.entrances?.length ?? 0);
    const svg = genplanSvg(zk, { mode: 'inline' });
    expect(svg.match(/<g class="plan-gp-gate"/g) ?? []).toHaveLength(gates.length);
    expect(svg.match(/>Въезд<\/text>/g) ?? []).toHaveLength(gates.length);
    expect(svg).not.toMatch(/<path class="plan-gp-gate"/);
    // стрелка с древком (ревью plans r2 design P2-4: наконечник без древка — курсор): контур от 0 до GATE_LEN по оси
    if (gates.length) {
      const d = svg.match(/<g class="plan-gp-gate"[^>]*><g class="plan-m"><path d="([^"]+)"/)?.[1] ?? '';
      const xs = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((x) => Number(x[1]));
      expect(Math.min(...xs)).toBe(0);
      expect(Math.max(...xs)).toBe(GATE_LEN);
      expect(xs.length).toBeGreaterThanOrEqual(7);
    }
    for (const g of gates) {
      expect(Math.hypot(g.dir[0], g.dir[1])).toBeCloseTo(1, 5);
      // стрелка смотрит к застройке: ближе к центру корпусов, чем точка въезда
      const c = centroid(genplanModel(zk).buildings.flatMap((b) => b.poly));
      expect(Math.hypot(c[0] - g.at[0] - g.dir[0] * 20, c[1] - g.at[1] - g.dir[1] * 20)).toBeLessThan(
        Math.hypot(c[0] - g.at[0], c[1] - g.at[1]),
      );
    }
  });
});

describe('локация: север и линейка не на линиях карты (ревью plans r2 design P2-6)', () => {
  const ids = LOCATION_IDS.filter((id) => readLocation(id));
  it.each(ids)('%s: блоки севера и линейки (4:3 при --map-s 3,48, 21:9, файл) не на шоссе, ж/д, МКАД и воде', (id) => {
    const f = readLocation(id)!;
    const lines = mapLines(f);
    const hit = (b: { x0: number; x1: number; y0: number; y1: number }) =>
      lines.some((l) => l.slice(1).some((p, i) => segHitsBox([l[i] as XY, p], b))) ||
      (f.water ?? []).some((w) => pointInPoly([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], w as XY[]));
    for (const fr of [
      mapFrame(id, 0, 1000, Math.max(...PIN_STEPS)),
      mapFrame(id, 0, 1000, 1.43, false, WIDE_BAND),
      mapFrame(id, 0, 1000, 1, true),
    ]) {
      expect(hit(fr.bar.box), `${id} линейка`).toBe(false);
      expect(hit(fr.north.box), `${id} север`).toBe(false);
      expect(polyInBox(rectPts(fr.bar.box), fr.bar.box, fr.north.box)).toBe(0);
    }
    // разметка: линейка и север стоят там, куда их поставил mapFrame
    const fr = mapFrame(id, 0, 1000, Math.max(...PIN_STEPS));
    const svg = locationSvg(id, { mode: 'inline' });
    expect(svg).toContain(`<g class="plan-loc-bar" transform="translate(${n1(fr.bar.x0)} ${fr.bar.y})">`);
    expect(svg).toContain(`<g class="plan-loc-ns" transform="translate(${n1(fr.north.x)} ${fr.north.dy})">`);
  });
});

// линии карты через подписи и иконки (ревью plans r3 P1-1): 5 районов × ступени ≥ 600 (кадр 4:3 и полоса бокса от 2
// высот — одна раскладка) и < 600, файл. Исключение — станции на ж/д у шоссе и поликлиника ТЗ между Дмитровским шоссе
// и ж/д (≈ 130 единиц): одно место строки на шесть ступеней (на 600 px строка вдвое длиннее в единицах карты, чем на
// 1200) не уходит от обеих линий — касание на части ступеней; всего не больше 8 пар «подпись × ступень» из 252
describe('локация: шоссе, ж/д и МКАД не режут подписи и иконки (ревью plans r3 P1-1)', () => {
  const ids = LOCATION_IDS.filter((id) => id !== 'portfolio');
  const EXEMPT = new Set(['tz:Поликлиника', 'tz:Железнодорожная станция', 'sg:Железнодорожная станция']);
  let exempt = 0;
  const hits = (lines: XY[][], b: Box) => lines.reduce((n, l) => n + l.slice(1).filter((p, i) => segHitsBox([l[i] as XY, p], b)).length, 0);
  it.each(ids)('%s: подписи ≥ 600 мимо линий; иконки POI < 600, ≥ 600 и в файле — не на линиях', (id) => {
    const f = readLocation(id)!;
    const lines = roadLines(f);
    const lay = locationLayout(id, cat);
    const pins = locationPins(id, cat);
    const file = locationFilePins(id, cat);
    pins.forEach((p, i) => {
      for (const st of LABEL_STEPS) {
        const n = hits(lines, markBox(lay.labels[i]!, st));
        if (EXEMPT.has(`${id}:${p.name}`)) exempt += n;
        else expect(n, `«${p.name}» s=${st}`).toBe(0);
        if (p.kind !== 'zhk') expect(hits(lines, markBox(lay.pins[i]!, st)), `пин «${p.name}» s=${st}`).toBe(0);
      }
      if (p.kind !== 'zhk')
        for (const st of PIN_STEPS) expect(hits(lines, markBox(lay.small[i]!, st)), `пин < 600 «${p.name}» s=${st}`).toBe(0);
      if (p.kind !== 'zhk') for (const st of LOC_STEPS) expect(hits(lines, markBox(file[i]!, st)), `файл: пин «${p.name}» s=${st}`).toBe(0);
    });
    expect(exempt).toBeLessThanOrEqual(8);
  });
  it.each(ids)('%s: подписи шоссе не вплотную к подписям мест (поле 8 px вдоль строки)', (id) => {
    const lay = locationLayout(id, cat);
    for (const st of LABEL_STEPS)
      for (const r of lay.roads) {
        const b = markBox({ ...r, w: r.w + 12, h: r.h + 2 }, st);
        for (const l of lay.labels) expect(overlap(b, markBox(l, st)), `s=${st}`).toBeLessThanOrEqual(0.5);
      }
  });
  it.each(ids)('%s: бокс от 2 высот (T12 21:9, --map-s ≤ 1,43) — пины, подписи мест, север и линейка в полосе', (id) => {
    const lay = locationLayout(id, cat);
    const svg = locationSvg(id, { mode: 'inline' });
    for (const st of LABEL_STEPS.filter((x) => x <= 1.43))
      for (const q of [...lay.pins, ...lay.labels]) {
        const b = markBox(q, st);
        expect(b.y0 >= WIDE_BAND.y0 - 0.5 && b.y1 <= WIDE_BAND.y1 + 0.5 && b.x0 >= -0.5 && b.x1 <= 1000.5, `s=${st} ${b.y0}–${b.y1}`).toBe(
          true,
        );
      }
    const fr = mapFrame(id, 0, 1000, 1.43, false, WIDE_BAND);
    expect(svg).toContain(`<g class="plan-loc-ns plan-loc-w" transform="translate(${n1(fr.north.x)} ${fr.north.dy})">`);
    expect(fr.north.box.y0).toBeGreaterThanOrEqual(WIDE_BAND.y0);
    expect(fr.bar.box.y1).toBeLessThanOrEqual(WIDE_BAND.y1);
  });
  it('location.css: полоса и сдвиг — по WIDE_H и WIDE_CY, режим — от 2 высот', () => {
    const css = readFileSync(fileURLToPath(new URL('../../styles/plans/critical/location.css', import.meta.url)), 'utf8');
    expect(css).toContain(`block-size: ${(750 / WIDE_H) * 100}%;`);
    expect(css).toContain(`translate: -50% calc(-100% * ${WIDE_CY} / 750);`);
    expect(css).toContain('@container plan-map (min-aspect-ratio: 2/1) and (min-height: 358px) {');
  });
});

describe('постройки без продажи (ревью plans r2 design P2-5)', () => {
  it('СЛ: «Флигель с бассейном» — пятно у подписи (инлайн и файл), подпись не заходит на него ≥ 600 px', () => {
    const m = genplanModel('sl');
    const [poly] = structures(m);
    expect(poly).toBeDefined();
    expect(genplanSvg('sl', { mode: 'inline' })).toMatch(/<path class="plan-gp-st" d="M/);
    expect(genplanSvg('sl', { mode: 'file' })).toContain('fill="#E3DFD5" stroke="#7D796E"'); // chalk-200, stone-600
    const l = m.file.labels!.find((x) => x.text === 'Флигель с бассейном')!;
    const w = measure(l.text, 13, 500).w + 8;
    for (const s of LABEL_STEPS) {
      const box = { x0: l.xy[0] - (w * s) / 2, x1: l.xy[0] + (w * s) / 2, y0: l.xy[1] - 14 * s, y1: l.xy[1] + 6 * s };
      expect(polyInBox(poly!, boxOfPts(poly!), box), `s=${s}`).toBeLessThanOrEqual(0.01);
      // и рядом: зазор до подписи не больше двух строк
      expect(l.xy[1] - 14 * s - boxOfPts(poly!).y1).toBeLessThan(40 * s);
    }
    for (const b of m.buildings) expect(polyInBox(b.poly, boxOfPts(b.poly), boxOfPts(poly!))).toBe(0);
  });
});

describe('номер из трёх знаков — капсула (ревью plans r2 design P2-3)', () => {
  it('СГ «Д10»–«Д14»: инлайн — капсула высотой 28, текст + 2 × 6; двухзначные — круг 28', () => {
    const svg = genplanSvg('sg', { mode: 'inline' });
    const m = genplanModel('sg');
    for (const b of m.buildings.filter(hasPin)) {
      const pin = svg.match(
        new RegExp(`<g class="plan-gp-k plan-gp-pin"[^>]*><g class="plan-m">(?:<path[^>]*/>)?(<[^>]+>)<text[^>]*>${b.short}</text>`),
      )?.[1];
      expect(pin, b.short).toBeDefined();
      if (b.short.length < 3) expect(pin).toMatch(/^<circle [^>]*r="14"/);
      else {
        const w = Number(pin?.match(/width="([\d.]+)"/)?.[1]);
        expect(pin).toMatch(/^<rect class="plan-gp-pc" [^>]*height="28" rx="14"/);
        expect(w).toBeGreaterThanOrEqual(measure(b.short, 13, 600).w + 12);
      }
    }
  });
  it('файл корпуса «Д10»: капсула, номер внутри с полем', () => {
    const ref = genplanFileRefs().find(
      (r) => r.zk === 'sg' && genplanModel('sg').buildings.find((b) => b.id === r.highlight)?.short === 'Д10',
    );
    expect(ref).toBeDefined();
    const file = genplanSvg('sg', { mode: 'file', highlight: ref!.highlight! });
    const mk = fileMarks(readGenplan('sg')!, true);
    const rect = file.match(/<rect x="[\d.]+" y="[\d.]+" width="([\d.]+)" height="(\d+)" rx="(\d+)" fill="#2A4535"/);
    expect(rect).not.toBeNull();
    expect(Number(rect![2])).toBe(2 * mk.r);
    expect(Number(rect![1])).toBeGreaterThanOrEqual(measure('Д10', mk.fs, 600).w * 1.07 + 0.9 * mk.fs);
  });
});

describe('файлы генплана читаются в мобильных боксах (ревью plans r2 P1-3)', () => {
  const pxOf = (svg: string, fs: number) => {
    const [, , w, h] = (svg.match(/viewBox="([^"]+)"/)?.[1] ?? '').split(' ').map(Number) as [number, number, number, number];
    return (box: readonly [number, number]) => fs * Math.min(box[0] / w, box[1] / h);
  };
  it.each(GENPLAN_IDS)('%s: номер, «С» и «50 м» ≥ 12 px — превью в px при любой ширине, файл корпуса в 296 × 160', (zk) => {
    const f = readGenplan(zk)!;
    const prev = genplanSvg(zk, { mode: 'file' });
    const sizes = [...prev.matchAll(/font-size="([\d.]+)"/g)].map((x) => Number(x[1]));
    expect(sizes.length).toBeGreaterThan(2);
    for (const fs of sizes) expect(fs).toBeGreaterThanOrEqual(12);
    const ref = genplanFileRefs().find((r) => r.zk === zk && r.highlight);
    if (!ref) return;
    const one = genplanSvg(zk, { mode: 'file', highlight: ref.highlight as string });
    for (const x of one.matchAll(/font-size="([\d.]+)"/g)) expect(pxOf(one, Number(x[1]))(FILE_BOX.building)).toBeGreaterThanOrEqual(12);
    expect(fileMarks(f, true).fs).toBeGreaterThan(fileMarks(f, false).fs - 1);
  });
});

/** CSS зоны: критические файлы и вне 1Э (схема этажа, затухание слоёв, печать) */
const ZONE_CSS = ['critical/plan.css', 'floor.css', 'index.css', 'critical/genplan.css', 'critical/location.css', 'critical/map.css'];
describe('hover — только мышью (30 §30.6; ревью plans r2 P2-2): :hover в CSS зоны — внутри (hover: hover) and (pointer: fine)', () => {
  it.each(ZONE_CSS)('%s', (name) => {
    const css = readFileSync(fileURLToPath(new URL(`../../styles/plans/${name}`, import.meta.url)), 'utf8');
    // вырезать блоки media hover и проверить, что вне них :hover нет
    let rest = css;
    const open = '@media (hover: hover) and (pointer: fine) {';
    for (let i = rest.indexOf(open); i >= 0; i = rest.indexOf(open)) {
      let depth = 0;
      let j = i + open.length - 1;
      for (; j < rest.length; j++) {
        if (rest[j] === '{') depth++;
        else if (rest[j] === '}' && --depth === 0) break;
      }
      rest = rest.slice(0, i) + rest.slice(j + 1);
    }
    expect(rest).not.toMatch(/:hover/);
  });
});

function boxOfPts(p: readonly (readonly number[])[]) {
  return {
    x0: Math.min(...p.map((q) => q[0] as number)),
    x1: Math.max(...p.map((q) => q[0] as number)),
    y0: Math.min(...p.map((q) => q[1] as number)),
    y1: Math.max(...p.map((q) => q[1] as number)),
  };
}

describe('ТЗ: башни на мысу, как на рендерах (ревью сайта r1 desktop P1-4)', () => {
  it('6 корпусов двумя рядами по 3, пятно — башня (стороны ≤ 1 : 1,5), вода — перед рядом у набережной и сбоку', () => {
    const m = genplanModel('tz');
    const side = (p: readonly XY[], i: number) =>
      Math.hypot((p[(i + 1) % p.length] as XY)[0] - (p[i] as XY)[0], (p[(i + 1) % p.length] as XY)[1] - (p[i] as XY)[1]);
    expect(m.buildings).toHaveLength(6);
    for (const b of m.buildings) {
      const [a, c] = [side(b.poly, 0), side(b.poly, 1)];
      expect(Math.max(a, c) / Math.min(a, c), b.short).toBeLessThanOrEqual(1.5);
    }
    // ряды: К1–К3 у воды, К4–К6 — за двором (расстояние до воды больше)
    const water = (readGenplan('tz')!.water ?? []) as XY[][];
    const toWater = (b: (typeof m.buildings)[number]) =>
      Math.min(...water.flatMap((w) => w.map((q) => Math.hypot(q[0] - centroid(b.poly)[0], q[1] - centroid(b.poly)[1]))));
    const near = m.buildings.filter((b) => ['К1', 'К2', 'К3'].includes(b.short));
    const far = m.buildings.filter((b) => ['К4', 'К5', 'К6'].includes(b.short));
    expect(Math.max(...near.map(toWater))).toBeLessThan(Math.min(...far.map(toWater)));
  });
});
