// OG (D62, 30 §30.16.3): перенос, раскладка в безопасной зоне, строки без цен, сверка текстов с core, 10 файлов.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_OG_TEXT } from '~/components/ui/disclaimer';
import { OG_ALT } from '~/lib/seo';
import * as config from './og.config.mjs';
import { DEFAULT_OG, DEMO_LINE, DEMO_OG, RAZDEL, VL2_LINE, zhkNotes } from './og.config.mjs';
import {
  OG_FRAME,
  OG_H,
  OG_MAX_BYTES,
  OG_W,
  OG_WINDOW,
  SAFE,
  adsProblems,
  bboxOf,
  checkLayout,
  clean,
  layoutRazdel,
  layoutZhk,
  overlaySvg,
  viewBoxSize,
  wrap,
  type Fonts,
  type Metrics,
  type Palette,
} from './og.ts';

const SITE = join(import.meta.dirname, '..', '..');
/** Моноширинная метрика: 0,5 кегля на знак — предсказуемый перенос */
const mono = (family: string, weight: number): Metrics => ({
  family,
  weight,
  ascent: 1,
  descent: 0.3,
  advance: (t, size) => [...t].length * size * 0.5,
  missing: (t) => [...t].filter((c) => c === '☃'),
});
const fonts: Fonts = { serif: mono('Source Serif 4', 400), sans: mono('Onest', 500) };
const C: Palette = {
  paper: '#F6F4EE',
  ink: '#191C18',
  brand: '#2A4535',
  muted: '#5C5A52',
  rule: '#7D796E',
  night: '#111A15',
  nightText: '#ECEAE3',
  nightMuted: '#A9B0A8',
  nightRule: '#9DB3A3',
};
const zhk = {
  name: 'zhk-x',
  title: 'Тихий затон',
  where: 'Дмитровское шоссе · 26 км',
  slogan: 'Набережная 900 м',
  accent: '#2F4F5E',
  notes: zhkNotes('tz'),
};

describe('wrap', () => {
  const m = (s: string) => s.length * 10;
  it('жадно по пробелам, U+00A0 не рвётся, U+2060 убирается', () => {
    expect(wrap('Дом с горизонтом', 130, m, 2)).toEqual(['Дом', 'с горизонтом']);
    expect(clean('a⁠b­c')).toBe('abc');
  });
  it('больше строк, чем можно, или слово шире строки — ошибка', () => {
    expect(() => wrap('аа бб вв', 20, m, 2)).toThrow(/3 строк > 2/);
    expect(() => wrap('длинноеслово', 50, m, 3)).toThrow(/шире 50/);
  });
});

describe('раскладка 30 §30.16.3', () => {
  it('zhk (D142 п. 3): плита 0–520 и окно кадра 680 × 630, блок стоит на линии — низ слогана y 400, линия y 430', () => {
    const l = layoutZhk(zhk, fonts, C, 3346 / 842);
    expect(l.plate).toMatchObject({ x: 0, w: 520, h: OG_H, fill: C.paper });
    expect(OG_WINDOW).toEqual({ x: 520, y: 0, w: 680, h: 630 });
    expect(l.wordmark).toMatchObject({ x: 60, y: 49, h: 40 });
    const slogan = l.lines.find((t) => t.text === zhk.slogan)!;
    expect(slogan.fill).toBe(zhk.accent);
    // моно-метрика: вынос 0,3 × 24 = 7,2 → базовая 392; локация на 32 выше, имя — на 52 выше локации
    expect(slogan.y).toBe(392);
    expect(bboxOf(slogan).y + bboxOf(slogan).h).toBeLessThanOrEqual(400);
    expect(l.lines.slice(0, 2).map((t) => [t.text, t.y, t.size])).toEqual([
      ['Тихий затон', 308, 64],
      [zhk.where, 360, 24],
    ]);
    expect(l.lines[0]?.family).toBe('Source Serif 4');
    expect(l.rules).toEqual([{ x0: 60, x1: 480, y: 430, stroke: C.rule, width: 2 }]); // ревью r1 P2-6: 1,5 таяли в превью
    const notes = l.lines.slice(-2);
    expect(notes.map((t) => [t.text, t.size])).toEqual([
      [DEMO_OG, 20],
      [DEMO_LINE, 20],
    ]);
    expect(notes[1]!.y - notes[0]!.y).toBe(26);
    expect(bboxOf(notes[1]!).y + bboxOf(notes[1]!).h).toBeLessThanOrEqual(SAFE.y1);
    expect(bboxOf(notes[0]!).y).toBeGreaterThan(430);
    expect(checkLayout(l)).toEqual([]);
  });
  it('имя и слоган в две строки поднимают блок вверх, низ слогана — на месте', () => {
    const l = layoutZhk({ ...zhk, title: 'Очень длинное имя', slogan: 'Набережная и пирс у самого дома с террасой' }, fonts, C, 4);
    expect(l.lines.slice(0, 5).map((t) => t.y)).toEqual([208, 276, 328, 360, 392]);
    expect(checkLayout(l)).toEqual([]);
  });
  it('default без локации: от имени до слогана 52', () => {
    const l = layoutZhk({ ...zhk, where: undefined, title: 'Дом с горизонтом' }, fonts, C, 4);
    expect(l.lines.slice(0, 3).map((t) => [t.text, t.y])).toEqual([
      ['Дом с', 272],
      ['горизонтом', 340],
      [zhk.slogan, 392],
    ]);
  });
  it('vl и default — с оговоркой D82', () => {
    expect(zhkNotes('vl')).toEqual([DEMO_OG, DEMO_LINE, VL2_LINE]);
    expect(zhkNotes('sg')).toHaveLength(2);
  });
  it('razdel: фон pine-950, горизонт во всю ширину, кольцо знака — линия на 4/11 радиуса ниже центра', () => {
    const l = layoutRazdel('razdel-novosti', 'Новости и журнал «Окоёма»', 'Демо', fonts, C, 4);
    expect(l.bg).toBe(C.night);
    expect(l.rules[0]).toMatchObject({ x0: 0, x1: OG_W, y: 430 });
    const r = l.rings[0]!;
    expect(r.cy + (r.r * 4) / 11).toBeCloseTo(430, 1);
    expect([l.rules[0]?.width, r.width, r.opacity]).toEqual([2, 3, 0.7]); // в превью 480 px ≈ 0,8–1,2 px
    expect(Math.max(...l.lines.map((t) => t.x + t.width))).toBeLessThan(r.cx - r.r);
    expect(checkLayout(l)).toEqual([]);
  });
  it('нет глифа — ошибка; вылет из безопасной зоны и пересечение с линией — ошибки checkLayout', () => {
    expect(() => layoutZhk({ ...zhk, slogan: 'Снеговик ☃' }, fonts, C, 4)).toThrow(/нет глифов U\+2603/);
    const l = layoutZhk(zhk, fonts, C, 4);
    l.lines[0]!.x = 20;
    l.lines[1]!.y = 440;
    const e = checkLayout(l).join('\n');
    expect(e).toMatch(/вне безопасной зоны/);
    expect(e).toMatch(/пересекает линию y 430/);
  });
  it('viewBox вордмарка после svgo: «0-174 836.5 210.5» — ширина и высота (без NaN)', () => {
    expect(viewBoxSize('0-174 836.5 210.5')).toEqual([836.5, 210.5]);
    expect(viewBoxSize('0 -696 3346 842')).toEqual([3346, 842]);
    expect(viewBoxSize('0,0,.5,1e2')).toEqual([0.5, 100]);
    const wm = readFileSync(join(SITE, 'src/components/ui/brand/wordmark.svg'), 'utf8');
    const [w, h] = viewBoxSize(/viewBox="([^"]+)"/.exec(wm)?.[1] ?? '');
    expect(w / h).toBeGreaterThan(2);
  });
  it('overlaySvg: текст экранирован, вордмарк вложенным svg, 1200 × 630', () => {
    const l = layoutZhk({ ...zhk, slogan: 'A & B' }, fonts, C, 4);
    const svg = overlaySvg(l, { viewBox: '0 -696 3346 842', body: '<path d="M0 0"/>' });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1200" height="630"/);
    expect(svg).toContain('>A &amp; B</text>');
    expect(svg).toContain('viewBox="0 -696 3346 842" fill="#2A4535"><path d="M0 0"/></svg>');
  });
});

describe('строки OG', () => {
  it('без цен, платежей, % и счётчиков; «Рублёво-Успенское» — не цена', () => {
    expect(adsProblems('от 12 млн ₽')).toHaveLength(2);
    expect(adsProblems('Ставка 6 %')).toHaveLength(2);
    expect(adsProblems('Осталось 3 квартиры')).toEqual(['цены, платежи или счётчики']);
    expect(adsProblems('Рублёво‑Успенское шоссе · 14 км')).toEqual([]);
    for (const t of [...Object.values(RAZDEL), DEMO_OG, DEMO_LINE, VL2_LINE, DEFAULT_OG.title, DEFAULT_OG.sub(5)])
      expect(adsProblems(t), t).toEqual([]);
  });
  it('в og.config.mjs — только видимый текст: латиницы нет (lint-content [latin] читает каждую строку модуля)', () => {
    const strings = (v: unknown): string[] =>
      typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
    const all = strings({ ...config });
    expect(all.length).toBeGreaterThan(8);
    expect(all.filter((t) => /[A-Za-z]{2,}/.test(t))).toEqual([]);
  });
  it('вторая строка не повторяет Dz: ни «ИИ», ни «Демо» (ревью r1 10.11 P2-6)', () => {
    expect(DEMO_LINE).not.toMatch(/ИИ|[Дд]емо/);
    expect(OG_FRAME.default).toBe('vl-EXT');
    expect(OG_FRAME.zhk('sl')).toBe('sl-EXT');
  });
  it('Dz og = DEMO_OG_TEXT core; заголовки razdel = og:image:alt (OG_ALT)', () => {
    expect(DEMO_OG).toBe(DEMO_OG_TEXT);
    for (const [name, title] of Object.entries(RAZDEL)) expect(OG_ALT[name], name).toBe(title);
    expect(DEFAULT_OG.sub(5)).toBe('5 жилых комплексов в Подмосковье');
  });
});

describe('public/og (make-og.mjs)', () => {
  const names = [
    ...['sosnovaya-gryada', 'starye-lipy', 'tihiy-zaton', 'olhovyy-yar', 'vysokiy-lug'].map((s) => `zhk-${s}`),
    ...Object.keys(RAZDEL),
    'default',
  ];
  const built = names.every((n) => existsSync(join(SITE, 'public/og', `${n}.jpg`)));
  it.skipIf(!built)('10 файлов D62: JPEG 1200 × 630 ≤ 120 КБ, IPTC у кадров ИИ', async () => {
    const sharp = (await import('sharp')).default;
    expect(names).toHaveLength(10);
    for (const n of names) {
      const buf = readFileSync(join(SITE, 'public/og', `${n}.jpg`));
      const meta = await sharp(buf).metadata();
      expect([n, meta.format, meta.width, meta.height]).toEqual([n, 'jpeg', OG_W, OG_H]);
      expect(buf.length, n).toBeLessThanOrEqual(OG_MAX_BYTES);
      expect([n, meta.xmp?.toString().includes('trainedAlgorithmicMedia') ?? false]).toEqual([n, !n.startsWith('razdel-')]);
    }
  });
});
