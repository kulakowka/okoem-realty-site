// Паспорт вида для <HorizonMeter> (D66, 10 §10.12, 30 §30.11) — адаптер над data: тип — LotView['view'],
// строка — viewLine() и ветка — viewLineKind() из lib/catalog/status.ts. Здесь — только иконка ветки и шкала.
import { viewLine as dataViewLine, viewLineKind } from '~/lib/catalog/status';
import type { LotView } from '~/types/catalog';

export type HorizonView = LotView['view'];

/** Иконка ветки viewLine (30 §30.11): км → horizon; лес, парк, овраг → trees (tree-pine на 16 читается колокольчиком —
 *  ревью дизайна P2-14); вода → waves; луг, долина → sprout; солнце → sun */
const ICON: Record<ReturnType<typeof viewLineKind>, string> = {
  km: 'horizon',
  forest: 'trees',
  park: 'trees',
  ravine: 'trees',
  water: 'waves',
  meadow: 'sprout',
  valley: 'sprout',
  sun: 'sun',
};

export interface ViewLine {
  text: string;
  icon: string;
}
export const viewLine = (v: HorizonView): ViewLine => ({ text: dataViewLine(v), icon: ICON[viewLineKind(v)] });

/** Ширина заполнения шкалы 240 × 8: max(4, round(240 × min(km, 15) / 15)) — без inline style (40 §40.6.3) */
export const fillWidth = (horizonKm: number) => Math.max(4, Math.round((240 * Math.min(horizonKm, 15)) / 15));

/** Без note/asOf сборка падает (30 §30.11) */
export function assertView(v: HorizonView): void {
  if (!v.asOf) throw new Error('[horizon] нет view.asOf');
  if (v.horizonKm < 1 && !v.note) throw new Error('[horizon] horizonKm < 1 без view.note');
}
