// Импорт медиа (90 §90.9, §90.15; §7.3 А5, D95): боксы, имена, ключ рамы, записи, гейт --check, бюджеты, плейсхолдеры.
import { describe, expect, it } from 'vitest';
import {
  altPrefix,
  bisectSigma,
  blend,
  budgetPlan,
  checkManifest,
  cropBox,
  cropSrc,
  cropsOf,
  focusInCrop,
  frameOf,
  keyAlpha,
  keyMask,
  masterSrc,
  phCell,
  phPixels,
  placeholderRecords,
  recipeOf,
  recordsOf,
  slugOf,
  sortManifest,
  type FactFrame,
  type ShotItem,
  type SiteManifest,
  type Suffix,
} from './lib.ts';

const SLUGS = { vl: 'vysokiy-lug', tz: 'tihiy-zaton', oy: 'olhovyy-yar', sl: 'starye-lipy', sg: 'sosnovaya-gryada' } as const;
const size = (W: number, H: number, s: Suffix, f?: [number, number]) => {
  const b = cropBox(W, H, s, f);
  return `${b.w}×${b.h}`;
};

describe('cropBox — таблица 90 §90.15.3', () => {
  it.each([
    ['21x9', '2560×1097'],
    ['5x3', '2382×1429'],
    ['16x9', '2560×1429'],
    ['3x2', '2144×1429'],
    ['4x3', '1905×1429'],
    ['1x1', '1429×1429'],
    ['4x5', '1143×1429'],
    ['m115', '1643×1429'],
    ['og', '2560×1340'],
    ['win-21x9', '2560×1097'],
    ['win-3x2', '2144×1429'],
    ['win-4x5', '1143×1429'],
  ] as const)('16:9 2560 × 1429 → ~%s %s', (s, want) => expect(size(2560, 1429, s)).toBe(want));
  it.each([
    ['21x9', '2528×1083'],
    ['16x9', '2528×1422'],
    ['3x2', '2528×1696'],
    ['4x3', '2261×1696'],
    ['1x1', '1696×1696'],
    ['4x5', '1357×1696'],
  ] as const)('3:2 2528 × 1696 → ~%s %s', (s, want) => expect(size(2528, 1696, s)).toBe(want));
  it('vl-DET 4:5 1856 × 2304 → ~3x2 1856 × 1237', () => expect(size(1856, 2304, '3x2')).toBe('1856×1237'));
  it('win-* — по раме, не по фокусу', () => {
    expect(cropBox(2560, 1429, 'win-21x9', [0.1, 0.9])).toEqual({ x: 0, y: 166, w: 2560, h: 1097 }); // y 11,6–88,4 %
    expect(cropBox(2560, 1429, 'win-3x2', [0.1, 0.9]).x).toBe(413); // центр x 0,58
    expect(cropBox(2560, 1429, 'win-4x5').x).toBe(2560 - 1143); // по правому краю
  });
  it('фокус сдвигает бокс и упирается в край', () => {
    expect(cropBox(2560, 1429, '1x1', [0.65, 0.45]).x).toBe(Math.round(0.65 * 2560 - 1429 / 2));
    expect(cropBox(2560, 1429, '1x1', [0.99, 0.5]).x).toBe(2560 - 1429);
    expect(cropBox(2560, 1429, '1x1', [0, 0.5]).x).toBe(0);
  });
  it('неизвестный суффикс — ошибка', () => expect(() => cropBox(100, 100, 'x9' as Suffix)).toThrow(/неизвестный кроп/));
});

describe('focusInCrop', () => {
  it('фокус мастера в координатах кропа', () => {
    const b = cropBox(2560, 1429, '1x1', [0.65, 0.45]);
    expect(focusInCrop([0.65, 0.45], 2560, 1429, b)).toEqual([0.5, 0.45]);
  });
  it('вне кропа — к краю', () => expect(focusInCrop([0.99, 0.5], 2560, 1429, cropBox(2560, 1429, '1x1', [0.5, 0.5]))).toEqual([1, 0.5]));
});

describe('имена 90 §90.15.1', () => {
  it.each([
    ['tz-EXT', 'fasad'],
    ['vl-AER', 'aerosemka'],
    ['sl-POOL', 'basseyn'],
    ['vl-FIN-pre', 'otdelka-predchistovaya'],
    ['sl-FIN-shell', 'bez-otdelki'],
    ['tz-VIEW-water-low', 'vid-na-vodu-nizhnie-etazhi'],
    ['vl-VIEW-valley-roof', 'vid-na-dolinu-iz-doma-na-kryshe'],
    ['oy-VIEW-ravine-mid', 'vid-na-ovrag-srednie-etazhi'],
    ['tz-BUILD-4', 'hod-stroitelstva-4'],
    ['G-COM', 'kommercheskoe-pomeshchenie'],
  ])('%s → %s', (id, slug) => expect(slugOf(id)).toBe(slug));
  it('неизвестный id — ошибка', () => {
    expect(() => slugOf('tz-VIEW-sky-low')).toThrow(/нет slug/);
    expect(() => slugOf('tz-FOO')).toThrow(/нет slug/);
  });
  it('мастер: папка ЖК и общая obshchee/okoem-*', () => {
    expect(masterSrc('tz-EXT', 'tz', SLUGS)).toBe('src/assets/media/tihiy-zaton/tihiy-zaton-fasad.jpg');
    expect(masterSrc('G-OFFICE', null, SLUGS)).toBe('src/assets/media/obshchee/okoem-ofis-prodazh.jpg');
  });
  it('кроп: плоский кеш, имя от содержимого, рецепт в имени', () => {
    const b = cropBox(2560, 1429, 'm115', [0.65, 0.45]);
    const a = cropSrc('src/assets/media/tihiy-zaton/tihiy-zaton-fasad.jpg', 'm115', 'aa', b);
    expect(a).toMatch(/^\.cache\/media-crops\/tihiy-zaton-fasad-m115\.[0-9a-f]{8}\.jpg$/);
    expect(cropSrc('src/assets/media/tihiy-zaton/tihiy-zaton-fasad.jpg', 'm115', 'aa', b)).toBe(a);
    expect(cropSrc('src/assets/media/tihiy-zaton/tihiy-zaton-fasad.jpg', 'm115', 'bb', b)).not.toBe(a);
    const r = cropSrc('src/assets/media/starye-lipy/starye-lipy-dvor.jpg', '4x5', 'aa', b, 'm3b8');
    expect(r).toMatch(/starye-lipy-dvor-4x5\.m3b8\.[0-9a-f]{8}\.jpg$/);
    expect(recipeOf(r)).toBe('m3b8');
    expect(recipeOf(a)).toBe('d0');
    expect(cropSrc('.cache/media-ph/tz-INT2.0123abcd.jpg', '4x5', 'x', b)).toMatch(/media-crops\/tz-INT2-4x5\./);
  });
});

describe('композит вида 90 §90.9', () => {
  it('рама: premium — vl, sl; business — прочие', () => {
    expect(frameOf('vl')).toBe('G-FRAME-premium');
    expect(frameOf('sl')).toBe('G-FRAME-premium');
    expect(frameOf('tz')).toBe('G-FRAME-business');
  });
  it('ключ: smoothstep(40, 100, G − max(R, B))', () => {
    expect(keyAlpha(0, 255, 0)).toBe(1);
    expect(keyAlpha(120, 150, 110)).toBe(0); // 30 < 40
    expect(keyAlpha(100, 170, 100)).toBeCloseTo(0.5, 5); // 70 — середина
  });
  it('стекло → плита, рама → рама, despill на краю', () => {
    const frame = new Uint8Array([0, 255, 0, 80, 80, 80, 90, 160, 90]); // стекло, рама, край (k ≈ 0,5)
    const plate = new Uint8Array([10, 20, 30, 10, 20, 30, 10, 20, 30]);
    const out = blend(plate, frame, keyMask(frame, 3, 1, 3), 3, 1);
    expect([...out.slice(0, 3)]).toEqual([10, 20, 30]);
    expect([...out.slice(3, 6)]).toEqual([80, 80, 80]);
    expect(out[7]).toBeLessThanOrEqual(Math.max(out[6] ?? 0, out[8] ?? 0) + 20); // зелень края подавлена
  });
});

const fact = (over: Partial<FactFrame> = {}): FactFrame => ({
  id: 'tz-EXT',
  zhk: 'tz',
  kind: 'ext',
  tier: 'A',
  status: 'approved',
  file: 'media/raw/tz-EXT.png',
  w: 2752,
  h: 1536,
  alt: 'ИИ-визуализация: корпуса ЖК «Тихий затон»',
  caption: null,
  focus: [0.65, 0.45],
  horizonY: 0.36,
  crops: ['21x9', '3x2', 'm115', '1x1', '4x3'],
  ...over,
});
const master = {
  src: 'src/assets/media/tihiy-zaton/tihiy-zaton-fasad.jpg',
  w: 2560,
  h: 1429,
  sha256: 'ab'.repeat(32),
  dominant: '#c8c2b4',
};
const FIELDS = ['ai', 'alt', 'caption', 'dominant', 'focus', 'h', 'horizonY', 'kind', 'placeholder', 'sha256', 'src', 'w', 'zhk'];

describe('recordsOf — §7.3 А5', () => {
  const recs = Object.fromEntries(recordsOf(fact(), master));
  it('кадр: ровно поля канона, ai, placeholder: false', () => {
    expect(Object.keys(recs['tz-EXT'] ?? {}).sort()).toEqual(FIELDS);
    expect(recs['tz-EXT']).toMatchObject({ ai: true, placeholder: false, zhk: 'tz', kind: 'ext', w: 2560, h: 1429, focus: [0.65, 0.45] });
  });
  it('кроп: свои src, w, h, focus; sha256 — мастера; псевдоним формы мастера', () => {
    const c = recs['tz-EXT~1x1'];
    expect(c).toMatchObject({ w: 1429, h: 1429, sha256: master.sha256, alt: recs['tz-EXT']?.alt, focus: [0.5, 0.45] });
    expect(c?.src).toMatch(/^\.cache\/media-crops\/tihiy-zaton-fasad-1x1\./);
    expect(recs['tz-EXT~16x9']?.src).toBe(master.src); // 16:9 мастер — сам себе ~16x9
    expect(Object.keys(recs)).toHaveLength(7);
  });
  it('рецепт кропа — в имени файла', () => {
    const r = Object.fromEntries(recordsOf(fact(), master, { '3x2': 'm3b8' }));
    expect(recipeOf(r['tz-EXT~3x2']?.src ?? '')).toBe('m3b8');
    expect(recipeOf(r['tz-EXT~1x1']?.src ?? '')).toBe('d0');
  });
  it('3:2 получает ~3x2 = мастер; кроп вне 90 §90.15.3 — ошибка', () => {
    expect(cropsOf({ id: 'x', crops: ['4x5'] }, 2528, 1696)).toEqual(['3x2', '4x5']);
    expect(() => cropsOf({ id: 'x', crops: ['7x3'] }, 2528, 1696)).toThrow(/вне 90/);
  });
  it('sortManifest: ключи и поля по кодовым точкам', () => {
    const m = sortManifest(Object.fromEntries(recordsOf(fact(), master).reverse()) as SiteManifest);
    expect(Object.keys(m)).toEqual([...Object.keys(m)].sort((a, b) => (a < b ? -1 : 1)));
    expect(Object.keys(m['tz-EXT'] ?? {})).toEqual(FIELDS);
  });
});

const shot = (over: Partial<ShotItem>): ShotItem => ({
  id: 'tz-EXT',
  zhk: 'tz',
  kind: 'ext',
  tier: 'A',
  ratio: '16:9',
  alt: 'ИИ-визуализация: x',
  caption: null,
  focus: [0.5, 0.5],
  horizonY: null,
  crops: [],
  use: [],
  ...over,
});

describe('checkManifest — --check', () => {
  const site = Object.fromEntries(recordsOf(fact(), master)) as SiteManifest;
  const base = { site, spent: 274.75, ceiling: 290 };
  it('зелёный на принятом кадре', () => expect(checkManifest({ ...base, shots: [shot({ use: [] })] })).toEqual([]));
  it('tier A без записи и V1 без видео — красный', () => {
    const e = checkManifest({
      ...base,
      shots: [shot({}), shot({ id: 'tz-AER', kind: 'aer' }), shot({ id: 'V1', kind: 'video', zhk: null })],
    });
    expect(e.some((x) => x.includes('tz-AER'))).toBe(true);
    expect(e.some((x) => x.includes('V1'))).toBe(true);
  });
  it('V1 rejected после ретрая с фолбэком (90 §90.11 п. 7) — зелёный; запись видео без alt — не ошибка', () => {
    const shots = [shot({}), shot({ id: 'V1', kind: 'video', zhk: null })];
    expect(checkManifest({ ...base, shots, rejectedVideo: new Set(['V1']) })).toEqual([]);
    const withVideo = { ...site, V1: { ...site['tz-EXT']!, kind: 'video', alt: '' } } as SiteManifest;
    expect(checkManifest({ ...base, site: withVideo, shots })).toEqual([]);
  });
  it('tier B без кадра — не ошибка (фолбэк 90 §90.15.6); борд и сцена — вне сайта', () => {
    expect(
      checkManifest({ ...base, shots: [shot({}), shot({ id: 'tz-INT2', tier: 'C' }), shot({ id: 'tz-BOARD', kind: 'board' })] }),
    ).toEqual([]);
  });
  it('alt без префикса D80, кредиты сверх потолка, плейсхолдер, cover без кропов', () => {
    const bad = { ...site, 'tz-EXT': { ...site['tz-EXT']!, alt: 'Корпуса', placeholder: true } };
    const e = checkManifest({ site: bad, spent: 291, ceiling: 290, shots: [shot({ use: ['cover'], ratio: '16:9' })] });
    expect(e.join('\n')).toMatch(/\[ai-alt\]/);
    expect(e.join('\n')).toMatch(/\[credits\]/);
    expect(e.join('\n')).toMatch(/\[placeholder\]/);
    const noCover = checkManifest({ ...base, shots: [shot({ use: ['cover'], ratio: '3:2' })] });
    expect(noCover.some((x) => x.includes('~16x9'))).toBe(false); // у 16:9-записи псевдоним есть
  });
  it('префиксы alt по виду', () => {
    expect(altPrefix('view')).toBe('ИИ-иллюстрация вида ');
    expect(altPrefix('build')).toMatch(/^ИИ-изображение: ход строительства/);
    expect(altPrefix('int')).toBe('ИИ-визуализация: ');
  });
});

describe('budgetPlan — 90 §90.15.3', () => {
  it('вид: три места по win-*', () => {
    const p = budgetPlan('view', new Set<Suffix>(['win-3x2', 'win-21x9', 'win-4x5']));
    expect(p.map((x) => `${x.suffix}@${x.width}:${x.kb}`).sort()).toEqual(['win-21x9@1440:90', 'win-3x2@1080:90', 'win-4x5@540:40']);
  });
  it('нет кропа — нет замера; одинаковые замеры — один, предел строжайший', () => {
    const p = budgetPlan('ext', new Set<Suffix>(['4x5', '4x3']));
    expect(p.some((x) => x.suffix === 'm115')).toBe(false);
    expect(p.filter((x) => x.suffix === '4x5' && x.width === 540)).toHaveLength(1);
    expect(p.find((x) => x.suffix === '4x3' && x.width === 320)?.kb).toBe(12);
  });
});

describe('плейсхолдеры 90 §90.15.5', () => {
  it('пиксели детерминированы по seed, градиент сверху светлее', () => {
    const a = phPixels(8, 8, '#a5583a', 6, 'tz-EXT', 2);
    expect(phPixels(8, 8, '#a5583a', 6, 'tz-EXT', 2)).toEqual(a);
    expect(phPixels(8, 8, '#a5583a', 6, 'sg-EXT', 2)).not.toEqual(a);
    const flat = phPixels(4, 10, '#a5583a', 0, 's');
    expect(flat[0]).toBe(0xdc);
    expect(flat[9 * 4 * 3]).toBe(0xa5);
  });
  it('ячейка шума — по контрольной ширине', () => {
    expect(phCell(2528, 540)).toBe(6);
    expect(phCell(2560, 1440)).toBe(3);
  });
  it('бисекция σ сходится в ±10 % за ≤ 6 шагов', async () => {
    let calls = 0;
    const r = await bisectSigma(async (s) => (calls++, s * 1.5), 40);
    expect(Math.abs(r.kb - 40)).toBeLessThanOrEqual(4);
    expect(calls).toBeLessThanOrEqual(6);
  });
  it('записи плейсхолдера: плановый размер, placeholder: true, sha256 null, кропы из него', () => {
    const recs = Object.fromEntries(placeholderRecords(shot({ id: 'tz-INT2', kind: 'int', ratio: '3:2', crops: ['4x5'] })));
    expect(recs['tz-INT2']).toMatchObject({ w: 2528, h: 1696, placeholder: true, sha256: null, dominant: '#d9cfc0' });
    expect(recs['tz-INT2']?.src).toMatch(/^\.cache\/media-ph\/tz-INT2\.[0-9a-f]{8}\.jpg$/);
    expect(recs['tz-INT2~4x5']).toMatchObject({ w: 1357, h: 1696, placeholder: true });
    expect(() => placeholderRecords(shot({ ratio: '2:1' }))).toThrow(/планового размера/);
  });
});
