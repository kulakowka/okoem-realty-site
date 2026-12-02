// Обрезка и переполнение по ширине (SPEC §6.7; порт qa/overflow.mjs «Сажени» 🔧). usage:
//   node overflow.mjs <base> <urls.txt | /path/,…> <widths> [height] [--words] [--dialogs] [--engine chromium|webkit]
//                     [--jobs N] [--shots <dir>] [--json file]
//     widths — одна или несколько через запятую: 320,360,390,414 (по умолчанию высота 800);
//     --engine webkit — WebKit Playwright, телефон как iPhone 15 Pro (UA, DPR 3; ревью r1 mobile P2-11: P1-3, P1-4 видны
//     только в WebKit); по умолчанию — Chrome stable
// Каждый URL — в свежем контексте (ревью content r1 spec: в длинном общем контексте переполнение Н3/Н4 пряталось),
// хранилище — фикстура эталона по URL (T29 — cmp-2, fav-2), замер — после document.fonts.ready и прогона до низа.
// Проверки (провал → код выхода 1):
//   1. Поэлементный скан: элемент выходит за вьюпорт (rect.right > vw + 1 или left < −1) и НЕ обрезан предком
//      с overflow-x ≠ visible, который сам в вьюпорте. Раньше сравнивали только scrollWidth — при body { overflow-x: clip }
//      он всегда равен ширине окна, и P0 #22 (HomeEstimate шире экрана) прошёл как «73/73 без переполнения».
//      Печатаются внешние нарушители (у которых родитель в вьюпорте), до 6 на страницу. Текст, обрезанный предком
//      с overflow-x: hidden | clip (не прокручивается — контент потерян, §6.2), — предупреждение [clip] (ревью qa r1 P1-12);
//      auto | scroll (карусель) — норма.
//   2. Full-page шире вьюпорта (Page.getLayoutMetrics → cssContentSize) и scrollWidth > innerWidth — провал;
//      --shots сохраняет такой скриншот.
//   3. --words [mid-word]: слова в h1–h3 и заголовках карточек (.news-card__title, .zhk-card__name, .lot-card__h),
//      разорванные между строками без дефиса (overflow-wrap: break-word в узкой колонке; ревью complex r1 и content r1
//      design — 1024 и 1280). Вычисленный hyphens: auto — перенос браузера с дефисом, которого нет в тексте: не разрыв.
//   4. --dialogs (только URL эталонов templates.json): открытые шторки #filters, #lead, #menu, #napisat — первой видимой
//      кнопкой команды не из уходящего бара (D143), открытие ждём ≤ 3 с (qa/reach.mjs); `dialog[open]` в окне,
//      scrollWidth ≤ clientWidth у него и у .sheet__body (ревью catalog r1 design).
//      Кнопка есть, а шторка не открылась — нарушение (у pending verify делает его предупреждением).
//   5. qa/fit-lib.mjs (ревью r1 mobile P2-11) — на странице и в открытой шторке: [field-font] поле мельче 16 px на
//      телефоне (iOS увеличивает страницу), [seg-fill] подпись сегмента не заполняет рамку, [control-fit] текст у края
//      рамки контрола или за ней.
// Плюс ошибки консоли, pageerror и ответы ≥ 400 (в вывод; гейт — [no-console] e2e и LH).
// --jobs — страниц параллельно (по умолчанию 4: машина общая). --json <file> — итог для verify:
// {checked, failed, engine, bad: [{w, url, problems[], warns[], errs[]}]} — warns: [clip].
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { context, engineOf, launch, seed } from './cli.mjs';
import { fitProbe } from './fit-lib.mjs';
import { firstReachable, settleBar, waitOpen } from './reach.mjs';
import { loadTemplates } from './templates.mjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, v && !v.startsWith('--') ? 2 : 1);
  return v && !v.startsWith('--') ? v : true;
};
const words = !!flag('--words');
const dialogs = !!flag('--dialogs');
const shots = flag('--shots');
const json = flag('--json');
const jobs = Math.max(1, Number(flag('--jobs') ?? 4) || 4);
const engineFlag = flag('--engine');
const engine = engineOf(typeof engineFlag === 'string' ? engineFlag : undefined);
const [base, list, widthsArg = '360', h = '800'] = args;
if (!base || !list) {
  console.error(
    'usage: node overflow.mjs <base> <urls.txt | /path/> <widths> [height] [--words] [--dialogs] [--engine chromium|webkit] [--jobs N] [--shots <dir>]',
  );
  process.exit(2);
}
const urls = existsSync(list) ? readFileSync(list, 'utf8').trim().split('\n').filter(Boolean) : list.split(',');
const widths = String(widthsArg).split(',').map(Number);
if (shots && typeof shots === 'string') mkdirSync(shots, { recursive: true });
/** Эталон по URL: фикстура хранилища и право на состояния шторок */
const byUrl = new Map(loadTemplates().map((e) => [e.url, e]));
/** Шторки и диалоги 30 §30.2 (§7.3 Д), открываемые кнопкой команды */
const SHEETS = ['filters', 'lead', 'menu', 'napisat'];

/** Скан страницы (в браузере): внешние нарушители ширины и разрывы слов */
function scan(/** @type {boolean} */ checkWords) {
  const vw = document.documentElement.clientWidth;
  const inView = (r) => r.right <= vw + 1 && r.left >= -1;
  const out = [];
  const clip = [];
  const ownText = (/** @type {Element} */ el) =>
    [...el.childNodes].some((c) => c.nodeType === Node.TEXT_NODE && /\S/.test(c.textContent ?? ''));
  const label = (/** @type {Element} */ el) => {
    const cls = String(el.className?.baseVal ?? el.className ?? '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .join('.');
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}`;
  };
  for (const el of document.querySelectorAll('body *')) {
    const rc = el.getBoundingClientRect();
    if (rc.width === 0 || rc.height === 0 || inView(rc)) continue;
    if (el.closest('dialog:not([open]), [hidden], .vh, .sprite, .skip-link, [popover]:not(:popover-open), template')) continue;
    // спрятанное за левым краем намеренно (honeypot форм: inert + aria-hidden, left −10000 px) — не обрезка
    if (rc.right <= 0 && (el.closest('[inert], [aria-hidden="true"]') || rc.width <= 1)) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'contents') continue;
    let a = el.parentElement;
    let by = /** @type {Element | null} */ (null);
    while (a && a !== document.documentElement) {
      if (a !== document.body && getComputedStyle(a).overflowX !== 'visible' && inView(a.getBoundingClientRect())) {
        by = a;
        break;
      }
      a = a.parentElement;
    }
    if (by) {
      // визуально скрытый предок (образец .vh: 1 × 1 px, clip-path: inset(50%)) — текст для чтения с экрана, а не потеря
      // (просьба catalog 26.11: шапка карточной таблицы /o-kompanii/ < 37.5em — 20 предупреждений [clip] в r2)
      const bb = by.getBoundingClientRect();
      if (bb.width <= 1 && bb.height <= 1) continue;
      // карусель (auto, scroll) прокручивается; hidden и clip срезают текст без возможности его увидеть
      if (/^(?:hidden|clip)$/.test(getComputedStyle(by).overflowX) && ownText(el))
        clip.push(
          `${label(el)} обрезан ${label(by)} (overflow-x: ${getComputedStyle(by).overflowX}) L${Math.round(rc.left)} R${Math.round(rc.right)}`,
        );
      continue;
    }
    const par = el.parentElement;
    if (par && par !== document.body && !inView(par.getBoundingClientRect())) continue; // только внешний нарушитель
    out.push(`${label(el)} L${Math.round(rc.left)} R${Math.round(rc.right)} y${Math.round(rc.top + scrollY)}`);
  }
  const broken = [];
  if (checkWords) {
    const range = document.createRange();
    for (const hd of document.querySelectorAll('main :is(h1, h2, h3, .news-card__title, .zhk-card__name, .lot-card__h)')) {
      if (!hd.getClientRects().length || hd.closest('.vh, [hidden]')) continue;
      const walker = document.createTreeWalker(hd, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const n = walker.currentNode;
        // hyphens: auto — браузер переносит с дефисом, которого нет в тексте узла (ревью qa r1 P2-17)
        if (n.parentElement && getComputedStyle(n.parentElement).hyphens === 'auto') continue;
        const t = n.textContent ?? '';
        for (const m of t.matchAll(/[^\s  ]+/g)) {
          if (m[0].length < 4) continue;
          range.setStart(n, m.index);
          range.setEnd(n, m.index + m[0].length);
          const tops = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top)));
          if (tops.size < 2) continue;
          // перенос по дефису или мягкому переносу — допустим; разрыв посреди слова без знака — нет
          if (/[-‐­]/.test(m[0])) continue;
          const cls = typeof hd.className === 'string' && hd.className ? `.${hd.className.trim().split(/\s+/)[0]}` : '';
          broken.push(`${hd.tagName.toLowerCase()}${cls} «${m[0]}»`);
        }
      }
    }
  }
  return { vw, out: out.slice(0, 6), more: Math.max(0, out.length - 6), broken: [...new Set(broken)].slice(0, 6), clip: clip.slice(0, 6) };
}

/** Открытая шторка (в браузере): в окне, без горизонтального скролла у неё и тела */
function sheetProbe(/** @type {string} */ id) {
  const d = document.getElementById(id);
  if (!d || !(d instanceof HTMLDialogElement ? d.open : d.matches(':popover-open'))) return null;
  const vw = document.documentElement.clientWidth;
  const r = d.getBoundingClientRect();
  const p = [];
  if (r.left < -1 || r.right > vw + 1) p.push(`#${id} L${Math.round(r.left)} R${Math.round(r.right)} > ${vw}`);
  for (const el of [d, ...d.querySelectorAll('.sheet__body')])
    if (el.scrollWidth > el.clientWidth + 1)
      p.push(`#${id}${el === d ? '' : ' .sheet__body'} scrollWidth ${el.scrollWidth} > ${el.clientWidth}`);
  return p;
}

/** Ожидание отрисовки: шрифты (swap меняет ширину строк) и прогон до низа — reveal, lazy-картинки, content-visibility */
async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
    scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
}

const browser = await launch(engine);
let failed = 0;
let checked = 0;
const report = [];

/** Одна страница на одной ширине — свежий контекст */
async function check(/** @type {number} */ w, /** @type {string} */ u) {
  const mobile = w < 768;
  // телефон < 768: isMobile и touch; в WebKit — UA и DPR iPhone 15 Pro (qa/cli.mjs context)
  const ctx = await context(browser, w, +h);
  try {
    const page = await ctx.newPage();
    const tpl = byUrl.get(u);
    await seed(page, tpl ?? {});
    const errs = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160));
    });
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 160)));
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().includes('favicon')) errs.push(r.status() + ' ' + r.url().slice(0, 120));
    });
    await page.goto(base + u, { waitUntil: 'load' });
    await settle(page);
    const res = await page.evaluate(scan, words);
    // ширина содержимого: Chromium — CDP (body { overflow-x: clip } прячет её от scrollWidth), WebKit — scrollWidth
    // (раскладка телефона растягивает layout viewport: T06 320 — 322, ревью r1 mobile P1-4)
    let contentW;
    if (engine === 'chromium') {
      const cdp = await ctx.newCDPSession(page);
      const metrics = await cdp.send('Page.getLayoutMetrics');
      contentW = Math.round(metrics.cssContentSize?.width ?? metrics.contentSize.width);
    } else contentW = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
    const fit = await page.evaluate(fitProbe, { phone: mobile });
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const wide = contentW > res.vw + 1 || sw > 0;
    if (wide && typeof shots === 'string')
      await page.screenshot({ path: `${shots}/wide-${w}${u.replace(/\//g, '_')}.png`, fullPage: true });
    const sheets = [];
    if (dialogs && tpl)
      for (const id of SHEETS) {
        const all = page
          .locator(`[commandfor="${id}"]:is([command="show-modal"], [command="show-popover"], :not([command]))`)
          .filter({ visible: true });
        if (!(await all.count())) continue;
        // наверх (прошлая шторка могла открыться кнопкой футера: шапка /zhk/** внизу не возвращается) и первая видимая
        // кнопка не из уходящего бара (D143: visibility с задержкой; интеграция r1 — 35 ложных «не открылась»)
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await settleBar(page);
        const btn = await firstReachable(all);
        if (!btn) continue;
        await btn.click({ timeout: 3_000 }).catch(() => {});
        // открытие ≤ 3 с и конец въезда, а не фиксированные 400 мс (под нагрузкой не хватало — ревью lot final spec)
        await waitOpen(page, id);
        const p = await page.evaluate(sheetProbe, id);
        // кнопка есть, а шторка закрыта — не тихий пропуск (ревью qa r1 P1-12)
        if (!p) sheets.push(`#${id}: видимая кнопка команды есть, шторка не открылась`);
        else {
          sheets.push(...p);
          // поля, сегменты и рамки в шторке (форма #lead приходит из <template> при открытии — на странице её нет)
          const f = await page.evaluate(fitProbe, { phone: mobile, scope: `#${id}` });
          fit.field.push(...f.field.map((x) => `#${id} ${x}`));
          fit.seg.push(...f.seg.map((x) => `#${id} ${x}`));
          fit.frame.push(...f.frame.map((x) => `#${id} ${x}`));
        }
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(150);
      }
    // поле шторки, уже посчитанное на странице (кегль вычисляется и у закрытой), — один раз
    const fitParts = [
      ...[...new Set(fit.field)]
        .filter((x) => !(/^#\S+ /.test(x) && fit.field.includes(x.replace(/^#\S+ /, ''))))
        .map((x) => `[field-font] ${x}`),
      ...fit.seg.map((x) => `[seg-fill] ${x}`),
      ...fit.frame.map((x) => `[control-fit] ${x}`),
    ];
    const bad = res.out.length > 0 || wide || res.broken.length > 0 || sheets.length > 0 || fitParts.length > 0;
    checked++;
    if (bad) failed++;
    const parts = [];
    if (wide) parts.push(`FULL-PAGE ${contentW} > ${res.vw}`);
    if (res.out.length) parts.push(`OVERFLOW ${res.out.join(' | ')}${res.more ? ` (+${res.more})` : ''}`);
    if (res.broken.length) parts.push(`[mid-word] ${res.broken.join(' | ')}`);
    if (sheets.length) parts.push(`SHEET ${sheets.join(' | ')}`);
    parts.push(...fitParts);
    const warns = res.clip.map((c) => `[clip] ${c}`);
    if (bad || errs.length || warns.length) report.push({ w, url: u, problems: parts, warns, errs: [...new Set(errs)] });
    console.log(
      `${bad ? '✗' : warns.length ? '△' : '✓'} ${w} ${u}${parts.length ? ' ' + parts.join(' ; ') : ''}${warns.length ? ' ' + warns.join(' ; ') : ''}${errs.length ? '\n   ' + [...new Set(errs)].join('\n   ') : ''}`,
    );
  } catch (e) {
    checked++;
    failed++;
    report.push({ w, url: u, problems: [`ошибка замера: ${String(e).split('\n')[0]}`], warns: [], errs: [] });
    console.log(`✗ ${w} ${u} ошибка замера: ${String(e).split('\n')[0]}`);
  } finally {
    await ctx.close();
  }
}

try {
  const queue = widths.flatMap((w) => urls.map((u) => /** @type {const} */ ([w, u])));
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      while (next < queue.length) {
        const [w, u] = queue[next++];
        await check(w, u);
      }
    }),
  );
} finally {
  await browser.close();
}
report.sort((a, b) => a.w - b.w || a.url.localeCompare(b.url));
console.log(
  `итого${engine === 'webkit' ? ' (WebKit)' : ''}: ${failed} из ${checked} с нарушениями${words ? ' (вкл. [mid-word])' : ''}${dialogs ? ' (вкл. шторки)' : ''}`,
);
if (typeof json === 'string') writeFileSync(json, JSON.stringify({ checked, failed, engine, bad: report }, null, 2));
process.exit(failed ? 1 : 0);
