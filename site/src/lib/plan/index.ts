// Публичный API зоны plans для страниц и компонентов (SPEC §7.3 Г `<PlanSvg>`, 30 §30.14.1). Только сборка.
import { LAYOUTS } from '../../data/catalog.config.ts';
import type { PlanFile } from '../../types/catalog.ts';
import { unitName } from '../catalog/status.ts';
import { planIds, readPlan } from './files.ts';
import { inlineLabels, renderPlan, roseAngle, thumbSize, type PlanMode } from './render.ts';

export type { PlanMode };
export { roseAngle };

/** Планировки с готовой геометрией (src/data/plans/{id}.json) */
export const readyLayouts = (): string[] => planIds();

export function planFile(layoutId: string): PlanFile {
  const f = readPlan(layoutId);
  if (!f) throw new Error(`plan: нет геометрии ${layoutId} (src/data/plans/${layoutId}.json) — геометрия остальных планировок — фаза 1`);
  return f;
}
export const hasPlan = (layoutId: string) => readPlan(layoutId) !== null;

/** <title> плана: «План: 1-комнатная (евро-2)», у многоуровневых — с уровнем; без площадей (D90) */
export function planTitle(layoutId: string, level = 1): string {
  const l = LAYOUTS[layoutId];
  const name = l ? unitName(l) : layoutId;
  return `План: ${name}${l && l.levels > 1 ? `, ${level} уровень` : ''}`;
}

export interface PlanSvgOptions {
  mode: PlanMode;
  mirrored?: boolean;
  level?: number;
  /** угол стрелки «С» по часовой, градусы — roseAngle(azimuthDeg, rotationDeg, mirrored); нет — без розы */
  north?: number;
  title?: string;
}
export function planSvg(layoutId: string, o: PlanSvgOptions): string {
  return renderPlan(planFile(layoutId), { ...o, title: o.title ?? planTitle(layoutId, o.level) });
}

/** Размер миниатюры в px для <img width height> (30 §30.9.2) */
export const planThumbSize = (layoutId: string, level = 1) => thumbSize(planFile(layoutId), level);

/** Номера в кружках инлайн-плана — для строк HTML-экспликации («1 · Гардеробная»), по id помещения */
export function planMarkers(layoutId: string, level = 1, mirrored = false): Map<string, number> {
  return new Map(inlineLabels(planFile(layoutId), level, mirrored).markers.map((m) => [m.room, m.n]));
}
