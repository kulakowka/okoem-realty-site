// Тексты результата <mortgage-calc> (70 §70.4.5) — один модуль для SSR и острова: значения по умолчанию в HTML
// совпадают с первым расчётом JS (CLS 0). Плоская карта data-slot → текст; без typograf (`[client-deps]`).
import type { LeadContext } from '~/types/contracts';
import { budgetMln, calcMortgage, type MortgageInput, type MortgageResult, type MortgageTerms, type Prog } from '~/lib/mortgage';
import { pskOfPart } from '~/lib/psk';
import { NB, num, pctS, plural, rubS, yearsS } from './fmt';

/** Тексты с местами {0}, {1} (calc-texts.ts): подпись ПСК, названия программ, ошибки ввода */
export interface CalcTexts {
  /** подпись ПСК одной программы */
  psk: string;
  /** подпись ПСК договора комбо: {0} — номер, {1} — программа */
  pskPart: string;
  title: Record<Prog, string>;
  /** выше maxLoan, сверх лимита без комбо, ниже минимума кредита или взноса: {0}, {1} — суммы */
  'max-loan': string;
  limit: string;
  min: string;
}

/** Конфиг острова (data-json): условия, тексты, кредитор, подпись примера */
export interface CalcConfig {
  t: MortgageTerms;
  texts: CalcTexts;
  /** имя кредитора для строки договора комбо: «АО «Банк-партнёр» (демо)» (70 §70.4.5; лицензия — в body) */
  creditor: string;
  /** «кв. 118, корп. 4» или «квартира» */
  label: string;
}

/** data-json острова: условия + цена и программа SSR (раскрытие в DOM — этой программы) */
export interface CalcIsland extends CalcConfig {
  price: number;
  prog: Prog;
}

/** Слоты договора i: h{i} подпись ПСК, psk{i}, pre{i} сумма договора, pay{i} платёж, then{i} «затем …», cr{i} кредитор */
export type CalcSlots = Record<string, string>;

export interface CalcView {
  /** data-slot → текст; пустой у .calc__opt — элемент скрыт */
  s: CalcSlots;
  /** договоров: 0 — ошибка ввода (issue), 1, 2 — комбо */
  parts: number;
  /** «до X» млн для фильтра price=-X; 0 — кнопки нет */
  budget: number;
  /** озвучка aria-live (после паузы ввода) */
  live: string;
  /** программа расчёта: комбо — два договора (параметры визита calc_change, calc_to_catalog — 80 §80.14) */
  program: Prog | 'combo';
  /** data-ctx [Подобрать программу] → #zayavka (convert, LeadContext): дети — только у семейной */
  ctx: string;
}

const month = (v: number) => `${rubS(v)}/мес`;
// тире и «·» — с неразрывным пробелом перед ними: в начале строки их не бывает (правило тире, [sep-lead]); предлоги и
// частицы в 1–2 буквы (на, со, до, и) — с неразрывным после: в конце строки не висят. typograf в остров не берём
// ([client-deps])
/** «… до {0} …» → числа по местам */
const fill = (t: string, ...v: string[]) => t.replace(/\{(\d)\}/g, (_, i: string) => v[+i] ?? '');

/** Тексты по расчёту r (для SSR и острова) */
export function calcView(c: CalcConfig, x: MortgageInput, r: MortgageResult = calcMortgage(c.t, x)): CalcView {
  const two = r.parts.length > 1;
  const sy = (c.t.family?.subsidyMonths ?? 180) / 12;
  const max = c.t.family?.tiers.length ?? 5;
  const s: CalcSlots = {};
  r.parts.forEach((p, i) => {
    s[`h${i}`] = two ? fill(c.texts.pskPart, `${i + 1}`, c.texts.title[p.prog]) : c.texts.psk;
    s[`psk${i}`] = `${num(pskOfPart(c.t, p, r.n, x.insurance), 3)}${NB}% годовых`; // перенос перед «годовых» — узкие экраны
    s[`pre${i}`] = two ? `${rubS(p.loan)}${NB}— ` : '';
    s[`pay${i}`] = month(p.pay);
    s[`then${i}`] = !p.after
      ? ''
      : two
        ? `, с${NB}${sy + 1}\u2011го${NB}года${NB}—${NB}${month(p.after.pay)}` // одной строкой; U+2011 — не «16-» / «го»
        : `первые ${yearsS(sy)}, затем ${month(p.after.pay)}`;
    s[`cr${i}`] = two ? `Кредитор${NB}— ${c.creditor}` : '';
  });
  const e = r.issue;
  // ошибки ввода (70 §70.4.5): выше maxLoan, сверх лимита без комбо; ниже минимума кредита или взноса — одной строкой
  s.issue = !e
    ? ''
    : e.kind === 'max-loan'
      ? fill(c.texts['max-loan'], rubS(e.maxLoan), rubS(e.down))
      : e.kind === 'limit'
        ? fill(c.texts.limit, rubS(e.limit), rubS(e.down))
        : fill(c.texts.min, rubS(c.t.minLoan), pctS(c.t.minDownPct));
  s.sum = two ? `Итого${NB}— ${month(r.pay)}` : '';
  s['sum-then'] = two && r.payAfter ? `первые ${yearsS(sy)}, затем ${month(r.payAfter)}` : '';
  s['down-v'] = `${pctS(x.downPct)}${NB}· ${rubS(r.down)}`;
  s['term-v'] = yearsS(x.termYears);
  const kids =
    x.prog !== 'family'
      ? ''
      : x.children >= max
        ? `, ${max}${NB}и${NB}более детей`
        : `, ${x.children}${NB}${plural(x.children, 'ребёнок', 'ребёнка', 'детей')}`;
  s.ex = `Пример: ${c.label}, ${rubS(x.price)}; взнос ${pctS(x.downPct)}${NB}— ${rubS(r.down)}, кредит ${rubS(r.loan)} на${NB}${yearsS(x.termYears)}${kids}, ${x.insurance ? `со${NB}страхованием жизни` : 'без страхования'}.`;
  // «до X»: budget() от платежа этого расчёта возвращает его же цену с точностью до округления платежа (10 §10.18.4)
  const b = e ? 0 : budgetMln(x.price);
  // подпись ссылки «Покажу квартиры до X →» (слот budget-t — внутри ссылки [data-slot="budget"], рядом стрелка-иконка)
  s['budget-t'] = b ? `Покажу квартиры до${NB}${num(b)}${NB}млн${NB}₽` : '';
  const program = two ? 'combo' : x.prog;
  const fam = x.prog === 'family';
  const ctx: LeadContext = {
    purchase: fam ? 'family' : 'mortgage',
    calc: { program, downPct: x.downPct, kids: fam ? x.children : undefined },
  };
  return {
    s,
    parts: r.parts.length,
    budget: b,
    live: s.issue || (two ? `${s.sum} ${s['sum-then']}` : `${s.pay0} ${s.then0}`),
    program,
    ctx: JSON.stringify(ctx),
  };
}
