// Движок <lot-filter> выдачи T04, T05, T15, T16 (20 §20.8.2–20.8.4, D91, 60 §60.8.3; бюджет ≤ 5 КБ br вне islands/,
// D121). Состояние — FilterState (URL, replaceState), форма шторки — его вид (клон <template id="tpl-filters"> при
// первом открытии). Пока шторка открыта — только фасеты и счётчик; любое закрытие = «Показать» (D91 п. 2): выход
// шторки → yieldToMain → рендер → фокус на H2 «Найдено». Карточки — клон <template id="tpl-lot-tile"> + textContent.
import { load, yieldToMain, type Loaded } from './data';
import { counts, relax, type Counts } from '~/lib/catalog/facets';
import { ordered, select, state, type FilterState, type Group, type Range } from '~/lib/catalog/filter';
import {
  CARRY_KEY,
  activeGroups,
  carryQuery,
  clearGroup,
  fromQuery,
  fromSearch,
  groupText,
  leavePreset,
  search,
  type LandingRef,
} from '~/lib/catalog/url-state';
import { rowCard, type BadgeCtx, type Item } from '~/lib/catalog/view';
import type { ProjectId } from '~/types/catalog';

interface Config {
  t: 'T04' | 'T05' | 'T15' | 'T16';
  z: ProjectId | null;
  p: Partial<FilterState>;
  s: FilterState['sort'];
  pa: string;
  l: LandingRef[];
  q: Record<string, string>;
  fb: BadgeCtx['baseFinish'];
  rr: ProjectId[] | null;
  vi: Record<string, string>;
}

const PAGE = 24;
const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel) as T;
const flats = (n: number) => {
  const a = n % 10;
  const b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? 'квартира' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'квартиры' : 'квартир'}`;
};
const ids = (k: string) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? (v as string[]) : []);
  } catch {
    return new Set<string>();
  }
};
/** «15,5» → 15 500 000 (цена в млн) · «60» → 60; пусто и мусор — undefined */
const num = (v: string, k = 1) => {
  const x = Number(v.replace(/\s/g, '').replace(',', '.'));
  return v.trim() && Number.isFinite(x) && x >= 0 ? Math.round(x * k) : undefined;
};
const fmt = (n: number | undefined, k = 1) => (n === undefined ? '' : String(n / k).replace('.', ','));

export function start(root: HTMLElement) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Config;
  const ctx = { sort: cfg.s, preset: cfg.p };
  const path = location.pathname;
  const sheet = $<HTMLDialogElement>(root, 'dialog');
  const body = $(sheet, '.flt-sheet__body');
  const tplForm = $<HTMLTemplateElement>(root, '#tpl-filters');
  const tplLot = $<HTMLTemplateElement>(root, '#tpl-lot-tile');
  const list = $<HTMLOListElement>(root, '.cat-results');
  const quiz = list.querySelector('.cat-quiz');
  const sort = $<HTMLSelectElement>(root, '.flt-sort__sel');
  const applied = $(root, '.flt-applied');
  const more = $(root, '.cat-more');
  const empty = $(root, '.cat-empty');
  const error = $(root, '.flt-error');
  const found = $(root, '.flt-found');
  const live = $(sheet, '.flt-live');
  let form: HTMLFormElement | null = null;
  let data: Loaded | null = null;
  let shown = Math.max(PAGE, (history.state as { shown?: number } | null)?.shown ?? PAGE);
  let focusOn: string;
  let pushed = false;
  let isOpen = false;
  let timer = 0;
  let rendered = location.pathname + location.search;

  // ── Состояние: URL + перенос data-carry (sessionStorage) ──
  let s = fromSearch(location.search, ctx);
  try {
    const carry = sessionStorage.getItem(CARRY_KEY);
    if (carry) {
      sessionStorage.removeItem(CARRY_KEY);
      s = fromQuery(carryQuery(carry), s);
    }
  } catch {
    // без хранилища переноса нет
  }
  const ssr = !search(s, ctx); // состояние = SSR: выдачу не перерисовываем
  sort.value = s.sort;

  const scope = () => (data ? (cfg.z ? data.items.filter((it) => it.zhk === cfg.z) : data.items) : []);
  const pristine = () => !activeGroups(s, cfg.p).length && s.sort === cfg.s;
  const results = () => (data ? ordered(select(scope(), s, data.promos), pristine() ? cfg.rr : null, PAGE / 4) : []);
  const url = () => {
    const q = search(s, ctx);
    return q ? `${path}?${q}` : path;
  };
  const writeUrl = () => history.replaceState({ ...(history.state as object), shown }, '', url());

  // ── Форма — вид состояния ──
  const ensureForm = () => {
    if (!form) {
      body.prepend(tplForm.content.cloneNode(true));
      form = $<HTMLFormElement>(body, 'form');
      form.addEventListener('input', onInput);
      form.addEventListener('change', onInput);
      // Enter в поле цены — как «Показать»: закрыть шторку (close применит)
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        s = readForm();
        sheet.close();
      });
      writeForm();
      if (data) facets();
    }
    return form;
  };
  /** Группа флажка: имя `rooms[]` → `rooms` */
  const key = (i: HTMLInputElement) => i.name.replace('[]', '');
  const field = (name: string) => form?.elements.namedItem(name) as HTMLInputElement | null;
  const setRange = (name: string, r: Range, k = 1) => {
    const lo = field(`${name}-min`);
    const hi = field(`${name}-max`);
    if (lo) lo.value = fmt(r.min, k);
    if (hi) hi.value = fmt(r.max, k);
  };
  function writeForm() {
    if (!form) return;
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
    for (const i of form.querySelectorAll<HTMLInputElement>('input[type=checkbox]')) {
      if (i.name === 'euro') i.checked = s.euro;
      else if (i.name === 'status') i.checked = s.reserved;
      else i.checked = (on[key(i)] ?? []).map(String).includes(i.value);
    }
    setRange('price', s.price, 1e6);
    setRange('area', s.area);
    setRange('floor', s.floor);
  }
  const readRange = (name: string, k = 1): Range | null => {
    const lo = num(field(`${name}-min`)?.value ?? '', k);
    const hi = num(field(`${name}-max`)?.value ?? '', k);
    const bad = lo !== undefined && hi !== undefined && lo > hi;
    for (const x of [field(`${name}-min`), field(`${name}-max`)]) x?.setAttribute('aria-invalid', String(bad));
    form?.querySelector(`[id$="-${name}-err"]`)?.toggleAttribute('hidden', !bad);
    return bad ? null : { ...(lo !== undefined ? { min: lo } : {}), ...(hi !== undefined ? { max: hi } : {}) };
  };
  function readForm(): FilterState {
    const f = ensureForm();
    const vals = (name: string) => [...f.querySelectorAll<HTMLInputElement>(`input[name="${name}[]"]:checked`)].map((i) => i.value);
    const promo = vals('promo');
    const next = state({
      ...s,
      zhk: vals('zhk') as ProjectId[],
      korpus: vals('korpus').map(Number),
      rooms: vals('rooms').map(Number),
      euro: !!field('euro')?.checked,
      ready: vals('ready') as FilterState['ready'],
      finish: vals('finish') as FilterState['finish'],
      view: vals('view') as FilterState['view'],
      feat: vals('feat') as FilterState['feat'],
      notFirst: vals('etazh').includes('not-first'),
      notLast: vals('etazh').includes('not-last'),
      reserved: !!field('status')?.checked,
      promo: promo.find((p) => p !== s.promo) ?? promo[0] ?? null,
    });
    next.price = readRange('price', 1e6) ?? s.price;
    next.area = readRange('area') ?? s.area;
    next.floor = readRange('floor') ?? s.floor;
    return next;
  }

  // ── Фасеты и счётчики (шторка открыта — выдачу не трогаем) ──
  function facets(k: Counts | null = data ? counts(scope(), s, data.promos) : null) {
    if (!k) return;
    const text = `Показать ${flats(k.total)}`;
    $(sheet, '.flt-show__n').textContent = flats(k.total);
    clearTimeout(timer);
    timer = window.setTimeout(() => (live.textContent = text), 300);
    if (!form) return;
    for (const i of form.querySelectorAll<HTMLInputElement>('input[type=checkbox]')) {
      const flag = { euro: k.flags.euro, status: k.flags.reserved } as Record<string, number>;
      const g = key(i);
      const n =
        g === 'etazh'
          ? i.value === 'not-first'
            ? k.flags.notFirst
            : k.flags.notLast
          : (flag[g] ?? k.by[g as keyof Counts['by']]?.get(i.value) ?? 0);
      const zero = !n && !i.checked;
      i.parentElement?.classList.toggle('chip--zero', zero);
      if (zero) i.setAttribute('aria-disabled', 'true');
      else i.removeAttribute('aria-disabled');
      const c = i.parentElement?.querySelector('.chip__n');
      if (c) c.textContent = String(n);
    }
  }
  function onInput(e: Event) {
    const t = e.target as HTMLInputElement;
    // ноль фокусируется, но не выбирается (aria-disabled); акция — одна
    if (t.getAttribute('aria-disabled') === 'true' && t.checked) t.checked = false;
    s = readForm();
    if (t.name === 'promo[]' && t.checked) writeForm();
    if (data) facets();
  }

  // ── Выдача ──
  const card = (it: Item, fav: Set<string>, cmp: Set<string>) => {
    if (!data) throw new Error('catalog: нет данных');
    const { slots, badges } = rowCard(data.c, it, { baseFinish: cfg.fb });
    const li = tplLot.content.firstElementChild?.cloneNode(true) as HTMLLIElement;
    const art = li.firstElementChild as HTMLElement;
    art.dataset.lot = it.id;
    art.classList.add(`zhk--${it.zhk}`);
    for (const el of art.querySelectorAll<HTMLElement>('[data-slot]')) {
      const k = el.dataset.slot as keyof typeof slots | 'calc';
      if (k === 'plan') (el as HTMLImageElement).src = slots.plan;
      else if (k === 'href') (el as HTMLAnchorElement).href = slots.href;
      else if (k === 'calc') (el as HTMLAnchorElement).href = `${slots.href}#raschet`;
      else if (k === 'view') {
        el.querySelector('use')?.setAttribute('href', cfg.vi[slots.viewKind] ?? '');
        el.append(slots.view);
      } else el.textContent = slots[k];
    }
    $(art, '[data-price]').dataset.queue = cfg.q[it.id.slice(0, it.id.lastIndexOf('-'))] ?? '';
    const box = $(art, '.lot-card__badges');
    const proto = box.firstElementChild as HTMLElement;
    for (const b of badges) {
      const x = proto.cloneNode(true) as HTMLElement;
      if (b.kind !== 'warn') x.firstElementChild?.remove();
      if (b.kind !== 'neutral') x.classList.add(`badge--${b.kind}`);
      x.append(b.text);
      box.append(x);
    }
    proto.remove();
    if (!badges.length) box.remove();
    for (const b of art.querySelectorAll<HTMLButtonElement>('[data-act]')) {
      b.dataset.lot = it.id;
      b.setAttribute('aria-pressed', String((b.dataset.act === 'fav' ? fav : cmp).has(it.id)));
    }
    return li;
  };

  async function render(append = false) {
    const all = results();
    const n = all.length;
    if (!append) {
      // заход с ?: при n < 24 список держит высоту SSR до первого ввода (CLS 0, 20 §20.8.3)
      // (держит обёртка выдачи: место занимают «Пусто» с ослаблениями и «Показать ещё»)
      const box = list.parentElement as HTMLElement;
      box.style.minBlockSize = document.documentElement.classList.contains('q') && n < PAGE ? `${box.offsetHeight}px` : '';
      list.replaceChildren();
    }
    rendered = url();
    list.classList.add('is-live');
    const fav = ids('fav.v1');
    const cmp = ids('cmp.v1');
    const from = append ? list.querySelectorAll('.cat-results__li').length : 0;
    const to = Math.min(n, shown - (quiz && n > 8 ? 1 : 0)); // квиз — 9-я ячейка: карточек на одну меньше
    for (let k = from; k < to; k += PAGE) {
      if (k > from) await yieldToMain();
      const frag = document.createDocumentFragment();
      for (const it of all.slice(k, Math.min(to, k + PAGE))) frag.append(card(it, fav, cmp));
      list.append(frag);
    }
    if (quiz) {
      if (n > 8) list.children[8]?.before(quiz);
      else quiz.remove();
    }
    list.dataset.state = 'ready';
    document.documentElement.classList.remove('q');
    found.lastElementChild!.textContent = flats(n);
    more.hidden = n <= to;
    $(more, '.cat-more__n').textContent = `Показано ${to} из ${n}`;
    empty.hidden = n > 0;
    if (!n) emptyState();
    chips();
    writeUrl();
  }

  // ── «Применённые», полоса, «Пусто» ──
  // подпись значения — текст метки формы без счётчика (метка: <input> · текст · <span>n</span>)
  const labelOf = (name: string, value: string) => {
    const l = tplForm.content.querySelector(`input[name="${name}[]"][value="${value}"]`)?.parentElement;
    const t = l
      ? [...l.childNodes]
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent)
          .join('')
          .trim()
      : '';
    return t || value;
  };
  const text = (g: Group): string => {
    const own = groupText(s, g);
    if (own) return own;
    const v: Record<string, readonly (string | number)[]> = {
      zhk: s.zhk,
      korpus: s.korpus,
      ready: s.ready,
      finish: s.finish,
      view: s.view,
      promo: s.promo ? [s.promo] : [],
    };
    const name = g === 'feat' ? 'feat' : g;
    const values = g === 'feat' ? s.feat : (v[g] ?? []);
    return values.map((x) => labelOf(name, String(x))).join(', ');
  };
  const x = $<HTMLTemplateElement>(document, '#tpl-flt-x');
  function chips() {
    const groups = activeGroups(s, cfg.p);
    const ul = $(applied, 'ul');
    ul.replaceChildren(
      ...groups.map((g) => {
        const li = x.content.firstElementChild?.cloneNode(true) as HTMLElement;
        const b = $<HTMLButtonElement>(li, 'button');
        b.value = g;
        b.prepend(text(g));
        b.setAttribute('aria-label', `Убрать фильтр: ${text(g)}`);
        return li;
      }),
    );
    applied.hidden = !groups.length;
    for (const b of root.querySelectorAll<HTMLButtonElement>('.flt-bar__btn')) {
      const g = b.value as Group;
      if (b.value === 'far') b.setAttribute('aria-pressed', String(s.view.includes('far')));
      else {
        const on = g ? groups.includes(g) : groups.length > 0;
        b.classList.toggle('is-on', !!g && on);
        const n = b.querySelector<HTMLElement>('.flt-bar__n');
        // число выбранных значений группы (диапазон — 1); у «Все фильтры» — число групп
        const picked = (s as unknown as Record<string, unknown>)[g];
        if (n) {
          n.hidden = !on;
          n.textContent = String(!g ? groups.length : Array.isArray(picked) ? picked.length || 1 : 1);
        }
      }
    }
  }
  function emptyState() {
    if (!data) return;
    const ul = $(empty, 'ul');
    ul.replaceChildren(
      ...relax(scope(), s, data.promos, activeGroups(s, cfg.p)).map((r) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn--secondary btn--s';
        b.value = r.group;
        b.textContent = `Убрать «${text(r.group)}» → ${r.n}`;
        li.append(b);
        return li;
      }),
    );
    const cb = empty.querySelector<HTMLElement>('[value="callback"]');
    if (cb) cb.dataset.ctx = JSON.stringify({ label: `Подбор: ${activeGroups(s, cfg.p).map(text).join(', ')}` });
  }

  // ── Применить: пресет посадочной, рендер, фокус ──
  /** Куда уйти с посадочной при смене пресета (T05, T16); null — остаёмся */
  const away = () =>
    cfg.t === 'T05' || cfg.t === 'T16'
      ? leavePreset(s, { preset: cfg.p, parent: cfg.pa, landings: cfg.l, fam: data?.c.fam ?? 0, ctx: { sort: cfg.s } })
      : null;
  async function apply(focus = false) {
    const to = away();
    if (to) return location.assign(to);
    await yieldToMain();
    if (!data) return;
    if (url() !== rendered) {
      shown = PAGE;
      await render();
    }
    if (focus) {
      found.focus({ preventScroll: true });
      found.scrollIntoView({ block: 'start' });
    }
  }
  const reset = () => {
    s = state({ ...cfg.p, sort: s.sort });
    writeForm();
    facets();
  };

  // ── Шторка: открытие (pushState, фокус на легенду группы кнопки), любое закрытие = «Показать» ──
  const opened = () => {
    if (isOpen) return;
    isOpen = true;
    focusOn = (root as HTMLElement & { want?: string }).want ?? ''; // группа кнопки ловит оболочка (lot-filter.ts)
    ensureForm();
    writeForm();
    facets();
    if (!pushed) {
      history.pushState({ ...(history.state as object), sheet: 1 }, '', location.href);
      pushed = true;
    }
    const lg = focusOn ? form?.querySelector<HTMLElement>(`#cat-form-${focusOn}`) : null;
    (lg ?? $(sheet, 'h2')).focus();
    lg?.scrollIntoView({ block: 'start' });
    focusOn = '';
  };
  // toggle у <dialog> есть не везде — подстраховка кадром после клика по кнопке шторки
  sheet.addEventListener('toggle', (e) => (e as ToggleEvent).newState === 'open' && opened());
  root.ownerDocument.addEventListener('click', () => requestAnimationFrame(() => sheet.open && opened()));
  if (sheet.open) opened();
  sheet.addEventListener('close', () => {
    isOpen = false;
    const to = away();
    // уход с посадочной из записи шторки — replace: «назад» ведёт на посадочную, а не на её копию
    if (to && pushed) return location.replace(to);
    if (pushed) {
      pushed = false;
      history.back(); // запись шторки; URL выдачи вернёт popstate ниже
    }
    void apply(true);
  });
  addEventListener('popstate', () => {
    if (sheet.open) {
      pushed = false;
      sheet.close();
    } else writeUrl();
  });

  // ── Делегирование: сброс, «Ещё», чипы, ослабления, вид дальше 5 км, повтор, сортировка ──
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.classList.contains('flt-reset')) reset();
    else if (b.classList.contains('flt-applied__reset') || b.classList.contains('flt-reset-all')) {
      reset();
      void apply(true);
    } else if (b.classList.contains('cat-more__btn')) {
      shown += PAGE;
      void render(true);
    } else if (b.closest('.flt-applied__list, .cat-empty__relax')) {
      s = clearGroup(s, b.value as Group, cfg.p);
      writeForm();
      void apply(true);
    } else if (b.value === 'far' && !b.hasAttribute('commandfor')) {
      s = { ...s, view: s.view.includes('far') ? s.view.filter((v) => v !== 'far') : [...s.view, 'far'] };
      writeForm();
      void apply();
    } else if (b.classList.contains('flt-retry')) void boot(true);
  });
  sort.addEventListener('change', () => {
    s = { ...s, sort: sort.value as FilterState['sort'] };
    void apply();
  });

  // ── Данные: JSON сразу (остров будит ввод или html.q); сбой — строка ошибки, SSR остаётся (D91 п. 3) ──
  async function boot(again = false) {
    list.setAttribute('aria-busy', 'true');
    const skel = setTimeout(() => list.classList.add('is-wait'), 300); // скелетон — только при долгом ожидании
    try {
      data = await load(again);
      error.hidden = true;
      if (!ssr || again || shown > PAGE) await render();
      else {
        list.dataset.state = 'ready';
        chips();
      }
      facets();
    } catch {
      error.hidden = false;
      list.dataset.state = 'ready';
      document.documentElement.classList.remove('q');
      form?.querySelectorAll('input').forEach((i) => i.setAttribute('aria-disabled', 'true'));
    } finally {
      clearTimeout(skel);
      list.classList.remove('is-wait');
      list.removeAttribute('aria-busy');
    }
  }
  void boot();
}
