// Часы звонков и показов по Москве (80 §80.5, §80.7, §80.9; порт hours.ts «Сажени»): «Сейчас на связи», {when}
// успеха, интервалы и дата дня показа. Москва — UTC+3 без перехода на летнее время (с 2014 г.): сутки считаем сдвигом,
// названия дней и месяцев — Intl (ru). Без DOM, кроме dayChips() — тесты hours.test.ts. Часы — company.hours (D96):
// {from: '10:00', to: '21:00', off: ['YYYY-MM-DD', …]}.

export interface Hours {
  from: string;
  to: string;
  off: readonly string[];
}

const MSK = 3 * 36e5;
const DAY = 864e5;
const fmt = (o: Intl.DateTimeFormatOptions) => (iso: string) =>
  new Intl.DateTimeFormat('ru', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

/** «10:00» → 600 */
export const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
/** Сутки по Москве: дата, минуты от полуночи, день недели 1 (пн) … 7 (вс) */
export function msk(t: Date | number): { date: string; min: number; wd: number } {
  const d = new Date(+t + MSK);
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), wd: d.getUTCDay() || 7 };
}
const isOff = (date: string, h: Hours) => h.off.includes(date);
const shift = (t: Date | number, k: number) => msk(+t + k * DAY).date;

/** Рабочее время сейчас */
export function inHours(now: Date | number, h: Hours): boolean {
  const { date, min } = msk(now);
  return !isOff(date, h) && min >= toMin(h.from) && min < toMin(h.to);
}

/** Через сколько дней ближайший приём звонков начнётся (0 — сегодня, до открытия) — вне рабочего времени */
function nextOpen(now: Date | number, h: Hours): number {
  const { date, min } = msk(now);
  let k = !isOff(date, h) && min < toMin(h.from) ? 0 : 1;
  while (k < 30 && isOff(shift(now, k), h)) k++;
  return k;
}

/** «7 ноября» */
export const dayMonth = fmt({ day: 'numeric', month: 'long' });
/** «суббота, 7 ноября» */
export const dayLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });

/** «сегодня» · «завтра» · «3 января» — через k дней от now */
function dayWord(now: Date | number, k: number): string {
  return k === 0 ? 'сегодня' : k === 1 ? 'завтра' : dayMonth(shift(now, k));
}

/** {when} успеха (70 §70.14.6): «сегодня до 21:00 по Москве» · «завтра после 10:00 по Москве» · «3 января после 10:00 по Москве» */
export function whenText(now: Date | number, h: Hours): string {
  return inHours(now, h) ? `сегодня до ${h.to} по Москве` : `${dayWord(now, nextOpen(now, h))} после ${h.from} по Москве`;
}

/** Строка «Написать» (80 §80.9): «Сейчас на связи» · «Сейчас не на связи — позвоним завтра после 10:00» */
export function onAirText(now: Date | number, h: Hours): string {
  return inHours(now, h) ? 'Сейчас на связи' : `Сейчас не на связи — позвоним ${dayWord(now, nextOpen(now, h))} после ${h.from}`;
}

/** Интервалы показа по 3 часа от открытия до закрытия: 10–13 · 13–16 · 16–19 · 19–21 */
export function slotsOf(h: Hours): string[] {
  const out: string[] = [];
  for (let a = toMin(h.from) / 60, end = toMin(h.to) / 60; a < end; a += 3) out.push(`${a}-${Math.min(a + 3, end)}`);
  return out;
}

/**
 * Дата показа (80 §80.7): ближайший день недели `wd` (1 — пн … 7 — вс) от сегодня по Москве. Сегодня, но до конца
 * интервала < 60 мин (без интервала — меньше часа до закрытия) → +7 дней; выходной из `off` → ещё +7, до 4 раз.
 */
export function slotDate(wd: number, slot: string | undefined, now: Date | number, h: Hours): string {
  const today = msk(now);
  let k = (wd - today.wd + 7) % 7;
  const end = slot ? Number(slot.split('-')[1]) * 60 : toMin(h.to);
  if (k === 0 && end - today.min < 60) k = 7;
  for (let n = 0; n < 4 && isOff(shift(now, k), h); n++) k += 7;
  return shift(now, k);
}

/** Семь дней показа по дате: [день недели 1…7, дата] — с сегодняшнего (поздно или выходной — день уходит в конец) */
export const weekDays = (now: Date | number, h: Hours): [number, string][] =>
  [1, 2, 3, 4, 5, 6, 7].map((wd): [number, string] => [wd, slotDate(wd, undefined, now, h)]).sort((a, b) => (a[1] < b[1] ? -1 : 1));

/**
 * Чипы дня формы показа (80 §80.7; ревью r2 design P2-10): SSR рисует «Пн … Вс» без дат — здесь, при раскрытии
 * «Выбрать формат и время», ряд встаёт с сегодняшнего дня, у чипа — число («Вт» и «10» строкой ниже), у скрытой
 * подписи — «вторник, 10 ноября». Узлы переставляются (порядок стрелок = порядок на экране), отметка сохраняется.
 * Часы — data-json строки «Сейчас на связи» (#napisat есть на каждой странице)
 */
export function dayChips(root: ParentNode, now: Date | number = Date.now()): void {
  const row = root.querySelector('.lead__days');
  const air = document.querySelector<HTMLElement>('.write__air')?.dataset.json;
  if (!row || !air || row.classList.contains('lead__days--week')) return;
  row.classList.add('lead__days--week');
  for (const [wd, date] of weekDays(now, JSON.parse(air) as Hours)) {
    const chip = row.querySelector(`[value="${wd}"]`)?.parentElement;
    const [s, vh] = chip?.querySelectorAll('span') ?? [];
    if (!chip || !s || !vh) continue;
    s.textContent = `${s.textContent!.slice(0, 2)}\n${Number(date.slice(8))}`;
    vh.textContent = dayLong(date);
    row.append(chip);
  }
}
