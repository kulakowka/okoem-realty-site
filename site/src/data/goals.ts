// Цели Метрики (D58, 80 §80.14, 09 §8.2): единый словарь имён. P(ДДУ) — для goalValue P1, в MVP не шлём.
// ПДн, числа детей и семейного положения в параметрах нет (D87); порог VIP — только company.sales.vipThreshold.
import type { FormId } from '../types/contracts.ts';

export const GOALS = {
  lead_booking: { p: 0.22 },
  lead_lot: { p: 0.04 },
  lead_viewing: { p: 0.11 },
  lead_remote: { p: 0.08 },
  lead_partner: { p: 0.033 },
  lead_callback: { p: 0.028 },
  lead_mortgage: { p: 0.028 },
  lead_tradein: { p: 0.028 },
  lead_commercial: { p: 0.022 },
  messenger_code: { p: 0.022 },
  lead_quiz: { p: 0.017 },
  lead_waitlist: { p: 0.006 },
  lead_parking: { p: 0.006 },
  lead_subscribe: { p: 0.002 },
  click_phone: {},
  click_messenger: {},
  form_start: {},
  quiz_start: {},
  quiz_result_view: {},
  video_play: {},
} as const satisfies Record<string, { p?: number }>;
export type GoalName = keyof typeof GOALS;

/** Параметры визита (80 §80.14): catalog и lot · buy · convert */
export const PARAMS = [
  'lot_view',
  'fav_add',
  'fav_remove',
  'cmp_add',
  'catalog_filter',
  'view_switch',
  'preset_change',
  'empty_result',
  'chess_cell_open',
  'plan_zoom',
  'calc_change',
  'calc_to_catalog',
  'family_check',
  'quiz_step',
  'form_error',
  'form_abandon',
] as const;
export type ParamName = (typeof PARAMS)[number];

/** Цель успешной заявки: `lot` — по намерению (бронь · «сообщить»), прочие — `lead_{form}` */
export const leadGoal = (form: FormId, intent?: 'book' | 'notify'): GoalName =>
  form === 'lot' ? (intent === 'book' ? 'lead_booking' : 'lead_lot') : `lead_${form}`;

/** Составные цели кабинета (09 §8.1) */
export const COMPOSITE = { all: /^(lead_.+|messenger_code)$/, hot: /^lead_(viewing|booking|remote)$/ } as const;
