// Запись src/data/plans/{id}.json в виде эталона L03 (10 §10.7): элемент массива — строка, порядок ключей — схемы.
import type { PlanFile, PlanGeometry } from '../../types/catalog.ts';

const KEYS: readonly (keyof PlanGeometry)[] = [
  'level',
  'outline',
  'rooms',
  'openings',
  'outdoor',
  'bearing',
  'stairs',
  'columns',
  'furniture',
  'dims',
];
const ITEM_KEYS: Readonly<Record<string, readonly string[]>> = {
  rooms: ['id', 'type', 'name', 'poly', 'area'],
  openings: ['type', 'at', 'axis', 'w', 'hinge', 'into'],
  outdoor: ['type', 'poly', 'area', 'k'],
  stairs: ['poly', 'dir'],
  furniture: ['sym', 'x', 'y', 'r'],
  dims: ['a', 'b', 'off'],
};
const ordered = (o: Record<string, unknown>, keys: readonly string[]) =>
  JSON.stringify(Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])));

export function serializePlan(f: PlanFile): string {
  const levels = f.levels.map((g) => {
    const parts = KEYS.filter((k) => g[k] !== undefined).map((k) => {
      const v = g[k];
      if (k === 'level' || k === 'outline') return `${JSON.stringify(k)}:${JSON.stringify(v)}`;
      const items = (v as Record<string, unknown>[]).map(
        (it) => ` ${ITEM_KEYS[k] ? ordered(it, ITEM_KEYS[k] as string[]) : JSON.stringify(it)}`,
      );
      return `${JSON.stringify(k)}:[\n${items.join(',\n')}]`;
    });
    return `{${parts.join(',\n')}}`;
  });
  return `{"layoutId":${JSON.stringify(f.layoutId)},"levels":[${levels.join(',\n')}]}\n`;
}
