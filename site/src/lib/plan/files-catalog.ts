// Файлы /plans/{zhk}-{plan}{-m}.{svg,png} (§4.1 FILES, §7.3 З): планировка × ЖК — всегда, зеркальная (`-m`) — если
// она есть у лотов (placement). У всех 50 FloorPlan: без точной геометрии — по черновику scaffold (D110).
import type { ProjectId } from '../../types/catalog.ts';
import { getCatalog, isUnit, type Catalog } from '../catalog/load.ts';

// type, а не interface: пропсы getStaticPaths требуют индексной сигнатуры
export type PlanFileRef = {
  /** имя файла без расширения: `oy-2e-44m`, `tz-2e-48m-m` */
  file: string;
  zhk: ProjectId;
  layoutId: string;
  mirrored: boolean;
};

export function planFileRefs(cat: Catalog = getCatalog()): PlanFileRef[] {
  const out = new Map<string, PlanFileRef>();
  for (const fp of cat.floorPlans) out.set(fp.id, { file: fp.id, zhk: fp.projectId, layoutId: fp.layoutId, mirrored: false });
  for (const l of cat.lots) {
    if (!isUnit(l) || !l.mirrored) continue;
    const file = `${l.projectId}-${l.planSlug}-m`;
    out.set(file, { file, zhk: l.projectId, layoutId: l.layoutId, mirrored: true });
  }
  return [...out.values()].sort((a, b) => a.file.localeCompare(b.file));
}
