// Паспорт вида для <HorizonMeter> (D66, 10 §10.12, 30 §30.11).
// TODO(data): тип — LotView['view'] из src/types/catalog.ts, строка — viewLine() из lib/catalog/status.ts.
// Здесь — фикстура с теми же правилами: horizonKm ≥ 2 → «Вид на {km}», природная сторона → «Окна на …», иначе солнце.
import { formatNumber, km } from '~/lib/format';

export type Nature = 'forest' | 'park' | 'water' | 'ravine' | 'meadow' | 'valley';
export interface HorizonView {
  side: 'T' | 'R' | 'B' | 'L';
  band: 'low' | 'mid' | 'high' | 'roof';
  horizonKm: number;
  openSectorDeg: number;
  sunHoursMarch: number;
  note: string | null;
  asOf: string;
  /** Природа стороны side (из lot.views) — для ветки «Окна на …» */
  nature?: Nature;
}
const ON: Record<Nature, string> = { forest: 'лес', park: 'парк', water: 'воду', ravine: 'овраг', meadow: 'луг', valley: 'долину' };
/** Иконка ветки viewLine (30 §30.11) */
const ICON: Record<Nature, string> = {
  forest: 'tree-pine',
  park: 'trees',
  ravine: 'trees',
  water: 'waves',
  meadow: 'sprout',
  valley: 'sprout',
};

export interface ViewLine {
  text: string;
  icon: string;
}
export function viewLine(v: HorizonView): ViewLine {
  if (v.horizonKm >= 2) return { text: `Вид на ${km(v.horizonKm)}`, icon: 'horizon' };
  if (v.nature) return { text: `Окна на ${ON[v.nature]}`, icon: ICON[v.nature] };
  return { text: `${formatNumber(v.sunHoursMarch)} ч солнца в марте`, icon: 'sun' };
}

/** Ширина заполнения шкалы 240 × 8: max(4, round(240 × min(km, 15) / 15)) — без inline style (40 §40.6.3) */
export const fillWidth = (horizonKm: number) => Math.max(4, Math.round((240 * Math.min(horizonKm, 15)) / 15));

/** Без note/asOf сборка падает (30 §30.11) */
export function assertView(v: HorizonView): void {
  if (!v.asOf) throw new Error('[horizon] нет view.asOf');
  if (v.horizonKm < 1 && !v.note) throw new Error('[horizon] horizonKm < 1 без view.note');
}
