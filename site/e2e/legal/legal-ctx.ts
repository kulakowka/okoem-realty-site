// Общее для e2e/legal/** (70 §70.19 п. 4): сборка OUT_DIR, эталоны 70 §70.4.8 и templates.json, сдача шаблонов (D112).
// Эталон проверяется всегда: нет страницы или признака у сданного шаблона — ✗, skip — только у pending. Прочие страницы с
// признаком — в пределах лимита. Сдано: запись templates.json без pending или ключ из QA_DELIVERED (verify --zone).
// Блок внутри заглушки чужой зоны (D125, loadStubs: <Raschet> buy на сборке lot) — skip с причиной до интеграции (stubAt).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page, TestInfo } from '@playwright/test';
import { only } from '../helpers.ts';
import { isIntegrated, loadStubs, stubOfHtml, templateOfPath, zoneOfEnv } from '../../scripts/seo-assert.mjs';
import { loadTemplates } from '../../scripts/qa/templates.mjs';

export const SITE_DIR = fileURLToPath(new URL('../..', import.meta.url));
export const DIST = resolve(SITE_DIR, process.env.OUT_DIR ?? 'dist-audit');
/** Сбор списка тестов (`playwright test --list`, known.test qa): без сборки — пусто, а не ошибка */
export const LISTING = process.argv.includes('--list');

let cache: { path: string; html: string }[] | null = null;
/**
 * HTML-страницы сборки: путь URL и разметка. Нет OUT_DIR — ошибка (неверный путь не даёт тихо 0 тестов); при --list —
 * пусто
 */
export function distPages(): { path: string; html: string }[] {
  if (cache) return cache;
  if (!existsSync(DIST)) {
    if (LISTING) return (cache = []);
    throw new Error(`e2e/legal: нет сборки ${DIST} (OUT_DIR) — соберите или задайте OUT_DIR`);
  }
  cache = readdirSync(DIST, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => relative(DIST, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort()
    .map((f) => ({ path: `/${f.replace(/(^|\/)index\.html$/, '$1')}`, html: readFileSync(join(DIST, f), 'utf8') }));
  return cache;
}
export const htmlOf = (path: string) => distPages().find((p) => p.path === path)?.html ?? null;

type Entry = { key: string; t: string; url: string; variant: string; pending?: boolean };
const entries = (): Entry[] => loadTemplates() as Entry[];
/** Ключи, сданные в этом прогоне: QA_DELIVERED (verify --zone передаёт templates зоны) */
const deliveredKeys = () =>
  (process.env.QA_DELIVERED ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** Эталон: ключ, URL и сдан ли шаблон */
export interface Etalon {
  key: string;
  url: string;
  delivered: boolean;
}
/**
 * Эталоны по ключам (`T07:sale`, `T18`) из templates.json; `extra` — эталоны 70 §70.4.8 без записи (T18 ipoteka, Г1):
 * сданы вместе с шаблоном
 */
export function etalons(keys: string[], extra: { key: string; t: string; url: string }[] = []): Etalon[] {
  const all = entries();
  const own = deliveredKeys();
  const done = (e: Entry) => !e.pending || own.includes(e.key) || own.includes(e.t) || own.includes(`${e.t}:${e.variant}`);
  const out: Etalon[] = all
    .filter((e) => keys.includes(e.key) || keys.includes(e.t) || keys.includes(`${e.t}:${e.variant}`))
    .map((e) => ({ key: e.key, url: e.url, delivered: done(e) }));
  for (const x of extra) {
    const same = all.filter((e) => e.t === x.t);
    out.push({ key: x.key, url: x.url, delivered: same.length > 0 && same.some(done) });
  }
  return out;
}

/** Эталоны, которые есть в сборке (для спеков без требования «признак обязателен») */
export function etalonsIn(keys: string[]): { key: string; url: string }[] {
  const have = new Set(distPages().map((p) => p.path));
  return etalons(keys).filter((e) => have.has(e.url));
}

/**
 * Страницы спека: все эталоны (без лимита) + прочие страницы с признаком до limit.
 * Эталон: { url, need } — need: «признак обязателен» (шаблон сдан); проверку делает спек через requireEtalon()
 */
export function pagesFor(test: (html: string, path: string) => boolean, list: Etalon[], limit = 6): { url: string; etalon?: Etalon }[] {
  const urls = new Set(list.map((e) => e.url));
  const rest = distPages()
    .filter((p) => !urls.has(p.path) && test(p.html, p.path))
    .map((p) => ({ url: p.path }))
    .slice(0, limit);
  return [...list.map((e) => ({ url: e.url, etalon: e })), ...rest];
}

/**
 * Эталон годен к проверке: страница есть и несёт признак. Сданный шаблон без страницы или признака — ошибка (бросает),
 * pending — `skip` с причиной
 * @returns причина пропуска или null
 */
export function requireEtalon(e: Etalon | undefined, url: string, test: (html: string) => boolean, what: string): string | null {
  const html = htmlOf(url);
  if (!e) return html && test(html) ? null : `нет ${what}`;
  if (!html) {
    if (e.delivered) throw new Error(`эталон ${e.key} ${url}: страницы нет в сборке, шаблон сдан (D112)`);
    return `эталон ${e.key} не сдан (pending) — страницы нет`;
  }
  if (!test(html)) {
    if (e.delivered) throw new Error(`эталон ${e.key} ${url}: нет ${what}, шаблон сдан (70 §70.4.8)`);
    return `эталон ${e.key} не сдан (pending) — нет ${what}`;
  }
  return null;
}

/** site/ рабочей копии, чья сборка проверяется: QA_ROOT (прогон по сборке другой зоны) или эта копия (verify --zone) */
export const ROOT = resolve(process.env.QA_ROOT ?? SITE_DIR);
let stubCtx: { stubs: ReturnType<typeof loadStubs>; integrated: boolean } | null = null;
/**
 * Заглушка чужой зоны (D125) у узлов pred статической страницы url — причина skip («заглушка buy (D125, buy/Raschet.astro)»)
 * или null. Источник — по шаблону страницы (templateOfPath, ревью r3·10.11): <Raschet> — T07/T08/T08t, Г1 —
 * content/GuideRaschet.astro вместо buy/MortgageSection.astro. Зона прогона — QA_ZONE или по QA_DELIVERED (zoneOfEnv); на
 * интеграции и вне заглушки — проверка (ревью r2·10.11)
 */
export function stubAt(url: string, pred: (n: { tag: string; attrs: Record<string, string> }) => boolean): string | null {
  const html = htmlOf(url);
  if (!html) return null;
  if (!stubCtx) {
    const zone = zoneOfEnv(process.env, ROOT) ?? undefined;
    stubCtx = { stubs: loadStubs(ROOT, zone), integrated: isIntegrated(ROOT, zone) };
  }
  return stubOfHtml(html, pred, stubCtx.stubs, stubCtx.integrated, templateOfPath(url));
}
/** Узел блока раскрытия [data-ad] (вид — mortgage, installment; без вида — любой) */
export const isAd =
  (kind?: string) =>
  (n: { attrs: Record<string, string> }): boolean =>
    kind ? n.attrs['data-ad'] === kind : n.attrs['data-ad'] !== undefined;

/** Текст страницы без [data-ad] — для AD_RE вне блока раскрытия */
export const textOutsideAd = (page: Page) =>
  page.evaluate(() => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll('[data-ad], script, style, template').forEach((n) => n.remove());
    return body.textContent ?? '';
  });

/** Ширины раскрытия (70 §70.4.8) */
export const WIDTHS = [360, 390, 768, 1280, 1440];
/** Эталоны ипотеки 70 §70.4.8: T07 sale/presale, T08 tz-k4 и sl, T08t, T18 semeynaya-ipoteka и ipoteka, Г1 */
export const MORTGAGE_KEYS = ['T07:sale', 'T07:presale', 'T08:free', 'T08:sl-free', 'T08t:free', 'T18:semeynaya-ipoteka'];
export const MORTGAGE_EXTRA = [
  { key: 'T18:ipoteka', t: 'T18', url: '/kak-kupit/ipoteka/' },
  { key: 'Г1', t: 'T23a', url: '/zhurnal/semeynaya-ipoteka-s-1-oktyabrya-2026/' },
];

/**
 * Спек только в проектах names — `only()` qa (аннотация qa-skip: project) и сверка имён с playwright.config: опечатка
 * («chromium-1400») — ошибка, а не тихий пропуск во всех проектах (ревью qa r3·10.11)
 */
export function onlyIn(info: TestInfo, ...names: string[]): void {
  const all = info.config.projects.map((p) => p.name);
  const bad = names.filter((n) => !all.includes(n));
  if (bad.length) throw new Error(`onlyIn: проекта ${bad.join(', ')} нет в playwright.config (${all.join(', ')})`);
  only(info, ...names);
}
