// Шрифты планов (D77, 30 §30.4.1): статические TTF Onest 500/600 из build-fonts.sh — для метрик подписей (fontkit,
// D75) и растра resvg. Только сборка и тесты: в _astro/*.js fontkit и resvg — ошибка [client-deps].
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';

// В бандле Astro import.meta.url указывает на чанк — тогда от cwd (site/), как lib/catalog/load.ts
const here = fileURLToPath(new URL('../../assets/fonts/', import.meta.url));
export const FONT_DIR = existsSync(join(here, 'onest-500.ttf'))
  ? here
  : join(process.env.OKOEM_SITE_DIR ?? process.cwd(), 'src', 'assets', 'fonts');
export const FONT_FILES = ['onest-500.ttf', 'onest-600.ttf'].map((f) => join(FONT_DIR, f));

export type Weight = 500 | 600;
interface Face {
  upm: number;
  capHeight: number;
  ascent: number;
  descent: number;
  advance: (s: string) => number;
}
const faces = new Map<Weight, Face>();

function face(weight: Weight): Face {
  const hit = faces.get(weight);
  if (hit) return hit;
  const f = fontkit.openSync(join(FONT_DIR, `onest-${weight}.ttf`)) as fontkit.Font;
  const cache = new Map<string, number>();
  const made: Face = {
    upm: f.unitsPerEm,
    capHeight: f.capHeight,
    ascent: f.ascent,
    descent: f.descent,
    advance: (s) => {
      let v = cache.get(s);
      if (v === undefined) {
        v = f.layout(s).advanceWidth;
        cache.set(s, v);
      }
      return v;
    },
  };
  faces.set(weight, made);
  return made;
}

/** Ширина строки и высота прописных в тех же единицах, что и кегль */
export function measure(text: string, size: number, weight: Weight = 500): { w: number; cap: number; asc: number; desc: number } {
  const f = face(weight);
  const k = size / f.upm;
  return { w: f.advance(text) * k, cap: f.capHeight * k, asc: f.ascent * k, desc: -f.descent * k };
}
