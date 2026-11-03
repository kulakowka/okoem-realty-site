// Минимальные типы fontkit 2.x — ровно то, что берут метрики подписей планов (своих типов у пакета нет)
declare module 'fontkit' {
  export interface GlyphRun {
    advanceWidth: number;
  }
  export interface Font {
    unitsPerEm: number;
    ascent: number;
    descent: number;
    capHeight: number;
    familyName: string;
    layout(text: string): GlyphRun;
    hasGlyphForCodePoint(cp: number): boolean;
  }
  export function openSync(path: string): Font | { fonts: Font[] };
}
