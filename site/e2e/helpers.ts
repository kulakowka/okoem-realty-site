// Общее для спеков e2e: эталоны templates.json, «шаблон не сдан», проекты, хранилища, ожидания.
// Нет страницы в сборке или элемента контракта: шаблон pending — test.skip с причиной (зона ещё не сдала, D112);
// шаблон сдан (pending снят или QA_DELIVERED от verify --zone) — провал с причиной: регресс сдачи не прячется в skip.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { delivered, distFile, loadTemplates, pendingAt, templateOf, zoneDone } from '../scripts/qa/templates.mjs';
import { expect as qaExpect, isFixture, test as qaTest } from './fixtures.ts';
import { play, prepare, scenario, ScenarioSkip, warmUp, type ScenarioId } from './scenarios.ts';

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

/** Эталоны с учётом сдачи зоны (verify --zone передаёт QA_DELIVERED, как гейтам qa) */
export const TEMPLATES: readonly Template[] = delivered(loadTemplates());

/** Ждёт ли URL сдачи (эталон по URL, иначе шаблон routes.ts) — только тогда разрешён skip */
export const isPending = (url: string) => pendingAt(TEMPLATES, url.replace(/^https?:\/\/[^/]+/, ''));

/**
 * Нечего проверять: pending — skip «шаблон не сдан», сдан — провал (D112; ревью qa r1 P0-1)
 * @param url страница, на которой не нашлось нужного
 */
export function notDelivered(url: string, why: string): never {
  if (isPending(url)) test.skip(true, `${why} — шаблон не сдан`);
  throw new Error(`${why} — у сданного шаблона (${url.replace(/^https?:\/\/[^/]+/, '')})`);
}

/** Зона сдала все свои эталоны (с учётом QA_DELIVERED): её острова на чужих страницах — уже не заглушки */
export const zoneDelivered = (zone: string): boolean => zoneDone(zone, TEMPLATES);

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

/** Сборка под сервером видна файлам (verify передаёт OUT_DIR): наличие страницы — без запроса и без вкладки */
const DIST_READY = existsSync(join(DIST, 'index.html'));

export interface EachArgs {
  page: Page;
  e: Template;
  /** Нарушения эталона: у сданного — провал теста, у pending — предупреждения (D112) */
  bad: string[];
  info: TestInfo;
}

/**
 * Тест на каждый эталон templates.json (ревью qa r2 P1-13): ключ храповика known.json — «эталон: заголовок [проект]»,
 * одна запись не глушит нарушения других эталонов, noConsole — тоже по странице. Нет страницы: pending — skip
 * «шаблон не сдан», сдан — провал. Эталон с `fixture` — хранилище до загрузки (T29). fn открывает страницу сам.
 */
export function eachTemplate(
  title: string,
  fn: (a: EachArgs) => Promise<void>,
  o: { filter?: (e: Template) => boolean; timeout?: number } = {},
): void {
  for (const e of TEMPLATES) {
    if (o.filter && !o.filter(e)) continue;
    const name = `${e.key}: ${title}`;
    // страницы нет в сборке — тест без вкладки: skip у pending, провал у сданного
    if (DIST_READY && !existsSync(distFile(DIST, e.url))) {
      qaTest(name, () => notDelivered(e.url, `${e.key}: ${e.url} нет в сборке`));
      continue;
    }
    qaTest.describe(() => {
      if (e.fixture && isFixture(e.fixture)) qaTest.use({ fixture: e.fixture });
      qaTest(name, async ({ page }, info) => {
        if (o.timeout) qaTest.setTimeout(o.timeout);
        await requirePage(page, e.url);
        const bad: string[] = [];
        await fn({ page, e, bad, info });
        if (e.pending) {
          for (const b of bad) info.annotations.push({ type: 'warning', description: `${e.key} pending: ${b}` });
          return;
        }
        qaExpect(bad, `${e.key} ${e.url}: ${bad[0] ?? ''}`).toEqual([]);
      });
    });
  }
}

/** Нет страницы: pending — skip «шаблон не сдан», сдан — провал */
export async function requirePage(page: Page, keyOrUrl: string): Promise<string> {
  const url = urlOf(keyOrUrl);
  if (!(await exists(page, url))) notDelivered(url, `${keyOrUrl}: ${url} нет в сборке`);
  return url;
}

/** Перейти на эталон или URL; нет в сборке — skip */
export async function visit(page: Page, keyOrUrl: string, o: { hash?: string; wait?: 'load' | 'domcontentloaded' | 'commit' } = {}) {
  const url = await requirePage(page, keyOrUrl);
  const res = await page.goto(url + (o.hash ?? ''), { waitUntil: o.wait ?? 'load' });
  return res;
}

const pageOf = (p: Page | Locator): Page => ('page' in p && typeof p.page === 'function' ? p.page() : (p as Page));

/** Первый видимый элемент по селектору; нет — skip у pending-шаблона, провал у сданного */
export async function need(page: Page | Locator, selector: string, why = 'нет видимого элемента контракта'): Promise<Locator> {
  const all = page.locator(selector);
  const n = await all.count();
  for (let i = 0; i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i);
  return notDelivered(pageOf(page).url(), `${selector}: ${why}`);
}

/** Элемент есть в DOM (видимый или нет); нет — skip у pending-шаблона, провал у сданного */
export async function needAttached(page: Page, selector: string, why = 'нет элемента контракта'): Promise<Locator> {
  const el = page.locator(selector).first();
  if (!(await el.count())) notDelivered(page.url(), `${selector}: ${why}`);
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

/** Ждёт работы другой зоны вне эталонов (файлы V1 у media): skip с причиной «ждёт: …» — белый список qa/e2e-report */
export function waitsFor(cond: boolean, why: string): void {
  test.skip(cond, `ждёт: ${why}`);
}

/** Нет острова зоны на чужой странице: зона не сдана — skip (заглушка core), сдана — провал */
export function awaitZone(zone: string, why: string): never {
  if (!zoneDelivered(zone)) test.skip(true, `${why} — ${zone} не сдан (заглушка core)`);
  throw new Error(`${why}, хотя ${zone} сдан`);
}

/** Формы convert на странице (`lead-form`, §7.3 Ж): без них `#lead`/`#napisat` — заглушки каркаса core */
export async function requireConvert(page: Page): Promise<void> {
  if (!(await hasDeep(page, 'lead-form'))) awaitZone('convert', `#lead без lead-form (${page.url()})`);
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

/** Сценарий scenarios.ts с предусловиями и прогревом острова; нет элемента — skip у pending, провал у сданного */
export async function run(page: Page, id: ScenarioId): Promise<void> {
  const s = scenario(id);
  try {
    await prepare(page, s);
    await warmUp(page, s);
    await play(page, s);
  } catch (e) {
    if (!(e instanceof ScenarioSkip)) throw e;
    // хук принадлежит острову другой зоны (lot-filter на шахматке, формы convert): ждём её сдачи
    if (s.owner && !zoneDelivered(s.owner)) awaitZone(s.owner, `сценарий ${id}: ${e.message}`);
    notDelivered(page.url(), `сценарий ${id}: ${e.message}`);
  }
}
