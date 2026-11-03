// Публичный API зоны plans для страниц и компонентов (SPEC §7.3 Г `<PlanSvg>`, 30 §30.14.1). Только сборка.
// Нет точной геометрии src/data/plans/{id}.json — черновик scaffold по мастеру kLayout (D110): API не бросает,
// страницы и файлы /plans/* есть у всех 50 FloorPlan; hasPlan() — признак точной геометрии, isDraft() — черновика.
// Площади черновика не источник правды: derived.json и экспликация (D90) — только из точной геометрии.
import { LAYOUTS } from '../../data/catalog.config.ts';
import type { PlanFile } from '../../types/catalog.ts';
import { unitName } from '../catalog/status.ts';
import { planIds, readOverride, readPlan } from './files.ts';
import { inlineLabels, renderPlan, roseAngle, thumbSize, type PlanMode } from './render.ts';
import { scaffold } from './scaffold.ts';

export type { PlanMode };
export { roseAngle };

/** Планировки с точной геометрией (src/data/plans/{id}.json) */
export const readyLayouts = (): string[] => planIds();

const drafts = new Map<string, PlanFile>();
/** Черновик scaffold (мастер + оверрайд, если есть), мемо на сборку */
function draftOf(layoutId: string): PlanFile {
  let f = drafts.get(layoutId);
  if (!f) {
    const l = LAYOUTS[layoutId];
    if (!l) throw new Error(`plan: нет планировки ${layoutId} в LAYOUTS (catalog.config.ts)`);
    f = scaffold(l, readOverride(layoutId)).file;
    drafts.set(layoutId, f);
  }
  return f;
}

/** Геометрия для рендера: точная, иначе черновик (D110) */
export const planFile = (layoutId: string): PlanFile => readPlan(layoutId) ?? draftOf(layoutId);
/** Есть точная геометрия (src/data/plans/{id}.json) */
export const hasPlan = (layoutId: string) => readPlan(layoutId) !== null;
/** Рендер идёт по черновику scaffold */
export const isDraft = (layoutId: string) => !hasPlan(layoutId);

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
  const svg = renderPlan(planFile(layoutId), { ...o, title: o.title ?? planTitle(layoutId, o.level) });
  return o.mode === 'inline' && isDraft(layoutId) ? svg.replace('<svg class="plan"', '<svg class="plan plan--draft"') : svg;
}

/** Размер миниатюры в px для <img width height> (30 §30.9.2) */
export const planThumbSize = (layoutId: string, level = 1) => thumbSize(planFile(layoutId), level);

/** Номера в кружках инлайн-плана — для строк HTML-экспликации («1 · Гардеробная»), по id помещения */
export function planMarkers(layoutId: string, level = 1, mirrored = false): Map<string, number> {
  return new Map(inlineLabels(planFile(layoutId), level, mirrored).markers.map((m) => [m.room, m.n]));
}
