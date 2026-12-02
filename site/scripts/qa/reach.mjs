// Кнопка, которую можно нажать сейчас (интеграция r1, D143, 40 §40.6.4): бар при уходе (`html.cta-in-view`, открытый
// диалог, фокус в поле) уезжает вниз, а `visibility: hidden` ставится с задержкой `--vis-out` — Playwright всё это время
// видит его кнопки «visible», клик ждёт «в окне и stable» до таймаута (a11y-modes, dialogs, overflow --dialogs: «шторка не
// открылась»). Общее для e2e (helpers.ts) и CLI-гейтов (overflow.mjs): перед выбором — каркас L2 поднят и бар в покое,
// из видимых — первая не в уходящем баре, которую видно в центре окна; кнопка бара вне окна — тоже не цель (бар
// фиксирован, прокрутка его не вернёт).
// Письмо core 02.12 (dialogs.spec webkit-iphone «closedby», «Перезвоните мне»): цель выбиралась до L2 — бар скрыт
// SSR-классом `html.cta-in-view`, взята кнопка футера; Playwright докрутил её к нижнему краю, в эти 100 мс пришёл L2,
// IO снял `cta-in-view`, бар выехал, и тап попал в «Звонок» бара. Теперь: ждём `html.motion-ready` (L2 ставит через
// 2 кадра; без JS — `html.js` нет, не ждём), цель — в центр окна, покой бара и `elementFromPoint` в её центре.

/**
 * В странице: у слоёв каркаса (бар, шапка, подменю ЖК) нет идущих переходов и анимаций (уход/появление закончены)
 * @returns {boolean}
 */
export function barIdle() {
  return !document.getAnimations().some((a) => {
    const t = a.effect && 'target' in a.effect ? /** @type {KeyframeEffect} */ (a.effect).target : null;
    return a.playState === 'running' && t instanceof Element && !!t.closest('.mobile-bar, .site-header, .subnav');
  });
}

/**
 * В странице: элемент в слое каркаса, который прячется или спрятан (правило ухода ставит `--vis-out`: бар, подменю ЖК
 * < 64em), в баре при `html.cta-in-view`, либо кнопка бара вне окна
 * @param {Element} el
 * @returns {boolean}
 */
export function leavingBar(el) {
  const layer = el.closest('.mobile-bar, .subnav');
  if (layer) {
    const ls = getComputedStyle(layer);
    if (ls.visibility === 'hidden' || ls.getPropertyValue('--vis-out').trim()) return true;
  }
  const bar = el.closest('.mobile-bar');
  if (!bar) return false;
  if (document.documentElement.classList.contains('cta-in-view')) return true;
  // вне видимой области: страница шире окна (дефект раскладки — его ловят overflow-360 и layout) растягивает мобильный
  // layout viewport, фиксированный бар уходит ниже видимого (T08 412: верх 860 при окне 823) — клик попадает в контент
  const vv = globalThis.visualViewport;
  const bottom = vv ? vv.offsetTop + vv.height : innerHeight;
  const r = el.getBoundingClientRect();
  return r.top >= bottom - 1 || r.bottom <= (vv?.offsetTop ?? 0);
}

/**
 * Дождаться покоя бара: 2 кадра (IO ставит или снимает `cta-in-view` после прокрутки), затем конец его переходов (≤ timeout).
 * Без `html.js` (контекст без JS — `nojs.spec`, тестовые страницы) — сразу: бар без JS не движется, а кадры в контексте
 * с `javaScriptEnabled: false` не приходят — rAF в evaluate висел до таймаута теста (accept qa 02.12: nojs × 3)
 * @param {import('playwright').Page} page
 */
export async function settleBar(page, timeout = 2_000) {
  if (!(await page.evaluate(() => document.documentElement.classList.contains('js')).catch(() => false))) return;
  const frames = page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
  await Promise.race([frames, new Promise((r) => setTimeout(r, timeout))]);
  await page.waitForFunction(barIdle, undefined, { timeout, polling: 'raf' }).catch(() => {});
}

/**
 * Каркас L2 поднят: `html.motion-ready` (frame.ts через 2 кадра) — после него бар уже не меняет состояние по SSR-классу.
 * Страница без JS (`html.js` ставит L0) и тестовые страницы без каркаса — сразу
 * @param {import('playwright').Page} page
 */
export async function frameReady(page, timeout = 3_000) {
  await page
    .waitForFunction(
      () => {
        const c = document.documentElement.classList;
        return !c.contains('js') || c.contains('motion-ready');
      },
      undefined,
      { timeout },
    )
    .catch(() => {});
}

/**
 * В странице: центр элемента не перекрыт — `elementFromPoint` попадает в него, его потомка или подпись (label) поля
 * @param {Element} x
 * @returns {boolean}
 */
export function hitCenter(x) {
  const r = x.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!h) return false;
  if (h === x || x.contains(h)) return true;
  const labels = 'labels' in x && x.labels ? [.../** @type {NodeListOf<HTMLLabelElement>} */ (x.labels)] : [];
  return labels.some((l) => l === h || l.contains(h));
}

/**
 * Цель — в центр окна (не к краю под бар), покой бара, центр не перекрыт. Элемент фиксированного слоя (бар) не крутим
 * @param {import('playwright').Locator} el
 * @returns {Promise<boolean>}
 */
export async function centered(el) {
  await el
    .evaluate((x) => {
      for (let p = /** @type {Element | null} */ (x); p; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return;
      x.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    })
    .catch(() => {});
  await settleBar(el.page());
  return el.evaluate(hitCenter).catch(() => false);
}

/**
 * Первая видимая цель локатора, которую можно нажать (после L2 и покоя бара): кнопки уходящего бара пропускаются; цель
 * в центре окна и не перекрыта; перекрыты все — первая из них (как раньше); других видимых нет — кнопка бара; видимых
 * нет — null. `frame: false` — без ожидания L2: тест нарочно действует до каркаса (ранний клик D46)
 * @param {import('playwright').Locator} all
 * @param {{ frame?: boolean }} [o]
 * @returns {Promise<import('playwright').Locator | null>}
 */
export async function firstReachable(all, { frame = true } = {}) {
  if (frame) await frameReady(all.page());
  const n = await all.count();
  let settled = false;
  /** @type {import('playwright').Locator | null} */
  let fallback = null;
  /** @type {import('playwright').Locator | null} */
  let covered = null;
  for (let i = 0; i < n; i++) {
    const el = all.nth(i);
    if (!(await el.isVisible())) continue;
    if (await el.evaluate((x) => !!x.closest('.mobile-bar, .subnav')).catch(() => false)) {
      if (!settled) {
        await settleBar(all.page());
        settled = true;
        if (!(await el.isVisible())) continue;
      }
      if (await el.evaluate(leavingBar).catch(() => true)) {
        fallback ??= el;
        continue;
      }
    }
    if (await centered(el)) return el;
    covered ??= el;
  }
  if (covered) {
    await centered(covered);
    return covered;
  }
  return fallback && (await fallback.isVisible()) ? fallback : null;
}

/**
 * Диалог или поповер открыт (≤ timeout), затем его переходы въезда закончены — вместо фиксированной паузы (просьба lot
 * final spec: 400 мс под нагрузкой — ложное «шторка не открылась»)
 * @param {import('playwright').Page} page
 * @param {string} id
 * @returns {Promise<boolean>}
 */
export async function waitOpen(page, id, timeout = 3_000) {
  const open = await page
    .waitForFunction(
      (x) => {
        const d = document.getElementById(x);
        return !!d && (d instanceof HTMLDialogElement ? d.open : d.matches(':popover-open'));
      },
      id,
      { timeout },
    )
    .then(
      () => true,
      () => false,
    );
  if (!open) return false;
  await page
    .waitForFunction(
      (x) => {
        const d = document.getElementById(x);
        return !d?.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
      },
      id,
      { timeout: 1_500, polling: 'raf' },
    )
    .catch(() => {});
  return true;
}
