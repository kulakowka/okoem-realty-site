// «Выбрать формат и время» формы показа (80 §80.7) — чанк острова lead-form по раскрытию <details> (или черновику с
// форматом, ЖК, днём): чипы дня с датами, правило формат → ЖК, интервалы сегодняшнего дня. Часы (lib/hours) — аргументом:
// у чанка нет зависимостей (60 §60.8.1), а «Написать» не тянет этот DOM-код (ревью r3 perf P2-4).
// Формат → ЖК (80 §80.7; ревью r3 spec P2-3, P2-7): «В ЖК» — только ЖК sale/built, «Демонстрационный зал» — только ЖК с
// залом, «Офис» и «Онлайн» — все и «Пока не решил». Скрывает CSS (:has), а отметку ведёт fit(): прежний выбор человека,
// если он подходит формату, иначе первый подходящий — заявка «зал без ЖК» или «В ЖК без ЖК» невозможна.
// Интервалы (ревью r3 spec P2-1): интервал дня недоступен, если с ним заявка ушла бы на другую дату, чем на чипе
// (сегодня и до конца интервала < 60 мин — slotDate() дала бы +7): дата на чипе = viewing.date заявки.
import type * as Hours from '~/lib/hours';

type H = typeof Hours;
const ALLOWED: Record<string, string> = { site: '.lead__z--s', showroom: '.lead__z--r' };
/** ЖК, выбранный человеком в форме (к нему вернёмся после «зала»); клон формы начинает без него */
const picked = new WeakMap<HTMLFormElement, string>();
const $$ = <T extends Element = HTMLInputElement>(n: ParentNode, s: string) => [...n.querySelectorAll<T>(s)];

/** Чипы дня от сегодняшнего по Москве (поздно или выходной — день в конец), «Вт⏎10», скрытая подпись «вторник, 10 ноября» */
function dayChips(f: HTMLFormElement, h: H, now: number): void {
  const row = f.querySelector('.lead__days');
  if (!row || row.classList.contains('lead__days--week')) return;
  row.classList.add('lead__days--week');
  for (const [wd, date] of h.weekDays(now, h.pageHours())) {
    const chip = row.querySelector(`[value="${wd}"]`)?.parentElement;
    const [s, vh] = chip?.querySelectorAll('span') ?? [];
    if (!chip || !s || !vh) continue;
    s.textContent = `${s.textContent!.slice(0, 2)}\n${Number(date.slice(8))}`;
    vh.textContent = h.dayLong(date);
    row.append(chip);
  }
}

/** Отметки формата, ЖК и интервала — по правилам 80 §80.7 (после раскрытия, смены радио, черновика) */
export function fit(f: HTMLFormElement, h?: H, now = Date.now()): void {
  const fmt = $$(f, '[name=format]');
  const cur = fmt.find((x) => x.checked) ?? fmt[0];
  if (cur) cur.checked = true;
  const zk = $$(f, '[name=zhk]');
  if (zk.length && cur) {
    const ok = (x: HTMLInputElement) => !ALLOWED[cur.value] || !!x.parentElement!.matches(ALLOWED[cur.value]!);
    const z = zk.find((x) => x.checked);
    // прежний выбор человека → «Пока не решил» (офис, онлайн) → первый подходящий
    if (!z || !ok(z))
      (zk.find((x) => x.value === picked.get(f) && ok(x)) ?? zk.find((x) => !x.value && ok(x)) ?? zk.find(ok))!.checked = true;
  }
  const day = f.querySelector<HTMLInputElement>('[name=day]:checked');
  if (!h) return;
  const hs = h.pageHours();
  for (const s of $$(f, '[name=slot]')) {
    s.disabled = !!day && h.slotDate(+day.value, s.value, now, hs) !== h.slotDate(+day.value, undefined, now, hs);
    if (s.disabled) s.checked = false;
  }
}

/** Раскрытие «Выбрать формат и время»: даты у чипов, отметки по правилам; подпись зала D9 — до или после старта (D83) */
export function open(f: HTMLFormElement, h: H, now = Date.now()): void {
  const sr = (JSON.parse(f.dataset.json ?? '{}') as { sr?: string }).sr;
  if (sr) f.classList.toggle('lead--after', now >= Date.parse(`${sr}T00:00:00+03:00`));
  dayChips(f, h, now);
  fit(f, h, now);
}

/** Смена радио внутри «Выбрать формат и время»: ЖК, выбранный человеком, запоминаем — к нему вернёмся после «зала» */
export function change(f: HTMLFormElement, x: HTMLInputElement, h?: H): void {
  if (x.name === 'zhk') picked.set(f, x.value);
  fit(f, h);
}
