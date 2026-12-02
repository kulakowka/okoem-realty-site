// Контракт src/data/media-manifest.json (§7.3 А5, D95, 90 §90.15): поля, имена, кропы = шот-лист, порядок, tier A.
// Только JSON: мастера в других worktree — симлинк на main (их sha256 проверяет import-media --check).
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  altPrefix,
  boxOfRecord,
  cropsOf,
  masterId,
  masterSrc,
  needsSky,
  ogVolumes,
  PLACE_RULE,
  PLACES,
  placeIssues,
  recipeOf,
  recordsOf,
  SKIP_KINDS,
  skyTopRow,
  sortManifest,
  stepOf,
  suffixOf,
  volumeIssues,
  type FactFrame,
  type ShotItem,
  type SiteManifest,
  type Zhk,
} from './lib.ts';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const site = JSON.parse(read('../../src/data/media-manifest.json')) as SiteManifest;
const shots = JSON.parse(read('../../../docs/spec/media-shotlist.json')) as ShotItem[];
const slugs = Object.fromEntries(
  (parse(read('../../src/data/projects.yaml')) as { projects: { id: Zhk; slug: string }[] }).projects.map((p) => [p.id, p.slug]),
) as Record<Zhk, string>;
const frames = Object.keys(site).filter((k) => !k.includes('~'));
/** Паспорта кадров (media/manifest.json): объёмы и фокусы кропов */
const passports = new Map(
  (JSON.parse(read('../../../media/manifest.json')) as { frames: FactFrame[] }).frames.map((f) => [f.id, f] as const),
);
const FIELDS = ['ai', 'alt', 'caption', 'dominant', 'focus', 'h', 'horizonY', 'kind', 'placeholder', 'sha256', 'src', 'w', 'zhk'];

describe('media-manifest.json', () => {
  it('ключи и поля по алфавиту (повтор импорта — тот же sha256)', () => {
    expect(JSON.stringify(sortManifest(site))).toBe(JSON.stringify(site));
  });
  it('каждая запись — ровно поля канона, ИИ, без плейсхолдеров', () => {
    for (const [k, r] of Object.entries(site)) {
      expect(Object.keys(r), k).toEqual(FIELDS);
      expect(r.ai, k).toBe(true);
      expect(r.placeholder, k).toBe(false);
      expect(r.sha256, k).toMatch(/^[0-9a-f]{64}$/);
      expect(r.dominant, k).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('все позиции tier A шот-листа в манифесте (кроме видео V1 — ждёт решения)', () => {
    const missing = shots.filter((s) => s.tier === 'A' && !SKIP_KINDS.has(s.kind) && !site[s.id]).map((s) => s.id);
    expect(missing).toEqual([]);
    for (const id of frames)
      expect(
        shots.some((s) => s.id === id),
        id,
      ).toBe(true);
  });
  it('мастер — по имени 90 §90.15.1, ≤ 2560, alt с префиксом D80 и ≤ 125', () => {
    for (const id of frames) {
      const r = site[id]!;
      expect(r.src, id).toBe(masterSrc(id, r.zhk, slugs));
      expect(Math.max(r.w, r.h), id).toBeLessThanOrEqual(2560);
      expect(r.alt.startsWith(altPrefix(r.kind)), id).toBe(true);
      expect(r.alt.length, id).toBeLessThanOrEqual(125);
    }
  });
  it('кропы = шот-лист ∪ паспорт ∪ форма мастера; запись = бокс и фокус от мастера', () => {
    for (const id of frames) {
      const r = site[id]!;
      const s = shots.find((x) => x.id === id)!;
      const p = passports.get(id);
      const crops = [...new Set([...s.crops, ...(p?.crops ?? [])])];
      const keys = Object.keys(site).filter((k) => masterId(k) === id && k !== id);
      expect(keys.map(suffixOf).sort(), id).toEqual(cropsOf({ id, crops }, r.w, r.h).sort());
      const recipes = Object.fromEntries(keys.map((k) => [suffixOf(k), recipeOf(site[k]!.src)]));
      const passport = {
        volumes: p?.volumes,
        cropFocus: p?.cropFocus,
        cropZoom: p?.cropZoom,
        ogRetouch: p?.ogRetouch,
        importRetouch: p?.importRetouch,
      };
      for (const [k, want] of recordsOf({ ...s, ...r, id, crops, ...passport }, r, recipes)) expect(site[k], k).toEqual(want);
    }
  });
  it('объёмы паспорта: главный корпус — в каждом кропе целиком, у края — не обрубки (ревью r1 P1-1, P2-1)', () => {
    const withVolumes = frames.filter((id) => passports.get(id)?.volumes);
    expect(withVolumes.length).toBeGreaterThanOrEqual(10); // EXT и YARD × 5 ЖК
    for (const id of withVolumes) {
      const m = site[id]!;
      for (const k of Object.keys(site).filter((x) => masterId(x) === id && x !== id)) {
        const s = suffixOf(k)!;
        if (s.startsWith('win-')) continue;
        const b = boxOfRecord(m, s, site[k]!);
        const main = passports.get(id)?.volumes?.main;
        if (main) expect([b.x <= main[0] * m.w, b.x + b.w >= main[1] * m.w], `${k}: bbox главного объёма внутри`).toEqual([true, true]);
        const v = passports.get(id)!.volumes!;
        expect(volumeIssues(m.w, b, s === 'og' ? ogVolumes(v, passports.get(id)?.ogRetouch)! : v), k).toEqual([]);
      }
    }
  });
  it('места hero и окно OG: кровля ниже шапки и верхних 22 %, дом правее плиты T03 (ревью r1 10.11 P2-1, P2-2; r2 P1-1, P2-1)', () => {
    const ext = frames.filter((id) => site[id]!.kind === 'ext');
    expect(ext).toHaveLength(5);
    for (const id of ext) {
      const m = site[id]!;
      const p = passports.get(id);
      const v = p?.volumes;
      expect(v?.top, `${id}: верх главного объёма в паспорте`).toBeTypeOf('number');
      for (const s of ['m115', '3x2', '21x9', 'og'] as const) {
        const r = site[`${id}~${s}`]!;
        const pv = s === 'og' ? ogVolumes(v, p?.ogRetouch)! : v!;
        expect(placeIssues(s, m.w, m.h, boxOfRecord(m, s, r), pv, r.focus, id), `${id}~${s}`).toEqual([]);
      }
      expect(placeIssues(null, m.w, m.h, { x: 0, y: 0, w: m.w, h: m.h }, v!, m.focus, id), `${id}: мастер T01`).toEqual([]);
    }
  });
  // Пересчёт независимо от решателя: кровля в px от верха бокса браузера при object-position по фокусу записи и по шагу
  // шаблона (25 %); бокс — `clamp(13rem, 50svh − 52px, 87vw)` при svh Safari, не окна Playwright
  it.each([
    [390, 280, 'iPhone 14, Safari: svh 664'],
    [375, 222, 'iPhone SE, Safari: svh 548'],
    [320, 232, '320 × 568'],
  ])('< 37.5em, бокс %d × %d (%s): кровля ниже шапки 56 и верхних 22 % с полем', (w, h) => {
    for (const id of frames.filter((x) => site[x]!.kind === 'ext')) {
      const m = site[id]!;
      const r = site[`${id}~m115`]!;
      const b = boxOfRecord(m, 'm115', r);
      const top = (passports.get(id)!.volumes!.top! * m.h - b.y) / b.h; // кровля в долях кропа
      const k = Math.min(1, b.w / b.h / (w / h)); // видимая доля высоты кропа
      const line = Math.max(56, PLACE_RULE.sky * h) + PLACE_RULE.roofPad * h;
      for (const fy of [r.focus[1], stepOf(r.focus[1]), Math.floor(r.focus[1] * 4) / 4])
        expect(((top - fy * (1 - k)) / k) * h, `${id}~m115 fy ${fy}`).toBeGreaterThanOrEqual(line - 0.5);
    }
  });
  it('≥ 64em T03: кадр ~21x9 по высоте целиком — кровля ниже 22 % + поле при любом боксе 64em+', () => {
    const t03 = PLACES.find((p) => p.crop === '21x9')!;
    for (const id of frames.filter((x) => site[x]!.kind === 'ext')) {
      const m = site[id]!;
      const b = boxOfRecord(m, '21x9', site[`${id}~21x9`]!);
      const top = (passports.get(id)!.volumes!.top! * m.h - b.y) / b.h;
      for (const box of t03.boxes)
        expect(top, `${id}~21x9 в ${box.w} × ${box.h}`).toBeGreaterThanOrEqual(Math.max(72 / box.h, 0.22) + 0.025 - 1e-3);
    }
  });
  // Пересчёт плиты T03 ≥ 64em независимо от решателя (ревью r3 P1-1): бокс не уже кропа — виден весь кроп, фокус
  // не помогает; главный объём правее кромки плиты с полем 2,5 % при фокусе записи и после шага шаблона
  it.each([
    [1536, 688, 0.415],
    [1600, 686, 0.413],
    [1920, 823, 0.428],
  ])('≥ 64em T03, бокс %d × %d (плита %d): главный объём правее плиты', (w, h, plate) => {
    for (const id of frames.filter((x) => site[x]!.kind === 'ext')) {
      const m = site[id]!;
      const r = site[`${id}~21x9`]!;
      const b = boxOfRecord(m, '21x9', r);
      const main = passports.get(id)!.volumes!.main!;
      const k = Math.min(1, w / h / (b.w / b.h)); // видимая доля ширины кропа
      for (const fx of [r.focus[0], stepOf(r.focus[0])]) {
        const a = fx * (1 - k);
        const px = (x: number) => (((x * m.w - b.x) / b.w - a) / k) * w; // px бокса от его левого края
        expect(px(main[0]), `${id}~21x9 fx ${fx}: главный объём с ${Math.round(px(main[0]))} px`).toBeGreaterThanOrEqual(
          (plate + PLACE_RULE.platePad) * w - 0.5,
        );
        expect(px(main[1]), `${id}~21x9 fx ${fx}: правый край главного`).toBeLessThanOrEqual((1 - PLACE_RULE.platePad) * w + 0.5);
      }
    }
  });
  it('небо skyTop — только местам под шапкой и текстом: прочие кропы — из исходной области кадра (ревью r3 P2-1)', () => {
    const sky = frames.filter((id) => passports.get(id)?.importRetouch?.skyTop);
    expect(sky.sort()).toEqual(['oy-EXT', 'sl-EXT', 'tz-EXT', 'vl-EXT']);
    for (const id of sky) {
      const m = site[id]!;
      const top = skyTopRow(m.h, passports.get(id)!.importRetouch!.skyTop);
      expect(top, id).toBeGreaterThan(0.15 * m.h);
      for (const k of Object.keys(site).filter((x) => masterId(x) === id && x !== id)) {
        const s = suffixOf(k)!;
        const b = boxOfRecord(m, s, site[k]!);
        if (needsSky(s)) continue;
        expect(b.y, `${k}: верх кропа ниже неба`).toBeGreaterThanOrEqual(top);
      }
      // обложка ~16x9 — исходный кадр без неба
      expect(boxOfRecord(m, '16x9', site[`${id}~16x9`]!).h, `${id}~16x9`).toBeGreaterThanOrEqual(m.h - top - 1);
    }
  });
  it('--budget меряет каждый кроп мест: кроме псевдонимов мастера, ~1x1 (JSON-LD) и ~og (make-og) — строка в budget.json', () => {
    const rows = JSON.parse(read('../../../media/qa/budget.json')) as { key: string; place: string }[];
    const measured = new Set(rows.map((r) => r.key));
    const missing = Object.keys(site).filter(
      (k) => k.includes('~') && site[k]!.src !== site[masterId(k)]!.src && !/~(1x1|og)$/.test(k) && !measured.has(k),
    );
    expect(missing).toEqual([]);
    // кроп стройки ~16x9 (месяц-дубль, ревью r3 perf P1-1) — на месте «стройка» и «стройка LCP»
    for (const id of frames.filter((x) => site[x]!.kind === 'build'))
      expect(
        rows.filter((r) => r.key === `${id}~16x9`).map((r) => r.place),
        `${id}~16x9`,
      ).toEqual(expect.arrayContaining(['стройка', 'стройка LCP']));
  });
  it('стройка: alt называет месяц хода строительства, к которому привязан кадр (construction[].media), alt разные', () => {
    const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
    const projects = (parse(read('../../src/data/projects.yaml')) as { projects: { construction?: { date: string; media: string[] }[] }[] })
      .projects;
    const builds = frames.filter((id) => site[id]!.kind === 'build');
    for (const id of builds) {
      const c = projects.flatMap((p) => p.construction ?? []).find((x) => x.media.includes(id));
      expect(c, `${id}: запись construction[]`).toBeTruthy();
      const [y, mo] = (c?.date ?? '').split('-').map(Number);
      expect(site[id]!.alt, id).toContain(`, ${MONTHS[(mo ?? 1) - 1]} ${y}: `);
    }
    expect(new Set(builds.map((id) => site[id]!.alt)).size).toBe(builds.length);
  });
  it('same-as.json = плиты паспорта: вид той же стороны того же ЖК, без цепочек (ревью r1 10.11 P2-4, сайта r1 P2-23)', () => {
    const same = JSON.parse(read('../../src/assets/media/same-as.json')) as Record<string, string>;
    const want = Object.fromEntries([...passports.values()].filter((f) => f.sameAs).map((f) => [f.id, f.sameAs]));
    expect(same).toEqual(want);
    const side = (id: string) => /-VIEW-([a-z]+)-[a-z]+$/.exec(id)?.[1];
    for (const [a, b] of Object.entries(same)) {
      expect([site[a]?.kind, site[b]?.kind, site[a]?.zhk === site[b]?.zhk, b in same]).toEqual(['view', 'view', true, false]);
      expect(side(a), `${a} → ${b}`).toBe(side(b));
    }
  });
  it('T13 и лента: одна плита вида на сторону, видов ≤ 4, «Дома и двор» у ТЗ ≥ 4 (ревью сайта r1, desktop P2-23)', () => {
    const same = JSON.parse(read('../../src/assets/media/same-as.json')) as Record<string, string>;
    const DOM = ['ext', 'aer', 'yard', 'th', 'det'];
    for (const z of ['vl', 'tz', 'oy', 'sl', 'sg']) {
      const views = frames.filter((id) => site[id]!.zhk === z && site[id]!.kind === 'view');
      const tiles = views.filter((id) => !same[id]);
      const sides = new Set(views.map((id) => id.split('-')[2]));
      expect(tiles.map((id) => id.split('-')[2]).toSorted(), z).toEqual([...sides].toSorted());
      expect(tiles.length, z).toBeLessThanOrEqual(4);
    }
    // плита главной стороны (D89) — не полоса high: её показывает B02 на T03, и лента B21 повторяла бы кадр страницы
    const MAIN = { tz: 'water', oy: 'ravine', vl: 'valley', sl: 'park', sg: 'forest' } as const;
    for (const [z, side] of Object.entries(MAIN)) expect(same[`${z}-VIEW-${side}-high`], z).toBeTruthy();
    expect(frames.filter((id) => site[id]!.zhk === 'tz' && DOM.includes(site[id]!.kind))).toHaveLength(4);
    expect(site['G-COM']).toMatchObject({ zhk: 'tz', kind: 'det' });
  });
  it('cover-кадры: ~4x3, ~1x1 и 16:9-форма (D95 п. 3)', () => {
    for (const s of shots.filter((x) => x.use.includes('cover') && site[x.id]))
      for (const c of ['4x3', '1x1', '16x9']) expect(site[`${s.id}~${c}`], `${s.id}~${c}`).toBeTruthy();
  });
  it('GalleryStrip T03: ≥ 6 кадров ЖК без EXT в галерейном порядке, T13 — ≥ 7 (90 §90.17 п. 5)', () => {
    const GAL = ['ext', 'aer', 'yard', 'lobby', 'amen', 'th', 'roof', 'det', 'int', 'fin', 'view'];
    for (const z of ['vl', 'tz', 'oy', 'sl', 'sg']) {
      const g = frames.filter((id) => site[id]!.zhk === z && GAL.includes(site[id]!.kind));
      expect(g.length, z).toBeGreaterThanOrEqual(7);
      expect(g.filter((id) => site[id]!.kind !== 'ext').length, z).toBeGreaterThanOrEqual(6);
    }
  });
});
