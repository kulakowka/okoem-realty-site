// Иконки и фавиконы (30 §30.15–30.16.2, D77, D134 п. 2): набор 96, разбор файлов, символы спрайта, файлы в git = сборке.
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { faviconSvg, hintSmall, icoOf, markIcon, parseMark, webmanifest } from './brand.ts';
import {
  ALIAS,
  BRAND_FIELD,
  ICON_GROUPS,
  ICONS,
  INLINE,
  INLINE_MAX,
  MIN_SIZE,
  SPRITE_MAX_BR,
  buildSprite,
  parseIcon,
  sourceOf,
  symbolOf,
  symbolsOf,
  viewBoxOf,
} from './icons.ts';

const SITE = join(import.meta.dirname, '..', '..');
const DIR = join(SITE, 'src/assets/media/icons');
const files = new Map(
  readdirSync(DIR)
    .filter((f) => f.endsWith('.svg'))
    .map((f) => [f.slice(0, -4), readFileSync(join(DIR, f), 'utf8')]),
);
const sprite = readFileSync(join(SITE, 'src/assets/media/icons.svg'), 'utf8');
/**
 * В worktree других зон `src/assets/media` — симлинк на main (zone.sh setup): файлы иконок и спрайт там — main, а набор
 * и сборщик — их ветки; сверку «файлы = набор = спрайт» держит только своя копия (входящие qa-gates 04.11)
 */
const SHARED = lstatSync(join(SITE, 'src/assets/media')).isSymbolicLink();

describe('набор 30 §30.15', () => {
  it('96 = 79 Lucide + 14 своих + 3 бренда, без дублей (D134 п. 2: + mail — почта строкой в #menu)', () => {
    expect(ICONS).toHaveLength(96);
    expect(new Set(ICONS).size).toBe(96);
    expect(ICONS.filter((n) => sourceOf(n) === 'lucide')).toHaveLength(79);
    expect(ICON_GROUPS.actions).toContain('mail');
    expect(ICON_GROUPS.own).toHaveLength(14);
    expect(ICON_GROUPS.brand).toEqual(['telegram', 'vk', 'max']);
  });
  it('иконки вьюера плана (просьба lot) и 5 символов 1Э — в наборе', () => {
    for (const n of ['maximize-2', 'zoom-in', 'zoom-out', ...INLINE]) expect(ICONS).toContain(n);
  });
  it.skipIf(SHARED)('файлы — ровно набор без псевдонимов; Lucide — копия lucide-static 1.66.0 как есть', () => {
    expect([...files.keys()].sort()).toEqual(ICONS.filter((n) => !ALIAS[n]).sort());
    for (const n of ICONS.filter((i) => sourceOf(i) === 'lucide'))
      expect(files.get(n), n).toBe(readFileSync(join(SITE, 'node_modules/lucide-static/icons', `${n}.svg`), 'utf8'));
  });
});

describe('parseIcon / symbolOf', () => {
  const lucide = `<!-- @license -->\n<svg class="lucide" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <line x1="21" x2="16.65" y1="21" y2="16.65" />\n  <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" class="x" />\n</svg>`;
  it('атрибуты с цифрами (x1, y2) и заливка точки сохраняются, class и штрих файла — нет', () => {
    const icon = parseIcon(lucide);
    expect(icon.filled).toBe(false);
    expect(icon.shapes).toEqual([
      {
        tag: 'line',
        attrs: [
          ['x1', '21'],
          ['x2', '16.65'],
          ['y1', '21'],
          ['y2', '16.65'],
        ],
      },
      {
        tag: 'circle',
        attrs: [
          ['cx', '16.5'],
          ['cy', '7.5'],
          ['r', '.5'],
          ['fill', 'currentColor'],
        ],
      },
    ]);
  });
  it('штриховой символ: 1,5 и vector-effect на каждой фигуре; бренд — заливка без штриха', () => {
    const s = symbolOf('zoom', parseIcon(lucide));
    expect(s).toMatch(/^<symbol id="i-zoom" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">/);
    expect(s.match(/vector-effect="non-scaling-stroke"/g)).toHaveLength(2);
    const brand = symbolOf('b', parseIcon('<svg viewBox="0 0 24 24" fill="currentColor"><path d="M0 0h24v24H0z"/></svg>'));
    expect(brand).toBe('<symbol id="i-b" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M0 0h24v24H0z"/></symbol>');
  });
  it('точка Lucide (нулевой отрезок h.01) → залитый круг r 0,9 без штриха и vector-effect (ревью r1 P2-4)', () => {
    const icon = parseIcon('<svg viewBox="0 0 24 24" fill="none"><path d="M12 8h.01" /><path d="M3 19 v.01"/><path d="M8 5h13"/></svg>');
    expect(icon.shapes.map((x) => x.tag)).toEqual(['circle', 'circle', 'path']);
    const sym = symbolOf('i', icon);
    expect(sym).toContain('<circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none"/>');
    expect(sym.match(/vector-effect/g)).toHaveLength(1);
  });
  it('поле бренда: viewBox по центру сетки 24 (20 ед. — 2–22 как у Lucide)', () => {
    expect(viewBoxOf('0 0 24 24')).toBe('0 0 24 24');
    expect(viewBoxOf('0 0 24 24', 20)).toBe('-2.4 -2.4 28.8 28.8');
    expect(viewBoxOf('0 0 24 24', 24)).toBe('0 0 24 24');
  });
  it('не сетка 24, группы и пустые файлы — ошибка [icon-set]', () => {
    expect(() => parseIcon('<svg viewBox="0 0 32 32"><path d="M0 0"/></svg>', 'a')).toThrow(/сетка 24/);
    expect(() => parseIcon('<svg viewBox="0 0 24 24"><g><path d="M0 0"/></g></svg>', 'a')).toThrow(/<g>/);
    expect(() => parseIcon('<svg viewBox="0 0 24 24"></svg>', 'a')).toThrow(/пустая/);
  });
  it.skipIf(SHARED)('buildSprite: нет файла или лишний — ошибка', () => {
    const less = new Map(files);
    less.delete('horizon');
    expect(() => buildSprite(less)).toThrow(/нет файлов: horizon/);
    expect(() => buildSprite(new Map([...files, ['extra', files.get('x') as string]]))).toThrow(/лишние: extra/);
  });
});

describe.skipIf(SHARED)('спрайт src/assets/media/icons.svg', () => {
  it('= сборке из файлов (build-icons.mjs запускали после правки)', () => {
    expect(sprite).toBe(buildSprite(files));
  });
  it('[icon-set]: 96 символов i-{name} в порядке набора; ≤ 12 КБ br; 1Э ≤ 1,5 КБ', () => {
    const symbols = symbolsOf(sprite);
    expect([...symbols.keys()]).toEqual(ICONS);
    expect(brotliCompressSync(sprite).length).toBeLessThanOrEqual(SPRITE_MAX_BR);
    expect(INLINE.reduce((s, n) => s + (symbols.get(n)?.length ?? 0), 0)).toBeLessThanOrEqual(INLINE_MAX);
  });
  it('ревью r1: точек h.01 нет; бренды в поле 20 / 19; max — облачко Lucide; свои 16-px знаки упрощены', () => {
    const symbols = symbolsOf(sprite);
    expect(sprite).not.toMatch(/h\.01|v\.01/);
    expect(symbols.get('info')).toContain('r=".9" fill="currentColor" stroke="none"');
    expect(BRAND_FIELD).toEqual({ telegram: 20, vk: 19 });
    expect(symbols.get('telegram')).toContain('viewBox="-2.4 -2.4 28.8 28.8"');
    expect(symbols.get('max')?.replace('i-max', 'i-message-circle')).toBe(symbols.get('message-circle'));
    expect(symbols.get('facade-select')?.match(/<rect/g)).toHaveLength(4);
    expect(MIN_SIZE).toEqual({ 'trade-in': 20, storage: 20 });
  });
  it('ревью r1 10.11 P2-5: mcd — линия с двумя полыми станциями (не «•••»), elevator — две створки и ▲▼ над ними', () => {
    const symbols = symbolsOf(sprite);
    const mcd = symbols.get('mcd') ?? '';
    expect(mcd.match(/<circle [^>]*r="2.75"/g)).toHaveLength(2);
    expect(mcd).not.toMatch(/fill="currentColor"/); // станции полые: на 16 px просвет ≈ 2,2 px
    expect(mcd.match(/<path /g)).toHaveLength(3); // хвосты и перегон
    const lift = symbols.get('elevator') ?? '';
    expect(lift.match(/fill="currentColor" stroke="none"/g)).toHaveLength(2); // ▲▼ залиты — на 16 px не тают
    expect(lift).toContain('<rect x="4.5" y="9.5" width="15" height="12" rx="1"');
    expect(lift).toContain('<path d="M12 9.5v12"'); // шов створок
  });
  it('horizon (ревью P2-14): кольцо знака, рассечённое горизонтом, без засечки-«зонта»', () => {
    expect(symbolsOf(sprite).get('horizon')).toContain('<circle cx="12" cy="11" r="7"');
    expect(symbolsOf(sprite).get('horizon')).toContain('<path d="M2 13.5h20"');
  });
});

describe('фавиконы 30 §30.16.2', () => {
  const mark = readFileSync(join(SITE, 'src/components/ui/brand/mark.svg'), 'utf8');
  it('знак core: viewBox 32, кольцо и линия горизонта', () => {
    const m = parseMark(mark);
    expect(m.size).toBe(32);
    expect(m.body).toMatch(/<circle[^>]+r="11"/);
  });
  it('favicon.svg: pine-700; в тёмной теме — кольцо chalk-50 на круге pine-700 r 15 (D142 п. 4)', () => {
    const svg = faviconSvg(mark, '#2A4535', '#F6F4EE');
    expect(svg).toContain('g{stroke:#2A4535}@media (prefers-color-scheme:dark){g{stroke:#F6F4EE}.b{fill:#2A4535}}');
    // круг — под знаком (до <g>), по центру viewBox 32, без заливки вне тёмной темы (fill="none" корня)
    expect(svg).toMatch(/fill="none"><style>[^<]*<\/style><circle class="b" cx="16" cy="16" r="15"\/><g>/);
    // знак целиком внутри круга: кольцо r 11 + 1,5 у cy 15 и линия горизонта y 19 ± 1 от x 2 до 30
    expect(Math.hypot(0, 15 - 16) + 11 + 1.5).toBeLessThanOrEqual(15);
    for (const [x, y] of [
      [2, 18],
      [2, 20],
      [30, 18],
      [30, 20],
    ])
      expect(Math.hypot(x - 16, y - 16)).toBeLessThanOrEqual(15);
    expect(readFileSync(join(SITE, 'public/favicon.svg'), 'utf8')).toBe(svg);
  });
  it('markIcon: доля знака и непрозрачный фон', () => {
    const s = markIcon(mark, { fg: '#fff', bg: '#000', share: 0.5 });
    expect(s).toContain('viewBox="0 0 64 64"');
    expect(s).toContain('<rect width="64" height="64" fill="#000"/>');
    expect(s).toContain('translate(16 16)');
    expect(() => markIcon(mark, { fg: '#fff', share: 0 })).toThrow();
  });
  it('hintSmall: кольцо 3 → 4 при том же внешнем крае, линия не меняется', () => {
    const h = hintSmall(parseMark(mark).body);
    expect(h).toContain('r="10.5" stroke-width="4"');
    expect(h).toContain('<path d="M2 19h28" stroke-width="2"/>');
  });
  it('icoOf: заголовок ICO и смещения PNG', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([4, 5]);
    const ico = icoOf([
      { size: 16, png: a },
      { size: 32, png: b },
    ]);
    expect([ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([1, 2]);
    expect([ico[6], ico.readUInt32LE(6 + 12), ico[22], ico.readUInt32LE(22 + 12)]).toEqual([16, 38, 32, 41]);
    expect([...ico.subarray(38)]).toEqual([1, 2, 3, 4, 5]);
  });
  it('site.webmanifest: chalk-50, три иконки, maskable; файл = сборке', () => {
    const m = JSON.parse(webmanifest('#F6F4EE'));
    expect([m.theme_color, m.background_color, m.short_name, m.display]).toEqual(['#F6F4EE', '#F6F4EE', 'Окоём', 'browser']);
    expect(m.icons.map((i: { src: string }) => i.src)).toEqual(['/icon-192.png', '/icon-512.png', '/icon-maskable-512.png']);
    expect(readFileSync(join(SITE, 'public/site.webmanifest'), 'utf8')).toBe(webmanifest('#F6F4EE'));
  });
  it('растровые файлы есть и нужного размера', async () => {
    const sharp = (await import('sharp')).default;
    const want = {
      'favicon-120.png': 120,
      'apple-touch-icon.png': 180,
      'icon-192.png': 192,
      'icon-512.png': 512,
      'icon-maskable-512.png': 512,
    };
    for (const [f, size] of Object.entries(want)) {
      const meta = await sharp(join(SITE, 'public', f)).metadata();
      expect([f, meta.width, meta.height]).toEqual([f, size, size]);
      expect([f, meta.hasAlpha]).toEqual([f, false]);
    }
  });
});
