// Тексты результата калькулятора ипотеки (70 §70.4.5) — только сборка: уходят острову в data-json (CalcConfig.texts),
// в JS острова строк нет (≤ 3,4 КБ br). {0}, {1} — числа и названия, их подставляет calcView().
import type { CalcTexts } from './calc-view';
import { PROGRAMS } from './programs';
import { PRICE, num } from './fmt';

const title = (id: 'market' | 'family') => PROGRAMS.programs.find((p) => p.id === id)!.title;

/** тире — с неразрывным пробелом перед ним (правило тире, [sep-lead]); после предлогов в 1–2 буквы — тоже (N) */
const D = '\u00a0—';
const N = '\u00a0';
/** Строка ошибки поля цены (SSR, .field__err): «Цена — от 1 до 500 млн ₽» — из PRICE, литералов в шаблонах нет */
export const PRICE_ERR = `Цена${D} от${N}${num(PRICE[0] / 1e6)} до${N}${num(PRICE[1] / 1e6)}${N}млн${N}₽`;
export const CALC_TEXTS: CalcTexts = {
  psk: 'Полная стоимость кредита этого расчёта',
  pskPart: 'Договор {0}, «{1}»: полная стоимость кредита этого расчёта',
  title: { market: title('market'), family: title('family') },
  'max-loan': `Семейная${D} при кредите до${N}{0}. Увеличьте взнос до${N}{1}.`,
  limit: `Лимит программы${D} {0}. Чтобы взять весь кредит по${N}программе, увеличьте взнос до${N}{1}.`,
  min: `Кредит${D} от${N}{0}, первый взнос${D} от${N}{1}.`,
};
