// Фикстуры e2e (60 §60.15.5, SPEC §6.7): `test` с noConsole, forceFallbacks и хранилищем эталонов.
// · noConsole — тест падает на console.error, pageerror, requestfailed, ответ ≥ 400, securitypolicyviolation;
//   исключения — `allowErrors` (только тест ошибки JSON: route.abort). Отмена запроса уходом со страницы — не ошибка.
// · forceFallbacks (проекты WebKit) — нет `command`/`commandForElement`/`closedBy` и событий `command`: страница
//   обязана работать на фолбэках core (`dialog-fallback.ts`), как в браузере без Invoker Commands.
// · fixture — localStorage до первой загрузки (templates.json `fixture`; те же данные ставит qa/lh.mjs через CDP —
//   e2e/fixture-data.ts): `cmp-2`, `fav-2`.
import { test as base, expect, type BrowserContextOptions, type Page } from '@playwright/test';
import { FIXTURES, type FixtureId } from './fixture-data.ts';

export { FIXTURE_LOTS, FIXTURES, isFixture, type FixtureId, type StoreFixture } from './fixture-data.ts';

/** storageState контекста с фикстурой на origin baseURL */
export function fixtureState(id: FixtureId, baseURL: string): NonNullable<Exclude<BrowserContextOptions['storageState'], string>> {
  const { local } = FIXTURES[id];
  return {
    cookies: [],
    origins: [
      { origin: new URL(baseURL).origin, localStorage: Object.entries(local).map(([name, v]) => ({ name, value: JSON.stringify(v) })) },
    ],
  };
}

/** Фикстура на уже открытой странице того же origin (a11y по эталонам с `fixture`): до следующей навигации */
export async function applyFixture(page: Page, id: FixtureId): Promise<void> {
  await page.addInitScript(
    (local: Record<string, unknown>) => {
      if (sessionStorage.getItem('qa:fixture')) return; // только первая загрузка вкладки: тест сам меняет хранилище
      sessionStorage.setItem('qa:fixture', '1');
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, JSON.stringify(v));
    },
    FIXTURES[id].local as Record<string, unknown>,
  );
}

/** Браузер без Invoker Commands и closedby: свойства удалены, нативные `command` отменены (фолбэк core — по click) */
export function dropInvokers(): void {
  const drop = (proto: object, keys: string[]) => {
    for (const k of keys) {
      try {
        delete (proto as Record<string, unknown>)[k];
      } catch {
        /* неудаляемое — оставляем */
      }
    }
  };
  drop(HTMLButtonElement.prototype, ['command', 'commandForElement']);
  drop(HTMLDialogElement.prototype, ['closedBy', 'requestClose']);
  drop(globalThis, ['CommandEvent']);
  // нативная активация commandfor (если движок умеет) не должна подменять фолбэк
  addEventListener('command', (e) => e.preventDefault(), { capture: true });
}

/** Отмена загрузки переходом или закрытием вкладки — не ошибка страницы */
const ABORTED = /ERR_ABORTED|NS_BINDING_ABORTED|cancell?ed|Load request cancelled/i;

export interface Options {
  /** Удалить Invoker Commands и closedBy (проекты WebKit, 60 §60.15.5) */
  forceFallbacks: boolean;
  /** Ошибки страницы, разрешённые тесту (только «ошибка JSON») */
  allowErrors: RegExp[];
  /** Хранилище эталона до загрузки (`templates.json` → fixture) */
  fixture: FixtureId | null;
}

interface Fixtures {
  /** Ошибки страницы для noConsole (тест может проверить и очистить разрешённое) */
  pageErrors: string[];
}

export const test = base.extend<Options & Fixtures>({
  forceFallbacks: [false, { option: true }],
  allowErrors: [[], { option: true }],
  fixture: [null, { option: true }],
  storageState: async ({ fixture, baseURL, storageState }, use) => {
    await use(fixture ? fixtureState(fixture, baseURL ?? 'https://localhost') : storageState);
  },
  pageErrors: async ({}, use) => {
    await use([]);
  },
  page: async ({ page, browserName, forceFallbacks, allowErrors, pageErrors }, use) => {
    if (forceFallbacks) await page.addInitScript(dropInvokers);
    await page.addInitScript(() =>
      addEventListener('securitypolicyviolation', (e) => {
        // WebKit (Playwright) красит теневой UA-стиль <select> как style-src страницы — не нарушение сайта
        if (e.target instanceof HTMLSelectElement && e.violatedDirective.startsWith('style-src')) return;
        const t = e.target instanceof Element ? e.target.localName : '';
        console.error(`[csp] ${e.violatedDirective} ${e.blockedURI} ${t}`);
      }),
    );
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      // в WebKit то же нарушение CSP приходит ещё и текстом без адреса — источник истины выше, событие [csp]
      if (browserName === 'webkit' && /^Refused to apply a stylesheet because its hash/.test(m.text())) return;
      // адрес ресурса — в location (Chrome пишет «Failed to load resource» без URL)
      pageErrors.push(`console.error: ${m.text()} @ ${m.location().url}`);
    });
    page.on('pageerror', (e) => pageErrors.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => {
      const why = r.failure()?.errorText ?? '';
      if (!ABORTED.test(why)) pageErrors.push(`requestfailed: ${r.url()} ${why}`);
    });
    page.on('response', (r) => {
      if (r.status() >= 400) pageErrors.push(`HTTP ${r.status()}: ${r.url()}`);
    });
    await use(page);
    const left = pageErrors.filter((e) => !allowErrors.some((re) => re.test(e)));
    expect(left, 'noConsole: ошибки страницы (60 §60.15.5)').toEqual([]);
  },
});

export { expect };
