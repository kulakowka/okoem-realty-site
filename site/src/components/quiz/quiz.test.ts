import { describe, expect, it } from 'vitest';
import catalogJson from '../../.generated/catalog.json';
import { company } from '../../data/company';
import { lotsOf } from '../../lib/catalog/indexes';
import { lotSlots, slotLotOfRow } from '../../lib/catalog/status';
import { match, quizTokens } from '../../lib/match';
import { normalize, parse } from '../../lib/query';
import { leadSchema } from '../../lib/lead';
import { leadRules } from '../forms/forms.config';
import type { QuizAnswers } from '../../lib/storage';
import type { ClientCatalog } from '../../types/catalog';
import { tp } from '../../lib/typograf';
import {
  QT,
  answered,
  apply,
  budgetText,
  budgetValue,
  catalogQuery,
  parseBudget,
  stepsFor,
  summary,
  valuesOf,
  type QuizData,
} from './quiz.config';
import { bucketsOf, quizData, quizLots } from './lots';
import { quizBuckets } from '~/lib/catalog/indexes';
import { cardSlots } from './card';
import { callLabel } from './result';
import { lotHrefs } from './hrefs';

const cat = catalogJson as unknown as ClientCatalog;
const VIP = company.sales.vipThreshold;
const LOTS = quizLots(cat);
const DATA: QuizData = quizData(LOTS, quizBuckets().edges, VIP);
const ids = (a: QuizAnswers) => stepsFor(a, DATA).map((s) => s.id);

describe('quizLots — строки catalog.json → MatchLot', () => {
  it('одна строка — один лот, id и статус = выдача catalog (страница есть)', () => {
    expect(LOTS).toHaveLength(cat.rows.length);
    const pages = new Map(lotsOf({ scope: 'pages' } as never).map((u) => [u.id, u]));
    for (const l of LOTS) {
      const u = pages.get(l.id);
      expect(u, l.id).toBeDefined();
      expect(l.free).toBe(u!.status === 'free');
      expect(l.price).toBe(u!.price);
      expect(l.plan.startsWith(`${l.zhk}-`)).toBe(true);
    }
  });
  it('у строящихся — квартал ввода, у сданных — null; признаки и виды из словарей', () => {
    for (const l of LOTS) {
      expect(l.built ? l.ready : l.ready?.match(/^\d{4}-Q[1-4]$/)?.[0]).toBe(l.built ? null : l.ready);
      for (const v of l.views) expect(cat.dict.vw).toContain(v);
      for (const f of l.features) expect(cat.dict.ft).toContain(f);
    }
  });
  it('слоты карточки по индексу строки — тот же лот (lotSlots ↔ id)', () => {
    for (const l of LOTS.slice(0, 40)) {
      const s = slotLotOfRow(cat, l.i);
      expect(l.id.endsWith(`-${s.number}`)).toBe(true);
      expect(lotSlots(s).price.replace(/\D/g, '')).toBe(String(l.price));
    }
  });
});

describe('bucketsOf — корзины по границам data (одна функция корзин — quizBuckets() data, ревью r2 spec P2-6)', () => {
  it('[0, e₁] … [eₙ, ∞), VIP — первая с нижней границей ≥ порога; без такой — −1', () => {
    const M = 1e6;
    expect(bucketsOf([14 * M, 18 * M, 80 * M], 80 * M)).toEqual({
      buckets: [
        [0, 14 * M],
        [14 * M, 18 * M],
        [18 * M, 80 * M],
        [80 * M, null],
      ],
      vip: 3,
    });
    expect(bucketsOf([14 * M, 25 * M], 80 * M).vip).toBe(-1);
  });
});

describe('quizData — варианты из каталога', () => {
  it('5–9 корзин бюджета, последняя открыта; годы — по возрастанию, без сданных', () => {
    expect(DATA.buckets.length).toBeGreaterThanOrEqual(5);
    expect(DATA.buckets.length).toBeLessThanOrEqual(9);
    expect(DATA.buckets[0]![0]).toBe(0);
    expect(DATA.buckets.at(-1)![1]).toBeNull();
    expect(DATA.years).toEqual([...DATA.years].sort());
    expect(DATA.years.length).toBeGreaterThan(0);
  });
});

describe('stepsFor — порядок и варианты шагов (80 §80.10.2)', () => {
  it('6 шагов, 3а «Дети» — только при семейной ипотеке', () => {
    expect(ids({})).toEqual(['who', 'bed', 'pay', 'budget', 'ready', 'want']);
    expect(ids({ pay: 'family' })).toEqual(['who', 'bed', 'pay', 'family', 'budget', 'ready', 'want']);
    expect(ids({ bed: 'premium', pay: 'family' })).not.toContain('family');
  });
  it('у премиального формата — свои способы покупки', () => {
    const pay = (a: QuizAnswers) => stepsFor(a, DATA)[2]!.opts.map((o) => o.v);
    expect(pay({})).toEqual(['mortgage', 'family', 'installment', 'cash', 'tradein', 'unknown']);
    expect(pay({ bed: 'premium' })).toEqual(['cash', 'tradein', 'manager']);
  });
  it('бюджет — корзины каталога, срок — «сдан», годы, «не важно»; «Что важно» — до трёх, необязателен', () => {
    const s = stepsFor({}, DATA);
    const budget = s.find((x) => x.id === 'budget')!;
    expect(budget.opts).toHaveLength(DATA.buckets.length);
    expect(budget.opts.map((o) => parseBudget(o.v))).toEqual(DATA.buckets);
    expect(s.find((x) => x.id === 'ready')!.opts.map((o) => o.v)).toEqual(['built', ...DATA.years.map(String), 'any']);
    const want = s.at(-1)!;
    expect([want.max, want.optional]).toEqual([3, true]);
  });
  it('тексты без числа вопросов (DU-38)', () => {
    for (const st of stepsFor({ pay: 'family' }, DATA)) expect(`${st.q} ${st.hint ?? ''}`).not.toMatch(/\d+ (?:вопрос|шаг)/);
  });
});

describe('apply · answered · valuesOf', () => {
  const step = (id: string, a: QuizAnswers = {}) => stepsFor(a, DATA).find((s) => s.id === id)!;
  it('смена спален на премиальный формат сбрасывает несовместимый способ покупки', () => {
    expect(apply(step('bed'), { pay: 'mortgage' }, 'bed', ['premium']).pay).toBeUndefined();
    expect(apply(step('bed'), { pay: 'cash' }, 'bed', ['premium']).pay).toBe('cash');
  });
  it('не семейная ипотека — без числа детей; флажки — не больше трёх', () => {
    expect(apply(step('pay'), { pay: 'family', kids: 2 }, 'pay', ['cash'])).toEqual({ pay: 'cash' });
    expect(apply(step('want'), {}, 'want', ['view', 'high', 'school', 'finish']).want).toEqual(['view', 'high', 'school']);
  });
  it('шаг «Дети» ответил только с under7; бюджет — корзиной', () => {
    const fam = step('family', { pay: 'family' });
    const a = apply(fam, { pay: 'family' }, 'kids', ['3']);
    expect(a.kids).toBe(3);
    expect(answered(fam, a)).toBe(false);
    expect(answered(fam, a, false)).toBe(true);
    expect(valuesOf(fam, a, true)).toEqual(['3', '1']);
    const b = DATA.buckets[1]!;
    const ab = apply(step('budget'), {}, 'budget', [budgetValue(b)]);
    expect(ab.budget).toEqual(b);
    expect(valuesOf(step('budget'), ab)).toEqual([budgetValue(b)]);
    expect(answered(step('want'), {})).toBe(true);
  });
});

describe('подписи и ссылка в каталог', () => {
  it('корзины: «до», «от», диапазон — неразрывные пробелы и тире без переноса (U+2060)', () => {
    const nb = (x: string) => x.replace(/ /g, '\u00a0').replace('–', '\u2060–\u2060');
    expect(budgetText([0, 15e6])).toBe(nb('до 15 млн ₽'));
    expect(budgetText([15e6, 19e6])).toBe(nb('15–19 млн ₽'));
    expect(budgetText([80e6, null])).toBe(nb('от 80 млн ₽'));
    expect(budgetText([14.5e6, 18e6])).toBe(nb('14,5–18 млн ₽'));
  });
  it('ответы строкой; «не знаю» и «не важно» не показываем', () => {
    const a: QuizAnswers = { who: 'couple', bed: 'any', pay: 'cash', budget: [15e6, 19e6], ready: 'any', want: ['view'] };
    expect(summary(a)).toEqual([tp('Для себя или пары'), tp('Без кредита'), budgetText([15e6, 19e6]), tp('Вид на лес или воду')]);
    expect(summary({ bed: 'premium', ready: '2027' })).toEqual([tp('Пентхаус или таунхаус'), 'Сдача в\u00a02027']);
  });
  it('query каталога проходит грамматику lib/query.ts без потерь', () => {
    const cases: [QuizAnswers, string | undefined, string][] = [
      [{ bed: '2', budget: [15e6, 19e6], ready: '2027' }, undefined, 'bedrooms=2&price=15-19&ready=2027'],
      [{ bed: 'any', budget: [0, 14e6], ready: 'built' }, 'tz', 'zhk=tz&price=-14&ready=built'],
      [{ bed: 'premium', budget: [80e6, null], ready: 'any' }, undefined, 'price=80-'],
    ];
    for (const [a, z, q] of cases) {
      const s = normalize(catalogQuery(a, z));
      expect(s).toBe(q);
      expect(normalize(parse(s))).toBe(s);
    }
  });
});

describe('типографика текстов квиза (ревью r1 design P2-7)', () => {
  it('вопросы, подсказки, варианты и служебные строки — уже после tp(): предлог не висит в конце строки', () => {
    const steps = [...stepsFor({ pay: 'family' }, DATA), ...stepsFor({ bed: 'premium' }, DATA)];
    const texts = [
      ...steps.flatMap((s) => [s.q, s.hint ?? '', ...s.opts.map((o) => o.t), s.sub?.q ?? '', ...(s.sub?.opts.map((o) => o.t) ?? [])]),
      ...Object.values(QT),
    ].filter(Boolean);
    for (const t of texts) expect(tp(t), t).toBe(t);
    expect(stepsFor({ pay: 'family' }, DATA).find((s) => s.id === 'family')?.sub?.q).toContain('с\u00a0инвалидностью');
  });
});

describe('[Перезвоните мне] пустого результата', () => {
  it('label из ответов — ≤ 80 знаков (D59) и проходит схему callback даже при 8 ответах', () => {
    const a: QuizAnswers = {
      who: 'family',
      bed: '2',
      pay: 'family',
      budget: [...DATA.buckets[1]!],
      ready: String(DATA.years[0] ?? 2027) as QuizAnswers['ready'],
      want: ['view', 'terrace', 'master'],
    };
    const label = callLabel(summary(a));
    expect(summary(a).length).toBe(8);
    expect(label.length).toBeLessThanOrEqual(80);
    expect(label.endsWith('…')).toBe(true);
    expect(callLabel(['Для семьи с детьми'])).toBe('Подбор: Для семьи с детьми');
  });
});

describe('заявка «Прислать подборку» из результата', () => {
  it('quiz + quizLots подборки проходят схему формы quiz (без under7 и детей)', () => {
    const a: QuizAnswers = { who: 'family', bed: '2', pay: 'family', kids: 3, budget: [...DATA.buckets[1]!], ready: 'any', want: ['view'] };
    const zhk = Object.fromEntries(['sg', 'sl', 'tz', 'oy'].map((z) => [z, { premium: false, parking: true, school: true }]));
    const r = match({ answers: a, lots: LOTS, zhk, vipFrom: VIP });
    expect(r.lots.length).toBeGreaterThanOrEqual(3);
    const quiz = quizTokens(a);
    expect(quiz.join(' ')).not.toMatch(/under7|kids/);
    const schema = leadSchema(leadRules());
    const base = {
      kind: 'lead',
      v: 1,
      form: 'quiz',
      segment: 'retail',
      place: 'quiz',
      code: 'K4F2Q7',
      page: '/kvartiry/',
      lotStatusChecked: false,
      attr: {},
      consent: { pd: true, ad: false, pdDoc: 'soglasie-pd@1', ts: '2026-11-03T12:00:00+03:00' },
      hp: '',
      fillMs: 4000,
      phone: '+79990000000',
      phoneCountry: 'RU',
    };
    const ok = schema.safeParse({ ...base, quiz, quizLots: r.lots.map((l) => l.id) });
    expect(ok.success, JSON.stringify(ok.error?.issues)).toBe(true);
  });
});

describe('карточка результата (card.ts) = lotSlots() catalog без таблицы маршрутов', () => {
  it('ссылка, заголовок, цена, строка места, ключи и план — как у выдачи, на всех строках', () => {
    const hrefs = lotHrefs();
    expect(hrefs.apartment).toMatch(/\{zhk\}.*\{k\}.*\{n\}/);
    for (let i = 0; i < cat.rows.length; i++) {
      const { lot, ...c } = cardSlots(cat, i, hrefs);
      const s = lotSlots(slotLotOfRow(cat, i));
      expect(c, `строка ${i}`).toEqual({
        href: s.href,
        titleShort: s.titleShort,
        price: s.price,
        placeRow: s.placeRow,
        keys: s.keys,
        plan: s.plan,
      });
      expect(lot.number).toBe(slotLotOfRow(cat, i).number);
    }
  });
});

describe('«Шаг N из M» (ревью r1 design P2-18)', () => {
  it('3а «Дети» не меняет знаменатель: шагов без 3а — 6 при любом pay', () => {
    const main = (a: QuizAnswers) => stepsFor(a, DATA).filter((x) => x.id !== 'family').length;
    expect(main({})).toBe(6);
    expect(main({ pay: 'family' })).toBe(6);
  });
});
