// DOM-логика форм в настоящем Chrome (ревью r1 spec P2-8): разметка — сами компоненты (Astro container), скрипты —
// open.ts и остров lead-form одним бандлом rolldown (как в сборке, но без чанков). Проверяем то, что юнит-тесты
// payload не видят: клон inline-формы в #lead после успеха (ревью r1 spec P1-1), apply() — программа ипотеки по
// контексту калькулятора (P2-3), вариант показа и чип; формат → ЖК, черновик чужого варианта, интервалы сегодня и
// VIP по выбранному ЖК (ревью r3 spec P2-1, P2-2, P2-3, P2-7). Нет Chrome (`channel: 'chrome'`) — тест пропущен.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import LeadForm from './LeadForm.astro';
import LeadDialog from './LeadDialog.astro';
import { lotView, lotsOf } from '~/lib/catalog/indexes';
import { weekDays } from '~/lib/hours';

type Browser = import('playwright').Browser;
type Page = import('playwright').Page;
const require = createRequire(import.meta.url);
const pw = require('playwright') as typeof import('playwright');
const { rolldown } = require('rolldown') as typeof import('rolldown');
const SRC = fileURLToPath(new URL('../../', import.meta.url));

/** open.ts → window.__open, остров lead-form (с send, hours) — один файл ESM */
async function bundle(): Promise<string> {
  const entry = '\0dom-entry';
  const b = await rolldown({
    input: entry,
    resolve: { alias: { '~': SRC.replace(/\/$/, '') } },
    plugins: [
      {
        name: 'dom-entry',
        resolveId: (id) => (id === entry ? id : null),
        load: (id) =>
          id === entry
            ? `import * as o from '${SRC}components/forms/open.ts'; import '${SRC}components/forms/islands/lead-form.ts'; window.__open = o;`
            : null,
      },
    ],
    logLevel: 'silent',
  });
  const { output } = await b.generate({ format: 'esm', inlineDynamicImports: true });
  return output[0].code;
}

let browser: Browser | undefined;
let page: Page;
let html = '';
let js = '';

async function load(body: string) {
  await page.setContent(`<!doctype html><html lang="ru"><body>${body}${html}</body></html>`);
  await page.addScriptTag({ content: js, type: 'module' });
  await page.waitForFunction(
    () => !!customElements.get('lead-form') && 'cloneInline' in ((window as never as { __open?: object }).__open ?? {}),
  );
}

beforeAll(async () => {
  try {
    browser = await pw.chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    return; // нет Chrome — describe.skip ниже
  }
  const c = await AstroContainer.create();
  html =
    (await c.renderToString(LeadDialog, { props: { forms: [] } })) +
    '<span class="write__air" data-json=\'{"from":"10:00","to":"21:00","off":[]}\'></span>';
  js = await bundle();
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
}, 120_000);
afterAll(async () => browser?.close());

describe('формы в DOM (Chrome)', () => {
  it('B14 отправлена → ◇ показа открывает в #lead пустую форму с полями (ревью r1 spec P1-1)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'final', mode: 'inline', id: 'zayavka' } });
    await load(
      `${form}<button id="go" type="button" commandfor="lead" command="show-modal" value="viewing" data-place="header">Записаться</button>`,
    );
    const f = page.locator('#zayavka form');
    await f.locator('[name="name"]').focus(); // остров просыпается от L1 — здесь он уже определён
    await f.locator('[name="name"]').fill('Анна');
    await f.locator('[name="phone"]').fill('9161234567');
    await f.locator('[name="consent_pd"]').check();
    await page.evaluate(() => {
      // fillMs < 3 с даёт suspect, но заявка уходит — проверяем только DOM
      document.querySelector<HTMLFormElement>('#zayavka form')!.requestSubmit();
    });
    await page.waitForSelector('#zayavka .lead__ok', { timeout: 5_000 });
    expect(await page.locator('#zayavka .lead__ok-h').textContent()).toContain('Заявка принята');
    // вторая заявка: ◇ в шапке клонирует B14
    await page.evaluate(() => (window as never as { __open: typeof import('./open') }).__open.openLead(document.getElementById('go')!));
    const d = page.locator('#lead form');
    expect(await d.locator('.lead__ok').count()).toBe(0);
    expect(await d.locator('.lead__hid').count()).toBe(0);
    expect(await d.getAttribute('style')).toBeNull();
    await expect.poll(() => d.locator('[name="name"]').isVisible()).toBe(true);
    expect(await d.locator('[name="phone"]').isVisible()).toBe(true);
    expect(await d.locator('.lead__btn').isVisible()).toBe(true);
    expect(await d.locator('.lead__status').textContent()).toBe('');
    // id клона — свои (lead-…), без дублей с B14
    const dup = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      return ids.filter((x, i) => ids.indexOf(x) !== i);
    });
    expect(dup).toEqual([]);
  });

  it('apply(): контекст калькулятора {calc, purchase} ставит «Программу» mortgage (ревью r1 spec P2-3)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'mortgage', place: 'final', mode: 'inline', id: 'zayavka' } });
    await load(
      `${form}<a id="calc" href="#zayavka" data-ctx='{"calc":{"program":"family","downPct":20},"purchase":"family"}'>к заявке</a>`,
    );
    const r = await page.evaluate(() => {
      const o = (window as never as { __open: typeof import('./open') }).__open;
      const lf = document.getElementById('zayavka')!;
      const before = lf.querySelector<HTMLInputElement>('[name="program"]:checked')?.value;
      o.apply(lf, document.getElementById('calc')!);
      return {
        before,
        after: lf.querySelector<HTMLInputElement>('[name="program"]:checked')?.value,
        ctx: JSON.parse(lf.querySelector<HTMLInputElement>('[name="ctx"]')!.value),
      };
    });
    expect(r.before).toBe('unknown');
    expect(r.after).toBe('family');
    expect(r.ctx).toMatchObject({ purchase: 'family', calc: { program: 'family' } });
  });

  it('apply(): зал ВЛ — вариант формы showroom, ЖК и формат; label — чип', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    await load(`${form}<button id="s" type="button" data-ctx='{"zhk":"vl","format":"showroom","label":"Зал «Высокий луг»"}'>зал</button>`);
    const r = await page.evaluate(() => {
      const o = (window as never as { __open: typeof import('./open') }).__open;
      const lf = document.getElementById('zayavka')!;
      o.apply(lf, document.getElementById('s')!);
      const f = lf.querySelector('form')!;
      return {
        cls: f.classList.contains('lead--showroom'),
        format: f.querySelector<HTMLInputElement>('[name="format"]:checked')?.value,
        chip: f.querySelector('.lead__chip')?.textContent,
      };
    });
    expect(r).toEqual({ cls: true, format: 'showroom', chip: 'Зал «Высокий луг»' });
  });

  it('apply(): ЖК из data-ctx, а в шаблоне ЖК нет — форматы и умолчание по стадии ЖК, группы ЖК нет (ревью r2 spec P2-3)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    await load(`${form}<button id="q" type="button" data-ctx='{"zhk":"tz"}'>показ в ТЗ</button>`);
    const r = await page.evaluate(() => {
      const o = (window as never as { __open: typeof import('./open') }).__open;
      const lf = document.getElementById('zayavka')!;
      o.apply(lf, document.getElementById('q')!);
      const f = lf.querySelector('form')!;
      return {
        formats: [...f.querySelectorAll<HTMLInputElement>('[name="format"]')].map((x) => x.value),
        checked: f.querySelector<HTMLInputElement>('[name="format"]:checked')?.value,
        zhk: f.querySelectorAll('[name="zhk"]').length,
        showroom: f.classList.contains('lead--showroom'),
      };
    });
    expect(r).toEqual({ formats: ['site', 'office', 'online'], checked: 'site', zhk: 0, showroom: false });
  });

  it('бронь и «сообщить»: у чипа лота нет ✕ — lotId обязателен (80 §80.6.2, ревью r2 spec P2-1)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const pages = lotsOf({ scope: 'pages' } as never);
    const free = pages.find((u) => u.status === 'free')!;
    const reserved = pages.find((u) => u.status === 'reserved')!;
    for (const lot of [free, reserved]) {
      const html = await c.renderToString(LeadForm, {
        props: { form: 'lot', place: 'lot', mode: 'inline', id: 'zayavka', context: { lotId: lot.id } },
      });
      expect(html).toContain('lead__chip');
      expect(html).not.toContain('lead__chip-x');
    }
    const show = await c.renderToString(LeadForm, {
      props: { form: 'viewing', place: 'lot', mode: 'inline', id: 'zayavka', context: { lotId: free.id } },
    });
    expect(show).toContain('lead__chip-x');
  });

  it('чип лота: цена — в [data-price][data-queue], Dz очереди в форме; бронь и «сообщить» — data-queue (интеграция r1, lint-ads)', async () => {
    const c = await AstroContainer.create();
    const pages = lotsOf({ scope: 'pages' } as never);
    const free = pages.find((u) => u.status === 'free')!;
    const reserved = pages.find((u) => u.status === 'reserved')!;
    for (const [form, lot] of [
      ['callback', free],
      ['viewing', free],
      ['lot', free],
      ['lot', reserved],
    ] as const) {
      const html = await c.renderToString(LeadForm, { props: { form, place: 'lot', mode: 'template', context: { lotId: lot.id } } });
      const chip = /<p class="lead__chip">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '';
      const q = lotView(lot.id)!.queue.id;
      expect(chip, `${form}: цена в [data-price]`).toMatch(new RegExp(`<span data-price data-queue="${q}">[^<]*₽\\s*</span>`));
      expect(chip.replace(/<span data-price[\s\S]*?<\/span>/, ''), `${form}: «₽» только в [data-price]`).not.toContain('₽');
      expect(chip, `${form}: « ·» неразрывно перед ценой`).toMatch(/\u00a0·\s*<span data-price/);
      expect(html.match(new RegExp(`data-disclaimer="zhk" data-queues="${q}"`, 'g')), `${form}: одна Dz очереди в форме`).toHaveLength(1);
      const tag = /<lead-form[^>]*>/.exec(html)![0];
      if (form === 'lot') expect(tag, 'бронь, «сообщить» — с очередью').toContain(`data-queue="${q}"`);
      else expect(tag).not.toContain('data-queue');
      expect(/aria-label="Убрать: [^"]*"/.exec(html)?.[0] ?? '', `${form}: ✕ без цены`).not.toContain('₽');
    }
  });

  it('черновик #lead — сразу при уходе из поля: Esc и повторное открытие быстрее 300 мс (e2e dialogs, 1440)', async (t) => {
    if (!browser) return t.skip();
    // sessionStorage нужен origin: страница — с адреса, который отдаёт route
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    const btn = `<button id="cb" type="button" commandfor="lead" command="show-modal" value="callback">Перезвоните мне</button>`;
    await p.route('https://forms.test/', (r) =>
      r.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ru"><body>${btn}${html}</body></html>` }),
    );
    await p.goto('https://forms.test/');
    await p.addScriptTag({ content: js, type: 'module' });
    await p.waitForFunction(() => !!customElements.get('lead-form') && !!(window as never as { __open?: object }).__open);
    const v = await p.evaluate(() => {
      const o = (window as never as { __open: typeof import('./open') }).__open;
      const d = document.getElementById('lead') as HTMLDialogElement;
      const cb = document.getElementById('cb')!;
      o.openLead(cb);
      const x = d.querySelector<HTMLInputElement>('[name="phone"]')!;
      x.focus();
      x.value = '9167654321';
      x.dispatchEvent(new InputEvent('input', { bubbles: true }));
      x.blur(); // уход из поля — черновик сразу, таймер 300 мс ещё не сработал
      d.close();
      o.openLead(cb);
      return d.querySelector<HTMLInputElement>('[name="phone"]')!.value;
    });
    await ctx.close();
    expect(v.replace(/\D/g, '')).toContain('9167654321');
  });

  it('form_abandon — одно событие на одно прерывание, сколько бы раз #lead ни закрывали (ревью r2 spec P2-2)', async (t) => {
    if (!browser) return t.skip();
    await load(`<button id="cb" type="button" commandfor="lead" command="show-modal" value="callback">Перезвоните мне</button>`);
    const n = await page.evaluate(async () => {
      const o = (window as never as { __open: typeof import('./open') }).__open;
      let ab = 0;
      document.addEventListener('param', (e) => (e as CustomEvent<{ name: string }>).detail.name === 'form_abandon' && ab++);
      const d = document.getElementById('lead') as HTMLDialogElement;
      const cb = document.getElementById('cb')!;
      const type = () => {
        const x = d.querySelector<HTMLInputElement>('[name="phone"]')!;
        x.value = '9161234567';
        x.dispatchEvent(new InputEvent('input', { bubbles: true }));
      };
      const shut = async () => {
        d.close();
        await new Promise((r) => setTimeout(r, 30)); // событие close — задачей после close()
      };
      o.openLead(cb);
      type();
      await shut();
      for (let i = 0; i < 2; i++) {
        o.openLead(cb);
        await shut();
      }
      return ab;
    });
    expect(n).toBe(1);
  });

  it('формат → ЖК (80 §80.7): «В ЖК» — без «Пока не решил», зал — ЖК с залом, прежний выбор возвращается (ревью r3 spec P2-3)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    await load(form);
    await page.locator('#zayavka .lead__more > summary').click();
    await expect.poll(() => page.locator('#zayavka .lead__days--week').count()).toBe(1);
    const zk = () => page.evaluate(() => document.querySelector<HTMLInputElement>('#zayavka [name="zhk"]:checked')?.value);
    const pick = async (name: string, v: string) => {
      await page.locator(`#zayavka [name="${name}"][value="${v}"]`).check({ force: true });
      await page.waitForTimeout(50); // чанк details — уже в бандле, правило — после change
    };
    expect(await zk()).toBe(''); // офис: «Пока не решил»
    await pick('format', 'site');
    const site = await zk();
    expect(site).not.toBe('');
    expect(
      await page.locator(`#zayavka [name="zhk"][value="${site}"]`).evaluate((x) => x.parentElement!.classList.contains('lead__z--s')),
    ).toBe(true);
    await pick('zhk', 'tz');
    await pick('format', 'showroom');
    expect(await zk()).toBe('vl');
    await pick('format', 'site');
    expect(await zk()).toBe('tz'); // выбор человека вернулся
    await pick('format', 'online');
    expect(await zk()).toBe('tz'); // онлайн — все ЖК, отметка та же
  });

  it('черновик зала в шаблоне без контекста: формат зал → ЖК с залом, заявка не «зал без ЖК» (ревью r3 spec P2-7)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    // sessionStorage нужен origin: страница — с адреса, который отдаёт route
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    await p.route('https://forms.test/', (r) =>
      r.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ru"><body>${form}${html}</body></html>` }),
    );
    await p.goto('https://forms.test/');
    await p.evaluate(() => sessionStorage.setItem('form:draft', JSON.stringify({ viewing: { name: ['Вера'], format: ['showroom'] } })));
    await p.addScriptTag({ content: js, type: 'module' });
    await p.waitForFunction(() => !!customElements.get('lead-form'));
    // остров уже определён — новая форма той же разметки проходит init() с черновиком
    const r = await p.evaluate(async (html) => {
      const box = document.createElement('div');
      box.innerHTML = html.replaceAll('zayavka', 'z2');
      document.body.append(box);
      await new Promise((ok) => setTimeout(ok, 100));
      const f = box.querySelector('form')!;
      return {
        name: f.querySelector<HTMLInputElement>('[name="name"]')!.value,
        format: f.querySelector<HTMLInputElement>('[name="format"]:checked')?.value,
        zhk: f.querySelector<HTMLInputElement>('[name="zhk"]:checked')?.value,
      };
    }, form);
    await ctx.close();
    expect(r).toEqual({ name: 'Вера', format: 'showroom', zhk: 'vl' });
  });

  it('интервалы сегодня: дата на чипе = дата заявки — прошедшие по правилу slotDate недоступны (ревью r3 spec P2-1)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date('2026-11-10T15:30:00Z')); // вторник, 18:30 МСК
    await p.setContent(`<!doctype html><html lang="ru"><body>${form}${html}</body></html>`);
    await p.addScriptTag({ content: js, type: 'module' });
    await p.waitForFunction(() => !!customElements.get('lead-form'));
    await p.locator('#zayavka .lead__more > summary').click();
    await expect.poll(() => p.locator('#zayavka .lead__days--week').count()).toBe(1);
    const first = await p.locator('#zayavka .lead__days > label').first().locator('span').first().textContent();
    expect(first).toBe('Вт\n10');
    await p.locator('#zayavka [name="day"][value="2"]').check({ force: true });
    await p.waitForTimeout(50);
    const slots = await p.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('#zayavka [name="slot"]')].map((x) => [x.value, x.disabled]),
    );
    expect(slots).toEqual([
      ['10-13', true],
      ['13-16', true],
      ['16-19', true],
      ['19-21', false],
    ]);
    // другой день — все интервалы снова доступны
    await p.locator('#zayavka [name="day"][value="3"]').check({ force: true });
    await p.waitForTimeout(50);
    expect(await p.locator('#zayavka [name="slot"]:disabled').count()).toBe(0);
    await ctx.close();
  });

  it('VIP по ЖК из «Выбрать формат и время»: «Старые липы» → segment vip в заявке (ревью r3 spec P2-2)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    await load(form);
    const f = page.locator('#zayavka form');
    await f.locator('[name="name"]').fill('Анна');
    await f.locator('[name="phone"]').fill('9161234567');
    await f.locator('[name="consent_pd"]').check();
    await page.locator('#zayavka .lead__more > summary').click();
    await f.locator('[name="zhk"][value="sl"]').check({ force: true });
    const p = await page.evaluate(
      () =>
        new Promise<{ segment: string; complex?: string }>((ok) => {
          document.addEventListener(
            'lead:stub',
            (e) => ok((e as CustomEvent<{ payload: { segment: string; complex?: string } }>).detail.payload),
            {
              once: true,
            },
          );
          document.querySelector<HTMLFormElement>('#zayavka form')!.requestSubmit();
        }),
    );
    expect(p).toMatchObject({ segment: 'vip', complex: 'sl' });
  });

  it('«Выбрать формат и время»: дни — с сегодняшнего по Москве, у чипа число (ревью r2 design P2-10)', async (t) => {
    if (!browser) return t.skip();
    const c = await AstroContainer.create();
    const form = await c.renderToString(LeadForm, { props: { form: 'viewing', place: 'page', mode: 'inline', id: 'zayavka' } });
    await load(form);
    await page.locator('#zayavka .lead__more > summary').click();
    await expect.poll(() => page.locator('#zayavka .lead__days.lead__days--week').count()).toBe(1);
    const r = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('#zayavka [name="day"]')].map((x) => [
        Number(x.value),
        x.parentElement!.querySelector('span')!.textContent,
        x.parentElement!.querySelector('span.vh')!.textContent,
      ]),
    );
    const want = weekDays(Date.now(), { from: '10:00', to: '21:00', off: [] });
    expect(r.map(([wd]) => wd)).toEqual(want.map(([wd]) => wd));
    expect(r[0]![1]).toBe(`${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][want[0]![0] - 1]}\n${Number(want[0]![1].slice(8))}`);
    expect(r[0]![2]).toMatch(/^[а-я]+, \d{1,2} [а-я]+$/);
  });
});
