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
