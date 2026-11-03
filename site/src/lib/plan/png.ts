// PNG плана 2000 px для фидов (YRL `<image tag="plan">`, YML `picture`) — resvg с TTF Onest, системные шрифты
// выключены (D77, 30 §30.14.1). Только сборка: в _astro/*.js resvg — ошибка [client-deps].
import { Resvg } from '@resvg/resvg-js';
import type { PlanFile } from '../../types/catalog.ts';
import { FONT_FILES } from './fonts.ts';
import { renderPlan } from './render.ts';

export function renderPng(file: PlanFile, mirrored = false): Buffer {
  const svg = renderPlan(file, { mode: 'png', mirrored });
  const r = new Resvg(svg, {
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Onest' },
    shapeRendering: 2,
    textRendering: 2,
  });
  return r.render().asPng();
}

/** Растр произвольного SVG плана (превью миниатюры и инлайна в scripts/plans/scaffold.mjs --preview) */
export function rasterize(svg: string, width: number): Buffer {
  const r = new Resvg(svg, {
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Onest' },
    fitTo: { mode: 'width', value: width },
  });
  return r.render().asPng();
}
