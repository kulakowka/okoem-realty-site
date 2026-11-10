// Экспликация T07 и T08 (D90 п. 2, 30 §30.14.1): T07 — номинал из точной геометрии (PlanView.explication = derived.json),
// T08 — площади лота (LotView.explication); номера строк — номера в кружках инлайн-плана (planMarkers той же стороны),
// по уровням; наружное — засчитанной площадью `part` (area·k до сотых): Σ строк = итог точно (D90 п. 2, SPEC §6.6).
// Черновик scaffold (D110) экспликации не даёт: PlanView.explication = null → таблицы нет.
import { planFile, planMarkers } from '../../lib/plan/index.ts';
import type { Outdoor, OutdoorRow, PlanView } from '../../types/catalog.ts';

export interface ExplRow {
  /** Номер в кружке на плане, если подпись не влезла */
  n?: number;
  name: string;
  area: number;
}
export interface Explication {
  levels: { level: number; rows: ExplRow[] }[];
  outdoor: (OutdoorRow & { name: string })[];
  /** Σ комнат + Σ outdoor[].part = итог (номинал T07, площадь лота T08) */
  total: number;
}

const OUTDOOR_NAME: Readonly<Record<Outdoor['type'], string>> = { loggia: 'Лоджия', balcony: 'Балкон', terrace: 'Терраса', garden: 'Сад' };

type ExplInput = Pick<PlanView, 'layoutId' | 'explication' | 'outdoor' | 'areaNominal'>;
/** Строки экспликации по уровням или null (черновая геометрия); mirrored — номера кружков зеркального плана */
export function explicationOf(plan: ExplInput, mirrored = false): Explication | null {
  const rows = plan.explication;
  if (!rows?.length) return null;
  const file = planFile(plan.layoutId);
  // порядок derived.json = порядок помещений по уровням геометрии
  const ids = file.levels.flatMap((g) => g.rooms.map((r) => ({ id: r.id, level: g.level })));
  const same = ids.length === rows.length;
  const levels = file.levels.map((g) => {
    const marks = planMarkers(plan.layoutId, g.level, mirrored);
    return {
      level: g.level,
      rows: rows.flatMap((r, i) => {
        const at = same ? ids[i] : undefined;
        if (same ? at?.level !== g.level : g.level !== 1) return [];
        const n = at ? marks.get(at.id) : undefined;
        return [{ ...(n ? { n } : {}), name: r.name, area: r.area }];
      }),
    };
  });
  return {
    levels: levels.filter((l) => l.rows.length),
    outdoor: plan.outdoor.map((o) => ({ ...o, name: OUTDOOR_NAME[o.type] })),
    total: plan.areaNominal,
  };
}

/** Черновая геометрия (D110): площадей нет — только расшифровка номеров в кружках, по уровням */
export function markerLegend(plan: Pick<PlanView, 'layoutId'>): { level: number; rows: { n: number; name: string }[] }[] {
  return planFile(plan.layoutId)
    .levels.map((g) => {
      const marks = planMarkers(plan.layoutId, g.level);
      const rows = g.rooms.flatMap((r) => {
        const n = marks.get(r.id);
        return n ? [{ n, name: r.name }] : [];
      });
      return { level: g.level, rows: rows.sort((a, b) => a.n - b.n) };
    })
    .filter((l) => l.rows.length);
}
