// [ad-disclosure] (SPEC §6.5, 70 §70.4.8, D85): раскрытие ипотеки на эталонах 70 §70.4.8 (без лимита) и прочих страницах
// с [data-ad="mortgage"] (до 6) при 360, 390, 768, 1280, 1440 и в матрице состояний: дети 1/5, взнос 20/50 %, срок 3/30,
// без страхования, рыночная программа, комбо (кредит сверх лимита семейной; у программы без комбинаций — «Лимит
// программы — …»), выше maxLoan, ошибка ввода и «комбо + ошибка» (худшее, 70 §70.4.6) — 360 и 1440, худшее — и на 390,
// 768, 1280 (все 5 ширин × худшее, ревью r2·10.11). Проверки: один
// блок; первая цифра — в .ad-psk; кегль и насыщенность .ad-psk ≥ узлов с цифрой вне результата (и подписей полей:
// label, legend — 70 §70.4.2 «поля»), .ad-psk-calc ≥ узлов результата и раньше платежа; .ad-psk = pskRange() (контракт
// data, 70 §70.4.3) и не меняется от ввода; кредитор, дата; пересчёт — ждём, пока замер не перестанет меняться;
// .ad-warn × 2: каждая во всю ширину секции, ≥ 5 % площади, padding-block ≤ 12, строки ≥ 70 % высоты, без min-block-size;
// высота худшего состояния ≤ 1 400 (360) и ≤ 900 (1440); нет order, grid-area, *-reverse; вне [data-ad] нет AD_RE.
// Сданный эталон без блока — ✗; pending — skip; блок в заглушке чужой зоны (<Raschet> buy, D125) — skip до интеграции.
// Один проект (chromium-1440) — ширины перебираем.
import { expect, test } from '../fixtures.ts';
import type { Locator, Page } from '@playwright/test';
import { pskRange } from '../../scripts/catalog/calc/ref.ts';
import { adHits } from '../../scripts/lint-ads.mjs';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { mortgagePrograms } from '../../src/lib/catalog/indexes.ts';
import { MORTGAGE_EXTRA, MORTGAGE_KEYS, WIDTHS, etalons, isAd, pagesFor, requireEtalon, stubAt, textOutsideAd } from './legal-ctx.ts';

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

/** Состояние калькулятора: имя и ввод; ввод сначала проверяет, что поле есть (toHaveCount ≥ 1) */
type State = {
  name: string;
  prog?: 'family' | 'market';
  apply: (sec: Locator) => Promise<void>;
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
const STATES: State[] = [
  { name: 'дети 1', apply: radio('children', '1') },
  { name: 'дети 5', apply: radio('children', '5') },
  { name: 'взнос 20 %', apply: range('down', 20) },
  { name: 'взнос 50 %', apply: range('down', 50) },
  { name: 'срок 3', apply: range('term', 3) },
  { name: 'срок 30', apply: range('term', 30) },
  {
    name: 'без страхования',
    apply: async (sec) => setBox(await need(sec.locator('input[name="ins"]'), 'ins'), false),
  },
  {
    name: 'комбо: кредит сверх лимита',
    expect: 'combo',
    apply: async (sec) => (await radio('children', '1')(sec), await range('down', 20)(sec), await price(25_000_000)(sec)),
  },
  { name: 'выше maxLoan', expect: 'issue', apply: async (sec) => (await range('down', 20)(sec), await price(45_000_000)(sec)) },
  // ошибка ввода (70 §70.4.5): кредит ниже минимума — одна строка вместо договоров
  {
    name: 'ошибка: кредит ниже минимума',
    expect: 'issue',
    apply: async (sec) => (await range('down', 90)(sec), await price(1_000_000)(sec)),
  },
  // комбо + ошибка — худшее состояние 70 §70.4.6: сверх лимита на остаток ниже минимального кредита
  {
    name: 'комбо + ошибка',
    expect: 'issue',
    apply: async (sec) => (await radio('children', '1')(sec), await range('down', 20)(sec), await price(15_125_000)(sec)),
  },
  { name: 'рыночная', prog: 'market', apply: radio('prog', 'market') },
];
/** Худшее состояние 70 §70.4.6 — оно же на промежуточных ширинах 390, 768, 1280 */
const WORST = 'комбо + ошибка';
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

/** Программа по умолчанию (отмеченный prog) — для сверки ПСК */
const progOf = (page: Page) =>
  page.evaluate(
    () =>
      (document.querySelector<HTMLInputElement>('[data-ad="mortgage"] input[name="prog"]:checked')?.value ?? null) as
        'family' | 'market' | null,
  );

test.describe('[ad-disclosure] раскрытие ипотеки', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'ширины перебираются в одном проекте'));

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
        if (w === 360) expect.soft(m.height, `${at}: высота блока ${Math.round(m.height)} (70 §70.4.6)`).toBeLessThanOrEqual(1400);
        if (w === 1440) expect.soft(m.height, `${at}: высота блока ${Math.round(m.height)} (70 §70.4.6)`).toBeLessThanOrEqual(900);
        expect
          .soft(
            adHits(await textOutsideAd(page)).map((h) => h.m),
            `${at}: AD_RE вне [data-ad]`,
          )
          .toEqual([]);
      }
      // матрица состояний 70 §70.4.8: все состояния и высота худшего — на 360 и 1440; на 390, 768, 1280 — худшее
      // «комбо + ошибка» (70 §70.4.6): все проверки замера, ПСК от ввода не меняется
      for (const w of WIDTHS) {
        const full = w === 360 || w === 1440;
        let worst = { h: 0, state: '' };
        for (const st of STATES) {
          if (!full && st.name !== WORST) continue;
          await page.setViewportSize({ width: w, height: 900 });
          await page.goto(url, { waitUntil: 'load' });
          const sec = page.locator('[data-ad="mortgage"]');
          const prog0 = await progOf(page);
          const psk0 = (await sec.locator('.ad-psk').textContent())
            ?.replace(/[\u2060\u00ad]/g, '')
            .replace(/[\s\u00a0\u202f]+/g, ' ')
            .trim();
          if (st.name === 'рыночная' && !(await sec.locator('input[name="prog"][value="market"]').count())) continue; // одна программа
          if (st.name !== 'рыночная' && prog0 === 'market' && /дети|комбо/.test(st.name)) continue; // у рыночной детей нет
          await st.apply(sec);
          const m = await settled(page);
          const at = `${url} @${w} · ${st.name}`;
          checkM(m, at, st.prog ?? prog0);
          if (st.expect === 'issue') expect.soft(m.issue, `${at}: нет строки ошибки ввода (70 §70.4.5)`).toMatch(ISSUE);
          // комбо: два договора; у программы без комбинаций (combos: []) — «Лимит программы — …» с суммой взноса
          if (st.expect === 'combo' && m.contracts < 2)
            expect
              .soft(m.issue, `${at}: ни двух договоров, ни «Лимит программы — …» (combos: [])`)
              .toMatch(/^Лимит программы — .+увеличьте взнос до /u);
          if (!st.prog) expect.soft(m.psk?.text, `${at}: .ad-psk менялся от ввода (70 §70.4.3)`).toBe(psk0);
          if (m.height > worst.h) worst = { h: m.height, state: st.name };
        }
        if (!full) continue; // предел высоты 70 §70.4.6 — только 360 (≤ 1 400) и 1440 (≤ 900)
        const max = w === 360 ? 1400 : 900;
        expect
          .soft(worst.h, `${url} @${w}: худшее состояние «${worst.state}» — ${Math.round(worst.h)} px > ${max} (70 §70.4.6)`)
          .toBeLessThanOrEqual(max);
      }
    });
});
