// Разбор отчёта Lighthouse 13 (60 §60.16 пп. 5–7, 10): баллы, метрики, критические байты, [lcp-element], вес LCP-ресурса
// [lcp-weight] (§6.1, D76: mobile ≤ 42, desktop ≤ 150 КБ), [no-console]. Чистые функции — их зовут qa/lh.mjs и тесты.

/** @typedef {any} Lhr — отчёт Lighthouse (lhr) */
/** @typedef {ReturnType<typeof summarize>} Summary */

export const CATS = ['performance', 'accessibility', 'best-practices', 'seo'];
export const PASS = 0.995; // балл категории в медиане (п. 5)
export const CLS_MAX = 0.01;
/** Критические байты, КБ (SPEC §6.1): mobile ≤ 130, desktop ≤ 300 */
export const CRITICAL_KB = { mobile: 130, desktop: 300 };
/** Вес LCP-ресурса (картинки), КБ по проводу (SPEC §6.1 «LCP-ресурс mob / desk», D76, 60 §60.14) */
export const LCP_KB = { mobile: 42, desktop: 150 };

/**
 * Критические байты (п. 6): Σ transferSize запросов, закончившихся до LCP, без картинок с приоритетом Low/VeryLow.
 * Время запросов — от начала первого запроса, LCP — от начала навигации (разница — доли мс).
 * @param {Lhr} lhr
 * @returns {number | null}
 */
export function criticalBytes(lhr) {
  const lcp = lhr.audits.metrics?.details?.items?.[0]?.observedLargestContentfulPaint;
  const reqs = lhr.audits['network-requests']?.details?.items ?? [];
  if (!Number.isFinite(lcp)) return null;
  return reqs
    .filter((r) => Number.isFinite(r.networkEndTime) && r.networkEndTime <= lcp)
    .filter((r) => !(r.resourceType === 'Image' && ['Low', 'VeryLow'].includes(r.priority)))
    .reduce((s, r) => s + (r.transferSize ?? 0), 0);
}

/**
 * Узел LCP из lcp-breakdown-insight (LH 13); path — цепочка «индекс,ТЕГ» от <html> до узла
 * @param {Lhr} lhr
 * @returns {{ selector: string, snippet: string, path: string } | null}
 */
export function lcpNode(lhr) {
  const items = lhr.audits['lcp-breakdown-insight']?.details?.items ?? [];
  const node = items.find((x) => x.type === 'node');
  return node ? { selector: node.selector ?? node.path ?? '', snippet: node.snippet ?? '', path: node.path ?? '' } : null;
}

/**
 * Запрос LCP-картинки: узел `<img>` из lcp-breakdown-insight × network-requests. Кандидаты — картинки с тем же кадром
 * (имя файла src до «.» или «~»: `vl-EXT~m115.…avif` ↔ `vl-EXT.…jpg`), из них — по времени окончания загрузки из
 * подчастей LCP (TTFB + задержка + загрузка); без подчастей — последний до LCP. Узел не картинка — null.
 * @param {Lhr} lhr
 * @returns {{ url: string, bytes: number } | { url: null, bytes: null } | null}
 */
export function lcpResource(lhr) {
  const items = lhr.audits['lcp-breakdown-insight']?.details?.items ?? [];
  const node = items.find((/** @type {any} */ x) => x.type === 'node');
  if (!node || !/^<img\b/i.test(node.snippet ?? '')) return null;
  const parts = Object.fromEntries(
    (items.find((/** @type {any} */ x) => x.type === 'table')?.items ?? []).map((/** @type {any} */ x) => [x.subpart, x.duration]),
  );
  const imgs = (lhr.audits['network-requests']?.details?.items ?? []).filter(
    (/** @type {any} */ r) => r.resourceType === 'Image' || String(r.mimeType ?? '').startsWith('image/'),
  );
  const src = /\ssrc="([^"]+)"/.exec(node.snippet)?.[1] ?? '';
  const stem = (/** @type {string} */ u) => (u.split(/[?#]/)[0].split('/').pop() ?? '').split(/[.~]/)[0];
  const want = stem(src);
  const same = want ? imgs.filter((/** @type {any} */ r) => stem(r.url) === want) : [];
  const pool = same.length ? same : imgs;
  if (!pool.length) return { url: null, bytes: null };
  const lcp = lhr.audits.metrics?.details?.items?.[0]?.observedLargestContentfulPaint ?? Infinity;
  const end =
    Number.isFinite(parts.resourceLoadDuration) && Number.isFinite(parts.resourceLoadDelay)
      ? (parts.timeToFirstByte ?? 0) + parts.resourceLoadDelay + parts.resourceLoadDuration
      : null;
  const best =
    end !== null
      ? pool.reduce((a, r) => (Math.abs(r.networkEndTime - end) < Math.abs(a.networkEndTime - end) ? r : a))
      : (pool.filter((/** @type {any} */ r) => r.networkEndTime <= lcp + 1).sort((a, b) => b.networkEndTime - a.networkEndTime)[0] ??
        pool[0]);
  return { url: best.url, bytes: best.transferSize ?? 0 };
}

/**
 * Совпадает ли узел LCP с селектором templates.json: `img[data-lcp]` · `h1` · `[data-price]` · `[data-disclaimer]` ·
 * `.lede` (§7.3 А6, D113, D133). LH отдаёт снимок открывающего тега (`<h1 class="…">`) — сверяем тег, классы и атрибуты
 * по нему. Селектор-тег засчитывает
 * и потомка: у H1-split (`.main`, `.rest` — блоки) LCP-узлом Chrome считает `span.main` (спайк a, фаза 0).
 * @param {string} selector
 * @param {string} snippet
 * @param {string} [path] — `lcpNode().path`, «1,HTML,1,BODY,…,1,H1,0,SPAN»
 */
export function lcpMatches(selector, snippet, path = '') {
  // список «h1, [data-disclaimer]» (D113): узел подходит под любой из селекторов
  const list = selector.split(',').map((x) => x.trim());
  if (list.length > 1) return list.some((x) => lcpMatches(x, snippet, path));
  const m = /^([a-z][a-z0-9-]*)?((?:\.[a-z][\w-]*)*)((?:\[[a-z-]+\])*)$/.exec(selector);
  if (!m || !(m[1] || m[2] || m[3])) throw new Error(`lcp: неподдержанный селектор «${selector}»`);
  if (m[1] && !m[2] && !m[3] && path.split(',').slice(0, -1).includes(m[1].toUpperCase())) return true;
  const open = /^<([a-z][a-z0-9-]*)([^>]*)>?/i.exec(snippet.trim());
  if (!open) return false;
  const [, tag, attrs] = open;
  if (m[1] && tag.toLowerCase() !== m[1]) return false;
  const classes = (/(?:^|\s)class="([^"]*)"/.exec(attrs)?.[1] ?? '').split(/\s+/);
  if (
    !m[2]
      .split('.')
      .filter(Boolean)
      .every((c) => classes.includes(c))
  )
    return false;
  const need = [...m[3].matchAll(/\[([a-z-]+)\]/g)].map((x) => x[1]);
  return need.every((a) => new RegExp(`(?:^|\\s)${a}(?:[\\s=]|$)`).test(attrs));
}

/**
 * Сводка прогона: баллы, метрики, LCP-узел и его ресурс, критические байты, консоль, провалившиеся аудиты
 * @param {Lhr} lhr
 * @returns {{ scores: Record<string, number>, fcp: number, lcp: number, tbt: number, cls: number | null, critical: number | null,
 *   lcpElement: string | null, lcpPath: string | null, lcpRes: ReturnType<typeof lcpResource>, console: number, fails: string[] }}
 */
export function summarize(lhr) {
  const a = lhr.audits;
  const n = (id) => Math.round(a[id]?.numericValue ?? NaN);
  const node = lcpNode(lhr);
  const consoleItems = [...(a['errors-in-console']?.details?.items ?? []), ...(a['inspector-issues']?.details?.items ?? [])];
  return {
    scores: Object.fromEntries(CATS.filter((k) => lhr.categories[k]).map((k) => [k, lhr.categories[k].score ?? 0])),
    fcp: n('first-contentful-paint'),
    lcp: n('largest-contentful-paint'),
    tbt: n('total-blocking-time'),
    cls: a['cumulative-layout-shift']?.numericValue == null ? null : +a['cumulative-layout-shift'].numericValue.toFixed(3),
    critical: criticalBytes(lhr),
    lcpElement: node?.snippet || node?.selector || null,
    lcpPath: node?.path || null,
    lcpRes: lcpResource(lhr),
    console: consoleItems.length,
    fails: Object.values(a)
      .filter((x) => x.score !== null && x.score < 0.9 && !['informative', 'manual', 'notApplicable'].includes(x.scoreDisplayMode))
      .map((x) => `${x.id}(${x.score})`),
  };
}

/**
 * Сбойный прогон LH (ревью core r1 perf): runtimeError, LCP не измерен или Performance 0 — не замер страницы, а сбой
 * Lighthouse под нагрузкой; в медиану не идёт, прогон повторяется (lh.mjs, до 2 раз)
 * @param {{ runtimeError?: { code?: string, message?: string } }} lhr
 * @param {{ scores: Record<string, number>, lcp: number }} s — summarize(lhr)
 * @returns {string} причина или ''
 */
export function runFault(lhr, s) {
  if (lhr.runtimeError) return `runtimeError ${lhr.runtimeError.code ?? ''}`.trim();
  if (!('performance' in s.scores)) return ''; // SEO-прогон closed: метрик нет
  if (!Number.isFinite(s.lcp)) return 'LCP не измерен';
  if (!s.scores.performance) return 'Performance 0';
  return '';
}

/**
 * Отказ промиса вне await — обработчик событий CDP внутри Lighthouse (TargetManager._onFrameNavigated → «Target.setAutoAttach
 * timed out», интеграция r2: сон машины) ронял весь lh.mjs после 4 из 54 эталонов mobile, desktop и строки summary не
 * появлялись. Ловушка запоминает первый отказ; take() отдаёт его текущему прогону (сбой с повтором) и сбрасывает
 * @param {Pick<NodeJS.Process, 'on'>} [proc]
 */
export function strayTrap(proc = process) {
  let first = '';
  proc.on('unhandledRejection', (/** @type {unknown} */ e) => {
    first ||= String(e instanceof Error ? e.message : e).split('\n')[0];
  });
  return {
    take() {
      const s = first;
      first = '';
      return s;
    },
  };
}

/**
 * Медиана серии (п. 4): по Performance, при равенстве — по LCP (хуже — правее)
 * @template {{ s: { scores: Record<string, number>, lcp: number } }} R
 * @param {R[]} runs
 * @returns {R | undefined}
 */
export function median(runs) {
  const sorted = [...runs].sort((x, y) => (y.s.scores.performance ?? 0) - (x.s.scores.performance ?? 0) || x.s.lcp - y.s.lcp);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * Вердикт по сводке: список ошибок (пусто — зелёный)
 * @param {Summary} s
 * @param {{ form: 'mobile' | 'desktop', cats: string[], lcp?: string }} o
 * @returns {string[]}
 */
export function verdict(s, { form, cats, lcp }) {
  const errors = [];
  for (const k of cats) if ((s.scores[k] ?? 0) < PASS) errors.push(`[lh] ${k} ${Math.round((s.scores[k] ?? 0) * 100)}`);
  if (cats.includes('performance')) {
    if (s.cls == null || s.cls > CLS_MAX) errors.push(`[cls] ${s.cls}`);
    if (s.critical != null && s.critical > CRITICAL_KB[form] * 1024)
      errors.push(`[critical] ${(s.critical / 1024).toFixed(1)} КБ > ${CRITICAL_KB[form]}`);
    if (lcp && !(s.lcpElement && lcpMatches(lcp, s.lcpElement, s.lcpPath ?? '')))
      errors.push(`[lcp-element] ${s.lcpElement ?? '—'} ≠ ${lcp}`);
    // LCP-ресурс ≤ 42 / 150 КБ (D76: ошибка CI); узел-картинка без найденного запроса — тоже ошибка, а не «зелёный»
    if (s.lcpRes && s.lcpRes.bytes === null) errors.push('[lcp-weight] LCP — картинка, запрос не найден в network-requests');
    else if (s.lcpRes && s.lcpRes.bytes > LCP_KB[form] * 1024)
      errors.push(
        `[lcp-weight] ${(s.lcpRes.bytes / 1024).toFixed(1)} КБ > ${LCP_KB[form]}: ${s.lcpRes.url?.replace(/^https?:\/\/[^/]+/, '')}`,
      );
  }
  if (s.console) errors.push(`[no-console] ${s.console}`);
  return errors;
}
