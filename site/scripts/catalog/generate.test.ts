// Генератор (10 §10.10, SPEC §6.6): повтор — тот же sha256, файлы = git, ёмкость, снимки штук и статусов.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDINGS, FLOOR_TEMPLATES, LAYOUTS, UNITS_PER_BUILDING } from '../../src/data/catalog.config.ts';
import { ApartmentLot, CommercialLot, TownhouseLot, type LotInput } from '../../src/types/catalog.ts';
import { assertCapacity, floorsOf, generate, largestRemainder } from './generator.ts';
import { CATALOG_DIR, loadInputs } from './inputs.ts';
import { hash32, mulberry32, rng } from './rng.mjs';

const input = loadInputs();
const a = generate(input);
const all = Object.values(a.lots).flat();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const cfg = { layouts: LAYOUTS, templates: FLOOR_TEMPLATES, buildings: BUILDINGS };

describe('rng', () => {
  it('FNV-1a и mulberry32 — эталонные значения', () => {
    expect(hash32('')).toBe(0x811c9dc5);
    expect(hash32('a')).toBe(0xe40c292c);
    const r = mulberry32(1);
    expect([r(), r()].map((x) => x.toFixed(10))).toEqual(['0.6270739406', '0.0027357212']);
    expect(rng('x')()).toBe(rng('x')());
  });
});

describe('generate', () => {
  it('два прогона — один sha256, файлы совпадают с src/data/catalog побайтно', () => {
    const b = generate(loadInputs());
    for (const [f, s] of Object.entries(a.files)) {
      expect(sha(b.files[f] ?? '')).toBe(sha(s));
      expect(readFileSync(CATALOG_DIR + f, 'utf8'), `${f} устарел: node scripts/catalog/generate.mjs`).toBe(s);
    }
    expect(a.manifest.files['tz.json']).toBe(sha(a.files['tz.json'] ?? ''));
  });

  it('ёмкость: размещение, placement, квартир в корпусе, доли ± 2 п. п., 50 FloorPlan', () => {
    expect(assertCapacity(cfg, input.root)).toEqual([]);
  });

  it('этажи секции: first, typ, sb (ТЗ), top, roof (ВЛ)', () => {
    const t = (id: string) => FLOOR_TEMPLATES.find((x) => x.id === id) ?? FLOOR_TEMPLATES[0]!;
    expect(floorsOf(t('tz-d'), 7).map(([k, f]) => `${k}${f}`)).toEqual(['first1', 'typ2', 'typ3', 'typ4', 'typ5', 'sb6', 'top7']);
    expect(floorsOf(t('vl-a'), 4).map(([k, f]) => `${k}${f}`)).toEqual(['first1', 'typ2', 'typ3', 'top4', 'roof5']);
  });

  it('1 900 квартир + 58 ТХ + 26 помещений; квартир в корпусах = §10.5', () => {
    expect(all.filter((l) => l.kind === 'apartment')).toHaveLength(1900);
    expect(all.filter((l) => l.kind === 'townhouse')).toHaveLength(58);
    expect(all.filter((l) => l.kind === 'commercial')).toHaveLength(26);
    expect(all.filter((l) => l.kind === 'commercial' && l.status === 'free')).toHaveLength(19);
    const per: Record<string, number> = {};
    for (const l of all) if (l.kind === 'apartment') per[l.buildingId] = (per[l.buildingId] ?? 0) + 1;
    expect(per).toEqual(UNITS_PER_BUILDING);
  });

  it('штуки планировок — снимок §10.6 (vl — vl-1 + vl-2)', () => {
    const n: Record<string, number> = {};
    for (const l of all)
      if (l.kind !== 'commercial') n[`${l.id.slice(0, 2)} ${l.layoutId}`] = (n[`${l.id.slice(0, 2)} ${l.layoutId}`] ?? 0) + 1;
    expect(n).toEqual({
      'oy L01': 66, 'tz L02': 31, 'oy L03': 82, 'tz L03': 48, 'oy L04': 118, 'tz L04': 83, 'oy L05': 66, 'tz L05': 65,
      'oy L06': 118, 'tz L06': 72, 'oy L07': 66, 'oy L08': 52, 'tz L08': 62, 'oy L09': 26, 'tz L09': 26, 'oy L10': 12,
      'tz L10': 32, 'oy L11': 12, 'oy L12': 22, 'tz L13': 51, 'tz L14': 61, 'tz L15': 45, 'tz L16': 24, 'tz L17': 12,
      'sg L18': 60, 'sg L19': 128, 'sg L20': 48, 'sg L21': 46, 'sg L22': 52, 'sg L23': 56, 'sg L24': 38, 'sl L25': 10,
      'sl L26': 26, 'sl L27': 20, 'sl L28': 10, 'sl L29': 3, 'sl L30': 3, 'vl L31': 40, 'vl L32': 12, 'vl L33': 40,
      'vl L34': 14, 'vl L35': 24, 'vl L36': 8, 'vl L37': 4, 'vl L38': 4, 'vl L39': 2, 'sg T01': 24, 'sg T02': 12,
      'vl T03': 14, 'vl T04': 8,
    }); // prettier-ignore
  });

  it('статусы по очередям — снимок 02 §8 (free/reserved/closed/sold)', () => {
    const c = a.manifest.counts;
    const f = (k: string) => [c[k]?.free, c[k]?.reserved, c[k]?.closed, c[k]?.sold].join('/');
    expect(Object.fromEntries(Object.keys(c).map((k) => [k, f(k)]))).toEqual({
      'oy-1': '140/9/10/141', 'oy-1:commercial': '5/0/0/1', 'oy-2': '232/10/48/50', 'oy-2:commercial': '5/0/0/1',
      'sg-1': '3/1/0/212', 'sg-2': '8/2/0/202', 'sg-2:th': '2/1/0/33', 'sl-1': '6/2/0/64',
      'tz-1': '82/9/15/192', 'tz-1:commercial': '6/0/0/2', 'tz-2': '154/9/31/120', 'tz-2:commercial': '3/0/0/3',
      'vl-1': '90/0/0/0', 'vl-1:th': '12/0/0/0', 'vl-2': '0/0/58/0', 'vl-2:th': '0/0/10/0',
    }); // prettier-ignore
  });

  it('ключи лота — в порядке схемы, схема .strict() принимает каждый лот', () => {
    const shape = { apartment: ApartmentLot, townhouse: TownhouseLot, commercial: CommercialLot };
    for (const l of all) {
      const order = Object.keys(shape[l.kind].shape).filter((k) => k in l);
      expect(Object.keys(l), l.id).toEqual(order);
    }
  });

  it('статус и дата: statusDate ≤ anchor, бронь — не старше 72 ч, presale и concept — anchor', () => {
    for (const l of all) {
      expect(l.statusDate <= '2026-11-01', l.id).toBe(true);
      if (l.status === 'reserved') expect(l.statusDate >= '2026-10-29', l.id).toBe(true);
      if (l.phaseId.startsWith('vl-')) expect(l.statusDate).toBe('2026-11-01');
    }
  });

  it('акция tz-terrasy-5 — 34 лота ТЗ с террасой, min ppm после скидки 316 900; vl-pervye-20 до старта не действует', () => {
    const promo = all.filter((l) => l.promoIds.length);
    expect(promo).toHaveLength(34);
    expect(promo.every((l) => l.promoIds[0] === 'tz-terrasy-5' && l.priceOld! > l.price && l.id.startsWith('tz-'))).toBe(true);
    expect(Math.min(...promo.map((l) => l.ppm))).toBe(316_900);
  });

  it('пример строки 10 §10.14: oy-k1-26 — L03, эт. 5, 43,9 м², 13 657 290 ₽, овраг 1,5 км, 120°, 6,5 ч (фасад T 115°)', () => {
    const l = all.find((x) => x.id === 'oy-k1-26');
    expect(l).toMatchObject({ layoutId: 'L03', floor: 5, area: 43.9, price: 13_657_290, ppm: 311_100 });
    expect(l?.kind === 'apartment' && l.view).toEqual({
      side: 'ravine',
      band: 'mid',
      horizonKm: 1.5,
      openSectorDeg: 120,
      sunHoursMarch: 6.5,
      note: null,
    });
  });

  it('удаление корпуса не меняет площадь, базовую цену и номер чужих лотов', () => {
    const cut = generate({ ...input, config: { ...cfg, buildings: BUILDINGS.filter((b) => b.id !== 'tz-k6') }, strict: false });
    const key = (l: LotInput) => `${l.area}:${l.priceOld ?? l.price}:${l.number}`;
    const before = new Map(all.map((l) => [l.id, key(l)]));
    const rest = Object.values(cut.lots).flat();
    expect(rest.some((l) => l.buildingId === 'tz-k6')).toBe(false);
    for (const l of rest) if (l.kind !== 'commercial') expect(key(l), l.id).toBe(before.get(l.id));
  });

  it('D137 п. 5: L06BL в tz-a…c — у L06 новые вид и цена, статусы — по раскладке продаж (statusAs): номера и URL те же', () => {
    // прототип: L06TR без statusAs — как до исправления угла
    const proto = FLOOR_TEMPLATES.map(({ statusAs, ...t }) => (statusAs ? { ...t, ...statusAs } : t));
    expect(proto.filter((t) => /^tz-[abc]$/.test(t.id)).every((t) => /L06TR/.test(t.typ) && !/L06BL/.test(t.typ))).toBe(true);
    const was = Object.values(generate({ ...input, config: { ...cfg, templates: proto } }).lots).flat();
    const now = new Map(all.map((l) => [l.id, l]));
    expect(was.map((l) => l.id)).toEqual(all.map((l) => l.id));
    const changed = was.filter((l) => JSON.stringify(l) !== JSON.stringify(now.get(l.id)));
    // меняются только 54 лота L06 корпусов 1–4 — вид, стороны, цена; статус, дата статуса, акции, номер — у всех те же
    type Apt = Extract<LotInput, { kind: 'apartment' }>;
    const l06 = was.filter((l): l is Apt => l.kind === 'apartment' && l.layoutId === 'L06' && /^tz-k[1-4]-/.test(l.id));
    const apt = (id: string) => now.get(id) as Apt;
    expect(l06).toHaveLength(54);
    expect(changed.map((l) => l.id).sort()).toEqual(l06.map((l) => l.id).sort());
    for (const l of was) {
      const n = now.get(l.id)!;
      expect([n.status, n.statusDate, n.number, n.promoIds.join()], l.id).toEqual([l.status, l.statusDate, l.number, l.promoIds.join()]);
    }
    for (const l of l06) expect(apt(l.id).at, l.id).toBe('BL');
    expect(l06.every((l) => l.price !== apt(l.id).price && l.view.side !== apt(l.id).view.side)).toBe(true);
    const ppm = l06.reduce((s, l) => s + now.get(l.id)!.ppm / l.ppm - 1, 0) / l06.length;
    expect(ppm).toBeCloseTo(-0.0345, 3); // все 54 — во двор (были вода и лес)
    // без statusAs score вида переставил бы статусы в группах евро-3 ТЗ: 77 лотов другие (54 L06 + 23 только статусом —
    // их и считал D137 «у 77 лотов, ppm −2,4 %»), 44 статуса, эталон T08 tz-k4-118 — закрыт
    const bare = Object.values(generate({ ...input, config: { ...cfg, templates: FLOOR_TEMPLATES.map(({ statusAs: _, ...t }) => t) } }).lots).flat(); // prettier-ignore
    const naive = was.filter((l, i) => JSON.stringify(l) !== JSON.stringify(bare[i]));
    expect(naive).toHaveLength(77);
    expect(naive.reduce((s, l, _, xs) => s + (bare.find((b) => b.id === l.id)!.ppm / l.ppm - 1) / xs.length, 0)).toBeCloseTo(-0.0242, 3);
    expect(bare.filter((l) => l.status !== now.get(l.id)!.status).length).toBe(44);
    expect(bare.find((l) => l.id === 'tz-k4-118')!.status).toBe('closed');
    // statusAs с другой планировкой по pos — ошибка шаблона
    const broken = FLOOR_TEMPLATES.map((t) => (t.id === 'tz-a' ? { ...t, statusAs: { typ: 'L04TL L03T L09TR L14TB L08B L05B' } } : t));
    expect(() => generate({ ...input, config: { ...cfg, templates: broken } })).toThrow(/statusAs\.typ/);
  });

  it('наибольший остаток: сумма = квота, равенство — порядок групп', () => {
    const r = largestRemainder(10, [['a', 1], ['b', 1], ['c', 1]]); // prettier-ignore
    expect([...r.values()]).toEqual([4, 3, 3]);
    expect([...largestRemainder(0, [['a', 5]]).values()]).toEqual([0]);
  });
});
