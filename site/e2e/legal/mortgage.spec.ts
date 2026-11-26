// [ad-disclosure] (SPEC §6.5, 70 §70.4.8, D85): раскрытие ипотеки на эталонах 70 §70.4.8 (без лимита) и прочих страницах
// с [data-ad="mortgage"] (до 6) при 360, 390, 768, 1280, 1440 и в матрице состояний: дети 1/5, взнос 20/50 %, срок 3/30,
// без страхования, рыночная программа, комбо (кредит сверх лимита семейной; у программы без комбинаций — «Лимит
// программы — …»), выше maxLoan, ошибка ввода и «комбо + ошибка» (худшее, 70 §70.4.6) — 360 и 1440, худшее — и на 390,
// 768, 1280 (все 5 ширин × худшее, ревью r2·10.11). Состояния семейной (дети, комбо, выше maxLoan, комбо + ошибка)
// сначала включают её радио prog=family — и там, где по умолчанию рыночная (T18 ipoteka, дорогие лоты: ревью r3·10.11);
// нет радио — пропуск состояния с причиной (аннотация warning). Кредит состояния — интервал по программам data (лимит
// семейной на 1 ребёнка, maxLoan, minLoan): поле цены есть — цена под взнос; цена лота фиксирована — подбор взноса 20–90 %
// (недостижимо — пропуск с причиной; худшее на промежуточных ширинах — тогда «комбо»). Проверки: один
// блок; первая цифра — в .ad-psk; кегль и насыщенность .ad-psk ≥ узлов с цифрой вне результата (и подписей полей:
// label, legend — 70 §70.4.2 «поля»), .ad-psk-calc ≥ узлов результата и раньше платежа; .ad-psk = pskRange() (контракт
// data, 70 §70.4.3) и не меняется от ввода в той же программе; кредитор, дата; пересчёт — ждём, пока замер не перестанет
// меняться; .ad-warn × 2: каждая во всю ширину секции, ≥ 5 % площади, padding-block ≤ 12, строки ≥ 70 % высоты, без
// min-block-size; высота худшего состояния ≤ 2 500 (360, D132) и ≤ 900 (1440); нет order, grid-area, *-reverse; вне [data-ad]
// нет AD_RE. Сданный эталон без блока — ✗; pending — skip; блок в заглушке чужой зоны (<Raschet> buy на лоте, Г1 —
// content/GuideRaschet вместо buy/MortgageSection, D125) — skip до интеграции.
// Один проект (chromium-1440, onlyIn) — ширины перебираем.
import { expect, test } from '../fixtures.ts';
import type { Locator, Page } from '@playwright/test';
import { pskRange } from '../../scripts/catalog/calc/ref.ts';
import { adHits } from '../../scripts/lint-ads.mjs';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { mortgagePrograms } from '../../src/lib/catalog/indexes.ts';
import {
  MORTGAGE_EXTRA,
  MORTGAGE_KEYS,
  WIDTHS,
  etalons,
  isAd,
  onlyIn,
  pagesFor,
  requireEtalon,
  stubAt,
  textOutsideAd,
} from './legal-ctx.ts';

const HAS = (h: string) => /data-ad="mortgage"/.test(h);
const pages = pagesFor(HAS, etalons(MORTGAGE_KEYS, MORTGAGE_EXTRA));
const PSK = /\d+,\d{3}(?:\s?[–-]\s?\d+,\d{3})?\s?%\s?годовых/u;

/** .ad-psk по контракту: pskRange() data (ref.ts) на ставках рынка каталога, три знака (D14) */
const cat = getCatalog();
const rates = { marketRate: cat.market.marketRate.value, keyRate: cat.market.keyRate.value };
const fmt = ([a, b]: [number, number]) => `${a.toFixed(3).replace('.', ',')}–${b.toFixed(3).replace('.', ',')}`;
const PSK_TEXT = {
  family: fmt(pskRange('family', mortgagePrograms(cat), rates)),
  market: fmt(pskRange('market', mortgagePrograms(cat), rates)),
};

/** Программы data для интервалов кредита состояний: лимит семейной на 1 ребёнка, maxLoan семейной, minLoan */
const PROGS = mortgagePrograms(cat).programs;
const progData = (id: 'family' | 'market') => {
  const x = PROGS.find((q) => q.id === id);
  if (!x) throw new Error(`mortgage-programs: нет программы ${id}`);
  return x;
};
const FAM = progData('family');
const MKT = progData('market');
const LIMIT1 = FAM.rates?.find((r) => r.children === 1)?.limit ?? NaN; // лимит семейной на 1 ребёнка (комбо — сверх него)
const MAX_LOAN = FAM.maxLoan ?? NaN; // «Семейная — при кредите до …»
const MIN_LOAN = Math.min(FAM.minLoan, MKT.minLoan); // ниже — ошибка любой программы
if (![LIMIT1, MAX_LOAN].every(Number.isFinite)) throw new Error('mortgage-programs: у семейной нет лимита на 1 ребёнка или maxLoan');

type Prog = 'family' | 'market';
/** Причина пропуска состояния или null — ввод сделан */
type Skip = string | null;
/** Состояние калькулятора: имя, программа и ввод; ввод сначала проверяет, что поле есть (toHaveCount ≥ 1) */
type State = {
  name: string;
  /** программа состояния: включается радио prog до ввода; без prog — программа страницы по умолчанию */
  prog?: Prog;
  apply: (sec: Locator) => Promise<Skip | void>;
  /** что должно быть видно после ввода: ошибка ввода (.calc__issue) или комбо — два договора либо «Лимит программы» */
  expect?: 'issue' | 'combo';
};
const need = async (l: Locator, what: string) => {
  expect(await l.count(), `поле ${what} есть в калькуляторе`).toBeGreaterThan(0);
  return l.first();
};
const range = (name: string, v: number) => async (sec: Locator) =>
  (await need(sec.locator(`input[type=range][name="${name}"]`), name)).fill(String(v));
/** Отметить поле: клик (как пользователь), а если поле скрыто под подписью — checked + input/change, как от клика */
const setBox = async (l: Locator, on: boolean) => {
  await l.setChecked(on, { force: true, timeout: 2000 }).catch(() =>
    l.evaluate((el, v) => {
      const i = el as HTMLInputElement;
      if (i.checked === v) return;
      i.checked = v;
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    }, on),
  );
  await expect.poll(() => l.isChecked(), { message: 'поле отмечено, как задано', timeout: 2000 }).toBe(on);
};
const radio = (name: string, v: string) => async (sec: Locator) =>
  setBox(await need(sec.locator(`input[name="${name}"][value="${v}"]`), `${name}=${v}`), true);
const price = (v: number) => async (sec: Locator) => {
  const f = await need(sec.locator('input[name="price"]'), 'price');
  await f.fill(String(v));
  await f.dispatchEvent('change');
};
/** Программа калькулятора: отмеченное радио prog или скрытое поле одной программы */
const progIn = (sec: Locator) =>
  sec.evaluate(
    (el) =>
      (el.querySelector<HTMLInputElement>('input[name="prog"]:checked, input[type="hidden"][name="prog"]')?.value ?? null) as Prog | null,
  );
/** Включить программу: радио prog=… есть — выбрать; уже она (одна программа) — ничего; нет — причина пропуска */
async function useProg(sec: Locator, prog: Prog): Promise<Skip> {
  if ((await progIn(sec)) === prog) return null;
  const r = sec.locator(`input[type="radio"][name="prog"][value="${prog}"]`);
  if (!(await r.count())) return `в калькуляторе нет программы ${prog === 'family' ? 'семейной' : 'рыночной'} (радио prog=${prog})`;
  await setBox(r.first(), true);
  return null;
}
/**
 * Кредит в интервале (lo, hi]: поле цены есть — взнос down и цена под середину интервала (выше hi = ∞ — 1,2 × lo); цена
 * лота фиксирована (`mortgage-calc[data-json].price`) — взнос из диапазона ползунка, ближайший к середине; недостижимо —
 * причина пропуска
 */
const loan =
  (lo: number, hi: number, down: number) =>
  async (sec: Locator): Promise<Skip> => {
    const mid = Number.isFinite(hi) ? (lo + hi) / 2 : lo * 1.2;
    if (await sec.locator('input[name="price"]').count()) {
      await range('down', down)(sec);
      await price(Math.round(mid / (1 - down / 100) / 1000) * 1000)(sec);
      return null;
    }
    const fix = await sec.evaluate((el) => {
      const json = el.querySelector('[data-json]')?.getAttribute('data-json');
      const d = el.querySelector<HTMLInputElement>('input[type=range][name="down"]');
      return { price: json ? Number((JSON.parse(json) as { price?: number }).price) : NaN, min: Number(d?.min), max: Number(d?.max) };
    });
    if (![fix.price, fix.min, fix.max].every(Number.isFinite)) return 'нет поля цены и цены расчёта (data-json) — кредит не задать';
    const m = Math.min(10_000, (Number.isFinite(hi) ? hi - lo : lo) / 10); // запас от границ: округление взноса калькулятором
    let best: { d: number; gap: number } | null = null;
    for (let d = fix.min; d <= fix.max; d++) {
      const l = fix.price * (1 - d / 100);
      if (l > lo + m && l <= hi - m && (!best || Math.abs(l - mid) < best.gap)) best = { d, gap: Math.abs(l - mid) };
    }
    if (!best) {
      const rub = (x: number) => (Number.isFinite(x) ? `${String(Math.round(x / 1e5) / 10).replace('.', ',')} млн` : '∞');
      return `цена ${rub(fix.price)} ₽ фиксирована: взнос ${fix.min}–${fix.max} % не даёт кредит в (${rub(lo)}; ${rub(hi)}]`;
    }
    await range('down', best.d)(sec);
    return null;
  };
const STATES: State[] = [
  { name: 'дети 1', prog: 'family', apply: radio('children', '1') },
  { name: 'дети 5', prog: 'family', apply: radio('children', '5') },
  { name: 'взнос 20 %', apply: range('down', 20) },
  { name: 'взнос 50 %', apply: range('down', 50) },
  { name: 'срок 3', apply: range('term', 3) },
  { name: 'срок 30', apply: range('term', 30) },
  {
    name: 'без страхования',
    apply: async (sec) => setBox(await need(sec.locator('input[name="ins"]'), 'ins'), false),
  },
  // комбо: кредит сверх лимита семейной на 1 ребёнка, остаток рыночной — не меньше её minLoan, всё — не выше maxLoan
  {
    name: 'комбо: кредит сверх лимита',
    prog: 'family',
    expect: 'combo',
    apply: async (sec) => (await radio('children', '1')(sec), loan(LIMIT1 + MKT.minLoan, MAX_LOAN, 20)(sec)),
  },
  // выше maxLoan — только у семейной (у рыночной maxLoan нет: ревью r3·10.11)
  { name: 'выше maxLoan', prog: 'family', expect: 'issue', apply: loan(MAX_LOAN, Infinity, 20) },
  // ошибка ввода (70 §70.4.5): кредит ниже минимума — одна строка вместо договоров (любая программа)
  { name: 'ошибка: кредит ниже минимума', expect: 'issue', apply: loan(0, MIN_LOAN, 90) },
  // комбо + ошибка — худшее состояние 70 §70.4.6: сверх лимита на остаток ниже минимального кредита рыночной
  {
    name: 'комбо + ошибка',
    prog: 'family',
    expect: 'issue',
    apply: async (sec) => (await radio('children', '1')(sec), loan(LIMIT1, LIMIT1 + MKT.minLoan, 20)(sec)),
  },
  { name: 'рыночная', prog: 'market', apply: async () => null },
];
/** Худшее состояние 70 §70.4.6 — оно же на промежуточных ширинах 390, 768, 1280; недостижимо (цена лота) — «комбо» */
const WORST = ['комбо + ошибка', 'комбо: кредит сверх лимита'];
/** Ошибки ввода calc-view (70 §70.4.5): выше maxLoan, лимит без комбо, минимум кредита или взноса */
const ISSUE = /^(?:Семейная — при кредите до |Лимит программы — |Кредит — от )/u;

/** Замер блока в браузере: части, кегли, площади, полосы, запрещённый CSS */
function measure() {
  const sec = document.querySelector<HTMLElement>('[data-ad="mortgage"]')!;
  // виден: не в шаблоне, есть боксы (offsetParent у position: fixed — null, поэтому не он), не visibility: hidden
  const live = (el: Element) => !el.closest('template') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const font = (el: Element) => {
    const s = getComputedStyle(el);
    return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight) };
  };
  const digits: { el: Element; text: string }[] = [];
  const w = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement!;
    // подписи полей (label, legend) — тоже «поля» 70 §70.4.2: их цифры не крупнее .ad-psk
    if (/\d/.test(n.textContent ?? '') && live(el) && !el.closest('.vh')) digits.push({ el, text: (n.textContent ?? '').trim() });
  }
  for (const i of sec.querySelectorAll('input:not([type=hidden]):not([type=range]):not([type=radio]):not([type=checkbox])'))
    if (/\d/.test((i as HTMLInputElement).value) && live(i)) digits.push({ el: i, text: (i as HTMLInputElement).value });
  const psk = sec.querySelector('.ad-psk');
  const calcs = [...sec.querySelectorAll('.ad-psk-calc')].filter(live);
  // результат — общий контейнер всех .ad-psk-calc (платёж, «затем», кредит, взнос, «Итого»)
  let res: Element | null = calcs[0]?.parentElement ?? null;
  while (res && res !== sec && !calcs.every((c) => res!.contains(c))) res = res.parentElement;
  if (res)
    while (res.parentElement && res.parentElement !== sec && !res.parentElement.querySelector('.ad-head, .ad-body'))
      res = res.parentElement;
  const max = (list: { el: Element }[]) =>
    list.reduce((m, d) => ({ size: Math.max(m.size, font(d.el).size), weight: Math.max(m.weight, font(d.el).weight) }), {
      size: 0,
      weight: 0,
    });
  // поля (подписи, legend, ввод) — часть «head + поля + body» с .ad-psk, даже если вёрстка положила их рядом с результатом
  const field = (el: Element) => !!el.closest('.calc__in, label, legend, fieldset');
  const inRes = digits.filter((d) => res?.contains(d.el) && !field(d.el) && !d.el.closest('.ad-psk-calc'));
  const outRes = digits.filter((d) => (!res?.contains(d.el) || field(d.el)) && !d.el.closest('.ad-psk'));
  const pay = inRes.find((d) => /₽\s?\/\s?мес/u.test(d.text));
  const box = sec.getBoundingClientRect();
  const ss = getComputedStyle(sec);
  const inner =
    box.width - parseFloat(ss.paddingLeft) - parseFloat(ss.paddingRight) - parseFloat(ss.borderLeftWidth) - parseFloat(ss.borderRightWidth);
  const warns = [...sec.querySelectorAll('.ad-warn')].filter(live).map((x) => {
    const r = x.getBoundingClientRect();
    const s = getComputedStyle(x);
    // строки текста: число строк × line-height к высоте полосы — полосу не надувают отступами и min-block-size
    const range = document.createRange();
    range.selectNodeContents(x);
    const tops = new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)));
    const lh = s.lineHeight === 'normal' ? parseFloat(s.fontSize) * 1.2 : parseFloat(s.lineHeight);
    const textH = tops.size * lh;
    return {
      share: (r.width * r.height) / (box.width * box.height),
      full: r.width / inner,
      pad: Math.max(parseFloat(s.paddingTop), parseFloat(s.paddingBottom)),
      lines: r.height ? textH / r.height : 0,
      minH: s.minBlockSize,
      text: (x.textContent ?? '').trim(),
    };
  });
  const banned: string[] = [];
  for (const el of [sec, ...sec.querySelectorAll('*')]) {
    const s = getComputedStyle(el);
    if (s.order !== '0') banned.push(`order ${s.order} <${el.tagName.toLowerCase()}.${el.className}>`);
    // grid-area — именованная область или явная строка: порядок на экране ≠ порядку DOM; растяжка колонок — можно
    const inGrid = !!el.parentElement && getComputedStyle(el.parentElement).display.includes('grid');
    if (inGrid && (/[a-z]/i.test(s.gridArea.replace(/auto|span/g, '')) || s.gridRowStart !== 'auto'))
      banned.push(`grid-area ${s.gridArea} <${el.tagName.toLowerCase()}.${el.className}>`);
    if (/reverse/.test(s.flexDirection) || /reverse/.test(s.flexWrap))
      banned.push(`${s.flexDirection} ${s.flexWrap} <${el.tagName.toLowerCase()}.${el.className}>`);
  }
  return {
    count: document.querySelectorAll('[data-ad="mortgage"]').length,
    firstDigitInPsk: !!digits[0]?.el.closest('.ad-psk'),
    firstDigit: digits[0]?.text ?? '',
    // кегль .ad-psk* — по её узлам с цифрой (контейнер может быть тоньше вложенного числа)
    // текст как у lint-ads normalize: U+2060 и U+00AD прочь, пробелы типографа — пробел
    psk: psk
      ? {
          text: (psk.textContent ?? '')
            .replace(/[\u2060\u00ad]/g, '')
            .replace(/[\s\u00a0\u202f]+/g, ' ')
            .trim(),
          ...max(digits.filter((d) => psk.contains(d.el))),
        }
      : null,
    calc: calcs.length
      ? calcs
          .map((c) => max(digits.filter((d) => c.contains(d.el))))
          .reduce((m, f) => ({ size: Math.min(m.size, f.size), weight: Math.min(m.weight, f.weight) }))
      : null,
    calcBeforePay: !pay || calcs.some((c) => !!(c.compareDocumentPosition(pay.el) & Node.DOCUMENT_POSITION_FOLLOWING)),
    maxOut: max(outRes),
    maxRes: max(inRes),
    worstOut: outRes.sort((a, b) => font(b.el).size - font(a.el).size || font(b.el).weight - font(a.el).weight)[0]?.text ?? '',
    worstRes: inRes.sort((a, b) => font(b.el).weight - font(a.el).weight || font(b.el).size - font(a.el).size)[0]?.text ?? '',
    warns,
    height: box.height,
    text: sec.textContent ?? '',
    banned,
    issue: [...sec.querySelectorAll('[data-slot="issue"], .calc__issue')]
      .filter(live)
      .map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim())
      .join(' '),
    contracts: [...sec.querySelectorAll('.calc__k')].filter(live).length,
  };
}
type M = ReturnType<typeof measure>;

/** Проверки замера: кегли, полосы 5 %, части; высота — отдельно (худшее состояние) */
function checkM(m: M, at: string, prog: 'family' | 'market' | null) {
  expect(m.count, `${at}: один [data-ad="mortgage"] (D85 п. 2)`).toBe(1);
  expect.soft(m.firstDigitInPsk, `${at}: первая цифра «${m.firstDigit}» — не в .ad-psk`).toBe(true);
  expect(m.psk, `${at}: нет .ad-psk`).not.toBeNull();
  expect.soft(m.psk!.text, `${at}: ПСК — три знака, «% годовых» (D14)`).toMatch(PSK);
  if (prog === 'family') {
    expect.soft(m.psk!.text, `${at}: .ad-psk ≠ pskRange(family) ${PSK_TEXT.family}`).toContain(PSK_TEXT.family);
    expect.soft(m.psk!.text, `${at}: у семейной — строка рынка ${PSK_TEXT.market}`).toContain(PSK_TEXT.market);
  }
  if (prog === 'market') expect.soft(m.psk!.text, `${at}: .ad-psk ≠ pskRange(market) ${PSK_TEXT.market}`).toContain(PSK_TEXT.market);
  expect.soft(m.maxOut.size, `${at}: узел «${m.worstOut}» крупнее .ad-psk`).toBeLessThanOrEqual(m.psk!.size + 0.01);
  expect.soft(m.maxOut.weight, `${at}: узел с цифрой «${m.worstOut}» жирнее .ad-psk`).toBeLessThanOrEqual(m.psk!.weight);
  if (m.calc) {
    expect.soft(m.maxRes.size, `${at}: узел результата «${m.worstRes}» крупнее .ad-psk-calc`).toBeLessThanOrEqual(m.calc.size + 0.01);
    expect.soft(m.maxRes.weight, `${at}: узел результата «${m.worstRes}» жирнее .ad-psk-calc`).toBeLessThanOrEqual(m.calc.weight);
    expect.soft(m.calcBeforePay, `${at}: .ad-psk-calc после платежа`).toBe(true);
  }
  expect.soft(m.text, `${at}: кредитор`).toMatch(/Кредитор\s+—/u);
  expect.soft(m.text, `${at}: дата условий`).toMatch(/Условия на\s+\d/u);
  expect
    .soft(m.warns.map((x) => x.text).join(' | '), `${at}: две полосы ч. 2.1, 3.1`)
    .toMatch(/Изучите\s+все\s+условия\s+кредита\s+\(займа\).*\|.*Оценивайте\s+свои\s+финансовые\s+возможности\s+и\s+риски/su);
  for (const x of m.warns) {
    const w = `${at}: полоса «${x.text.slice(0, 30)}»`;
    expect.soft(x.share, `${w} ${(x.share * 100).toFixed(1)} % < 5 % секции (D85 п. 3)`).toBeGreaterThanOrEqual(0.05);
    expect.soft(x.full, `${w}: не во всю ширину секции (${(x.full * 100).toFixed(0)} %, 70 §70.4.6)`).toBeGreaterThanOrEqual(0.98);
    expect.soft(x.pad, `${w}: padding-block ${x.pad} > 12 (70 §70.4.6)`).toBeLessThanOrEqual(12);
    expect.soft(x.lines, `${w}: строки ${(x.lines * 100).toFixed(0)} % высоты < 70 % (70 §70.4.6)`).toBeGreaterThanOrEqual(0.7);
    expect.soft(['auto', '0px'].includes(x.minH), `${w}: min-block-size ${x.minH} (70 §70.4.6)`).toBe(true);
  }
  expect.soft(m.banned, `${at}: order, grid-area, *-reverse в [data-ad]: ${m.banned.slice(0, 3).join('; ')}`).toEqual([]);
}

/** Замер после пересчёта: остров считает по вводу с паузой — ждём два одинаковых замера подряд (≤ 5 с), без sleep */
async function settled(page: Page): Promise<M> {
  let prev = '';
  let m = await page.evaluate(measure);
  await expect
    .poll(
      async () => {
        prev = JSON.stringify([m.text, m.height, m.issue]);
        m = await page.evaluate(measure);
        return JSON.stringify([m.text, m.height, m.issue]) === prev;
      },
      { message: 'калькулятор пересчитал ввод', timeout: 5000, intervals: [150, 250, 400] },
    )
    .toBe(true);
  return m;
}

/** Программа калькулятора страницы (отмеченный prog или скрытое поле) — для сверки ПСК */
const progOf = (page: Page) => progIn(page.locator('[data-ad="mortgage"]'));

test.describe('[ad-disclosure] раскрытие ипотеки', () => {
  test.beforeEach(({}, info) => onlyIn(info, 'chromium-1440'));

  for (const { url, etalon } of pages)
    test(`${etalon ? `${etalon.key} ` : ''}${url}`, async ({ page }) => {
      const why = requireEtalon(etalon, url, HAS, '[data-ad="mortgage"]') ?? stubAt(url, isAd('mortgage'));
      test.skip(!!why, why ?? '');
      test.slow(); // 5 ширин + матрица 2 × 12 состояний + худшее × 3: ≈ 32 загрузки — тройной тайм-аут
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(url, { waitUntil: 'load' });
        const at = `${url} @${w}`;
        const m = await page.evaluate(measure);
        checkM(m, at, await progOf(page));
        if (w === 360) expect.soft(m.height, `${at}: высота блока ${Math.round(m.height)} (70 §70.4.6, D132)`).toBeLessThanOrEqual(2500);
        if (w === 1440) expect.soft(m.height, `${at}: высота блока ${Math.round(m.height)} (70 §70.4.6)`).toBeLessThanOrEqual(900);
        expect
          .soft(
            adHits(await textOutsideAd(page)).map((h) => h.m),
            `${at}: AD_RE вне [data-ad]`,
          )
          .toEqual([]);
      }
      // пропуск состояния — предупреждение отчёта с причиной (одно на состояние страницы, не на ширину)
      const skipped = new Map<string, string>();
      const note = (st: string, reason: string) => {
        if (skipped.has(st)) return;
        skipped.set(st, reason);
        test.info().annotations.push({ type: 'warning', description: `[ad-disclosure] ${url}: состояние «${st}» не измерено — ${reason}` });
      };
      /** Состояние на ширине: загрузка, программа, ввод, замер; причина пропуска — null */
      const run = async (w: number, st: State): Promise<M | null> => {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(url, { waitUntil: 'load' });
        const sec = page.locator('[data-ad="mortgage"]');
        const prog0 = await progOf(page);
        const psk0 = (await sec.locator('.ad-psk').textContent())
          ?.replace(/[⁠­]/g, '')
          .replace(/[\s  ]+/g, ' ')
          .trim();
        const skip = (st.prog ? await useProg(sec, st.prog) : null) ?? ((await st.apply(sec)) || null);
        if (skip) return (note(st.name, skip), null);
        const m = await settled(page);
        const at = `${url} @${w} · ${st.name}`;
        const prog = await progOf(page);
        if (st.prog) expect.soft(prog, `${at}: программа калькулятора после выбора`).toBe(st.prog);
        checkM(m, at, prog);
        if (st.expect === 'issue') expect.soft(m.issue, `${at}: нет строки ошибки ввода (70 §70.4.5)`).toMatch(ISSUE);
        // комбо: два договора; у программы без комбинаций (combos: []) — «Лимит программы — …» с суммой взноса
        if (st.expect === 'combo' && m.contracts < 2)
          expect
            .soft(m.issue, `${at}: ни двух договоров, ни «Лимит программы — …» (combos: [])`)
            .toMatch(/^Лимит программы — .+увеличьте взнос до /u);
        // ПСК от ввода не меняется (70 §70.4.3) — в той же программе; смена программы меняет блок (сверка — checkM)
        if (prog === prog0) expect.soft(m.psk?.text, `${at}: .ad-psk менялся от ввода (70 §70.4.3)`).toBe(psk0);
        return m;
      };
      // матрица состояний 70 §70.4.8: все состояния и высота худшего — на 360 и 1440; на 390, 768, 1280 — худшее
      // «комбо + ошибка» (70 §70.4.6; недостижимо при цене лота — «комбо»): все проверки замера. Лот дешевле лимита
      // семейной (ОЯ k1-12: 13,6 млн, кредит ≤ 10,9 < 12) комбо не даёт вовсе — его худшее — самое высокое измеренное
      // на 360 состояние (integration r1): его и меряем на промежуточных ширинах, с пометкой в отчёте
      let tallest = '';
      for (const w of WIDTHS) {
        const full = w === 360 || w === 1440;
        let worst = { h: 0, state: '' };
        const fallback = !full && tallest && !WORST.includes(tallest) ? [tallest] : [];
        const list = full ? STATES : [...WORST, ...fallback].map((n) => STATES.find((x) => x.name === n)!);
        for (const st of list) {
          const m = await run(w, st);
          if (m && m.height > worst.h) worst = { h: m.height, state: st.name };
          if (!full && m) break; // промежуточная ширина: первое измеренное худшее
        }
        if (w === 360) tallest = worst.state;
        if (!full && fallback.includes(worst.state))
          test.info().annotations.push({
            type: 'warning',
            description: `[ad-disclosure] ${url} @${w}: комбо недостижимо при цене лота — худшее «${worst.state}» (самое высокое на 360)`,
          });
        expect.soft(worst.state, `${url} @${w}: ни одно худшее состояние (${[...WORST, ...fallback].join(', ')}) не измерено`).not.toBe('');
        if (!full) continue; // предел высоты 70 §70.4.6 — только 360 (≤ 2 500, D132) и 1440 (≤ 900)
        const max = w === 360 ? 2500 : 900;
        expect
          .soft(worst.h, `${url} @${w}: худшее состояние «${worst.state}» — ${Math.round(worst.h)} px > ${max} (70 §70.4.6)`)
          .toBeLessThanOrEqual(max);
      }
    });
});
