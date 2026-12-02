// Общее для спеков e2e: эталоны templates.json, «шаблон не сдан», проекты, хранилища, ожидания.
// Нет страницы в сборке или элемента контракта: шаблон pending — test.skip с причиной (зона ещё не сдала, D112);
// шаблон сдан (pending снят или QA_DELIVERED от verify --zone) — провал с причиной: регресс сдачи не прячется в skip.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { parse as parseYaml } from 'yaml';
import { firstReachable, settleBar, waitOpen } from '../scripts/qa/reach.mjs';
import { epochOf } from '../scripts/seo-assert.mjs';
import { delivered, distFile, loadTemplates, pendingAt, templateOf, zoneDone } from '../scripts/qa/templates.mjs';
import { ownersOf } from '../scripts/qa/verify-lib.mjs';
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
 * Пропуск с основанием для qa/e2e-report (ревью qa r1 P2-14): отчёт пускает skip спека qa только с аннотацией `qa-skip`
 * и сверяет её с текущей сдачей (`url:/путь` — ещё pending, `zone:z` — z ещё не сдана); текст причины — для людей
 */
export function qaSkip(basis: string, why: string): void {
  test.info().annotations.push({ type: 'qa-skip', description: basis });
  test.skip(true, why);
}

/**
 * Нечего проверять: pending — skip «шаблон не сдан», сдан — провал (D112; ревью qa r1 P0-1).
 * owner — зона-владелец элемента (шапка, бар, `#lead` — core): skip только пока не сдан он, а не шаблон страницы — иначе
 * регресс каркаса на «/» (T01 complex pending) прятался в skip (ревью qa r1 P1-11)
 * @param url страница, на которой не нашлось нужного
 */
export function notDelivered(url: string, why: string, owner?: string): never {
  if (owner) return awaitZone(owner, `${why} (${url.replace(/^https?:\/\/[^/]+/, '')})`);
  const path = url.replace(/^https?:\/\/[^/]+/, '');
  if (isPending(url)) qaSkip(`url:${path}`, `${why} — шаблон не сдан`);
  throw new Error(`${why} — у сданного шаблона (${path})`);
}

const ZONES = JSON.parse(readFileSync(new URL('../scripts/zones.json', import.meta.url), 'utf8')) as Record<
  string,
  { templates?: string[] }
>;
/** Зоны-владельцы эталона (zones.json `templates`) */
export const ownerZones = (e: Template): string[] => ownersOf(ZONES, e);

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

/**
 * Проекты спека: остальные — skip (машина общая, 5 проектов × спеки). Имя не из playwright.config — ошибка: опечатка
 * молча выключала тест во всех проектах (ревью qa r2 P2-13)
 */
export function only(info: TestInfo, ...projects: string[]): void {
  const known = new Set(info.config.projects.map((p) => p.name));
  const typo = projects.filter((p) => !known.has(p));
  if (typo.length) throw new Error(`only(): нет проекта ${typo.join(', ')} в playwright.config (есть: ${[...known].join(', ')})`);
  if (!projects.includes(info.project.name)) qaSkip('project', `спек — только ${projects.join(', ')}`);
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

/** Чей элемент: `owner` — зона-владелец (каркас — core); без него — по шаблону страницы */
export interface NeedOpts {
  why?: string;
  owner?: string;
  /** До каркаса L2: не ждать `html.motion-ready` (ранний клик D46 — тест нарочно действует до frame) */
  early?: boolean;
}
const needOpts = (o: string | NeedOpts | undefined, why: string): NeedOpts =>
  typeof o === 'string' ? { why: o } : { why: o?.why ?? why, owner: o?.owner, early: o?.early };

/**
 * Первый видимый элемент по селектору, который можно нажать: после каркаса L2 (`html.motion-ready`, письмо core 02.12),
 * кнопки уходящего бара — мимо (D143: visibility с задержкой, клик по ним ждал до таймаута — интеграция r1, ≈ 19 ✗),
 * цель — в центре окна и не перекрыта (qa/reach.mjs); нет — skip, пока не сдан владелец (owner или шаблон страницы),
 * иначе провал
 * @param o причина или { why, owner, early }
 */
export async function need(page: Page | Locator, selector: string, o?: string | NeedOpts): Promise<Locator> {
  const { why, owner, early } = needOpts(o, 'нет видимого элемента контракта');
  const hit = await firstReachable(page.locator(selector), { frame: !early });
  if (hit) return hit;
  return notDelivered(pageOf(page).url(), `${selector}: ${why}`, owner);
}

export { settleBar, waitOpen };

/**
 * Часы страницы — на эпоху легенды (LEGEND_EPOCH → seo/epoch.lock → 2026-11-01, полдень МСК), до навигации: состояния
 * «до старта продаж ВЛ» (waitlist, «Скоро» в квизе, D83) не зависят от сегодняшней даты (интеграция r1: 25.11 > 14.11)
 */
export async function atEpoch(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date(`${epochOf()}T12:00:00+03:00`));
}

/** Элемент есть в DOM (видимый или нет); нет — skip, пока не сдан владелец (owner или шаблон), иначе провал */
export async function needAttached(page: Page, selector: string, o?: string | NeedOpts): Promise<Locator> {
  const { why, owner } = needOpts(o, 'нет элемента контракта');
  const el = page.locator(selector).first();
  if (!(await el.count())) notDelivered(page.url(), `${selector}: ${why}`, owner);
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

/** ЖК легенды (src/data/projects.yaml): набор тестов «по всем ЖК» — из данных, а не из каталога сборки (ревью qa r2 P2-15) */
export const PROJECTS: readonly { id: string; slug: string }[] = (
  parseYaml(readFileSync(new URL('../src/data/projects.yaml', import.meta.url), 'utf8')) as { projects: { id: string; slug: string }[] }
).projects.map(({ id, slug }) => ({ id, slug }));

const MEDIA = JSON.parse(readFileSync(new URL('../src/data/media-manifest.json', import.meta.url), 'utf8')) as Record<string, unknown>;
/** id в манифесте медиа (`src/data/media-manifest.json` — сдача media): кадр или видео уже выпущены */
export const inMediaManifest = (id: string): boolean => Object.hasOwn(MEDIA, id);

/**
 * Нет файла media (V1): пока id нет в media-manifest — skip с основанием `media:id` (отчёт сверяет его с манифестом),
 * после выпуска — провал. У media нет эталонов в zones.json, zoneDone('media') всегда «сдана» — awaitZone тут не годится
 * (ревью qa r2 P2-13: основание `waits` ни с чем не сверялось)
 */
export function awaitMedia(id: string, why: string): never {
  if (!inMediaManifest(id)) qaSkip(`media:${id}`, `${why} — ${id} нет в media-manifest (media)`);
  throw new Error(`${why}, хотя ${id} в media-manifest`);
}

/** Нет элемента зоны (остров на чужой странице, каркас core): зона не сдана — skip, сдана — провал */
export function awaitZone(zone: string, why: string): never {
  if (!zoneDelivered(zone)) qaSkip(`zone:${zone}`, `${why} — ${zone} не сдан${zone === 'core' ? '' : ' (заглушка core)'}`);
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
