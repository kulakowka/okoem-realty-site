// Состояние калькулятора в hash (SPEC §4.1, query.ts HASH.calc): #prog=family&children=2&down=20&term=30.
// Грамматика — GRAMMAR из lib/query.ts (hash.test.ts сверяет); здесь — своя копия: query.ts в остров не тянем.
import type { Prog } from '~/lib/mortgage';

export interface CalcHash {
  prog?: Prog;
  children?: number;
  down?: number;
  term?: number;
}

const RE = {
  prog: /^(?:market|family|combo)$/,
  children: /^[1-5]$/,
  down: /^[1-9]\d?$/,
  term: /^(?:[3-9]|[12]\d|30)$/,
} as const;

/** Разбор hash: неверные и чужие ключи пропускаем; combo — вкладка «Семейная» (комбо включается само) */
export function readHash(hash: string): CalcHash {
  const q = new URLSearchParams(hash.slice(1)); // location.hash — «#…» или пусто
  const out: CalcHash = {};
  const get = (k: keyof typeof RE) => {
    const v = q.get(k);
    return v !== null && RE[k].test(v) ? v : undefined;
  };
  const prog = get('prog');
  if (prog) out.prog = prog === 'market' ? 'market' : 'family';
  for (const k of ['children', 'down', 'term'] as const) {
    const v = get(k);
    if (v) out[k] = Number(v);
  }
  return out;
}

/** hash расчёта: порядок ключей — HASH.calc */
export function writeHash(s: Required<Pick<CalcHash, 'prog' | 'down' | 'term'>> & { children?: number }): string {
  const kids = s.prog === 'family' && s.children ? `&children=${s.children}` : '';
  return `#prog=${s.prog}${kids}&down=${s.down}&term=${s.term}`;
}
