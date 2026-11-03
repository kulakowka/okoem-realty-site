// Модули соседних зон, которых ещё нет в main (SPEC §7.1, D125): import.meta.glob даёт пустой объект, пока файла нет, —
// страницы зоны собираются сейчас и берут боевые модули сразу после влития зон-владельцев (как спрайт media у core).
import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import type { ProjectId } from '~/types/catalog';

const first = <T>(m: Record<string, T>): T | undefined => Object.values(m)[0];

/** catalog · src/components/catalog/ChessFilter.astro: `<lot-filter mode="chess">` тулбара T09 (D91 п. 7) */
export interface ChessFilterProps {
  zhk: ProjectId;
  korpus?: number;
}
// TODO(catalog): ChessFilter — в main после влития catalog; до него тулбар без фильтра (без JS он скрыт и так)
export const ChessFilter = first(
  import.meta.glob<AstroComponentFactory>('/src/components/catalog/ChessFilter.astro', { eager: true, import: 'default' }),
);

/** plans · src/lib/plan/genplan.ts: файлы генплана корпусов /plans/genplan-{zhk}-k{n}.svg (30 §30.14.2, D65) */
interface GenplanFiles {
  hasGenplanFile(path: string): boolean;
  genplanSize(zk: ProjectId): { w: number; h: number };
  genplanAlt(zk: ProjectId, highlight?: string): string;
}
// TODO(plans): lib/plan/genplan — в main после влития plans (этап 3); до него файлов генплана нет — картинок тоже
const gp = first(import.meta.glob<GenplanFiles>('/src/lib/plan/genplan.ts', { eager: true }));

/** Файл генплана с корпусом для <img> или null, если plans его не строит */
export function genplanImg(
  zk: ProjectId,
  file: string | null,
  buildingId: string,
): { src: string; w: number; h: number; alt: string } | null {
  if (!gp || !file || !gp.hasGenplanFile(file)) return null;
  const { w, h } = gp.genplanSize(zk);
  return { src: file, w, h, alt: gp.genplanAlt(zk, buildingId) };
}
/** Есть ли у plans файл генплана (вкладка «Генплан» лота T08) */
export const hasGenplanFile = (file: string) => !!gp?.hasGenplanFile(file);
