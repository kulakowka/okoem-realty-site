// «Как купить» (20 §20.15, SPEC §1.2 Б, 70 §70.14.1, D11, D12, D67): состав T18, CTA и финалы, FAQ, тексты без чисел
// кредита вне #raschet, карточки T17, статья эскроу 600–900 слов с источником у каждого числа.
import { describe, expect, it } from 'vitest';
import { WAYS, url } from '~/lib/routes';
import { HUB, PAY_CARDS, TRADE_IN_DAYS, WAY_CARDS, WAY_TEXT, buyWays, revisionText, type WayBlock, type WayText } from './ways';
import { partnerBanks } from './programs';
import { installmentQueues } from './installment-terms';
import { hasIcon } from '~/components/ui/icons';

const T = WAY_TEXT();
/** Все строки страницы вне #raschet */
const texts = (w: WayText) =>
  [
    w.lede,
    w.cta.label,
    ...w.blocks.flatMap((b: WayBlock) => {
      if (b.kind === 'text') return [b.h, ...b.p, ...(b.sub ?? []).flatMap((s) => [s.h, ...s.p])];
      if (b.kind === 'steps')
        return [b.h, b.lede ?? '', b.note ?? '', b.demo ?? '', ...b.steps.flatMap((s) => [s.t, s.p, s.link?.text ?? ''])];
      if (b.kind === 'list') return [b.h, b.lede ?? '', b.note ?? '', ...b.items];
      if (b.kind === 'banks') return [b.h, b.lede];
      if (b.kind === 'article') return [b.h, ...b.sections.flatMap((s) => [s.h, ...s.p])];
      if (b.kind === 'raschet') return [b.note ?? ''];
      return [];
    }),
  ].filter(Boolean);
/** Числа кредита вне [data-ad]: %, ₽/мес, «ставка N», «взнос N», «на N лет» (D12); «100 %» разрешён (D11) — вырезаем */
const CREDIT = /\d[\d\s,]*\s?%|₽\s*\/\s*мес|ставк\S*\s+\d|взнос\S*\s+(?:от\s+)?\d|\d+\s+(?:год|лет)\b/iu;
const words = (s: string) => s.split(/\s+/).filter((x) => /[\p{L}\d]/u.test(x)).length;

describe('T18 × 7 по 20 §20.15 и SPEC §1.2 Б', () => {
  it('у каждого способа — текст страницы', () => expect(Object.keys(T).sort()).toEqual([...WAYS].sort()));
  it('◀ hero, финал B14 и бар', () => {
    const plan = Object.fromEntries(WAYS.map((w) => [w, [T[w].cta.label, T[w].cta.to, T[w].final.form, T[w].bar]]));
    expect(plan).toEqual({
      ipoteka: ['Рассчитать платёж', 'raschet', 'mortgage', 'buy'],
      'semeynaya-ipoteka': ['Рассчитать платёж', 'raschet', 'mortgage', 'buy'],
      rassrochka: ['Рассчитать рассрочку', 'raschet', 'callback', 'buy'],
      'trade-in': ['Оценить мою квартиру', 'zayavka', 'tradein', 'default'],
      eskrou: ['Выбрать квартиру', 'catalog', 'callback', 'default'],
      bronirovanie: ['Выбрать квартиру', 'catalog', 'callback', 'default'],
      distancionno: ['Купить без визита', 'zayavka', 'remote', 'default'],
    });
    expect(T.rassrochka.final).toMatchObject({ heading: 'Обсудить рассрочку', context: { purchase: 'installment' } });
  });
  it('B13 — номера ответов по таблице 20 §20.15', () => {
    expect(Object.fromEntries(WAYS.map((w) => [w, T[w].faq]))).toEqual({
      ipoteka: [15, 16, 4, 39],
      'semeynaya-ipoteka': [16, 18, 33],
      rassrochka: [17, 39],
      'trade-in': [19],
      eskrou: [9, 10, 11, 37, 39],
      bronirovanie: [3, 4],
      distancionno: [5, 7],
    });
    expect(HUB().faq).toEqual([1, 14, 15, 17, 39]);
  });
  it('расчёт — только у ипотечных и рассрочки; эскроу-шаги — у eskrou; квартиры — у семейной', () => {
    const has = (k: WayBlock['kind']) => WAYS.filter((w) => T[w].blocks.some((b) => b.kind === k));
    expect(has('raschet')).toEqual(['ipoteka', 'semeynaya-ipoteka', 'rassrochka']);
    expect(has('escrow')).toEqual(['eskrou']);
    expect(has('lots')).toEqual(['semeynaya-ipoteka']);
    expect(has('banks')).toEqual(['ipoteka']);
  });
  it('шаги: обмен — 4, дистанционно — 5, бронь — 10 пунктов + «Это демо: бронь не оформляется.»', () => {
    const steps = (w: (typeof WAYS)[number]) => T[w].blocks.find((b) => b.kind === 'steps') as Extract<WayBlock, { kind: 'steps' }>;
    expect(steps('trade-in').steps).toHaveLength(4);
    expect(steps('distancionno').steps).toHaveLength(5);
    expect(steps('bronirovanie').steps).toHaveLength(10);
    expect(steps('bronirovanie').demo).toBe('Это демо: бронь не оформляется.');
    expect(revisionText()).toBe('Редакция 1 от 01.11.2026');
  });
  it('бронь — часы из company.sales (72), без задатка; п. 10 ведёт в Политику без новой вкладки', () => {
    const b = T.bronirovanie;
    expect(b.lede).toBe('Бесплатно · 72 часа после звонка менеджера.');
    const p10 = (b.blocks[0] as Extract<WayBlock, { kind: 'steps' }>).steps[9]!;
    expect(p10.link).toEqual({ text: 'Политике', href: url.legalDoc('politika') });
  });
});

describe('тексты 70 §70.14.1 (review: legal)', () => {
  it('рассрочка: «застройщик жилого комплекса, а не банк» и «В сданных домах условия рассрочки по ДКП — у менеджера»', () => {
    const all = texts(T.rassrochka);
    expect(all).toContain('Рассрочку даёт застройщик жилого комплекса, а не банк.');
    expect(all).toContain('В сданных домах условия рассрочки по ДКП — у менеджера.');
    // фраза о сданных домах — сноской под расчётом, а не секцией из одной фразы (ревью r3 design P2-8)
    expect(T.rassrochka.blocks.map((b) => ('h' in b ? b.h : b.kind))).toEqual(['Как это устроено', 'raschet']);
    expect(T.rassrochka.blocks[1]).toEqual({ kind: 'raschet', note: 'В сданных домах условия рассрочки по ДКП — у менеджера.' });
  });
});

describe('тексты без чисел кредита (D12, D85)', () => {
  it.each(WAYS)('%s — вне #raschet нет %, ₽/мес, ставки, взноса и срока', (w) => {
    for (const s of texts(T[w])) expect(s.replace(/100\s?%/g, ''), s).not.toMatch(CREDIT);
  });
  it('хаб и карточки', () => {
    const h = HUB();
    for (const s of [h.lede, ...h.ddu.p, ...h.ddu.steps.flatMap((x) => [x.t, x.p]), h.ddu.note])
      expect(s.replace(/100\s?%/g, '')).not.toMatch(CREDIT);
    for (const c of WAY_CARDS()) expect(`${c.title} ${c.text}`.replace('100 %', '')).not.toMatch(/\d/);
  });
});

describe('карточки T17 (20 §20.15)', () => {
  it('8 карточек: «100 % оплата» → эскроу, 6 × T18 кроме эскроу, материнский капитал → /faq/#q18', () => {
    const c = WAY_CARDS();
    expect(c).toHaveLength(8);
    expect(c[0]).toMatchObject({ title: '100 % оплата', href: url.way('eskrou') });
    expect(c.find((x) => x.id === 'matkap')?.href).toBe(`${url.company('faq')}#q18`);
    const ways = c.map((x) => x.href).filter((h) => h.startsWith(url.kakKupit()));
    expect(new Set(ways)).toEqual(new Set(WAYS.map((w) => url.way(w))));
  });
});

describe('ревью сайта r1: тексты по факту', () => {
  it('лид хаба «Шесть способов оплаты» = карточки оплаты; бронь и покупка без визита — «Способы покупки»', () => {
    const ids = WAY_CARDS().map((c) => c.id);
    expect(PAY_CARDS.every((id) => (ids as string[]).includes(id))).toBe(true);
    expect(ids.filter((id) => !(PAY_CARDS as readonly string[]).includes(id))).toEqual(['bronirovanie', 'distancionno']);
    expect(PAY_CARDS).toHaveLength(6);
    expect(HUB().lede).toMatch(/^Шесть способов оплаты/u);
    expect(HUB().waysH).toBe('Способы покупки');
  });
  it('банки: «в несколько банков» — только при ≥ 2 банках-партнёрах', () => {
    const many = partnerBanks().length > 1;
    const all = [...texts(T.ipoteka), WAY_CARDS().find((c) => c.id === 'ipoteka')!.text].join(' ');
    expect(/несколько банков|в банки/u.test(all)).toBe(many);
    expect(T.ipoteka.blocks.find((b) => b.kind === 'banks')).toMatchObject({ h: many ? 'Банки-партнёры' : 'Банк-партнёр' });
  });
  it('рассрочка вне [data-ad]: кто даёт — да, условий цены нет', () => {
    const card = WAY_CARDS().find((c) => c.id === 'rassrochka')!.text;
    expect(card).toMatch(/застройщик жилого комплекса/u);
    for (const s of [card, T.rassrochka.lede]) expect(s).not.toMatch(/цена|оплат|переплат|наценк/iu);
  });
  it(`обмен: срок закрепления — до ${TRADE_IN_DAYS} дней, кто платит агентству`, () => {
    const all = texts(T['trade-in']).join(' ');
    expect(all).toContain(`до ${TRADE_IN_DAYS} дней`);
    expect(all).toMatch(/Услуги агентства оплачиваете вы/u);
  });
});

describe('эскроу (D67, 50 §50.13)', () => {
  const a = T.eskrou.blocks.find((b) => b.kind === 'article') as Extract<WayBlock, { kind: 'article' }>;
  it('600–900 слов', () => {
    const n = words(a.sections.flatMap((s) => [s.h, ...s.p]).join(' '));
    expect(n).toBeGreaterThanOrEqual(600);
    expect(n).toBeLessThanOrEqual(900);
  });
  it('у каждого абзаца с числом — источник в скобках; источники — https', () => {
    for (const p of a.sections.flatMap((s) => s.p))
      if (/\d/.test(p.replace(/\(\d+-ФЗ[^)]*\)/g, ''))) expect(p, p).toMatch(/\(\d+-ФЗ[^)]*\)/);
    expect(a.sources.length).toBeGreaterThanOrEqual(3);
    for (const s of a.sources) expect(s.href).toMatch(/^https:\/\//);
  });
  it('коммерческие ссылки статьи ≥ 2 (50 §50.13): ◀ в каталог и ссылка раздела «Эскроу и ипотека»', () => {
    expect(T.eskrou.cta.to).toBe('catalog');
    expect(a.sections.find((s) => s.h === 'Эскроу и ипотека')?.more?.href).toBe(url.way('ipoteka'));
  });
  it('лимит страхования — «до 10 млн ₽» из market.json', () =>
    expect(a.sections.some((s) => s.p.some((p) => /до 10 млн ₽/.test(p)))).toBe(true));
});

describe('B07 BuyBlock по стадии очередей (70 §70.3.6)', () => {
  const inst = new Set(installmentQueues().map((q) => q.id));
  const ids = (zhk?: string) => buyWays(zhk, undefined, inst).cards.map((c) => c.id);
  it('T01 — все способы-страницы, без «100 %» и материнского капитала', () => {
    expect(ids()).toEqual(['ipoteka', 'semeynaya-ipoteka', 'rassrochka', 'trade-in', 'bronirovanie', 'distancionno']);
  });
  it('presale (ВЛ): нет брони и покупки без визита, рассрочки нет', () => {
    expect(ids('vl')).not.toContain('bronirovanie');
    expect(ids('vl')).not.toContain('distancionno');
    expect(ids('vl')).not.toContain('rassrochka');
  });
  it('built (СГ): строка о ДКП без «эскроу», шагов эскроу нет', () => {
    const b = buyWays('sl', undefined, inst);
    expect(b.building).toBe(false);
    expect(b.builtText).toMatch(/^Дом сдан: договор купли-продажи/u);
    expect(b.builtText).not.toMatch(/эскроу/iu);
    expect(b.cards.map((c) => c.id)).toContain('bronirovanie');
  });
  it('иконки карточек — из спрайта (30 §30.15)', () => {
    for (const c of WAY_CARDS()) expect(hasIcon(c.icon), c.id).toBe(true);
  });
});
