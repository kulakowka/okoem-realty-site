// «Программа» формы mortgage по контексту (80 §80.4, §80.6.2): калькулятор {calc.program}, способ покупки {purchase}.
// Одно правило для SSR (LeadFormBody) и клона в #lead или ссылки #zayavka (open.ts apply()); модуль без зависимостей.
import type { LeadContext } from '~/types/contracts';

export type Program = 'market' | 'family' | 'unknown';

/** family — семейная (калькулятор или способ покупки), иная программа калькулятора — рыночная, иначе «Пока не знаю» */
export const programOf = (c: Pick<LeadContext, 'calc' | 'purchase'>): Program =>
  c.calc?.program === 'family' || c.purchase === 'family' ? 'family' : c.calc?.program ? 'market' : 'unknown';
