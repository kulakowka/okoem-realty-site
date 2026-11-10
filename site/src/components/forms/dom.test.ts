// DOM-логика форм в настоящем Chrome (ревью r1 spec P2-8): разметка — сами компоненты (Astro container), скрипты —
// open.ts и остров lead-form одним бандлом rolldown (как в сборке, но без чанков). Проверяем то, что юнит-тесты
// payload не видят: клон inline-формы в #lead после успеха (ревью r1 spec P1-1), apply() — программа ипотеки по
// контексту калькулятора (P2-3), вариант показа и чип. Нет Chrome (`channel: 'chrome'`) — тест пропущен.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import LeadForm from './LeadForm.astro';
import LeadDialog from './LeadDialog.astro';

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
});
