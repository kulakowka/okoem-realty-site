// Раскрытие ипотеки, рассрочки и акции (70 §70.4–70.6, D85, D125) для <Disclaimer disclosure>: строки {cls, text}
// после tp(), числа — только из данных и функций lib/{mortgage,psk}. head — .ad-psk (pskRange(), три знака) и
// .ad-rates, от ввода не меняется; body — условия → кредитор → дата → .ad-warn × 2. Эталоны — disclosure.test.ts.
import type { Disclosure, DisclosureLine } from '~/types/contracts';
import type { Promo, QueueLegal } from '~/types/catalog';
import { tp } from '~/lib/typograf';
import { formatNumber, NBSP, NDASH } from '~/lib/format';
import { pluralForm, FORMS } from '~/lib/plural';
import { legend } from '~/lib/legend';
import { getCatalog } from '~/lib/catalog/load';
import { dateLong, getQueueLegal } from '~/lib/catalog/indexes';
import { rateAfterOf, type MortgageTerms, type Prog } from '~/lib/mortgage';
import type { PskRange } from '~/lib/psk';
import { PROGRAMS, creditorOf, mortgageTerms, pskRanges } from './programs';

/**
 * tp() раскрытия: после запятой перед числом — обычный пробел (D135: перенос после запятой — норма). Типограф core пока
 * склеивает «, 2» (U+00A0), и перечень «1 ребёнок — 12 %, 2 — 10 %, …» шёл одной неразрывной цепочкой 405 px: колонка
 * .ad-body и вся страница на 320–430 — шире окна (overflow-360, layout, LH CLS бара лота — integration r1). Десятичная
 * запятая («18,74») без пробела — не задета. Когда tp() core станет таким сам, замена — холостая.
 */
export const tpAd = (text: string) => tp(text).replace(new RegExp(`,${NBSP}(?=\\d)`, 'g'), ', ');
const line = (text: string, cls?: DisclosureLine['cls']): DisclosureLine => (cls ? { cls, text: tpAd(text) } : { text: tpAd(text) });

/** «4,500–13,366» — ПСК тремя знаками (D14) */
export const formatPsk = ([a, b]: PskRange) => `${formatNumber(a, { decimals: 3 })}${NDASH}${formatNumber(b, { decimals: 3 })}`;
/** «18,74»; диапазон «4–12» */
const n = (v: number) => formatNumber(v);
const span = (vs: number[]) => {
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  return lo === hi ? n(lo) : `${n(lo)}${NDASH}${n(hi)}`;
};
/** «1 ноября 2026 года» — {x:text} 70 (токен data, одна запись на сайт) */
export { dateLong };
const years = (y: number) => `${y} ${pluralForm(y, FORMS.year)}`;
/** «12, 15 или 18» */
const orList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} или ${xs.at(-1)}` : (xs[0] ?? ''));

export const WARN: readonly DisclosureLine[] = [
  line('Изучите все условия кредита (займа): они приведены в этом блоке.', 'ad-warn'),
  line('Оценивайте свои финансовые возможности и риски.', 'ad-warn'),
];

const CONDITIONS = 'Все условия, влияющие на полную стоимость кредита';

/** Ставки семейной: по ступеням, после субсидии — со страховкой и без */
function familyRates(t: MortgageTerms) {
  const f = t.family!;
  const r = f.tiers.map((x) => x.rate);
  return {
    r,
    sy: f.subsidyMonths / 12,
    after: r.map((_, i) => rateAfterOf(t, i + 1, t.minDownPct, true)),
    afterNo: r.map((_, i) => rateAfterOf(t, i + 1, t.minDownPct, false)),
  };
}

/** head ипотеки (70 §70.4.3): у семейной строка рынка — всегда */
function mortgageHead(prog: Prog, t: MortgageTerms, psk: Record<Prog, PskRange>): DisclosureLine[] {
  const m = t.marketRate;
  if (prog === 'market')
    return [
      line(`Полная стоимость кредита — ${formatPsk(psk.market)} % годовых.`, 'ad-psk'),
      line(`Ставка — ${n(m)} % годовых при страховании жизни, ${n(m + t.penaltyPp)} % без него.`, 'ad-rates'),
    ];
  const { r, sy, after } = familyRates(t);
  return [
    line(
      `Полная стоимость кредита — ${formatPsk(psk.family)} % годовых по «Семейной ипотеке»; по рыночной части кредита сверх лимита — ${formatPsk(psk.market)} % годовых.`,
      'ad-psk',
    ),
    line(
      `Ставка — ${span(r)} % годовых первые ${years(sy)}, с ${sy + 1}-го года — ${span(after)} %; по рыночной части — ${n(m)} % годовых. Без страхования жизни — на ${n(t.penaltyPp)} п. п. выше.`,
      'ad-rates',
    ),
  ];
}

/** Лимиты семейной: «до 12, 15 или 18 млн ₽ (1, 2, 3 и более детей)» — ступени с одним лимитом склеены */
function limitsText(t: MortgageTerms): string {
  const tiers = t.family!.tiers;
  const groups: { limit: number; from: number; to: number }[] = [];
  tiers.forEach((x, i) => {
    const g = groups.at(-1);
    if (g && g.limit === x.limit) g.to = i + 1;
    else groups.push({ limit: x.limit, from: i + 1, to: i + 1 });
  });
  const kids = groups.map((g, i) => (i === groups.length - 1 && g.to > g.from ? `${g.from} и более` : String(g.from)));
  return `до ${orList(groups.map((g) => n(g.limit / 1e6)))} млн ₽ (${kids.join(', ')} детей)`;
}

/** body ипотеки (70 §70.4.4, inline): условия → кредитор → дата → полосы */
function mortgageBody(prog: Prog, t: MortgageTerms): DisclosureLine[] {
  const c = creditorOf(prog);
  const m = t.marketRate;
  const term = `срок — ${t.minTermYears}${NDASH}${years(t.maxTermYears)}, в рублях`;
  const tail = [
    line(`Страхование жизни — ${n(t.insurancePct)} % остатка в год; залог страхуется по закону. Комиссий нет.`),
    line(`Кредитор — ${c.name}, лицензия ${c.license}.`),
    line(`Расчёт предварительный и не является офертой. Условия на ${dateLong(PROGRAMS.asOf)}.`),
    ...WARN,
  ];
  if (prog === 'market')
    return [
      line(CONDITIONS, 'ad-title'),
      line(
        `Ставка — ${n(m)} % годовых при страховании жизни, ${n(m + t.penaltyPp)} % без него. Сумма — от ${n(t.minLoan)} ₽, взнос — от ${n(t.minDownPct)} %, ${term}.`,
      ),
      ...tail,
    ];
  const f = t.family!;
  const { r, sy, after, afterNo } = familyRates(t);
  // пара «3 — 8 %» не рвётся после тире: U+00A0 (typograf ставит его только перед тире)
  const steps = r.map((y, i) =>
    i === 0
      ? `1 ребёнок —${NBSP}${n(y)} %`
      : i === r.length - 1
        ? `${i + 1} и более —${NBSP}${n(y)} % годовых`
        : `${i + 1} —${NBSP}${n(y)} %`,
  );
  const region = PROGRAMS.programs.find((p) => p.id === 'family')!.eligibility.region;
  return [
    line(CONDITIONS, 'ad-title'),
    line(
      `Ставка по «Семейной ипотеке» (${region}) на первые ${years(sy)} при страховании жизни: ${steps.join(', ')}; без страхования — на ${n(t.penaltyPp)} п. п. выше. При взносе от 50 % — не выше ${n(f.rateDown50)} %.`,
    ),
    line(
      `С ${sy + 1}-го года — ставка договора + ${n(f.plusPp)} п. п., но не выше ключевой ставки ЦБ + ${n(f.keyPlusPp)} п. п.: ${span(after)} % при страховании, ${span(afterNo)} % без него (при ключевой ${n(t.keyRate)} %).`,
    ),
    line('Условие — ребёнок младше 7 лет на дату договора или ребёнок с инвалидностью; программа — одна на семью.'),
    line(
      `Сумма по программе — ${limitsText(t)}, весь кредит — до ${n(f.maxLoan / 1e6)} млн ₽.${t.combo ? ` Сверх лимита — рыночная часть: ${n(m)} % годовых при страховании, ${n(m + t.penaltyPp)} % без него.` : ''} Взнос — от ${n(t.minDownPct)} %, ${term}.`,
    ),
    ...tail,
  ];
}

/** Раскрытие ипотеки программы (рынок или семейная с комбо) */
export function mortgageDisclosure(prog: Prog, t: MortgageTerms = mortgageTerms(), psk = pskRanges()): Disclosure {
  return { kind: 'mortgage', head: mortgageHead(prog, t, psk), body: mortgageBody(prog, t) };
}

/** Раскрытие рассрочки очереди (70 §70.5): лицо и «как при 100 % оплате» — head; эскроу, просрочка, дата — body */
export function installmentDisclosure(queue: string | QueueLegal, asOf = legend().asOf()): Disclosure {
  const q = typeof queue === 'string' ? getQueueLegal(queue) : queue;
  if (!q.escrowBank) throw new Error(`disclosure: у ${q.id} нет эскроу-банка — рассрочка только у sale (D50)`);
  return {
    kind: 'installment',
    head: [line(`Рассрочку предоставляет ${q.developerName} — застройщик, а не банк. Цена в рассрочку — как при 100 % оплате.`, 'ad-who')],
    body: [
      line('Разница с ценой при 100 % оплате — 0 ₽.'),
      line(`Все платежи вносятся на эскроу-счёт в ${q.escrowBank.name}.`),
      line(
        'За просрочку платежа ДДУ предусматривает неустойку; при систематической просрочке застройщик вправе расторгнуть договор в случаях, указанных в законе.',
      ),
      line(`Расчёт предварительный и не является офертой. Условия на ${dateLong(asOf)}.`),
    ],
  };
}

/**
 * Раскрытие акции (70 §70.6.3): условия, срок, количество, организатор и источник правил (ст. 9 38-ФЗ) — «Правила — на
 * странице акции»: в карточке (T19, B15, лот) ссылка на неё — «Условия акции» сразу под раскрытием (у строки
 * DisclosureLine ссылки нет — §7.3, вопрос ядру), поэтому без ↗; на самой T20 (rules: false) — без фразы
 */
export function offerDisclosure(o: Promo, { rules = true }: { rules?: boolean } = {}): Disclosure {
  const dev = getCatalog().developers.find((d) => d.id === o.organizer);
  if (!dev) throw new Error(`disclosure: нет организатора ${o.organizer} акции ${o.id}`);
  const limit = o.limit ? ` Количество — ${o.limit} ${pluralForm(o.limit, FORMS.apartment)}.` : '';
  return {
    kind: 'offer',
    head: [],
    body: [
      line(
        `${o.conditions} Срок акции — с ${dateLong(o.start)} по ${dateLong(o.end)} включительно.${limit} Организатор — ${dev.legalName}.${rules ? ' Правила — на странице акции.' : ''}`,
      ),
    ],
  };
}

/** Раскрытие вида по умолчанию (<Disclaimer kind="mortgage|installment|offer"> без пропса disclosure) */
export function disclosureFor(kind: Disclosure['kind']): Disclosure {
  if (kind === 'mortgage') return mortgageDisclosure('family');
  if (kind === 'installment')
    return {
      kind,
      head: [],
      body: [line('Рассрочку предоставляет застройщик, а не банк. Условия — у менеджера, расчёт не является офертой.')],
    };
  return { kind, head: [], body: [line('Условия акции, срок и организатор — на странице акции. Не является офертой.')] };
}
