// Нижний слой (SPEC §6.7, D88, 20 §20.2.7 «Видимость», 40 §40.6.4): внизу экрана один фиксированный слой — бар · cookie ·
// превью ячейки; `.cta-in-view` (◀ в окне), `dialog[open]` и фокус в текстовом поле прячут бар; на T04, T08, T09 бар виден
// с первой отрисовки;
// cookie (dist-ym, verify шаг 8, QA_YM=1) встаёт в слот бара, после ответа слот — бару; прочие тесты в dist-ym — после
// ответа «Отклонить». Слои ищем по геометрии, а не по классам зон. Тест на эталон (ревью qa r2 P1-13): запись known.json
// не глушит другие эталоны.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { TEMPLATES, eachTemplate, exists, isOpen, need, notDelivered, only, qaSkip, run, settle, urlOf, visit } from './helpers.ts';

const YM = process.env.QA_YM === '1';

test.beforeEach(({}, info) => only(info, 'chromium-360', 'chromium-412', 'webkit-iphone'));

/**
 * dist-ym: строка cookie стоит в слоте бара до ответа (D42, D88 п. 4 «бар · cookie» — один слой) — тесты бара в этом
 * прогоне видели cookie вместо бара (интеграция r1, consent 24 ✗). До них — ответ «Отклонить» (consent.v1 на весь
 * контекст), строку cookie как слой проверяет describe «cookie в слоте бара»
 */
const COOKIE_DESCRIBE = 'cookie в слоте бара (dist-ym)';
test.beforeEach(async ({ page }, info) => {
  if (!YM || info.titlePath.includes(COOKIE_DESCRIBE)) return;
  await page.goto('/');
  const no = page.locator('.cookie button[value="0"]'); // «Отклонить» / «Только обязательные»
  await no.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
  if (await no.isVisible()) {
    await no.click();
    await expect(page.locator('.cookie'), 'ответ в строке cookie закрыл её').toBeHidden();
  }
});

/** Видимые фиксированные слои у нижнего края окна (вне открытых диалогов), без вложенных друг в друга */
const bottomLayers = (page: Page) =>
  page.evaluate(() => {
    const out: Element[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('dialog[open]')) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 8 || r.width < innerWidth / 2 || r.bottom < innerHeight - 2 || r.top >= innerHeight - 2) continue;
      if (out.some((o) => o.contains(el))) continue;
      out.push(el);
    }
    return out.map((el) => `${el.localName}${el.id ? `#${el.id}` : ''}.${[...el.classList].join('.')}`);
  });

/** Бар на прокрутке (D88: виден без .cta-in-view); нет — у сданного шаблона провал */
async function barShown(page: Page) {
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(300);
  const l = await bottomLayers(page);
  if (!l.length) notDelivered(page.url(), 'нет бара на прокрутке (D88, 20 §20.2.7)', 'core'); // бар — каркас core
  return l;
}

eachTemplate(
  'внизу — не больше одного фиксированного слоя (после загрузки и прокрутки)',
  async ({ page, e, bad }) => {
    await page.goto(e.url);
    for (const y of [0, 900, 2400]) {
      await page.evaluate((v) => scrollTo(0, v), y);
      await page.waitForTimeout(250);
      const l = await bottomLayers(page);
      if (l.length > 1) bad.push(`y=${y}: ${l.join(' + ')}`);
    }
  },
  { timeout: 40_000 },
);

// 20 §20.25 п. 6, D88 п. 3: ◀ целиком в окне — html.cta-in-view (SSR и IO шапки) и бара нет; ◀ ушёл — бар вернулся.
// «◀ в окне» — по геометрии (доля ≥ 0,99 ниже шапки, 20 §20.2.7), а не по проверяемому классу (ревью qa r3 P2-5, P2-15):
// сломанный SSR или IO давали «нет класса → выходим» и зелёный тест при баре поверх ◀. ◀ в hero по раскладке (20 §20.2.7):
// T01, T02, T03, T07, T17, T18, /kontakty/, /partneram/, /zapis-na-prosmotr/, 404 — нет ◀ там — нарушение. Профиль `lot`
// (T04, T08, T08t, T09) — бар с первой отрисовки, класс не ставится (тест «бар виден с первой отрисовки»)
const HERO_CTA = new Set(['T01', 'T02', 'T03', 'T07', 'T17', 'T18', 'T27:kontakty', 'T27:partneram', 'T27:zapis-na-prosmotr', 'T29e']);
const LOT_PROFILE = new Set(['T04', 'T08', 'T08t', 'T09', 'T09k']);
/** Доля ◀ в окне ниже шапки и класс на <html> */
const ctaState = (page: Page) =>
  page.evaluate(() => {
    const cta = document.querySelector('[data-hero-cta]');
    const civ = document.documentElement.classList.contains('cta-in-view');
    if (!cta) return { share: null, civ };
    const r = cta.getBoundingClientRect();
    const hdr = document.querySelector('.site-header');
    const top = hdr ? Math.max(0, hdr.getBoundingClientRect().bottom) : 0;
    const seen = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, top));
    return { share: r.height ? seen / r.height : 0, civ };
  });
eachTemplate(
  'бар скрыт при .cta-in-view и возвращается, когда ◀ ушёл из окна (D88 п. 3)',
  async ({ page, e, bad, info }) => {
    only(info, 'chromium-360');
    if (LOT_PROFILE.has(e.t)) return; // бар с первой отрисовки — отдельный тест
    await page.goto(e.url);
    await page.waitForTimeout(300);
    const st = await ctaState(page);
    if (st.share === null) {
      if (HERO_CTA.has(e.t) || HERO_CTA.has(e.key)) bad.push('нет ◀ [data-hero-cta] в hero (20 §20.2.7)');
      else if (st.civ) bad.push('html.cta-in-view без ◀ на странице');
      return;
    }
    if (st.share < 0.99) {
      if (st.civ) bad.push(`html.cta-in-view, а ◀ в окне на ${Math.round(st.share * 100)} %`);
      else if (!(await bottomLayers(page)).length) bad.push('◀ не в окне, а бара нет');
      return;
    }
    // ◀ целиком в окне: класс (SSR или IO) и пустой нижний слой
    const civ = await page
      .waitForFunction(() => document.documentElement.classList.contains('cta-in-view'), null, { timeout: 3_000 })
      .then(() => true)
      .catch(() => false);
    if (!civ) bad.push('◀ целиком в окне, а html.cta-in-view нет (SSR Base или IO шапки)');
    await settle(page);
    const l = await bottomLayers(page);
    if (l.length) bad.push(`◀ в окне, а внизу слой ${l.join(' + ')} (бар поверх ◀)`);
    const gone = await page.evaluate(async () => {
      const cta = document.querySelector('[data-hero-cta]')!;
      scrollTo(0, scrollY + cta.getBoundingClientRect().bottom + 200); // ◀ выше окна на 200 px
      await new Promise((r) => setTimeout(r, 400));
      return cta.getBoundingClientRect().bottom < 0;
    });
    if (!gone) return; // страница короче — ◀ не уходит из окна
    await settle(page);
    const after = await page.evaluate(() => document.documentElement.classList.contains('cta-in-view'));
    if (after) bad.push('◀ ушёл из окна, а html.cta-in-view осталась (IO шапки)');
    else if (!(await bottomLayers(page)).length) bad.push('◀ ушёл из окна, а бара нет');
  },
  { timeout: 30_000 },
);

test('dialog[open] прячет бар («Написать»)', async ({ page }) => {
  await visit(page, '/');
  await barShown(page);
  await (await need(page, '[commandfor="napisat"][command="show-modal"]', { owner: 'core' })).click();
  await expect.poll(() => isOpen(page, 'napisat')).toBe(true);
  await expect.poll(() => bottomLayers(page), { message: 'бар скрыт под открытым диалогом (D88)' }).toEqual([]);
});

/** Эталоны с текстовым полем в main: форма показа, калькулятор, контакты */
const WITH_FIELD = ['T27:zapis-na-prosmotr', 'T18:semeynaya-ipoteka', 'T27:kontakty'];
const FIELD = 'main :is(input:is([type="text"], [type="tel"], [type="email"], [type="search"], :not([type])), textarea)';

test('фокус в текстовом поле прячет бар (экранная клавиатура, 40 §40.6.4)', async ({ page }) => {
  let found: string | undefined;
  for (const k of WITH_FIELD) if (!found && (await exists(page, urlOf(k)))) found = k;
  const key = found ?? notDelivered(urlOf(WITH_FIELD[0]), `нет эталона с текстовым полем (${WITH_FIELD.join(', ')})`);
  await visit(page, key);
  await barShown(page);
  const field = await need(page, FIELD, 'нет текстового поля в main');
  await field.focus();
  await settle(page);
  await expect.poll(() => bottomLayers(page), { message: `${key}: бар скрыт, пока фокус в поле` }).toEqual([]);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // бар возвращается, когда фокуса в поле нет и ◀ не в окне (D88 п. 3): на /zapis-na-prosmotr/ ◀ — кнопка той же формы,
  // после фокуса она в окне и .cta-in-view законно прячет бар (письмо core, интеграция r1) — уводим ◀ выше окна на 200 px
  await page.evaluate(() => {
    const b = document.querySelector('[data-hero-cta]')?.getBoundingClientRect().bottom ?? -Infinity;
    scrollBy(0, b > -200 ? b + 200 : 200);
  });
  await expect.poll(async () => (await bottomLayers(page)).length, { message: 'фокус ушёл — бар вернулся' }).toBe(1);
});

for (const key of ['T04:tz', 'T08:free', 'T09'])
  test(`${key}: бар виден с первой отрисовки`, async ({ page }) => {
    await visit(page, key, { wait: 'domcontentloaded' });
    await page.waitForTimeout(100);
    expect((await bottomLayers(page)).length, 'бар без прокрутки (D88)').toBe(1);
  });

test('T09: превью ячейки — в слоте бара, бар скрыт', async ({ page }) => {
  await visit(page, 'T09');
  await run(page, 'chess-cell');
  await settle(page); // въезд превью (opacity) и уход бара доиграны
  const l = await bottomLayers(page);
  expect(l, 'один слой — превью').toHaveLength(1);
  expect(l[0]).toMatch(/#cell-preview/);
});

test.describe(COOKIE_DESCRIBE, () => {
  test.beforeEach(() => {
    if (!YM) qaSkip('ym', 'cookie — только по сборке dist-ym (verify шаг 8, QA_YM=1)');
  });

  for (const key of ['T29e', 'T27:karta-sayta', 'T01'])
    test(`${key}: до ответа — один слой cookie, после «Принять» — бар`, async ({ page }) => {
      const e = TEMPLATES.find((x) => x.key === key)!;
      await visit(page, e.url);
      const cookie = page.locator('.cookie');
      await expect(cookie, 'строка согласия при первом визите (D42)').toBeVisible({ timeout: 10_000 });
      for (const y of [0, 900]) {
        await page.evaluate((v) => scrollTo(0, v), y);
        await page.waitForTimeout(300);
        const l = await bottomLayers(page);
        expect(l, `y=${y}: один нижний слой — cookie (40 §40.4 п. 5)`).toHaveLength(1);
        expect(l[0]).toMatch(/cookie/);
      }
      await (await need(page, '.cookie button:has-text("Принять")')).click();
      await expect(cookie).toBeHidden();
      await page.evaluate(() => scrollBy(0, 200));
      await expect.poll(async () => (await bottomLayers(page)).filter((x) => !/cookie/.test(x)).length, { message: 'слот — бару' }).toBe(1);
    });
});
