// Заявка и «Написать» (SPEC §6.7, 80 §80.2–80.9, §80.17 E2E, §7.3 Г–Д): диалоги на нативных Invoker Commands и на
// фолбэках (WebKit: forceFallbacks), Esc и возврат фокуса, closedby (`#napisat` — any, `#lead` — closerequest),
// форма показа в `stub` (сводка ошибок, успех, 0 запросов, `<details>` → payload), ранний клик до frame (D46),
// бронь, `notify`, `waitlist`, формат `showroom` у ВЛ; черновик #lead переживает Esc, `partner` без согласия клиента и с ИНН
// из 11 цифр не уходит (80 §80.17 п. 4, 7).
import type { Locator, Page, Request } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import {
  atEpoch,
  awaitZone,
  catchStub,
  exists,
  hasDeep,
  isNarrow,
  isOpen,
  need,
  notDelivered,
  only,
  eachTemplate,
  ownerZones,
  readLocal,
  requireConvert,
  urlOf,
  settle,
  visit,
  zoneDelivered,
} from './helpers.ts';

/**
 * Открыть диалог кнопкой команды (с клавиатуры — WebKit не фокусирует кнопку по клику); вернуть кнопку. Кнопки `#lead`
 * и `#napisat` — каркас core (шапка, бар): skip, только пока не сдан core, а не шаблон «/» (ревью qa r1 P1-11)
 */
async function openBy(page: Page, selector: string, id: string, how: 'click' | 'key' = 'click') {
  const btn = await need(page, selector, { owner: 'core' });
  if (how === 'key') {
    await btn.focus();
    await page.keyboard.press('Enter');
  } else await btn.click();
  await expect.poll(() => isOpen(page, id), { message: `#${id} открыт` }).toBe(true);
  return btn;
}
const focused = (btn: Locator) => btn.evaluate((b) => b === document.activeElement);
/** Форма в открытом #lead (каркас без convert — диалог-заглушка) */
async function leadForm(page: Page) {
  const form = page.locator('#lead[open] form');
  await form
    .first()
    .waitFor({ state: 'visible', timeout: 5_000 })
    .catch(() => awaitZone('convert', '#lead без формы'));
  return form.first();
}
/**
 * Имя, телефон, согласие на ПДн (D86: согласия не отмечены по умолчанию). После отправки в этом визите форма приходит
 * с префиллом «{Имя}, {телефон} · Изменить» без полей (80 §80.3 «Повторный ввод», 3.3.7) — сверяем строку префилла
 */
async function fill(form: ReturnType<Page['locator']>, { name = 'Анна', phone = '9161234567' } = {}) {
  const ph = form.locator('[name="phone"]');
  if (await ph.isVisible()) {
    const n = form.locator('[name="name"]');
    if (await n.isVisible()) await n.fill(name);
    await ph.fill(phone);
  } else await expect(form, 'префилл: телефон из прошлой заявки и «Изменить»').toContainText(/123\D*45\D*67[\s\S]*Изменить/);
  const pd = form.locator('[name="consent_pd"]');
  await expect(pd).not.toBeChecked();
  await pd.check();
}
/** Запросы страницы за время fn, кроме GET статики своего origin (спрайт иконок успеха): stub — 0 (80 §80.17 п. 1) */
async function requestsDuring(page: Page, fn: () => Promise<void>) {
  const out: string[] = [];
  const origin = new URL(page.url()).origin;
  const on = (r: Request) => {
    const u = new URL(r.url());
    if (r.method() === 'GET' && u.origin === origin && /^\/(?:_astro|fonts|plans)\//.test(u.pathname)) return;
    out.push(`${r.method()} ${r.url()}`);
  };
  page.on('request', on);
  await fn();
  page.off('request', on);
  return out;
}

test.describe('«Написать» (#napisat)', () => {
  test('строки по порядку, демо-ссылки, Esc и возврат фокуса', async ({ page }) => {
    await visit(page, '/');
    await requireConvert(page);
    const btn = await openBy(page, '[commandfor="napisat"][command="show-modal"]', 'napisat', 'key');
    const d = page.locator('#napisat');
    await expect(d.getByRole('heading', { level: 2 })).toHaveText(/Написать или позвонить/);
    const rows = await d
      .locator('a, button:not([command="close"])')
      .evaluateAll((els) =>
        els.map((e) => `${e.getAttribute('href') ?? e.getAttribute('commandfor') ?? ''} ${e.textContent?.replace(/\s+/g, ' ').trim()}`),
      );
    const at = (re: RegExp) => rows.findIndex((r) => re.test(r));
    const order = [/^tel:\+7/, /MAX/, /ВКонтакте/, /^mailto:/, /Перезвоните мне/].map(at);
    expect(
      order.every((i) => i >= 0),
      `строки 80 §80.9: ${rows.join(' | ')}`,
    ).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // демо (D84): мессенджеры — на /o-proekte/#messendzhery, без max.ru / vk.me
    for (const r of rows.filter((x) => /MAX|ВКонтакте/.test(x))) expect(r).toMatch(/^\/o-proekte\/#messendzhery /);
    await expect(d.getByText(/по Москве/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'napisat')).toBe(false);
    await expect.poll(() => focused(btn), { message: 'фокус вернулся на кнопку (2.4.3)' }).toBe(true);
  });

  test('closedby="any": клик по фону закрывает', async ({ page }) => {
    await visit(page, '/');
    await openBy(page, '[commandfor="napisat"][command="show-modal"]', 'napisat');
    await page.mouse.click(8, 8); // фон: шторка снизу (< 37.5em) или панель справа снизу
    await expect.poll(() => isOpen(page, 'napisat')).toBe(false);
  });

  test('«Перезвоните мне» → #napisat закрыт, #lead с callback', async ({ page }) => {
    await visit(page, '/');
    await requireConvert(page);
    await openBy(page, '[commandfor="napisat"][command="show-modal"]', 'napisat');
    await (await need(page, '#napisat [commandfor="lead"][value="callback"]')).click();
    await expect.poll(() => isOpen(page, 'lead')).toBe(true);
    await expect.poll(() => isOpen(page, 'napisat'), { message: 'open.ts закрывает #napisat (80 §80.2.2)' }).toBe(false);
    await expect(page.locator('#lead').getByRole('heading', { name: 'Перезвоним вам' })).toBeVisible();
    await expect(page.locator('#lead form [name="lead"][value^="callback"]')).toBeAttached();
  });
});

test.describe('заявка (#lead)', () => {
  test('closedby="closerequest": фон не закрывает, Esc — да, фокус обратно', async ({ page }) => {
    await visit(page, '/');
    const btn = await openBy(page, '[commandfor="lead"][value="viewing"]', 'lead', 'key');
    await page.mouse.click(8, 8);
    await page.waitForTimeout(300);
    expect(await isOpen(page, 'lead'), 'фон не закрывает (§7.3 Д)').toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'lead')).toBe(false);
    await expect.poll(() => focused(btn), { message: 'фокус вернулся на кнопку (2.4.3)' }).toBe(true);
  });
});

/** Эталоны со шаблоном `viewing` в `#lead` (80 §80.1): первый сданный */
const WITH_VIEWING = ['T08:free', 'T07:sale', 'T02', 'T29:izbrannoe'];

/**
 * Форма показа: на странице — inline `#zayavka` T27 (`place="page"`), в диалоге — шаблон `viewing` эталона.
 * Возвращает форму; нет — skip.
 */
async function viewingForm(page: Page, where: 'page' | 'dialog') {
  if (where === 'page') {
    await visit(page, 'T27:zapis-na-prosmotr');
    return need(page, 'main form:has([name="lead"][value^="viewing"])', 'нет inline-формы показа — convert не сдан');
  }
  let found: string | undefined;
  for (const k of WITH_VIEWING) if (await exists(page, urlOf(k))) found ??= k;
  const key = found ?? notDelivered(urlOf(WITH_VIEWING[0]), `нет эталона с шаблоном viewing (${WITH_VIEWING.join(', ')})`);
  await visit(page, key);
  await openBy(page, '[commandfor="lead"][value="viewing"]', 'lead');
  const form = await leadForm(page);
  await expect(form.locator('[name="lead"]'), `${key}: ◇ «Записаться на показ» → форма viewing`).toHaveValue(/^viewing/);
  return form;
}

for (const where of ['page', 'dialog'] as const)
  test.describe(`форма показа (${where === 'page' ? 'T27 #zayavka' : '#lead'})`, () => {
    test('пустая → ошибки полей, сводка, фокус на «Имя»', async ({ page }) => {
      const form = await viewingForm(page, where);
      await form.locator('button[type="submit"]').click();
      await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.name)).toBe('name');
      await expect(form.getByRole('status').first()).not.toBeEmpty();
    });

    test('stub: успех, 0 запросов, фокус на заголовке, префилл без согласий', async ({ page }) => {
      const form = await viewingForm(page, where);
      const stub = await catchStub(page);
      await form.locator('[name="name"]').focus(); // первый ввод грузит чанк сборки заявки (до отправки)
      await fill(form);
      const reqs = await requestsDuring(page, async () => {
        await form.locator('button[type="submit"]').click();
        await expect.poll(async () => (await stub()).length, { timeout: 5_000 }).toBe(1);
      });
      expect(reqs, 'в stub 0 сетевых запросов (§6.5 [forms-consent])').toEqual([]);
      const [{ code, payload }] = await stub();
      expect(code).toMatch(/^[0-9A-Z-]{4,}$/i);
      expect(payload).toMatchObject({ form: 'viewing' });
      // фокус — на заголовке успеха внутри формы (80 §80.5; CLS 0 — успех на месте формы)
      await expect
        .poll(() => page.evaluate(() => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim() ?? ''), {
          message: 'фокус на заголовке успеха (80 §80.5)',
        })
        .toMatch(/^(Готово|Это демо|Спасибо|Заявка)/);
      expect(await page.evaluate(() => sessionStorage.getItem('form:contact')), 'form:contact (80 §80.3)').toContain('Анна');
      expect(await readLocal(page, 'form:contact'), 'ПДн не в localStorage').toBeNull();
      expect(page.url(), 'ПДн не в URL').not.toMatch(/9161234567|%D0%90%D0%BD%D0%BD%D0%B0/);
      // новая форма той же вкладки: имя и телефон строкой, согласие снова не отмечено (80 §80.3, DU-48)
      await page.reload();
      const again = await viewingForm(page, where);
      await expect(again.getByText(/Анна/).first()).toBeVisible();
      await expect(again.locator('[name="consent_pd"]')).not.toBeChecked();
    });

    test('«Выбрать формат и время»: Онлайн, Сб, 13–16 → payload.viewing', async ({ page }) => {
      const form = await viewingForm(page, where);
      const stub = await catchStub(page);
      await fill(form);
      await form.locator('summary', { hasText: 'Выбрать формат и время' }).click();
      // поля payload (80 §80.7): format, day 1–7 (Пн…Вс), slot
      for (const [n, v] of [
        ['format', 'online'],
        ['day', '6'],
        ['slot', '13-16'],
      ])
        await form.locator(`label:has([name="${n}"][value="${v}"])`).click();
      await form.locator('button[type="submit"]').click();
      await expect.poll(async () => (await stub()).length).toBe(1);
      const v = (await stub())[0].payload.viewing as { format: string; date?: string; slot?: string };
      expect(v.format).toBe('online');
      expect(v.slot).toBe('13-16');
      expect(new Date(`${v.date}T12:00:00+03:00`).getUTCDay(), `дата субботы: ${v.date}`).toBe(6);
    });
  });

// 80 §80.17 п. 4 (D86 п. 5): черновик полей #lead — sessionStorage form:draft до успеха; Esc закрывает, но не стирает
test('#lead: черновик формы показа переживает Esc — поля на месте при повторном открытии', async ({ page }, info) => {
  only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone');
  const form = await viewingForm(page, 'dialog');
  await form.locator('[name="name"]').fill('Вера');
  await form.locator('[name="phone"]').fill('9167654321');
  await form.locator('[name="phone"]').blur();
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page, 'lead')).toBe(false);
  await openBy(page, '[commandfor="lead"][value="viewing"]', 'lead');
  const again = await leadForm(page);
  await expect(again.locator('[name="name"]'), 'имя из черновика').toHaveValue('Вера');
  await expect(again.locator('[name="phone"]'), 'телефон из черновика').toHaveValue(/916.*765.*43.*21/);
  await expect(again.locator('[name="consent_pd"]'), 'согласие не переносится (D86)').not.toBeChecked();
});

/** Партнёрская форма T27 `/partneram/` (80 §80.4: agency, inn, name, phone, clientName, clientPhone, clientConsent) */
async function partnerForm(page: Page) {
  await visit(page, 'T27:partneram');
  const form = await need(page, 'main form:has([name="lead"][value^="partner"])', 'нет формы partner — convert не сдан');
  await form.locator('[name="agency"]').fill('Агентство «Тест»');
  await form.locator('[name="name"]').fill('Анна');
  await form.locator('[name="phone"]').fill('9161234567');
  await form.locator('[name="clientName"]').fill('Борис');
  await form.locator('[name="clientPhone"]').fill('9031234567');
  await form.locator('[name="consent_pd"]').check();
  return form;
}

// 80 §80.17 п. 7 (D86 п. 1): без согласия клиента и с ИНН из 11 цифр заявка не уходит — ошибка у поля
test.describe('partner: фиксация клиента (80 §80.17 п. 7)', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440'));

  test('без согласия клиента — ошибка, заявки нет', async ({ page }) => {
    const form = await partnerForm(page);
    const stub = await catchStub(page);
    await form.locator('[name="inn"]').fill('7707083893'); // 10 цифр — годится
    await expect(form.locator('[name="clientConsent"]')).not.toBeChecked();
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('[name="clientConsent"]:is([aria-invalid="true"], :invalid)')).toBeAttached();
    // текст — словарь 70 (80 §80.3: «Подтвердите, что клиент разрешил…»; у convert — «…согласен на передачу данных»)
    await expect(form.getByText(/Подтвердите,\s+что\s+клиент/).first()).toBeVisible();
    await page.waitForTimeout(800); // пауза stub 400 мс (D86 п. 4) — успеть бы
    expect((await stub()).length, 'partner без clientConsent не уходит').toBe(0);
  });

  test('ИНН из 11 цифр — ошибка «ИНН — 10 или 12 цифр», заявки нет', async ({ page }) => {
    const form = await partnerForm(page);
    const stub = await catchStub(page);
    await form.locator('[name="clientConsent"]').check(); // до ИНН: ошибка поля сдвигает раскладку под курсором
    await form.locator('[name="inn"]').fill('77070838931');
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('[name="inn"][aria-invalid="true"]')).toBeVisible();
    await expect(form.getByText(/ИНН\s+—\s+10\s+или\s+12\s+цифр/).first()).toBeVisible();
    await page.waitForTimeout(800);
    expect((await stub()).length, 'ИНН ≠ 10 и ≠ 12 цифр — не уходит').toBe(0);
  });
});

/** Каркас core: шапка, подменю, бар, футер, #menu (как checkFocus в keyboard.spec) */
const CHROME = '.demo-bar, .site-header, .subnav, .mobile-bar, footer, #menu';
// ◇ каркаса (hdr__cta, bar__cta, ftr__cta) без формы на эталоне чужой зоны — предупреждение core, а не провал зоны
// страницы: правка у core (ревью qa r3 P2-7, сборка convert /partneram/); у эталонов core — провал
eachTemplate('правило «Записаться на показ» (80 §80.1): ◇ только при форме viewing на странице', async ({ page, e, bad, info }) => {
  only(info, 'chromium-1440');
  await page.goto(e.url);
  // форма viewing — inline или в шаблоне `#lead` (§80.2.1); иначе ссылка /zapis-na-prosmotr/ (шапка, меню, футер, бар)
  if (await hasDeep(page, 'form [name="lead"][value^="viewing"]')) return;
  const btns = await page.locator('[commandfor="lead"][value="viewing"]').evaluateAll(
    (els, chrome) =>
      els.map((el) => {
        const c = el.className.trim().split(/\s+/);
        return { chrome: !!el.closest(chrome), cls: c.find((x: string) => x.includes('__')) ?? c[0] ?? '' };
      }),
    CHROME,
  );
  const page_ = btns.filter((b) => !b.chrome);
  const chrome = btns.filter((b) => b.chrome);
  if (page_.length) bad.push(`${page_.length} кнопок ◇ viewing без формы: ${page_.map((b) => b.cls).join(', ')}`);
  if (!chrome.length) return;
  const msg = `${chrome.length} кнопок ◇ каркаса без формы viewing: ${chrome.map((b) => b.cls).join(', ')}`;
  if (ownerZones(e).includes('core')) bad.push(msg);
  else info.annotations.push({ type: 'warning', description: `${e.key} — каркас core (правка у core): ${msg}` });
});

/**
 * Страница с формой показа в #lead: после сдачи convert ◇ без формы ведёт на /zapis-na-prosmotr/ (80 §80.1, open.ts),
 * а #lead не открывается — ранний клик и клавиатуру меряем на /kontakty/ (шаблон viewing; просьба convert); до сдачи —
 * заглушка каркаса на главной
 */
const LEAD_PAGE = () => (zoneDelivered('convert') ? 'T27:kontakty' : '/');
/**
 * Кнопка ◇ `[commandfor="lead"][value="viewing"]` — шапка каркаса core: на «/» (T01 complex pending) её пропажа — провал
 * по сдаче core, а не skip по шаблону страницы (ревью qa r2 P2-6, остаток r1 adv P1-3)
 */
const LEAD_OWNER = { why: 'нет кнопки ◇ «Записаться на показ» (шапка core)', owner: 'core' };
/** Запас таймингов на нагрузку общей машины, мс (verify: loadavg > 16 → 500) */
const SLACK = Number(process.env.E2E_SLACK ?? 0);

test.describe('ранний клик (D46)', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440'));

  // 80 §80.17 п. 8: ≤ 1 000 мс; запас на нагрузку общей машины — только E2E_SLACK (verify ставит его по loadavg), а не в
  // пороге (ревью qa r3 P2-6). После сдачи convert — открылась именно форма viewing: нативный фолбэк (#lead с номером,
  // тест ниже) тоже укладывался в 1,5 с и проходил
  test('CPU × 4: клик до frame → диалог ≤ 1 с, форма viewing', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await visit(page, LEAD_PAGE(), { wait: 'domcontentloaded' });
    const btn = await need(page, '[commandfor="lead"][value="viewing"]', { ...LEAD_OWNER, early: true }); // до frame — нарочно
    const t0 = Date.now();
    await btn.click({ noWaitAfter: true });
    await page.locator('#lead[open]').waitFor({ state: 'visible', timeout: 3_000 });
    expect(Date.now() - t0, `L1 ждёт frame ≤ 1 с (запас нагрузки E2E_SLACK ${SLACK} мс)`).toBeLessThanOrEqual(1_000 + SLACK);
    // до сдачи convert #lead — заглушка каркаса core без формы (по замыслу), после — форма показа
    if (zoneDelivered('convert'))
      await expect(page.locator('#lead[open] form [name="lead"][value^="viewing"]'), 'открылась форма viewing, а не фолбэк').toBeAttached({
        timeout: 2_000,
      });
  });

  test('frame не пришёл за 1 с → нативный #lead с номером', async ({ page }) => {
    await page.route(/\/_astro\/.+\.js$/, async (r) => {
      await new Promise((ok) => setTimeout(ok, 3_000));
      await r.continue().catch(() => {});
    });
    await visit(page, LEAD_PAGE(), { wait: 'domcontentloaded' });
    const btn = await need(page, '[commandfor="lead"][value="viewing"]', { ...LEAD_OWNER, early: true }); // до frame — нарочно
    const t0 = Date.now();
    await btn.click({ noWaitAfter: true });
    await page.locator('#lead[open]').waitFor({ state: 'visible', timeout: 3_000 });
    expect(Date.now() - t0).toBeLessThan(2_000);
    await expect(page.locator('#lead[open] a[href^="tel:+7"]').first()).toBeVisible();
  });
});

test.describe('бронь, notify, waitlist (80 §80.8, §80.17 п. 2–3)', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

  test('T08 free: бронь в stub → intent book, демо-текст', async ({ page }) => {
    await visit(page, 'T08:free');
    const stub = await catchStub(page);
    await openBy(page, '[commandfor="lead"][data-intent="book"]', 'lead');
    const form = await leadForm(page);
    await fill(form);
    const extra = form.getByLabel(/кладов/i);
    if (await extra.count()) await extra.first().check();
    await form.locator('button[type="submit"]').click();
    await expect.poll(async () => (await stub()).length).toBe(1);
    expect((await stub())[0].payload).toMatchObject({ form: 'lot', intent: 'book', lotStatus: 'free' });
    await expect(page.locator('#lead').getByText(/бронь\sне\sоформляется/)).toBeVisible();
  });

  test('T08 reserved: «Сообщить, если освободится» — только телефон, брони нет', async ({ page }) => {
    await visit(page, 'T08:reserved');
    await expect(page.locator('[commandfor="lead"][data-intent="book"]')).toHaveCount(0);
    await openBy(page, '[commandfor="lead"][data-intent="notify"]', 'lead');
    const form = await leadForm(page);
    await expect(form.locator('[name="phone"]')).toBeVisible();
    await expect(form.locator('[name="name"]')).toBeHidden();
  });

  test('T03 vl: брони нет, показ — showroom; waitlist без рекламного согласия — ошибка', async ({ page }) => {
    // до старта продаж ВЛ (D83): без часов «сегодня» 25.11 > 14.11 — waitlist скрыт, видна «Перезвоните мне» (интеграция r1)
    await atEpoch(page);
    await visit(page, 'T03:vl');
    await expect(page.locator('[data-intent="book"]')).toHaveCount(0);
    const stub = await catchStub(page);
    await openBy(page, '[commandfor="lead"][value="viewing"]', 'lead');
    let form = await leadForm(page);
    await fill(form);
    await form.locator('button[type="submit"]').click();
    await expect.poll(async () => (await stub()).length).toBe(1);
    expect((await stub())[0].payload.viewing).toMatchObject({ format: 'showroom' });
    await page.keyboard.press('Escape');
    await openBy(page, '[commandfor="lead"][value="waitlist"]', 'lead');
    form = await leadForm(page);
    await fill(form);
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('[name="consent_ad"][aria-invalid="true"], [name="consent_ad"]:invalid').first()).toBeAttached();
    expect((await stub()).length, 'waitlist без consent_ad не уходит (D86)').toBe(1);
  });
});

// ревью core r1 (design): L1 повторял клик внутри клавиатурного клика — первое Enter/Space не открывало диалог
test.describe('клавиатура с первого раза', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-1440'));

  for (const [id, url] of [
    ['lead', LEAD_PAGE()],
    ['quiz', 'T01'],
  ] as const)
    for (const key of ['Enter', ' '] as const)
      test(`#${id}: ${key === ' ' ? 'Space' : key} на кнопке команды после frame → открыт ≤ 1,2 с`, async ({ page }) => {
        await visit(page, url);
        await page.waitForTimeout(3_000); // frame и острова уже загружены (idle)
        const sel =
          id === 'lead' ? '[commandfor="lead"][command="show-modal"][value="viewing"]' : '[commandfor="quiz"][command="show-modal"]';
        // ◇ — каркас core (сдача core), кнопка квиза — блок T01 (шаблон страницы)
        const btn = await need(page, sel, id === 'lead' ? LEAD_OWNER : undefined);
        await btn.focus();
        await page.keyboard.press(key);
        await expect.poll(() => isOpen(page, id), { message: `#${id} с первого нажатия`, timeout: 1_200 }).toBe(true);
      });
});

test.describe('возврат фокуса с бара (360, no-preference)', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-360'));

  for (const id of ['napisat', 'lead'] as const)
    for (const how of ['Esc', '✕'] as const)
      test(`#${id} с бара, закрыть ${how} → фокус на кнопке бара (2.4.3)`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        // «Записаться» бара открывает #lead только на странице с формой показа (80 §80.1; на «/» у T01 — «Подобрать
        // квартиру»): страница — T27:kontakty, она и кнопка там — сдача convert. «Написать» — каркас core на «/»: его
        // пропажа — провал по сдаче core, а не skip по шаблону T01 (ревью qa r2 P2-6)
        if (id === 'lead' && !zoneDelivered('convert')) awaitZone('convert', '#lead с бара — страница с формой показа');
        await visit(page, id === 'lead' ? LEAD_PAGE() : '/');
        await page.evaluate(() => scrollTo(0, 900));
        await page.waitForTimeout(400);
        const btn = await need(page, `[commandfor="${id}"][command="show-modal"][data-place="bar"]`, {
          why: 'бара с кнопкой нет',
          owner: id === 'lead' ? 'convert' : 'core',
        });
        await btn.click();
        await expect.poll(() => isOpen(page, id)).toBe(true);
        if (how === 'Esc') await page.keyboard.press('Escape');
        else await (await need(page, `#${id} button:is([command="close"], [command="request-close"])[aria-label="Закрыть"]`)).click();
        await expect.poll(() => isOpen(page, id)).toBe(false);
        await expect.poll(() => focused(btn), { message: `фокус вернулся на кнопку бара, а не на body` }).toBe(true);
      });
});

test('мобильный бар: «Написать» открывает шторку снизу', async ({ page }, info) => {
  only(info, 'chromium-360', 'chromium-412', 'webkit-iphone');
  await visit(page, '/');
  expect(isNarrow(page), 'проекты спека — < 37.5em').toBe(true);
  // бар выезжает после первого экрана (D88): до прокрутки его кнопки не видны
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(300);
  await openBy(page, '[commandfor="napisat"][data-place="bar"]', 'napisat');
  await settle(page); // въезд шторки (translate) — меряем конечное положение
  const box = (await page.locator('#napisat').boundingBox())!;
  const vh = page.viewportSize()!.height;
  expect(Math.abs(box.y + box.height - vh), 'шторка прижата к низу').toBeLessThanOrEqual(2);
});
