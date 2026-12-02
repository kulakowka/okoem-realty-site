// Тексты результата <installment-calc> (70 §70.5) — один модуль для SSR и острова (CLS 0), без typograf: перед тире
// и «·» — неразрывный пробел (в начале строки их нет, [sep-lead]), после предлогов и частиц в 1–2 буквы — тоже.
import type { LeadContext } from '~/types/contracts';
import { dateText } from '~/lib/format';
import { schedule, type Schedule, type Step } from '~/lib/installment';
import type { InstQueue } from './installment-terms';
import { NB, pctS, plural, rubS } from './fmt?inst';

export interface InstConfig {
  q: InstQueue[];
  /** подпись примера: «кв. 118, корп. 4» или «квартира» */
  label: string;
}

/** Конфиг острова (data-json): + очередь и цена SSR — остров не ищет их в разметке */
export interface InstIsland extends InstConfig {
  /** индекс очереди SSR (раскрытие в DOM — её, даже если ЖК сменили до загрузки) */
  sel: number;
  /** цена SSR — последняя верная до ввода */
  price: number;
}

export interface InstInput {
  price: number;
  downPct: number;
  months: number;
  step: Step;
  /** индекс очереди в InstConfig.q */
  qi: number;
}

export interface InstView {
  pay: string;
  per: string;
  /** значение ползунка взноса: «30 % · 5 330 043 ₽» */
  downV: string;
  down: string;
  rest: string;
  last: string;
  date: string;
  ex: string;
  /** data-ctx «Обсудить рассрочку →» (#zayavka, convert): способ, ЖК очереди, взнос */
  ctx: string;
}

/** Тексты по входу; s — готовый график (иначе считаем) */
export function instView(c: InstConfig, x: InstInput, s: Schedule = schedule({ ...x, start: c.q[x.qi]!.start })): InstView {
  const q = c.q[x.qi]!;
  // = dateLegal() (D135, «… года» с U+00A0); импорт dateLegal — +21 Б br в граф installment-calc при бюджете 2 560 (сейчас 2 557)
  const lastDate = `${dateText(s.dates.at(-1) ?? q.start)}${NB}года`;
  const kind =
    x.step === 3
      ? plural(s.count, 'ежеквартальный платёж', 'ежеквартальных платежа', 'ежеквартальных платежей')
      : plural(s.count, 'ежемесячный платёж', 'ежемесячных платежа', 'ежемесячных платежей');
  const ctx: LeadContext = { purchase: 'installment', zhk: q.zhk, calc: { downPct: x.downPct } };
  return {
    pay: rubS(s.pay),
    per: x.step === 3 ? `в${NB}квартал` : `в${NB}месяц`,
    downV: `${pctS(x.downPct)}${NB}· ${rubS(s.down)}`,
    down: `${pctS(x.downPct)}${NB}— ${rubS(s.down)}`,
    rest: `${rubS(s.rest)}${NB}— ${s.count}${NB}${plural(s.count, 'платёж', 'платежа', 'платежей')}`,
    last: rubS(s.last),
    date: lastDate,
    ex: `Пример: ${c.label}, ${rubS(x.price)}. Первый взнос${NB}— ${pctS(x.downPct)}, ${rubS(s.down)}, после регистрации ДДУ. Остаток ${rubS(s.rest)}${NB}— ${s.count}${NB}${kind} по${NB}${rubS(s.pay)}, последний${NB}— не${NB}позднее ${lastDate}.`,
    ctx: JSON.stringify(ctx),
  };
}
