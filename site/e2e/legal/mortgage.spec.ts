// [ad-disclosure] (SPEC §6.5, 70 §70.4.8, D85): раскрытие ипотеки на каждой странице с [data-ad="mortgage"] при 360,
// 390, 768, 1280, 1440. Один блок; первая цифра — в .ad-psk; кегль и насыщенность .ad-psk ≥ любого узла с цифрой в
// своей части (head + поля + body), .ad-psk-calc ≥ узлов результата и стоит раньше платежа; ПСК — три знака и от ввода
// не меняется; кредитор и дата; .ad-warn × 2, каждая ≥ 5 % площади секции; высота ≤ 1 400 (360) и ≤ 900 (1440);
// в блоке нет order, grid-area, *-reverse; вне [data-ad] нет AD_RE. Один проект (chromium-1440) — ширины перебираем.
// Точное значение pskRange() сверяет disclosure.test.ts (buy); здесь — формат D14 и неизменность.
import { expect, test } from '@playwright/test';
import { adHits } from '../../scripts/lint-ads.mjs';
import { WIDTHS, pagesWith, textOutsideAd } from './legal-ctx.ts';

const pages = pagesWith((h) => /data-ad="mortgage"/.test(h));
const PSK = /\d+,\d{3}(?:\s?[–-]\s?\d+,\d{3})?\s?%\s?годовых/u;

/** Замер блока в браузере: части, кегли, площади, запрещённый CSS */
function measure() {
  const sec = document.querySelector<HTMLElement>('[data-ad="mortgage"]')!;
  const live = (el: Element) => !el.closest('template') && (el as HTMLElement).offsetParent !== null;
  const font = (el: Element) => {
    const s = getComputedStyle(el);
    return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight) };
  };
  const digits: { el: Element; text: string }[] = [];
  const w = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement!;
    if (/\d/.test(n.textContent ?? '') && live(el) && !el.closest('.vh') && !el.closest('label, legend, .field__label'))
      digits.push({ el, text: (n.textContent ?? '').trim() });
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
  const inRes = digits.filter((d) => res?.contains(d.el) && !d.el.closest('.ad-psk-calc'));
  const outRes = digits.filter((d) => !res?.contains(d.el) && !d.el.closest('.ad-psk'));
  const pay = inRes.find((d) => /₽\s?\/\s?мес/u.test(d.text));
  const box = sec.getBoundingClientRect();
  const warns = [...sec.querySelectorAll('.ad-warn')].filter(live).map((x) => {
    const r = x.getBoundingClientRect();
    return { share: (r.width * r.height) / (box.width * box.height), text: (x.textContent ?? '').trim() };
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
    psk: psk ? { text: (psk.textContent ?? '').trim(), ...max(digits.filter((d) => psk.contains(d.el))) } : null,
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
  };
}

test.describe('[ad-disclosure] раскрытие ипотеки', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'ширины перебираются в одном проекте'));
  test.skip(!pages.length, 'в сборке нет страниц с [data-ad="mortgage"] (T07, T08, T18 ещё не сданы)');

  for (const url of pages)
    test(`${url}`, async ({ page }) => {
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(url, { waitUntil: 'load' });
        const at = `${url} @${w}`;
        const m = await page.evaluate(measure);
        expect(m.count, `${at}: один [data-ad="mortgage"] (D85 п. 2)`).toBe(1);
        expect.soft(m.firstDigitInPsk, `${at}: первая цифра «${m.firstDigit}» — не в .ad-psk`).toBe(true);
        expect(m.psk, `${at}: нет .ad-psk`).not.toBeNull();
        expect.soft(m.psk!.text, `${at}: ПСК — три знака, «% годовых» (D14)`).toMatch(PSK);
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
        for (const x of m.warns)
          expect
            .soft(x.share, `${at}: полоса «${x.text.slice(0, 30)}» ${(x.share * 100).toFixed(1)} % < 5 % секции (D85 п. 3)`)
            .toBeGreaterThanOrEqual(0.05);
        if (w === 360) expect.soft(m.height, `${at}: высота блока ${Math.round(m.height)} (70 §70.4.6)`).toBeLessThanOrEqual(1400);
        if (w === 1440) expect.soft(m.height, `${at}: высота блока ${Math.round(m.height)} (70 §70.4.6)`).toBeLessThanOrEqual(900);
        expect.soft(m.banned, `${at}: order, grid-area, *-reverse в [data-ad]: ${m.banned.slice(0, 3).join('; ')}`).toEqual([]);
        expect
          .soft(
            adHits(await textOutsideAd(page)).map((h) => h.m),
            `${at}: AD_RE вне [data-ad]`,
          )
          .toEqual([]);
      }
      // ввод не меняет диапазон ПСК (70 §70.4.3): взнос, срок, дети, страхование
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(url, { waitUntil: 'load' });
      const sec = page.locator('[data-ad="mortgage"]');
      const before = (await sec.locator('.ad-psk').textContent())?.trim();
      for (const r of await sec.locator('input[type=range]').all()) await r.fill(String(await r.getAttribute('max'))).catch(() => {});
      await sec
        .locator('input[name="children"]')
        .last()
        .check({ force: true })
        .catch(() => {});
      await sec
        .locator('input[name="ins"]')
        .first()
        .setChecked(false, { force: true })
        .catch(() => {});
      await page.waitForTimeout(300);
      expect((await sec.locator('.ad-psk').textContent())?.trim(), `${url}: .ad-psk менялся от ввода`).toBe(before);
    });
});
