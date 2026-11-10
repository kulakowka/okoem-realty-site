// Состояние калькулятора в hash (SPEC §4.1, query.ts HASH.calc): #prog=family&children=2&down=20&term=30.
// Грамматика — GRAMMAR из lib/query.ts (hash.test.ts сверяет); здесь — своя копия: query.ts в остров не тянем.
// Без hash — программа из квиза: quiz.v1.prog (80 §80.10.2, §80.12; формат readQuiz() convert), тем же разбором.
import type { Prog } from '~/lib/mortgage';

export interface CalcHash {
  prog?: Prog;
  children?: number;
  down?: number;
  term?: number;
}

const RE: Record<string, RegExp | undefined> = {
  prog: /^(?:market|family|combo)$/,
  children: /^[1-5]$/,
  down: /^[1-9]\d?$/,
  term: /^(?:[3-9]|[12]\d|30)$/,
};

/** Разбор hash (location.hash — «#…» или пусто): неверные и чужие ключи пропускаем; combo — вкладка «Семейная» */
export function readHash(hash: string): CalcHash {
  const out: Record<string, string | number> = {};
  for (const [k, v] of new URLSearchParams(hash.slice(1))) if (RE[k]?.test(v)) out[k] = k === 'prog' ? (v === 'market' ? v : 'family') : +v;
  return out as CalcHash;
}

/** hash расчёта: порядок ключей — HASH.calc */
export function writeHash(s: Required<Pick<CalcHash, 'prog' | 'down' | 'term'>> & { children?: number }): string {
  const kids = s.prog === 'family' && s.children ? `&children=${s.children}` : '';
  return `#prog=${s.prog}${kids}&down=${s.down}&term=${s.term}`;
}

/** quiz.v1 живёт 30 дней (80 §80.12) */
const QUIZ_TTL = 30 * 864e5;

/**
 * Программа квиза hash-строкой: «#prog=family&children=2» или «» (нет квиза, старше 30 дней, чужая версия, нет
 * хранилища). Своё чтение, а не readQuiz() convert: lib/storage в остров не тянем (≤ 3,4 КБ br); значения проверит readHash.
 */
export function quizHash(now = Date.now()): string {
  try {
    const q = JSON.parse(localStorage.getItem('quiz.v1') ?? 'null') as {
      v?: number;
      ts?: number;
      prog?: { prog: Prog; children?: number } | null;
    };
    const p = q?.v === 1 && now - (q.ts ?? 0) < QUIZ_TTL ? q.prog : null;
    return p ? `#prog=${p.prog}${p.children ? `&children=${Math.min(p.children, 5)}` : ''}` : '';
  } catch {
    return '';
  }
}
