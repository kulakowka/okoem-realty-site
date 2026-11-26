// Фавиконы и манифест из знака core (30 §30.16.1–2): «О», рассечённая горизонтом, viewBox 32. Чистые функции —
// SVG для растра, ICO-контейнер, site.webmanifest; растр (resvg) и запись — в build-icons.mjs.

export interface Mark {
  /** Фигуры знака без цвета штриха (цвет — от обёртки) */
  body: string;
  size: number;
}

/** Разбор brand/mark.svg: квадратный viewBox `0 0 N N`, цвет штриха корня снимаем — его задаёт место */
export function parseMark(svg: string): Mark {
  const m = /<svg\b([^>]*)>([\s\S]*)<\/svg>/.exec(svg);
  const vb = m && /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(m[1] ?? '');
  if (!m || !vb || vb[1] !== vb[2]) throw new Error('brand/mark.svg: нужен квадратный viewBox 0 0 N N');
  return { body: (m[2] ?? '').trim(), size: Number(vb[1]) };
}

/**
 * favicon.svg (30 §30.16.2, D142 п. 4): pine-700 без фона; в тёмной теме браузера — кольцо chalk-50 на круге pine-700
 * r 15 по центру (знак держит свой тон на любой тёмной вкладке). Круг без заливки в светлой теме — один файл, без JS
 */
export function faviconSvg(svg: string, ink: string, paper: string): string {
  const { body, size } = parseMark(svg);
  const c = size / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" fill="none">` +
    `<style>g{stroke:${ink}}@media (prefers-color-scheme:dark){g{stroke:${paper}}.b{fill:${ink}}}</style>` +
    `<circle class="b" cx="${c}" cy="${c}" r="${c - 1}"/><g>${body}</g></svg>\n`
  );
}

/**
 * Квадратная иконка: знак занимает долю `share` стороны по центру, фон `bg` без прозрачности (apple-touch, PWA).
 * Без `bg` — прозрачный фон (favicon.ico).
 */
export function markIcon(svg: string, { fg, bg, share }: { fg: string; bg?: string; share: number }): string {
  if (!(share > 0 && share <= 1)) throw new Error(`markIcon: доля ${share} вне (0, 1]`);
  const { body, size } = parseMark(svg);
  const side = round(size / share);
  const off = round((side - size) / 2);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" fill="none">` +
    (bg ? `<rect width="${side}" height="${side}" fill="${bg}"/>` : '') +
    `<g transform="translate(${off} ${off})" stroke="${fg}">${body}</g></svg>`
  );
}
const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Хинтинг для 16 px (favicon.ico): кольцо штрихом 3 из 32 даёт 1,5 px — серый полупиксель. Штрих кольца ×4/3
 * (2 px), радиус меньше на половину прибавки — внешний край на месте; линия горизонта (2 → 1 px) не меняется.
 */
export function hintSmall(svg: string): string {
  return svg.replace(/<circle\b([^>]*)\/>/g, (all, a: string) => {
    const r = Number(/\br="([\d.]+)"/.exec(a)?.[1]);
    const w = Number(/\bstroke-width="([\d.]+)"/.exec(a)?.[1]);
    if (!(r > 0 && w > 0)) return all;
    const w2 = round((w * 4) / 3);
    return `<circle${a.replace(/\br="[\d.]+"/, `r="${round(r - (w2 - w) / 2)}"`).replace(/\bstroke-width="[\d.]+"/, `stroke-width="${w2}"`)}/>`;
  });
}

/** ICO с PNG внутри (16 и 32; так читают все браузеры с IE11 и Яндекс) */
export function icoOf(images: { size: number; png: Uint8Array }[]): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, o);
    head.writeUInt8(size >= 256 ? 0 : size, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => Buffer.from(i.png))]);
}

/** site.webmanifest (30 §30.16.2): сайт, не PWA — display browser; имя — title T01 (50 §50.8) */
export function webmanifest(paper: string): string {
  const icons = [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];
  const m = {
    name: 'Окоём — новостройки у леса и воды в Подмосковье',
    short_name: 'Окоём',
    lang: 'ru',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'browser',
    theme_color: paper,
    background_color: paper,
    icons,
  };
  return `${JSON.stringify(m, null, 2)}\n`;
}
