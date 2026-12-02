// Импорт медиа (90 §90.9, §90.15; §7.3 А5, D95): боксы, имена, ключ рамы, записи, гейт --check, бюджеты, плейсхолдеры.
import { describe, expect, it } from 'vitest';
import {
  altPrefix,
  bisectSigma,
  blend,
  budgetKey,
  budgetPlan,
  boxOfRecord,
  checkManifest,
  cropBox,
  CROP_CODEC,
  cropPlan,
  CROP_JPEG,
  cropSrc,
  cropsOf,
  DENOISE,
  fitBox,
  isSoft,
  focusInCrop,
  frameOf,
  keyAlpha,
  keyMask,
  masterSrc,
  needsSky,
  originOf,
  phCell,
  ogVolumes,
  phPixels,
  PIPELINE,
  PLACE_RULE,
  PLACES,
  placeFocus,
  placeholderRecords,
  placeIssues,
  roofLine,
  SKY_SEAM,
  skyTopRow,
  stepOf,
  recipeOf,
  cropTwins,
  recordsOf,
  slugOf,
  sortManifest,
  volumeIssues,
  zoomBelow,
  type FactFrame,
  type Focus,
  type ShotItem,
  type SiteManifest,
  type Suffix,
  type Volumes,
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
    ['og', '1542×1429'], // окно OG 680 × 630 (D142 п. 3)
    ['win-21x9', '2560×1097'],
    ['win-3x2', '2144×1429'],
    ['win-4x3', '1905×1429'], // вьюер вида на лоте (D142 п. 1)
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
    expect(cropBox(2560, 1429, 'win-4x3', [0.1, 0.9])).toEqual({ x: 655, y: 0, w: 1905, h: 1429 }); // по правому краю: рама справа
    expect(cropBox(2453, 1380, 'win-4x3')).toEqual({ x: 2453 - 1840, y: 0, w: 1840, h: 1380 }); // мастер вида vl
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
  it('cropTwins: файл не из манифеста с тем же h8 — двойник прежнего имени (ревью сайта r1, G-COM)', () => {
    const used = ['.cache/media-crops/tihiy-zaton-kommercheskoe-pomeshchenie-4x5.d61127e0.jpg', '.cache/media-crops/a-3x2.m3.0badc0de.jpg'];
    const files = [
      'tihiy-zaton-kommercheskoe-pomeshchenie-4x5.d61127e0.jpg',
      'okoem-kommercheskoe-pomeshchenie-4x5.d61127e0.jpg',
      'a-3x2.m3.0badc0de.jpg',
      'b-3x2.12345678.jpg',
      'README',
    ];
    expect(cropTwins(files, used)).toEqual(['okoem-kommercheskoe-pomeshchenie-4x5.d61127e0.jpg']);
    expect(cropTwins(files, [])).toEqual([]);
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
  const plan = (kind: string, crops: Suffix[], o?: { cover?: boolean }) =>
    budgetPlan(kind, new Set(crops), o).map(
      (x) => `${x.suffix ?? 'мастер'}@${x.width}q${x.q}:${x.kb}${x.lab ? ' lab' : ''}${x.pending ? ` ждёт ${x.pending}` : ''}`,
    );
  it('вид: места по win-*, лайтбокс — мастер 2560w ≤ 260, лента — и lab-ширина 720, крупная плитка T13 и лот 4:3 — D142', () => {
    expect(plan('view', ['win-3x2', 'win-21x9', 'win-4x3', 'win-4x5']).sort()).toEqual([
      'win-21x9@1440q50:90',
      'win-3x2@1080q50:90',
      'win-3x2@1440q50:160',
      'win-3x2@540q50:40',
      'win-4x3@755q50:50',
      'win-4x5@540q50:40',
      'win-4x5@720q50:40 lab',
      'мастер@2560q42:260',
    ]);
  });
  it('ZhkCard feature — все три кандидата на 1080w (самый тяжёлый — ~4x5), hero — m115 и 3x2 на 768w q45', () => {
    const p = plan('ext', ['m115', '3x2', '4x5', '5x3', '21x9']);
    for (const want of ['4x5@1080q50:90', 'мастер@1080q50:90', '5x3@1080q50:90', 'm115@768q45:42', '3x2@768q45:42', '21x9@1920q45:150'])
      expect(p, want).toContain(want);
  });
  it('нет кропа — нет замера; одинаковые замеры — один, предел строжайший; lab не дублирует обычный', () => {
    const p = budgetPlan('ext', new Set<Suffix>(['4x5', '4x3']));
    expect(p.some((x) => x.suffix === 'm115')).toBe(false);
    expect(p.filter((x) => x.suffix === '4x5' && x.width === 540)).toHaveLength(1);
    expect(p.find((x) => x.suffix === '4x3' && x.width === 320)?.kb).toBe(12);
    expect(p.find((x) => x.suffix === '4x3' && x.width === 240)?.kb).toBe(12); // строка OfferCard
    expect(p.find((x) => x.suffix === '4x3' && x.width === 540)?.kb).toBe(45);
  });
  it('обложка T22/T23 (16:9-форма, q45 пресета articleCover) — только у cover-кадров: 1440w ≤ 120 и 768w ≤ 42', () => {
    expect(plan('yard', ['16x9']).filter((x) => x.startsWith('16x9'))).toEqual([]);
    expect(plan('yard', ['16x9'], { cover: true }).filter((x) => x.startsWith('16x9'))).toEqual(['16x9@1440q45:120', '16x9@768q45:42']);
  });
  it('D142: мест «ждёт ядро» нет — B04 3:2 и крупная плитка T13 на 1440w — один обычный замер ≤ 160', () => {
    const p = budgetPlan('int', new Set<Suffix>(['3x2']));
    const at1440 = p.filter((x) => x.suffix === '3x2' && x.width === 1440);
    expect(at1440).toEqual([{ suffix: '3x2', width: 1440, q: 50, kb: 160, place: 'B04 / G 3:2' }]);
    expect(p.filter((x) => x.pending)).toEqual([]);
    expect(isSoft({ pending: 'core' })).toBe(true); // гейт img (qa) читает pending и lab как предупреждения
  });
  it('кадр в статье T23a — только кадры статей (`article`), как обложка — только cover', () => {
    const has = (o: { article?: boolean; cover?: boolean }) =>
      budgetPlan('yard', new Set<Suffix>(['3x2']), o).some((x) => x.place === 'кадр в статье T23a' && x.width === 1320);
    expect([has({}), has({ article: true })]).toEqual([false, true]);
  });
  it('ключ кеша --budget меняется от байтов мастера, бокса, рецепта, ширины, q и кодека', () => {
    const base = {
      master: 'a'.repeat(64),
      suffix: '4x5' as Suffix,
      box: { x: 0, y: 0, w: 10, h: 12 },
      recipe: 'd0' as const,
      width: 540,
      q: 50,
      codec: 'c1',
    };
    const k = budgetKey(base);
    expect(k).toMatch(/^[0-9a-f]{16}$/);
    expect(budgetKey({ ...base })).toBe(k);
    for (const v of [
      { master: 'b'.repeat(64) },
      { box: { x: 1, y: 0, w: 10, h: 12 } },
      { box: null },
      { recipe: 'm3' as const },
      { width: 720 },
      { q: 45 },
      { codec: 'c2' },
      { suffix: null },
    ])
      expect(budgetKey({ ...base, ...v }), JSON.stringify(v)).not.toBe(k);
  });
  it('ключ кеша --budget меняется от конвейера: JPEG кропа, значения своего рецепта, ядро и опции AVIF (ревью r2 perf P2-2)', () => {
    const base = {
      master: 'a'.repeat(64),
      suffix: '4x5' as Suffix,
      box: { x: 0, y: 0, w: 10, h: 12 },
      recipe: 'm3b8' as const,
      width: 540,
      q: 50,
      codec: 'c1',
    };
    const k = budgetKey(base);
    expect(budgetKey(base, PIPELINE)).toBe(k);
    const other = (patch: Partial<typeof PIPELINE>) => budgetKey(base, { ...PIPELINE, ...patch });
    expect(other({ denoise: { ...DENOISE, m3b8: { median: 3, blur: 0.5 } } })).not.toBe(k);
    expect(other({ denoise: { ...DENOISE, m5: { median: 7 } } }), 'чужой рецепт — тот же ключ').toBe(k);
    expect(other({ jpeg: { ...CROP_JPEG, quality: 90 } })).not.toBe(k);
    expect(other({ measure: { kernel: 'mitchell', avif: { effort: 4 }, v: 'm2' } })).not.toBe(k);
    expect(other({ measure: { kernel: 'lanczos3', avif: { effort: 6 }, v: 'm2' } })).not.toBe(k);
    // мастер целиком не режется: JPEG кропа и рецепт ему не важны
    const whole = { ...base, box: null, recipe: 'd0' as const };
    expect(budgetKey(whole, { ...PIPELINE, jpeg: { ...CROP_JPEG, quality: 90 } })).toBe(budgetKey(whole));
  });
  it('имя кропа несёт параметры JPEG: смена q — другой файл в общем кеше', () => {
    expect(CROP_CODEC).toBe('jpeg-q85-444-moz-v1');
  });
});

describe('объёмы и сдвиг кропа (ревью media r1 P1-1, P2-1)', () => {
  // vl-EXT по паспорту: главный корпус 0,598–0,961, соседний 0,402–0,598
  const vl: Volumes = { main: [0.598, 0.961], near: [[0.402, 0.598]] };
  const at = (x0: number, w = 1143) => ({ x: Math.round(x0 * 2560), y: 0, w, h: 1429 });
  it('главный объём — целиком с полем 2,5 %; обрубок соседа < 15 % — нарушение', () => {
    expect(volumeIssues(2560, at(0.457), vl)).toEqual([expect.stringMatching(/главный объём/)]); // фокус мастера 0,68
    expect(volumeIssues(2560, at(0.527), vl)).toEqual([]); // сосед 16 %
    expect(volumeIssues(2560, at(0.553), vl)).toEqual([expect.stringMatching(/обрубок 0\.402–0\.598: 10 %/)]);
  });
  it('кулиса у края мастера: ≥ 15 % кропа или ≥ половины своей ширины; сосед целиком или вне кропа — годно', () => {
    const v: Volumes = {
      near: [
        [0, 0.141],
        [0.4, 0.5],
      ],
    };
    expect(volumeIssues(2528, { x: 134, y: 0, w: 2261, h: 1696 }, v)).toEqual([]); // 0,053: 62 % кулисы (9,8 % кропа)
    expect(volumeIssues(2528, { x: 240, y: 0, w: 2261, h: 1696 }, v)).toEqual([expect.stringMatching(/обрубок 0–0\.141: 5 %/)]);
    expect(volumeIssues(2528, { x: 0, y: 0, w: 1357, h: 1696 }, v)).toEqual([]);
    // vl-YARD ~4x5 по фокусу мастера: кулиса слева 0–0,247 обрезана до 3 % (ревью P2-1)
    expect(volumeIssues(2528, cropBox(2528, 1696, '4x5', [0.5, 0.6]), { near: [[0, 0.247]] })).toEqual([
      expect.stringMatching(/обрубок 0–0\.247: 3 %/),
    ]);
  });
  it('fitBox: годный бокс по фокусу не двигает; иначе — ближайший годный сдвиг, bbox главного объёма внутри', () => {
    expect(fitBox(2560, 1429, '4x5', [0.75, 0.46], vl)).toEqual(cropBox(2560, 1429, '4x5', [0.75, 0.46]));
    const b = fitBox(2560, 1429, '4x5', [0.68, 0.46], vl);
    expect(volumeIssues(2560, b, vl)).toEqual([]);
    expect(b.x / 2560).toBeGreaterThan(0.52);
    expect(b.x / 2560).toBeLessThan(0.532);
    expect(b.x).toBeLessThanOrEqual(0.598 * 2560 - 0.025 * 1143);
    expect(b.x + b.w).toBeGreaterThanOrEqual(0.961 * 2560 + 0.025 * 1143);
  });
  it('fitBox: во всю ширину, win-* и без объёмов — бокс по фокусу', () => {
    expect(fitBox(2560, 1429, '21x9', [0.68, 0.46], vl)).toEqual(cropBox(2560, 1429, '21x9', [0.68, 0.46]));
    expect(fitBox(2560, 1429, 'win-4x5', [0.68, 0.46], vl)).toEqual(cropBox(2560, 1429, 'win-4x5'));
    expect(fitBox(2560, 1429, '4x5', [0.68, 0.46])).toEqual(cropBox(2560, 1429, '4x5', [0.68, 0.46]));
  });
  it('сдвиг — в имени кропа, рецепт рядом читается; boxOfRecord восстанавливает бокс', () => {
    const b = fitBox(2560, 1429, '4x5', [0.68, 0.46], vl);
    const src = cropSrc('src/assets/media/vysokiy-lug/vysokiy-lug-fasad.jpg', '4x5', 'aa', b, 'm3', true);
    expect(src).toMatch(new RegExp(`vysokiy-lug-fasad-4x5\\.m3\\.x${b.x}y0\\.[0-9a-f]{8}\\.jpg$`));
    expect(originOf(src)).toEqual({ x: b.x, y: 0 });
    expect(recipeOf(src)).toBe('m3');
    expect(boxOfRecord({ w: 2560, h: 1429, focus: [0.68, 0.46] }, '4x5', { w: 1143, h: 1429, src })).toEqual(b);
    const plain = cropSrc('src/assets/media/vysokiy-lug/vysokiy-lug-fasad.jpg', '1x1', 'aa', cropBox(2560, 1429, '1x1', [0.68, 0.46]));
    expect(originOf(plain)).toBeNull();
    expect(boxOfRecord({ w: 2560, h: 1429, focus: [0.68, 0.46] }, '1x1', { w: 1429, h: 1429, src: plain })).toEqual(
      cropBox(2560, 1429, '1x1', [0.68, 0.46]),
    );
  });
  it('recordsOf: cropFocus паспорта — фокус и бокс кропа; объёмы сдвигают кроп; --check ловит обрубок', () => {
    const f = { ...fact(), volumes: vl, crops: ['4x5', '1x1'], cropFocus: { '1x1': [0.7, 0.5] as Focus } };
    const recs = Object.fromEntries(recordsOf(f, master));
    expect(originOf(recs['tz-EXT~4x5']?.src ?? '')).not.toBeNull();
    expect(recs['tz-EXT~1x1']?.focus).toEqual(focusInCrop([0.7, 0.5], 2560, 1429, cropBox(2560, 1429, '1x1', [0.7, 0.5])));
    const site = recs as SiteManifest;
    const base = { shots: [shot({})], spent: 1, ceiling: 2 };
    expect(checkManifest({ ...base, site, volumes: { 'tz-EXT': vl } }).filter((e) => e.startsWith('[crop-volume]'))).toEqual([]);
    const plain = Object.fromEntries(recordsOf({ ...f, volumes: undefined }, master)) as SiteManifest;
    expect(checkManifest({ ...base, site: plain, volumes: { 'tz-EXT': vl } })).toContainEqual(
      expect.stringMatching(/^\[crop-volume\] tz-EXT~4x5: главный объём/),
    );
  });
});

describe('масштаб кропа и места hero / OG (ревью r1 10.11 P2-1, P2-2)', () => {
  // sl-EXT после неба сверху: мастер 2560 × 1707 (3:2), главный корпус 0,371–0,696, верх 0,25
  const sl: Volumes = { main: [0.371, 0.696], top: 0.25, near: [[0.175, 0.371]] };
  it('cropBox: zoom — та же пропорция, доля наибольшего бокса, позиция по фокусу; 1 — как раньше', () => {
    expect(cropBox(2560, 1707, 'og', [0.3, 0.485], 0.8)).toEqual({ x: 31, y: 145, w: 1474, h: 1366 });
    expect(cropBox(2560, 1429, '4x5', [0.5, 0.5], 1)).toEqual(cropBox(2560, 1429, '4x5', [0.5, 0.5]));
    expect(cropBox(2528, 1696, '3x2', [0.5, 0.5], 0.5)).toEqual({ x: 632, y: 427, w: 1264, h: 843 }); // и у формы мастера
  });
  it('OG — окно 680 × 630 по фокусу (D142 п. 3): плиты над кадром нет, держит правило объёмов', () => {
    const whole = cropBox(2560, 1707, 'og', [0.5, 0.485]);
    expect(placeIssues('og', 2560, 1707, whole, sl, [0.5, 0.5])).toEqual([]); // [crop-plate] у окна нет
    expect(volumeIssues(2560, whole, sl)).toEqual([]);
    // sg-EXT: главный 0,564–0,889; окно по фокусу 0,45 режет главный — fitBox двигает окно к нему
    const sg: Volumes = { main: [0.564, 0.889], top: 0.247, near: [[0.3, 0.519]] };
    expect(volumeIssues(2560, cropBox(2560, 1429, 'og', [0.45, 0.5]), sg)).toEqual([
      expect.stringMatching(/^главный объём 0\.564–0\.889 не целиком/),
    ]);
    const b = fitBox(2560, 1429, 'og', [0.45, 0.5], sg);
    expect([b.w, b.h, volumeIssues(2560, b, sg)]).toEqual([1542, 1429, []]);
  });
  it('OG: заливка ogRetouch вычитает полосу соседа по x — обрубок у края окна закрыт дымкой', () => {
    const fill = [
      {
        poly: [
          [0.3, 0.52],
          [0.3746, 0.52],
          [0.3746, 0.751],
          [0.3, 0.751],
        ] as [number, number][],
      },
    ];
    expect(ogVolumes(sl, { fill })?.near).toEqual([[0.175, 0.3]]);
    expect(ogVolumes(sl, { fill })?.main).toEqual(sl.main); // главный не заливается
    expect(ogVolumes({ near: [[0.1, 0.5]] }, { fill: [{ circle: [0.3, 0.5], r: 0.05 }] })?.near).toEqual([
      [0.1, 0.25],
      [0.35, 0.5],
    ]);
    expect(ogVolumes(sl)).toBe(sl);
    // окно с левым краем на 0,35: от соседа 0,175–0,371 видна полоса 4 % — обрубок; залитый до 0,3 — вне окна
    const b = { x: Math.round(0.35 * 2560), y: 0, w: 1474, h: 1366 };
    expect(volumeIssues(2560, b, sl)).toEqual([expect.stringMatching(/^обрубок 0\.175–0\.371: 4 %/)]);
    expect(volumeIssues(2560, b, ogVolumes(sl, { fill })!)).toEqual([]);
  });
  it('места: кровля ниже max(шапка / высота, 22 %) + поле в худших реальных боксах (ревью r2 P1-1)', () => {
    expect(PLACE_RULE).toMatchObject({ sky: 0.22, roofPad: 0.025, step: 0.25 });
    const box = (crop: Suffix | null, w: number, h: number) =>
      PLACES.find((p) => p.crop === crop)?.boxes.find((b) => b.w === w && b.h === h);
    // svh браузера с панелями, не окно Playwright: iPhone SE 375 × 548 → 375 × 222, iPhone 14 390 × 664 → 390 × 280
    expect(roofLine(box('m115', 375, 222)!)).toBeCloseTo(56 / 222 + 0.025, 6);
    expect(roofLine(box('m115', 390, 280)!)).toBeCloseTo(0.245, 6);
    expect(box('m115', 375, 208), 'пол 13rem').toBeTruthy();
    expect(box('3x2', 900, 397), '3x2 — 2,27 с шапкой 56').toMatchObject({ header: 56 });
    expect(PLACES.find((p) => p.crop === null)?.frames).toEqual(['vl-EXT']);
    expect([stepOf(0.329), stepOf(0.38), stepOf(0.125)]).toEqual([0.25, 0.5, 0.25]);
  });
  it('m115: tz 16:9 (кровля 0,172) — кровля под шапкой при любом фокусе; с небом 3:2 (0,307) — фокус записи по шагу', () => {
    const tz16: Volumes = { main: [0.618, 0.834], top: 0.172 };
    const b16 = cropBox(2560, 1429, 'm115', [0.65, 0.45]);
    expect(placeIssues('m115', 2560, 1429, b16, tz16, [0.5, 0])).toEqual([expect.stringMatching(/^\[crop-roof\] кровля 17\.2 % кадра/)]);
    const tz: Volumes = { main: [0.618, 0.834], top: 0.307 };
    const b = cropBox(2560, 1707, 'm115', [0.65, 0.54]);
    const f = placeFocus('m115', 2560, 1707, b, [0.5, 0.54], tz);
    expect(f[1]).toBeLessThan(0.54);
    expect(placeIssues('m115', 2560, 1707, b, tz, f)).toEqual([]);
    // кровля в px от верха бокса 375 × 222 по фокусу после шага шаблона — ниже шапки 56 и поля
    const k = 1963 / 1707 / (375 / 222);
    const roof = ((0.307 - stepOf(f[1]) * (1 - k)) / k) * 222;
    expect(roof).toBeGreaterThanOrEqual(56 + 0.025 * 222);
    expect(placeIssues('m115', 2560, 1707, b, tz, [0.5, 0.54])).toEqual([expect.stringMatching(/^\[crop-roof\] кровля под шапкой/)]);
  });
  it('21x9 ≥ 64em: бокс места уже кропа — фокус не спасает, кроп сдвигается вверх (fitBox)', () => {
    // sl-EXT 3:2: кровля 0,25; бокс 21:9 по фокусу 0,515 — y 331, кровля на 8,7 % кадра
    const plain = cropBox(2560, 1707, '21x9', [0.56, 0.515]);
    expect(placeIssues('21x9', 2560, 1707, plain, sl, [0, 0.5])[0]).toMatch(/^\[crop-roof\] кровля 8\.7 %/);
    const b = fitBox(2560, 1707, '21x9', [0.56, 0.515], sl);
    expect(b.y).toBe(Math.floor(0.25 * 1707 - 0.245 * 1097));
  });
  it('плита T03 — и в боксе не уже кропа: виден весь кроп, фокус не спасает (ревью r3 P1-1)', () => {
    const t03 = PLACES.find((p) => p.crop === '21x9')!.boxes;
    expect(t03.map((p) => [p.w, p.h, p.plate])).toEqual(
      expect.arrayContaining([
        [1536, 688, 0.415],
        [1600, 686, 0.413],
        [1920, 823, 0.428],
      ]),
    );
    // sl во всю ширину мастера: корпус с 0,371 — под плитой 1920 × 823 (0,428 + поле) при любом x фокуса
    const full = fitBox(2560, 1707, '21x9', [0.56, 0.515], sl);
    expect(placeIssues('21x9', 2560, 1707, full, sl, [0, 0.5])).toEqual([
      expect.stringMatching(/^\[crop-plate\] hero T03 ≥ 64em при любом фокусе.*под плитой 1920 × 823/),
    ]);
    // zoom 0,815: решатель ставит кроп к левому краю мастера — корпус правее плиты во всех боксах, fx — по шагу 25 %
    const b = fitBox(2560, 1707, '21x9', [0.56, 0.515], sl, 0.815);
    expect([b.x < 10, b.w, b.h]).toEqual([true, 2086, 894]);
    const f = placeFocus('21x9', 2560, 1707, b, focusInCrop([0.56, 0.515], 2560, 1707, b), sl);
    expect(stepOf(f[0])).toBe(0.5);
    expect(placeIssues('21x9', 2560, 1707, b, sl, f)).toEqual([]);
    // высокая плита (1280 × 714): видна полоса 0,77 кропа — при fx 0 корпус уходит за правый край бокса
    expect(placeIssues('21x9', 2560, 1707, b, sl, [0, f[1]])).toEqual([
      expect.stringMatching(/^\[crop-plate\] hero T03 ≥ 64em при fx 0 .*за правым краем бокса 1280 × 714/),
    ]);
  });
  it('плита T03: сосед у кромки — под плитой или ≥ 15 % бокса; стена к стене с главным — полоса в два поля (ревью r3 P2-5)', () => {
    // sg-EXT 16:9: ближний 0,3–0,519 — у кромки 1600 × 686 полоса 11 % при любом фокусе
    const sg: Volumes = { main: [0.564, 0.889], top: 0.247, near: [[0.3, 0.519]] };
    const full = fitBox(2560, 1429, '21x9', [0.62, 0.52], sg);
    expect(placeIssues('21x9', 2560, 1429, full, sg, [0.62, 0.6])).toEqual([
      expect.stringMatching(/при любом фокусе.*обрубок 0\.3–0\.519 у кромки плиты 1600 × 686 \(плита 0\.413\): 11 %/),
    ]);
    // zoom 0,8: решатель сдвигает кроп — ближний под плитой во всех боксах 21 : 9, главный правее с полем
    const b = fitBox(2560, 1429, '21x9', [0.62, 0.52], sg, 0.8);
    expect(b.x + 0.413 * b.w).toBeGreaterThanOrEqual((0.519 + 0.004) * 2560 - 1);
    const f = placeFocus('21x9', 2560, 1429, b, focusInCrop([0.62, 0.52], 2560, 1429, b), sg);
    expect(placeIssues('21x9', 2560, 1429, b, sg, f)).toEqual([]);
    // сосед вплотную к главному (sl К2): полоса у кромки не шире двух полей — поле главного; тот же сосед с зазором — обрубок
    const box = { x: 0, y: 0, w: 2086, h: 894 };
    expect(placeIssues('21x9', 2560, 1707, box, { main: [0.371, 0.696], near: [[0.175, 0.371]] }, [0.5, 0.5])).toEqual([]);
    expect(placeIssues('21x9', 2560, 1707, box, { main: [0.371, 0.696], near: [[0.175, 0.36]] }, [0.5, 0.5])).toEqual([
      expect.stringMatching(/обрубок 0\.175–0\.36 у кромки плиты/),
    ]);
  });
  it('небо skyTop — местам под шапкой и текстом; прочие кропы — ниже неба, масштаб — чтобы поместились (ревью r3 P2-1)', () => {
    const top = skyTopRow(1707, 0.1946);
    expect(top).toBe(Math.ceil((1707 * 0.1946) / 1.1946) + SKY_SEAM);
    expect([needsSky('m115'), needsSky('3x2'), needsSky('21x9'), needsSky('og'), needsSky('4x3'), needsSky('16x9')]).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    const f = { focus: [0.68, 0.52] as Focus, importRetouch: { skyTop: 0.1946 } };
    const c16 = cropPlan(f, 2560, 1707, '16x9');
    const w16 = Math.round((1707 - top) * (16 / 9));
    expect(c16.box).toEqual({ x: 2560 - w16, y: top, w: w16, h: 1707 - top }); // фокус x 0,68 — к правому краю
    expect(c16.shifted).toBe(true);
    for (const s of ['4x3', '4x5', '1x1', '5x3'] as const) {
      const { box } = cropPlan(f, 2560, 1707, s);
      expect([box.y >= top, box.y + box.h <= 1707], s).toEqual([true, true]);
    }
    expect(cropPlan(f, 2560, 1707, 'm115').box.h).toBe(1707); // hero — с небом
    expect(cropPlan({ focus: [0.68, 0.52] }, 2560, 1707, '4x3').box.h).toBe(1707); // без неба — как раньше
    expect(zoomBelow(2560, 1707, '4x3', 0)).toBe(1);
  });
  it('мастер в месте T01 ≥ 64em: только проверка фокуса кадра; другие кадры — не в месте', () => {
    const vl: Volumes = { main: [0.598, 0.961], top: 0.349 };
    const whole = { x: 0, y: 0, w: 2560, h: 1707 };
    expect(placeIssues(null, 2560, 1707, whole, vl, [0.68, 0.52], 'vl-EXT')).toEqual([]);
    expect(placeIssues(null, 2560, 1707, whole, vl, [0.68, 0.6], 'vl-EXT')).toEqual([expect.stringMatching(/^\[crop-roof\]/)]);
    expect(placeIssues(null, 2560, 1707, whole, vl, [0.68, 0.6], 'tz-EXT')).toEqual([]);
  });
  it('без объёмов или вне мест — фокус как есть', () => {
    const b = cropBox(2560, 1429, '4x5', [0.5, 0.5]);
    expect(placeFocus('4x5', 2560, 1429, b, [0.3, 0.7], sl)).toEqual([0.3, 0.7]);
    expect(placeFocus('3x2', 2560, 1429, b, [0.3, 0.7])).toEqual([0.3, 0.7]);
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
