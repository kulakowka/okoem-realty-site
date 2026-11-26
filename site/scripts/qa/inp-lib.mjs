// INP и LoAF (SPEC §6.1, D98 п. 5, 60 §60.16): наблюдатели в странице и вердикт — чистые функции. Замер — qa/inp.mjs.
// INP окна сценария — по Event Timing (как web-vitals: максимум длительности по interactionId; взаимодействий в окне
// мало, поэтому без отбрасывания выбросов); web-vitals attribution — только для подписи худшего взаимодействия.

export const INP_MAX = 100;
export const LOAF_MAX = 50;
export const RUNS = 3;

/** Медиана; пусто — null */
export function median(/** @type {number[]} */ xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * INP окна: максимум по взаимодействиям, начатым не раньше t0 (длительность — максимум записей одного interactionId)
 * @param {{ id: number, start: number, duration: number }[]} events
 * @param {number} t0 — performance.now() начала сценария
 * @returns {number | null} — null: взаимодействий не было
 */
export function windowInp(events, t0) {
  const by = new Map();
  for (const e of events) if (e.id > 0 && e.start >= t0) by.set(e.id, Math.max(by.get(e.id) ?? 0, e.duration));
  return by.size ? Math.max(...by.values()) : null;
}

/** Хвост ответа после последнего события окна, мс: отложенная перерисовка (show-n +90–180 мс) — в нём */
export const LOAF_TAIL = 500;
/**
 * Самый длинный кадр LoAF окна. С events — кадры ответа: от первого взаимодействия окна до LOAF_TAIL после конца
 * последнего; кадры до ввода (задачи CDP — bbox, пауза перед касанием) не считаются, а отложенный кадр ответа —
 * считается (show-n: перерисовка после `popstate` не пересекала спан события — ревью catalog r3 и final perf, интеграция
 * r1). Без взаимодействий в окне — 0 (вердикт даст «не зафиксировано»). Без events (прокрутка) — все с t0.
 * @param {{ start: number, duration: number }[]} frames
 * @param {number} t0
 * @param {{ id: number, start: number, duration: number }[]} [events]
 */
export function windowLoaf(frames, t0, events) {
  const ev = events?.filter((e) => e.id > 0 && e.start >= t0);
  if (ev && !ev.length) return 0;
  const a0 = ev ? Math.min(...ev.map((e) => e.start)) : t0;
  const z = ev ? Math.max(...ev.map((e) => e.start + e.duration)) + LOAF_TAIL : Infinity;
  return frames.filter((f) => f.start >= t0 && f.start + f.duration > a0 && f.start < z).reduce((m, f) => Math.max(m, f.duration), 0);
}

/**
 * Вердикт сценария по прогонам
 * @param {string} id
 * @param {{ inp: number | null, loaf: number }[]} runs
 * @param {{ inp: boolean }} need — false: только LoAF (прокрутка до футера)
 * @returns {{ inp: number | null, loaf: number | null, errors: string[] }}
 */
export function judge(id, runs, need) {
  const inp = median(runs.map((r) => r.inp).filter((v) => v !== null));
  const loaf = median(runs.map((r) => r.loaf));
  const errors = [];
  if (need.inp && inp === null) errors.push(`[inp] ${id}: взаимодействие не зафиксировано (Event Timing)`);
  if (inp !== null && inp > INP_MAX) errors.push(`[inp] ${id}: INP ${Math.round(inp)} мс > ${INP_MAX} (медиана ${runs.length})`);
  if (loaf !== null && loaf > LOAF_MAX) errors.push(`[loaf] ${id}: LoAF ${Math.round(loaf)} мс > ${LOAF_MAX} (медиана ${runs.length})`);
  return { inp, loaf, errors };
}

/** Наблюдатели до скриптов страницы (addInitScript): Event Timing с порогом 16 мс и long-animation-frame */
export function observers() {
  const w = /** @type {any} */ (window);
  w.__ev = [];
  w.__loaf = [];
  new PerformanceObserver((l) => {
    for (const e of /** @type {any[]} */ (l.getEntries()))
      w.__ev.push({ id: e.interactionId, start: e.startTime, duration: e.duration, name: e.name });
  }).observe(/** @type {any} */ ({ type: 'event', buffered: true, durationThreshold: 16 }));
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__loaf.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch {}
  // web-vitals (IIFE подключён раньше): подпись худшего взаимодействия
  addEventListener('DOMContentLoaded', () =>
    w.webVitals?.onINP(
      (/** @type {any} */ m) =>
        (w.__inp = {
          value: m.value,
          target: m.attribution?.interactionTarget,
          type: m.attribution?.interactionType,
          phases: [m.attribution?.inputDelay, m.attribution?.processingDuration, m.attribution?.presentationDelay].map((v) =>
            Math.round(v ?? 0),
          ),
        }),
      { reportAllChanges: true },
    ),
  );
}
