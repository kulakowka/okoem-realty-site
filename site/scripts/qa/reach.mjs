// Кнопка, которую можно нажать сейчас (интеграция r1, D143, 40 §40.6.4): бар при уходе (`html.cta-in-view`, открытый
// диалог, фокус в поле) уезжает вниз, а `visibility: hidden` ставится с задержкой `--vis-out` — Playwright всё это время
// видит его кнопки «visible», клик ждёт «в окне и stable» до таймаута (a11y-modes, dialogs, overflow --dialogs: «шторка не
// открылась»). Общее для e2e (helpers.ts) и CLI-гейтов (overflow.mjs): перед выбором — покой бара, из видимых — первая не
// в уходящем баре; кнопка бара вне окна — тоже не цель (бар фиксирован, прокрутка его не вернёт).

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
 * Дождаться покоя бара: 2 кадра (IO ставит или снимает `cta-in-view` после прокрутки), затем конец его переходов (≤ timeout)
 * @param {import('playwright').Page} page
 */
export async function settleBar(page, timeout = 2_000) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(barIdle, undefined, { timeout, polling: 'raf' }).catch(() => {});
}

/**
 * Первая видимая цель локатора, которую можно нажать: кнопки уходящего бара пропускаются (после покоя бара); других
 * видимых нет — кнопка бара; видимых нет — null
 * @param {import('playwright').Locator} all
 * @returns {Promise<import('playwright').Locator | null>}
 */
export async function firstReachable(all) {
  const n = await all.count();
  let settled = false;
  /** @type {import('playwright').Locator | null} */
  let fallback = null;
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
    return el;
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
