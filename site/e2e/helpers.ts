// Общее для спеков e2e: эталоны templates.json, «шаблон не сдан» (skip, а не провал), проекты, хранилища, ожидания.
// Нет страницы в сборке или элемента контракта на ней — test.skip с причиной: зона ещё не сдала шаблон (D112).
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { loadTemplates, templateOf } from '../scripts/qa/templates.mjs';
import { play, prepare, scenario, ScenarioSkip, type ScenarioId } from './scenarios.ts';

export interface Template {
  key: string;
  t: string;
  url: string;
  variant: string;
  lcp: string;
  states?: string[];
  fixture?: string;
  pending?: boolean;
}

export const TEMPLATES: readonly Template[] = loadTemplates();

/** Каталог сборки под сервером (verify передаёт OUT_DIR) */
export const DIST = resolve(fileURLToPath(new URL('..', import.meta.url)), process.env.OUT_DIR ?? 'dist-audit');

/** Эталон по ключу (`T08:free`) или единственной записи шаблона (`T15`) */
export function tpl(key: string): Template {
  const e = TEMPLATES.find((x) => x.key === key) ?? TEMPLATES.find((x) => x.t === key);
  if (!e) throw new Error(`e2e: нет эталона «${key}» в templates.json`);
  return e;
}
/** URL эталона по ключу; путь (`/…`) — как есть */
export const urlOf = (keyOrUrl: string) => (keyOrUrl.startsWith('/') ? keyOrUrl : tpl(keyOrUrl).url);
export { templateOf };

/** Проекты спека: остальные — skip (машина общая, 5 проектов × спеки) */
export function only(info: TestInfo, ...projects: string[]): void {
  test.skip(!projects.includes(info.project.name), `спек — только ${projects.join(', ')}`);
}

const present = new Map<string, Promise<boolean>>();
/** Страница есть в сборке: GET без query → 200 (кеш на воркер); запрос API — вне noConsole страницы */
export function exists(page: Page, url: string): Promise<boolean> {
  const path = url.split(/[?#]/)[0];
  let p = present.get(path);
  if (!p) {
    p = page.request
      .get(path, { maxRedirects: 0 })
      .then((r) => r.status() === 200)
      .catch(() => false);
    present.set(path, p);
  }
  return p;
}

/**
 * Эталоны, чьи страницы есть в сборке; тайм-аут теста — по их числу (обход всех эталонов на общей машине: WebKit и
 * 40 шагов Tab — до 20 с на страницу). `pending: false` — только сданные.
 */
export async function presentTemplates(page: Page, msPerPage: number, o: { pending?: false } = {}): Promise<Template[]> {
  const out: Template[] = [];
  for (const e of TEMPLATES) if (!(o.pending === false && e.pending) && (await exists(page, e.url))) out.push(e);
  test.setTimeout(30_000 + out.length * msPerPage);
  return out;
}

/** Нет страницы — skip «шаблон не сдан» */
export async function requirePage(page: Page, keyOrUrl: string): Promise<string> {
  const url = urlOf(keyOrUrl);
  test.skip(!(await exists(page, url)), `${keyOrUrl}: ${url} нет в сборке — шаблон не сдан`);
  return url;
}

/** Перейти на эталон или URL; нет в сборке — skip */
export async function visit(page: Page, keyOrUrl: string, o: { hash?: string; wait?: 'load' | 'domcontentloaded' | 'commit' } = {}) {
  const url = await requirePage(page, keyOrUrl);
  const res = await page.goto(url + (o.hash ?? ''), { waitUntil: o.wait ?? 'load' });
  return res;
}

/** Первый видимый элемент по селектору; нет — skip (элемент контракта не сдан) */
export async function need(page: Page | Locator, selector: string, why = 'элемента нет — шаблон зоны не сдан'): Promise<Locator> {
  const all = page.locator(selector);
  const n = await all.count();
  for (let i = 0; i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i);
  test.skip(true, `${selector}: ${why}`);
  throw new Error('unreachable');
}

/** Элемент есть в DOM (видимый или нет); нет — skip */
export async function needAttached(page: Page, selector: string, why = 'элемента нет — шаблон зоны не сдан'): Promise<Locator> {
  const el = page.locator(selector).first();
  test.skip(!(await el.count()), `${selector}: ${why}`);
  return el;
}

/** Ширина < 37.5em — шторки снизу, бар (30 §30.2) */
export const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;
/** ≥ 64em — десктопная шапка, мега-меню */
export const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** JSON из localStorage (null — нет ключа) */
export const readLocal = <T>(page: Page, key: string) =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as unknown) : null;
  }, key) as Promise<T | null>;

/** Довести переходы до конца (axe, замеры): иначе контраст середины перехода */
export const settle = (page: Page) =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) {
      try {
        a.finish();
      } catch {
        /* бесконечная анимация */
      }
    }
  });

/** Клиентский JSON каталога (D18): `/_astro/catalog.<hash>.json` */
export const CATALOG_JSON = /\/_astro\/catalog\.[\w-]+\.json\b/;

/** Выдача отрисована движком (60 §60.8.3: `data-state="ready"`) */
export const listingReady = (page: Page, timeout = 10_000) =>
  page.locator('[data-state="ready"]').first().waitFor({ state: 'attached', timeout });

/** Ссылки на лоты (квартира, таунхаус) внутри области */
export const LOT_LINK = 'a[href*="/kvartira/"], a[href*="/taunhaus/"]';

/** Слушать `lead:stub` (convert, §7.3 Ж): детали складываются в window.__stub */
export async function catchStub(page: Page): Promise<() => Promise<{ code: string; payload: Record<string, unknown> }[]>> {
  await page.evaluate(() => {
    const w = window as unknown as { __stub?: unknown[] };
    if (w.__stub) return;
    w.__stub = [];
    document.addEventListener('lead:stub', (e) => w.__stub!.push((e as CustomEvent).detail));
  });
  return () => page.evaluate(() => ((window as unknown as { __stub?: unknown[] }).__stub ?? []) as never);
}

/** Селектор есть в DOM или в содержимом `<template>` (шаблоны форм `#lead`, шаги квиза — D77) */
export const hasDeep = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const seek = (root: ParentNode): boolean =>
      !!root.querySelector(sel) || [...root.querySelectorAll('template')].some((t) => seek(t.content));
    return seek(document);
  }, selector);

/** Формы convert на странице (`lead-form`, §7.3 Ж): без них `#lead`/`#napisat` — заглушки каркаса core */
export async function requireConvert(page: Page): Promise<void> {
  test.skip(!(await hasDeep(page, 'lead-form')), '#lead без lead-form — convert не сдан (заглушка core)');
}

/** Открыт ли диалог или поповер по id */
export const isOpen = (page: Page, id: string) =>
  page.evaluate((x) => {
    const el = document.getElementById(x);
    if (!el) return false;
    return el instanceof HTMLDialogElement ? el.open : el.matches(':popover-open');
  }, id);

/** Активный элемент: селектор-подпись для сообщений */
export const activeInfo = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (!a) return '';
    return `${a.localName}${a.id ? `#${a.id}` : ''}${a.className && typeof a.className === 'string' ? `.${a.className.trim().split(/\s+/).join('.')}` : ''}`;
  });

/** Сценарий scenarios.ts с предусловиями; нет элемента — skip (а не провал) */
export async function run(page: Page, id: ScenarioId): Promise<void> {
  const s = scenario(id);
  try {
    await prepare(page, s);
    await play(page, s);
  } catch (e) {
    if (e instanceof ScenarioSkip) test.skip(true, `сценарий ${id}: ${e.message} — шаблон не сдан`);
    throw e;
  }
}
