// Тексты результата калькулятора ипотеки (70 §70.4.5) — только сборка: уходят острову в data-json (CalcConfig.texts),
// в JS острова строк нет (≤ 3,4 КБ br). {0}, {1} — числа и названия, их подставляет calcView().
import type { CalcTexts } from './calc-view';
import { PROGRAMS } from './programs';

const title = (id: 'market' | 'family') => PROGRAMS.programs.find((p) => p.id === id)!.title;

export const CALC_TEXTS: CalcTexts = {
  psk: 'Полная стоимость кредита этого расчёта',
  pskPart: 'Договор {0}, «{1}»: полная стоимость кредита этого расчёта',
  title: { market: title('market'), family: title('family') },
  'max-loan': 'Семейная — при кредите до {0}. Увеличьте взнос до {1}.',
  limit: 'Лимит программы — {0}. Чтобы взять весь кредит по программе, увеличьте взнос до {1}.',
  min: 'Кредит — от {0}, первый взнос — от {1}.',
};
