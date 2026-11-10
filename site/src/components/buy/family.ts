// «Подходит ли семейная» (D52, 80 §80.11, 70 §70.4.7): итог по ответам и состав кнопок результата — одна логика для
// SSR (FamilyCheck.astro) и острова (islands/family-check.ts). Без импортов: модуль уходит в остров (≤ 1,5 КБ br).

/** Порядок вопросов = name радио `fam-{q}` */
export const FAM_ORDER = ['under7', 'children', 'pref', 'spouse'] as const;
export type FamQ = (typeof FAM_ORDER)[number];
export type FamAnswers = Partial<Record<FamQ, string>>;
/** not_fit — no-child, pref, spouse */
export type FamVerdict = 'no-child' | 'pref' | 'spouse' | 'fit';

/** Итог по ответам до шага i (0…3): null — спрашиваем дальше. «Нет ребёнка» и «льготная есть» закрывают раньше */
export function famVerdict(a: FamAnswers, i: number): FamVerdict | null {
  if (a.under7 === 'no') return 'no-child';
  if (i >= 2 && a.pref === 'yes') return 'pref';
  if (i < 3) return null;
  return a.spouse === 'no' ? 'spouse' : 'fit';
}

export type FamActionId = 'calc-family' | 'calc-market' | 'pick' | 'ways' | 'again';
export interface FamAction {
  id: FamActionId;
  /** primary — одна на результат (20 §20.0 п. 1) */
  tone: 'primary' | 'secondary' | 'tertiary';
}

/**
 * Кнопки результата (80 §80.11): fit — [Рассчитать платёж]; not_fit — [Рассчитать по рыночной программе],
 * [Подобрать программу] → #zayavka (есть B14) и «Другие способы покупки»; «супруг не созаёмщик» — сначала
 * [Подобрать программу] («обсудите с менеджером», 70 §70.4.7). Всегда — «Пройти заново».
 */
export function famActions(v: FamVerdict, zayavka: boolean): FamAction[] {
  const ids: FamActionId[] =
    v === 'fit'
      ? ['calc-family']
      : v === 'spouse'
        ? [...(zayavka ? (['pick'] as const) : []), 'calc-market', 'ways']
        : ['calc-market', ...(zayavka ? (['pick'] as const) : []), 'ways'];
  return [...ids, 'again' as const].map((id, i) => ({
    id,
    tone: i === 0 ? 'primary' : id === 'ways' || id === 'again' ? 'tertiary' : 'secondary',
  }));
}
