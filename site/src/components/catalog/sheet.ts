// Форма шторки #filters (20 §20.8.2, D91 п. 2): вид состояния движка — запись и чтение полей, фасеты «Студия · 14»
// (ноль — aria-disabled, фокусируется), «Показать {n}» и role=status (debounce 300). Форму из <template id="tpl-filters">
// обычно уже вставила оболочка; изменения до движка (touched) ложатся поверх состояния URL. Чанк — по открытию шторки.
import { counts, type Counts } from '~/lib/catalog/facets';
import { STEP, down, state, up, type FilterState, type Range } from '~/lib/catalog/filter';
import type { ProjectId } from '~/types/catalog';
import type { Ctx, Form } from './engine';
import { afterPaint } from './data';

/** «15,5» → 15 500 000 (цена в млн) · «45,5» → 45,5 (шаг грамматики — потом, readRange); пусто и мусор — undefined */
export const num = (v: string, k = 1) => {
  const x = Number(v.replace(/\s/g, '').replace(',', '.'));
  return v.trim() && Number.isFinite(x) && x >= 0 ? Math.round(x * k * 100) / 100 : undefined;
};
const fmt = (n: number | undefined, k = 1) => (n === undefined ? '' : String(n / k).replace('.', ','));
/** aria-disabled="true" — фокусируется, но не выбирается (ноль фасета, сбой JSON) */
export const off = (el: Element, on: boolean) => (on ? el.setAttribute('aria-disabled', 'true') : el.removeAttribute('aria-disabled'));

export function bind(c: Ctx): Form {
  const sheet = c.root.querySelector('dialog') as HTMLDialogElement;
  const body = sheet.querySelector('.flt-sheet__body') as HTMLElement;
  if (!body.querySelector('form')) body.prepend((c.root.querySelector('#tpl-filters') as HTMLTemplateElement).content.cloneNode(true));
  const form = body.querySelector('form') as HTMLFormElement;
  const live = sheet.querySelector('.flt-live') as HTMLElement;
  const showN = sheet.querySelector('.flt-show__n') as HTMLElement;
  const showW = sheet.querySelector('.flt-show__w') as HTMLElement | null;
  let timer = 0;
  let locked = false;

  /** Группа флажка: имя `rooms[]` → `rooms` */
  const key = (i: HTMLInputElement) => i.name.replace('[]', '');
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
  const boxes = () => form.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
  const setRange = (name: string, r: Range, k = 1) => {
    const lo = field(`${name}-min`);
    const hi = field(`${name}-max`);
    if (lo) lo.value = fmt(r.min, k);
    if (hi) hi.value = fmt(r.max, k);
  };

  function write() {
    const s = c.s;
    const on: Record<string, readonly (string | number)[]> = {
      zhk: s.zhk,
      korpus: s.korpus,
      rooms: s.rooms,
      ready: s.ready,
      finish: s.finish,
      view: s.view,
      feat: s.feat,
      promo: s.promo ? [s.promo] : [],
      etazh: [...(s.notFirst ? ['not-first'] : []), ...(s.notLast ? ['not-last'] : [])],
    };
    for (const i of boxes()) {
      if (i.name === 'euro') i.checked = s.euro;
      else if (i.name === 'status') i.checked = s.reserved;
      else i.checked = (on[key(i)] ?? []).map(String).includes(i.value);
    }
    setRange('price', s.price, 1e6);
    setRange('area', s.area);
    setRange('floor', s.floor);
    const sort = field('sort');
    if (sort) sort.value = s.sort;
  }
  /**
   * Диапазон «от–до» по шагу грамматики: «от» — вниз, «до» — вверх, как запишет URL — «Показать N» = «Найдено N»
   * после перехода (ревью r2 spec P2-1). Группу не трогали — как есть: точный пресет «до 18,75» не огрубляется и не
   * уводит с посадочной. «от» > «до» — ошибка у полей (aria-invalid + текст), значение группы не меняем
   */
  const readRange = (name: 'price' | 'area' | 'floor', k = 1): Range | null => {
    const a = field(`${name}-min`);
    const b = field(`${name}-max`);
    const cur = c.s[name];
    const raw = [num(a?.value ?? '', k), num(b?.value ?? '', k)] as const;
    const same = raw[0] === cur.min && raw[1] === cur.max;
    const lo = raw[0] === undefined || same ? raw[0] : down(raw[0], STEP[name]);
    const hi = raw[1] === undefined || same ? raw[1] : up(raw[1], STEP[name]);
    const bad = lo !== undefined && hi !== undefined && lo > hi;
    for (const x of [a, b]) x?.setAttribute('aria-invalid', String(bad));
    form.querySelector(`[id$="-${name}-err"]`)?.toggleAttribute('hidden', !bad);
    return bad ? null : { ...(lo !== undefined ? { min: lo } : {}), ...(hi !== undefined ? { max: hi } : {}) };
  };
  function read(): FilterState {
    const s = c.s;
    const vals = (name: string) => [...form.querySelectorAll<HTMLInputElement>(`input[name="${name}[]"]:checked`)].map((i) => i.value);
    const promo = vals('promo');
    const etazh = vals('etazh');
    const sort = field('sort')?.value as FilterState['sort'] | undefined;
    return {
      ...state({
        ...s,
        zhk: vals('zhk') as ProjectId[],
        korpus: vals('korpus').map(Number),
        rooms: vals('rooms').map(Number),
        euro: !!(field('euro') as HTMLInputElement | null)?.checked,
        ready: vals('ready') as FilterState['ready'],
        finish: vals('finish') as FilterState['finish'],
        view: vals('view') as FilterState['view'],
        feat: vals('feat') as FilterState['feat'],
        notFirst: etazh.includes('not-first'),
        notLast: etazh.includes('not-last'),
        reserved: !!(field('status') as HTMLInputElement | null)?.checked,
        // акция — одна: новая отметка вытесняет прежнюю
        promo: promo.find((p) => p !== s.promo) ?? promo[0] ?? null,
        sort: sort || s.sort,
      }),
      price: readRange('price', 1e6) ?? s.price,
      area: readRange('area') ?? s.area,
      floor: readRange('floor') ?? s.floor,
    };
  }

  // ── Фасеты и счётчики (шторка открыта — выдачу не трогаем) ──
  function facets(k: Counts | null = c.data ? counts(c.scope(), c.s, c.data.promos) : null) {
    if (!k) return;
    const flats = c.flats(k.total);
    const text = `Показать ${flats}`;
    // «Показать 236» + «квартир» отдельно: < 390 слово только для чтения с экрана (одна строка на 320)
    showN.textContent = String(k.total);
    if (showW) showW.textContent = flats.slice(String(k.total).length + 1);
    clearTimeout(timer);
    timer = window.setTimeout(() => (live.textContent = text), 300);
    const flag: Record<string, number> = {
      euro: k.flags.euro,
      status: k.flags.reserved,
      'not-first': k.flags.notFirst,
      'not-last': k.flags.notLast,
    };
    for (const i of boxes()) {
      const g = key(i);
      const n = flag[i.name === 'etazh[]' ? i.value : g] ?? k.by[g as keyof Counts['by']]?.get(i.value) ?? 0;
      const zero = !n && !i.checked;
      i.parentElement?.classList.toggle('chip--zero', zero);
      off(i, zero || locked);
      const x = i.parentElement?.querySelector('.chip__n');
      if (x) x.textContent = String(n);
    }
  }
  function onInput(e: Event) {
    const t = e.target as HTMLInputElement;
    // ноль и сбой JSON фокусируются, но не выбираются (aria-disabled); акция — одна
    if (t.getAttribute('aria-disabled') === 'true' && t.checked) t.checked = false;
    c.s = read();
    if (t.name === 'promo[]' && t.checked) write();
    facets();
    c.warm();
  }
  form.addEventListener('input', onInput);
  form.addEventListener('change', (e) => {
    onInput(e);
    // поле диапазона — округлённое значение состояния (его и запишет URL): «45,5» в «от площади» → «45»
    const t = e.target as HTMLInputElement;
    const g = /^(price|area|floor)-(?:min|max)$/.exec(t.name)?.[1] as 'price' | 'area' | 'floor' | undefined;
    if (g && t.getAttribute('aria-invalid') !== 'true') setRange(g, c.s[g], g === 'price' ? 1e6 : 1);
  });
  // «Показать» и Enter в поле цены — закрыть шторку (close применит). close() модального <dialog> — пересчёт стиля всей
  // страницы (снимается inert, 22–29 мс под CPU × 4): кадром после нажатия, а не в нём (LoAF ≤ 50, ревью r3 perf P1-2)
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    c.s = read();
    void afterPaint().then(() => sheet.close());
  });

  // состояние URL → форма, затем ввод до движка поверх (оболочка держала touched)
  write();
  for (const [el, v] of c.root.touched) {
    if (!form.contains(el)) continue;
    if (typeof v === 'boolean') (el as HTMLInputElement).checked = v;
    else el.value = v;
  }
  if (c.root.touched.size) c.s = read();
  return {
    write,
    read,
    facets,
    lock(on) {
      locked = on;
      for (const i of boxes()) off(i, on || i.parentElement?.classList.contains('chip--zero') === true);
    },
  };
}
