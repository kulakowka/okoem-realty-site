// Правила --budget = пресеты мест (ревью media r1 perf P1-1, P2-2; r1 10.11 P2-1; r3 P2-1): у каждого места — все
// кандидаты пресета (кроп или мастер), ширина замера и q — из пресета, lab-ширина — та, что берёт LH mobile (412 @1,75).
// Пресеты — `IMG` core и пресеты зон (complex — `components/zhk/{gallery,presets}.ts`, content —
// `components/content/images.ts`, convert — `components/forms/office-img.ts`): модуль зоны появится в ветке после
// слияния — до того его проверки пропускаются. Модули берутся в рантайме, не `import.meta.glob`: итог glob залипает
// в кеше трансформов vitest и не видит файл, появившийся позже (ревью r2 perf P2-1).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { IMG, manifest, type ImgPreset } from '~/lib/images';
import { mediaMatches } from '../budget.mjs';
import { BUDGET, type BudgetRule } from './lib.ts';

/** Лаборатория Lighthouse mobile: 412 css px, DPR 1,75 */
const LAB = { vw: 412, dpr: 1.75 };

type Span = { desk: 1 | 2 | 3; tab: 1 | 2 };
type Gallery = {
  LIGHTBOX?: ImgPreset;
  stripPreset?: (m: typeof manifest, id: string) => ImgPreset;
  gridPreset?: (m: typeof manifest, id: string, q?: number, span?: Span) => ImgPreset;
};
/** Пресеты мест complex по ширине колонки: стройка (B08, T11, LCP T11 — q45), вид B02, ZhkCard list */
type ZhkPresets = Partial<Record<'BUILD_WIDE' | 'BUILD_LCP' | 'BUILD_HALF' | 'VIEW' | 'ZHK_LIST', ImgPreset>>;
type Content = {
  NEWS_TILE?: ImgPreset;
  NEWS_LEAD?: ImgPreset;
  ARTICLE_FRAME?: ImgPreset;
  articleCover?: (id: string) => ImgPreset;
};
type Office = { OFFICE_IMG?: Record<string, ImgPreset> };
const SITE = fileURLToPath(new URL('../../', import.meta.url));
/** Модули зон, как их видит тест: путь от корня site/ */
const ZONE_FILES = {
  gallery: 'src/components/zhk/gallery.ts',
  zhkPresets: 'src/components/zhk/presets.ts',
  content: 'src/components/content/images.ts',
  office: 'src/components/forms/office-img.ts',
} as const;
type ZoneFile = keyof typeof ZONE_FILES;
/** Модуль зоны, если файл есть в ветке; импорт — от корня проекта vite (`/src/…`) */
async function zoneModule<T>(rel: string): Promise<T | undefined> {
  return existsSync(SITE + rel) ? ((await import(/* @vite-ignore */ `/${rel}`)) as T) : undefined;
}
const complex = await zoneModule<Gallery>(ZONE_FILES.gallery);
const zhk = await zoneModule<ZhkPresets>(ZONE_FILES.zhkPresets);
const content = await zoneModule<Content>(ZONE_FILES.content);
const office = await zoneModule<Office>(ZONE_FILES.office);

/** Пресеты зон по имени (`ImgPreset.name`) → модуль-владелец: имя правила без пресета — ждёт этот модуль */
const ZONE_PRESETS: Record<string, ZoneFile> = {
  lightbox: 'gallery',
  galleryGrid: 'gallery',
  newsTile: 'content',
  newsLead: 'content',
  articleFrame: 'content',
  articleCover: 'content',
  officeBand: 'office',
  officeCard: 'office',
};
/** Зона-владелец модуля — для `awaits` правила */
const ZONE_OF: Record<ZoneFile, string> = { gallery: 'complex', zhkPresets: 'complex', content: 'content', office: 'convert' };
const loaded: Record<ZoneFile, boolean> = { gallery: !!complex, zhkPresets: !!zhk, content: !!content, office: !!office };

/** Образцы пресета: сам пресет и вид кадра (у пресетов по id — по одному кадру каждого вида, `span` 1–3) */
interface Sample {
  preset: ImgPreset;
  kind?: string;
  id?: string;
}
const masters = Object.entries(manifest).filter(([k]) => !k.includes('~'));
const firstOf = (kind: string) => masters.find(([, f]) => f.kind === kind)?.[0];
const GALLERY_KINDS = ['ext', 'aer', 'yard', 'lobby', 'amen', 'th', 'roof', 'det', 'int', 'fin', 'view'];
const SPANS: Span[] = [
  { desk: 1, tab: 1 },
  { desk: 2, tab: 2 },
  { desk: 3, tab: 1 },
];
const coverIds = masters.filter(([k]) => manifest[`${k}~16x9`] || manifest[`${k}~4x3`]).map(([k]) => k);
/** Вид кадра пресетов complex по месту: стройка, вид, карточка ЖК */
const ZHK_KIND: Record<keyof ZhkPresets, string> = {
  BUILD_WIDE: 'build',
  BUILD_LCP: 'build',
  BUILD_HALF: 'build',
  VIEW: 'view',
  ZHK_LIST: 'ext',
};

function samples(): Map<string, Sample[]> {
  const out = new Map<string, Sample[]>();
  const add = (s: Sample) => out.set(s.preset.name, [...(out.get(s.preset.name) ?? []), s]);
  for (const p of Object.values(IMG) as ImgPreset[]) add({ preset: p });
  if (complex?.LIGHTBOX) add({ preset: complex.LIGHTBOX });
  for (const kind of GALLERY_KINDS) {
    const id = firstOf(kind);
    if (!id) continue;
    if (complex?.stripPreset) add({ preset: complex.stripPreset(manifest, id), kind, id });
    for (const span of SPANS) if (complex?.gridPreset) add({ preset: complex.gridPreset(manifest, id, undefined, span), kind, id });
  }
  for (const [k, kind] of Object.entries(ZHK_KIND)) {
    const p = zhk?.[k as keyof ZhkPresets];
    if (p) add({ preset: p, kind });
  }
  for (const p of [content?.NEWS_TILE, content?.NEWS_LEAD, content?.ARTICLE_FRAME]) if (p) add({ preset: p });
  if (content?.articleCover) for (const id of coverIds.filter((k) => manifest[`${k}~16x9`])) add({ preset: content.articleCover(id), id });
  for (const p of Object.values(office?.OFFICE_IMG ?? {})) add({ preset: p, kind: 'gen', id: 'G-OFFICE' });
  return out;
}
const SAMPLES = samples();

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
const cropOf = (s: { crop?: string | null }) => s.crop ?? 'мастер';
const qOf = (p: ImgPreset) => p.q ?? 50;
/** Образец под правилом: вид кадра и кадр (`frames`) */
const appliesTo = (r: BudgetRule, x: Pick<Sample, 'kind' | 'id'>) =>
  (!x.kind || r.kinds === '*' || r.kinds.includes(x.kind)) && (!r.frames || !x.id || r.frames.includes(x.id));
/** Ширина, которую LH mobile берёт у пресета, если источник мобайла — кроп правила (иначе 0) */
function labOf(p: ImgPreset, r: BudgetRule): number {
  const mob = p.sources.find((s) => !s.media || mediaMatches(s.media, LAB.vw));
  return mob && cropOf(mob) === cropOf(r) ? pick(mob.widths, sizesAt(p.sizes, LAB.vw) * LAB.dpr) : 0;
}
const allLoaded = Object.values(loaded).every(Boolean);

describe('правила --budget ⇄ пресеты мест', () => {
  const used = new Set(BUDGET.flatMap((r) => r.presets));
  // сторож: модуль зоны есть в ветке — тест его видит (иначе сверки ниже молча пропускаются)
  it.each(Object.entries(ZONE_FILES))('модуль %s (%s) виден тесту, если файл есть', (key, rel) => {
    expect(loaded[key as ZoneFile], `${rel}: файл есть, модуль не загружен`).toBe(existsSync(SITE + rel));
  });
  it('каждый пресет IMG — место с правилом (новый пресет core без правила — красный)', () => {
    expect(Object.keys(IMG).filter((p) => !used.has(p))).toEqual([]);
  });
  it('имя пресета в правиле — из IMG или пресет зоны, чей модуль ещё не в ветке', () => {
    const unknown = [...used].filter((n) => !SAMPLES.has(n) && (!ZONE_PRESETS[n] || loaded[ZONE_PRESETS[n]]));
    expect(unknown).toEqual([]);
  });
  it('у правила upTo ≥ контрольной ширины, lab — больше неё', () => {
    for (const r of BUDGET) {
      expect(r.upTo, r.place).toBeGreaterThanOrEqual(r.width);
      if (r.lab) expect(r.lab, r.place).toBeGreaterThan(r.width);
    }
  });

  // ширина замера — не шире самого широкого образца с этим кропом и q (плитка на 1 колонку — 1080w, на 2–3 — 1440w);
  // q — у каждого источника образца есть правило его кропа с q пресета: LCP q45 и q50 под одним именем — два места
  // (complex `BUILD_LCP` — `construction` q45, ревью r3 perf P2-1)
  it.each([...used].filter((n) => SAMPLES.has(n)))('%s: ширина замера и q — из пресета', (name) => {
    for (const r of BUDGET.filter((x) => x.presets.includes(name))) {
      const hits = (SAMPLES.get(name) ?? []).filter((x) => appliesTo(r, x) && qOf(x.preset) === r.q);
      const widths = hits.flatMap((x) => x.preset.sources.filter((s) => cropOf(s) === cropOf(r)).flatMap((s) => s.widths));
      if (!widths.length) continue; // кроп правила у образцов с этим q не берётся (вид — win-*, прочие — без)
      expect(r.width, `${r.place}: ${r.width}w`).toBeLessThanOrEqual(Math.max(...widths));
    }
    const holes: string[] = [];
    for (const x of SAMPLES.get(name) ?? [])
      for (const s of x.preset.sources)
        if (!BUDGET.some((r) => r.presets.includes(name) && cropOf(r) === cropOf(s) && appliesTo(r, x) && r.q === qOf(x.preset)))
          holes.push(`${x.id ?? x.kind ?? name} ~${cropOf(s)} q${qOf(x.preset)}`);
    expect([...new Set(holes)]).toEqual([]);
  });

  // обратная сверка (правило без места — устарело) — когда в ветке все пресеты: `gallery` complex даёт виду win-*;
  // правило с `awaits` — кроп, который зона ещё не взяла (просьба media): его предел меряется заранее
  it.skipIf(!allLoaded)('кроп каждого правила берёт хотя бы один образец его пресетов', () => {
    const stale = BUDGET.filter(
      (r) =>
        r.presets.length &&
        !r.awaits &&
        !r.presets.some((n) => (SAMPLES.get(n) ?? []).some((x) => x.preset.sources.some((s) => cropOf(s) === cropOf(r)))),
    );
    expect(stale.map((r) => r.place)).toEqual([]);
  });
  it.each(BUDGET.filter((r) => r.awaits).map((r) => [r.place, r.crop, r] as const))(
    '%s ~%s ждёт зону: когда её пресет берёт кроп — awaits снять',
    (_, __, r) => {
      const zoneLoaded = Object.entries(ZONE_OF).every(([f, z]) => z !== r.awaits || loaded[f as ZoneFile]);
      const taken = r.presets.some((n) => (SAMPLES.get(n) ?? []).some((x) => x.preset.sources.some((s) => cropOf(s) === cropOf(r))));
      expect(zoneLoaded && taken, `${r.place} ~${r.crop}: пресет зоны ${r.awaits} уже берёт кроп`).toBe(false);
    },
  );

  // каждая пара (кроп, наибольшая ширина) любого образца — под правилом своего вида кадра с upTo не меньше (r1 P2-1)
  it.each([...SAMPLES.keys()])('%s: у каждой пары (кроп, наибольшая ширина) — правило', (name) => {
    const holes: string[] = [];
    for (const x of SAMPLES.get(name) ?? [])
      for (const s of x.preset.sources) {
        const max = Math.max(...s.widths);
        const ok = BUDGET.some((r) => r.presets.includes(name) && cropOf(r) === cropOf(s) && appliesTo(r, x) && r.upTo >= max);
        if (!ok) holes.push(`${x.id ?? name} ~${cropOf(s)} ${max}w`);
      }
    expect([...new Set(holes)]).toEqual([]);
  });

  it.each(BUDGET.filter((r) => r.presets.some((n) => SAMPLES.has(n))).map((r) => [r.place, r.crop, r] as const))(
    '%s ~%s: lab-ширина LH 412 @1,75 — наибольшая по пресетам места с его q',
    (_, __, r) => {
      let lab = 0;
      let seen = false; // кроп правила есть хотя бы у одного образца (win-* ленты — только у пресета complex)
      for (const name of r.presets)
        for (const x of SAMPLES.get(name) ?? [])
          if (appliesTo(r, x) && qOf(x.preset) === r.q && x.preset.sources.some((s) => cropOf(s) === cropOf(r))) {
            seen = true;
            lab = Math.max(lab, labOf(x.preset, r));
          }
      if (seen) expect(r.lab ?? 0, r.place).toBe(lab > r.width ? lab : 0);
    },
  );
});

describe('пресеты зон', () => {
  it.skipIf(!complex?.LIGHTBOX)('лайтбокс T13: q пресета complex = q правила (90 §90.15.3: q42 при превышении)', () => {
    const rule = BUDGET.find((r) => r.place === 'лайтбокс T13');
    expect(complex?.LIGHTBOX?.q ?? 50, 'LIGHTBOX.q в components/zhk/gallery.ts').toBe(rule?.q);
    expect(complex?.LIGHTBOX?.sources.map(cropOf)).toEqual(['мастер']);
  });
  it.skipIf(!complex?.gridPreset)('сетка T13: крупные плитки и панорама (1080–1440w) — правило с пределом, который ждёт ядро', () => {
    const big = BUDGET.filter((r) => r.presets.includes('galleryGrid') && r.upTo >= 1440);
    expect(big.map((r) => [r.crop, r.pending ?? r.place])).toEqual([
      ['win-21x9', 'вид'], // панорама вида = вид T12 1440w (90 §90.15.3)
      ['3x2', 'core'],
      ['21x9', 'core'],
      ['win-3x2', 'core'],
    ]);
  });
  it.skipIf(!content?.NEWS_TILE)('плитка ленты newsTile: строка 96 × 72 < 37.5em и плитка 4:3 шире (30 §30.9.3)', () => {
    const rules = BUDGET.filter((r) => r.presets.includes('newsTile'));
    expect(rules.map((r) => [r.crop, r.width])).toEqual([
      ['4x3', 540],
      ['4x3', 240],
    ]);
    expect(sizesAt(content?.NEWS_TILE?.sizes ?? '', 360)).toBe(96);
  });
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
