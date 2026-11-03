// TODO(buy): раскрытие ипотеки, рассрочки и акции (70 §70.4–70.6, D85): head — .ad-psk (pskRange(), три знака) и
// .ad-rates, от ввода не меняется; body — условия → кредитор → дата programs.asOf → .ad-warn × 2; эталоны —
// disclosure.test.ts побуквенно после tp(). Заглушка отдаёт только постоянные строки без чисел кредита.
import type { Disclosure, DisclosureLine } from '~/types/contracts';
import { tp } from '~/lib/typograf';

const WARN: DisclosureLine[] = [
  { cls: 'ad-warn', text: tp('Изучите все условия кредита (займа): они приведены в этом блоке.') },
  { cls: 'ad-warn', text: tp('Оценивайте свои финансовые возможности и риски.') },
];

/** Раскрытие вида по умолчанию (<Disclaimer kind="mortgage|installment|offer"> без пропса disclosure) */
export function disclosureFor(kind: Disclosure['kind']): Disclosure {
  if (kind === 'mortgage') return { kind, head: [], body: [{ text: tp('Расчёт предварительный и не является офертой.') }, ...WARN] };
  if (kind === 'installment') return { kind, head: [], body: [{ text: tp('Условия рассрочки — у менеджера, не оферта.') }] };
  return { kind, head: [], body: [{ text: tp('Условия акции — на странице акции, не оферта.') }] };
}
