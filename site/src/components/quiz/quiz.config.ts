// Квиз «Подбор квартиры» (80 §80.10.2, 70 §70.14.6, DU-38): шаги, варианты, подсказки и тексты результата — без числа
// вопросов в текстах. Порядок шагов зависит от ответов: 3а «Дети» — только при pay=family, при bed=premium — свой
// список pay. Корзины бюджета и годы сдачи считает SSR из каталога эпохи (quizOptions() в Quiz.astro) — тот же
// снимок, что catalog.<hash>.json острова. Модуль без зависимостей рантайма: его читают остров, Quiz.astro и тесты.
import type { QuizAnswers } from '~/lib/storage';

export type StepId = 'who' | 'bed' | 'pay' | 'family' | 'budget' | 'ready' | 'want';
export interface Opt {
  v: string;
  t: string;
}
/** Группа ответов: радио (одна) или флажки (до max) */
export interface Group {
  name: string;
  q: string;
  hint?: string;
  opts: readonly Opt[];
  max?: number;
}
export interface Step extends Group {
  id: StepId;
  /** Второй вопрос шага (3а: under7) */
  sub?: Group;
  /** Можно пропустить («Что важно?») */
  optional?: boolean;
}
/** Данные каталога для вариантов: корзины бюджета [min, max | null] и годы сдачи строящихся */
export interface QuizData {
  buckets: readonly (readonly [number, number | null])[];
  years: readonly number[];
}

const MLN = 1e6;
const NB = '\u00a0';
/** U+2060 вокруг тире диапазона — «14–18» не рвётся (как tp(), 70 §70.14) */
const WJ = '\u2060';

const WHO: Opt[] = [
  { v: 'family', t: 'Для семьи с детьми' },
  { v: 'couple', t: 'Для себя или пары' },
  { v: 'parents', t: 'Для родителей' },
  { v: 'invest', t: 'Для вложения средств' },
];
const BED: Opt[] = [
  { v: '1', t: 'Одна спальня' },
  { v: '2', t: 'Две спальни' },
  { v: '3', t: 'Три спальни' },
  { v: '4', t: '4 и больше' },
  { v: 'premium', t: 'Пентхаус, дом на крыше или таунхаус' },
  { v: 'any', t: 'Пока не знаю' },
];
const PAY: Opt[] = [
  { v: 'mortgage', t: 'Ипотека' },
  { v: 'family', t: 'Семейная ипотека' },
  { v: 'installment', t: 'Рассрочка' },
  { v: 'cash', t: 'Без кредита' },
  { v: 'tradein', t: 'Обмен своей квартиры' },
  { v: 'unknown', t: 'Ещё не решили' },
];
const PAY_PREMIUM: Opt[] = [
  { v: 'cash', t: 'Без кредита' },
  { v: 'tradein', t: 'Обмен своей квартиры' },
  { v: 'manager', t: 'Обсудим с менеджером' },
];
const KIDS: Opt[] = ['1', '2', '3', '4'].map((v) => ({ v, t: v })).concat({ v: '5', t: '5+' }); // «5 и больше» — строкой из пяти
const YES_NO: Opt[] = [
  { v: '1', t: 'Да' },
  { v: '0', t: 'Нет' },
];
const WANT: Opt[] = [
  { v: 'view', t: 'Вид на лес или воду' },
  { v: 'terrace', t: 'Терраса или сад' },
  { v: 'high', t: 'Высокий этаж' },
  { v: 'master', t: 'Мастер‑спальня' },
  { v: 'finish', t: 'С отделкой' },
  { v: 'parking', t: 'Машино‑место в ЖК' },
  { v: 'school', t: 'Школа рядом' },
];

/** Тексты шагов и служебных экранов (70 §70.14.6); тексты результата — result.ts; {n}, {N} — подстановки острова */
export const QT = {
  next: 'Далее',
  show: 'Показать подборку',
  step: 'Шаг {n} из {N}',
  resumeH: 'Продолжим подбор?',
  resume: 'Продолжить с шага {n}',
  restart: 'Начать заново',
  noFamily: 'Семейная ипотека не подойдёт: нужен ребёнок младше 7 лет или ребёнок с инвалидностью. Посчитаем по рыночной программе',
  loading: 'Подбираем…',
  error: 'Не получилось подобрать.',
  open: 'Открыть каталог',
  retry: 'Повторить',
  saved: 'Сохранено в избранном',
  copied: 'Ссылка скопирована',
  /** fav.v1 полон (80 §80.12: 50) — как тост ♡ каркаса */
  full: 'В избранном уже 50 квартир',
  copyFail: 'Не получилось скопировать ссылку',
} as const;

/** «до 15 млн ₽» · «15–19 млн ₽» · «от 120 млн ₽» */
export function budgetText([min, max]: readonly [number, number | null]): string {
  const m = (x: number) => String(Math.round((x / MLN) * 10) / 10).replace('.', ',');
  if (max === null) return `от${NB}${m(min)}${NB}млн${NB}₽`;
  return min ? `${m(min)}${WJ}–${WJ}${m(max)}${NB}млн${NB}₽` : `до${NB}${m(max)}${NB}млн${NB}₽`;
}
/** Значение корзины в форме: «15000000-19000000» · «120000000-» */
export const budgetValue = ([min, max]: readonly [number, number | null]) => `${min}-${max ?? ''}`;
export function parseBudget(v: string): [number, number | null] {
  const [a = '0', b = ''] = v.split('-');
  return [Number(a), b ? Number(b) : null];
}

/** Шаги по ответам: 3а — при pay=family; варианты pay — по bed; бюджет и годы — из каталога */
export function stepsFor(a: QuizAnswers, d: QuizData): Step[] {
  const steps: Step[] = [
    { id: 'who', name: 'who', q: 'Для кого квартира?', opts: WHO },
    { id: 'bed', name: 'bed', q: 'Сколько нужно спален?', hint: 'Кухня‑гостиная — не спальня', opts: BED },
    { id: 'pay', name: 'pay', q: 'Как планируете покупать?', opts: a.bed === 'premium' ? PAY_PREMIUM : PAY },
  ];
  if (a.pay === 'family' && a.bed !== 'premium')
    steps.push({
      id: 'family',
      name: 'kids',
      q: 'Сколько у вас детей?',
      opts: KIDS,
      sub: { name: 'under7', q: 'Есть ребёнок младше 7 лет или ребёнок с инвалидностью?', opts: YES_NO },
    });
  steps.push(
    {
      id: 'budget',
      name: 'budget',
      q: 'Какой у вас бюджет?',
      hint: 'Цена квартиры целиком. Платёж посчитаем на странице квартиры',
      opts: d.buckets.map((b) => ({ v: budgetValue(b), t: budgetText(b) })),
    },
    {
      id: 'ready',
      name: 'ready',
      q: 'Когда планируете въезжать?',
      opts: [
        { v: 'built', t: 'Дом уже сдан' },
        ...d.years.map((y) => ({ v: String(y), t: `Сдача в${NB}${y}${NB}году` })),
        { v: 'any', t: 'Не важно' },
      ],
    },
    { id: 'want', name: 'want', q: 'Что важно?', hint: 'Можно выбрать до трёх', opts: WANT, max: 3, optional: true },
  );
  return steps;
}

/**
 * «Шаг N из M» экрана с индексом ix (80 §80.10.1): 3а «Дети» — номером «Как покупать», M — без 3а (знаменатель не
 * прыгает при pay=family). Одна формула для шага и для «Продолжить с шага N» (ревью r3 spec P2-4)
 */
export function stepNo(steps: readonly Step[], ix: number): [number, number] {
  const main = steps.filter((x) => x.id !== 'family');
  const s = steps[ix];
  return [main.indexOf(s?.id === 'family' ? steps[ix - 1]! : s!) + 1, main.length];
}

/** Ответы шага заданы (обязательные группы) */
export function answered(s: Step, a: QuizAnswers, under7?: boolean): boolean {
  if (s.optional) return true;
  if (s.id === 'family') return !!a.kids && under7 !== undefined;
  if (s.id === 'budget') return !!a.budget;
  return !!a[s.id as 'who' | 'bed' | 'pay' | 'ready'];
}

/** Ответы → значения полей шага (для восстановления отметок) */
export function valuesOf(s: Step, a: QuizAnswers, under7?: boolean): string[] {
  switch (s.id) {
    case 'family':
      return [a.kids ? String(Math.min(a.kids, 5)) : '', under7 === undefined ? '' : under7 ? '1' : '0'];
    case 'budget':
      return a.budget ? [budgetValue(a.budget)] : [];
    case 'want':
      return a.want ?? [];
    default:
      return a[s.id] ? [String(a[s.id])] : [];
  }
}

/** Отметки шага → ответы. Смена bed сбрасывает pay вне нового списка; pay не family — дети и under7 */
export function apply(s: Step, a: QuizAnswers, name: string, values: string[]): QuizAnswers {
  const v = values[0];
  const out: QuizAnswers = { ...a };
  if (name === 'want') out.want = values.slice(0, 3);
  else if (name === 'kids') out.kids = Number(v);
  else if (name === 'budget') out.budget = v ? parseBudget(v) : undefined;
  else if (s.id !== 'family') (out as Record<string, unknown>)[name] = v;
  if (name === 'bed' && out.pay && !(v === 'premium' ? PAY_PREMIUM : PAY).some((o) => o.v === out.pay)) delete out.pay;
  if (name === 'pay' && v !== 'family') delete out.kids;
  return out;
}

/** Подписи ответов для строки «Ваши ответы» результата */
export function summary(a: QuizAnswers): string[] {
  const t = (opts: readonly Opt[], v?: string) => opts.find((o) => o.v === v)?.t;
  const bed = a.bed === 'premium' ? 'Пентхаус или таунхаус' : a.bed === 'any' ? undefined : t(BED, a.bed);
  const ready = a.ready === 'built' ? 'Дом сдан' : a.ready && a.ready !== 'any' ? `Сдача в${NB}${a.ready}` : undefined;
  return [
    t(WHO, a.who),
    bed,
    t([...PAY, ...PAY_PREMIUM], a.pay),
    a.budget && budgetText(a.budget),
    ready,
    ...(a.want ?? []).map((w) => t(WANT, w)),
  ].filter((x): x is string => !!x);
}

/** Query каталога по ответам (50 §50.2): ключи в порядке QUERY_KEYS lib/query.ts — строка URLSearchParams уже
 *  нормализована (тест сверяет с normalize()), сам lib/query.ts острову не нужен */
export function catalogQuery(a: QuizAnswers, zhk?: string): Record<string, string> {
  const q: Record<string, string> = {};
  if (zhk) q.zhk = zhk;
  if (a.bed && /^[1-4]$/.test(a.bed)) q.bedrooms = a.bed;
  if (a.budget) {
    const [min, max] = a.budget;
    const m = (x: number) => String(Math.round((x / MLN) * 10) / 10);
    q.price = `${min ? m(min) : ''}-${max === null ? '' : m(max)}`;
    if (q.price === '-') delete q.price;
  }
  if (a.ready && a.ready !== 'any') q.ready = a.ready;
  return q;
}
