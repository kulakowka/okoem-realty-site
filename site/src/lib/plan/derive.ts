// derived.json (D75, 10 §10.7): площади из геометрии для генератора каталога. areaNominal := round1(Σ комнат +
// Σ наружного·k) — у фикстур цен Σ обязана совпасть с номиналом ± 0,01, у прочих ± 0,1, целое (слаг D20) не меняется.
import type { Derived, Layout, PlanFile } from '../../types/catalog.ts';
import { planAreas } from './check.ts';
import { round1 } from './geometry.ts';

export type DerivedEntry = Derived[string];

export function deriveOne(file: PlanFile, l: Layout): DerivedEntry {
  const a = planAreas(file);
  return {
    areaNominal: round1(a.sum),
    areaLiving: a.living,
    areaKitchen: l.target.kitchen === null ? null : a.kitchen,
    rooms: a.rooms.map((r) => ({ id: r.id, type: r.type as DerivedEntry['rooms'][number]['type'], name: r.name, area: r.area })),
  };
}

/** Весь derived.json: ключи по порядку id */
export function deriveAll(files: readonly PlanFile[], layouts: Readonly<Record<string, Layout>>): Derived {
  const out: Derived = {};
  for (const f of [...files].sort((a, b) => a.layoutId.localeCompare(b.layoutId))) {
    const l = layouts[f.layoutId];
    if (!l) throw new Error(`derived: нет ${f.layoutId} в LAYOUTS`);
    out[f.layoutId] = deriveOne(f, l);
  }
  return out;
}

/** Сериализация: один ключ планировки — один блок, комнаты — строкой (стабильный diff) */
export function serializeDerived(d: Derived): string {
  const lines = Object.entries(d).map(([id, v]) => {
    const rooms = v.rooms.map((r) => `      ${JSON.stringify(r)}`).join(',\n');
    return `  ${JSON.stringify(id)}: {"areaNominal": ${v.areaNominal}, "areaLiving": ${v.areaLiving}, "areaKitchen": ${v.areaKitchen},\n    "rooms": [\n${rooms}\n    ]}`;
  });
  return `{\n${lines.join(',\n')}\n}\n`;
}
