// Правила --budget = пресеты мест lib/images.ts (ревью media r1 perf P1-1, P2-2): у каждого места — все кандидаты
// пресета (кроп или мастер), ширина замера — из ширин пресета, lab-ширина — та, что берёт LH mobile (412 @1,75).
import { describe, expect, it } from 'vitest';
import { IMG, type ImgPreset } from '~/lib/images';
import { mediaMatches } from '../budget.mjs';
import { BUDGET } from './lib.ts';

/** Лаборатория Lighthouse mobile: 412 css px, DPR 1,75 */
const LAB = { vw: 412, dpr: 1.75 };
const presets = IMG as Record<string, ImgPreset>;
/** Лайтбокс T13 — пресет complex (`components/zhk/gallery.ts`), в main — после слияния complex */
const gallery = Object.values(import.meta.glob<{ LIGHTBOX?: ImgPreset }>('/src/components/zhk/gallery.ts', { eager: true }))[0];

/** Значение длины `sizes` при ширине окна vw: px, vw и calc() из + − × ÷ и скобок */
export function lengthAt(len: string, vw: number): number {
  const src = len.trim().replace(/^calc/, '');
  const toks = src.match(/\d+(?:\.\d+)?(?:px|vw)?|[-+*/()]/g) ?? [];
  if (toks.join('') !== src.replace(/\s+/g, '')) throw new Error(`[sizes] не разобрать «${len}»`);
  let i = 0;
  const atom = (): number => {
    const t = toks[i++] ?? '';
    if (t === '(') {
      const v = sum();
      i++; // ')'
      return v;
    }
    const n = Number.parseFloat(t);
    return t.endsWith('vw') ? (n * vw) / 100 : n;
  };
  const prod = (): number => {
    let v = atom();
    while (toks[i] === '*' || toks[i] === '/') v = toks[i++] === '*' ? v * atom() : v / atom();
    return v;
  };
  const sum = (): number => {
    let v = prod();
    while (toks[i] === '+' || toks[i] === '-') v = toks[i++] === '+' ? v + prod() : v - prod();
    return v;
  };
  return sum();
}

/** Слот `sizes` при ширине окна: первое условие, которое выполняется (последнее — без условия) */
export function sizesAt(sizes: string, vw: number): number {
  const parts = sizes.split(/,(?![^(]*\))/).map((p) => p.trim());
  for (const p of parts) {
    const m = /^(\([^()]*\)(?:\s*and\s*\([^()]*\))*)\s+(.+)$/.exec(p);
    if (!m) return lengthAt(p, vw);
    if (mediaMatches(m[1], vw)) return lengthAt(m[2] ?? '', vw);
  }
  throw new Error(`[sizes] нет длины по умолчанию: «${sizes}»`);
}

/** Кандидат srcset, который берёт браузер: наименьшая ширина ≥ нужной (иначе наибольшая) */
const pick = (widths: readonly number[], need: number) => widths.find((w) => w >= need) ?? Math.max(...widths);

describe('правила --budget ⇄ пресеты lib/images.ts', () => {
  const used = new Set(BUDGET.flatMap((r) => r.presets));
  it('каждый пресет IMG — место с правилом (новый пресет core без правила — красный)', () => {
    expect(Object.keys(presets).filter((p) => !used.has(p))).toEqual([]);
  });
  it.each([...used])('%s: кандидаты правил = кропы пресета, ширина замера есть в пресете', (name) => {
    const preset = presets[name];
    expect(preset, name).toBeTruthy();
    const crops = (s: { crop?: string | null }) => s.crop ?? 'мастер';
    const rules = BUDGET.filter((r) => r.presets.includes(name));
    expect(new Set(rules.map(crops))).toEqual(new Set(preset?.sources.map(crops)));
    for (const r of rules) {
      const widths = preset?.sources.filter((s) => crops(s) === crops(r)).flatMap((s) => s.widths) ?? [];
      expect(r.width, `${r.place}: ${r.width}w`).toBeLessThanOrEqual(Math.max(...widths));
      if (preset?.q) expect(r.q, r.place).toBe(preset.q);
    }
  });
  it.each(BUDGET.filter((r) => r.presets.length).map((r) => [r.place, r] as const))('%s: lab-ширина LH 412 @1,75', (_, r) => {
    for (const name of r.presets) {
      const preset = presets[name] as ImgPreset;
      const mob = preset.sources.find((s) => !s.media || mediaMatches(s.media, LAB.vw));
      const lab = mob && (mob.crop ?? null) === r.crop ? pick(mob.widths, sizesAt(preset.sizes, LAB.vw) * LAB.dpr) : 0;
      expect(r.lab ?? 0, `${r.place} · ${name}`).toBe(lab > r.width ? lab : 0);
    }
  });
});

it.skipIf(!gallery?.LIGHTBOX)('лайтбокс T13: q пресета complex = q правила (90 §90.15.3: q42 при превышении)', () => {
  const rule = BUDGET.find((r) => r.place === 'лайтбокс T13');
  expect(gallery?.LIGHTBOX?.q ?? 50, 'LIGHTBOX.q в components/zhk/gallery.ts').toBe(rule?.q);
  expect(gallery?.LIGHTBOX?.sources.map((s) => s.crop ?? 'мастер')).toEqual(['мастер']);
});

describe('sizes', () => {
  it.each([
    ['100vw', 412, 412],
    ['calc(100vw - 32px)', 412, 380],
    ['(min-width:100em) 336px, (min-width:64em) calc((100vw - 152px) / 4), 85vw', 412, 350.2],
    ['(min-width:100em) 336px, (min-width:64em) calc((100vw - 152px) / 4), 85vw', 1440, 322],
    ['(min-width:100em) 269px, 18vw', 412, 74.16],
    ['96px', 1440, 96],
  ])('%s при %d → %d', (s, vw, want) => expect(sizesAt(s, vw)).toBeCloseTo(want, 2));
  it('мусор — ошибка', () => expect(() => lengthAt('min(100vw, 3rem)', 412)).toThrow(/не разобрать/));
});
