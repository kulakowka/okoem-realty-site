// Движок <lot-filter> выдачи T04, T05, T15, T16 (20 §20.8.2–20.8.4, D91, 60 §60.8.3; вне islands/, D121). Ядро —
// состояние (FilterState ↔ URL, replaceState), данные и порядок выдачи; вид — по сценарию, отдельными чанками:
// render.ts (карточки, «Применённые», «Пусто», Dz) — при первой перерисовке или «Показать ещё», sheet.ts (форма и
// фасеты) — при открытии шторки, desk.ts (поповеры и sticky-сводка) — только ≥ 64em, url-state (query ↔ состояние,
// пресеты, «Применённые») — когда состояние уходит от SSR или заход с ?. Так «открыть шторку» не тянет слоты карточек
// и URL, а «Показать ещё» в состоянии SSR и вовсе обходится без движка (more.ts) — §7.3 Ж: ≤ 8 КБ на сценарий.
// Любое закрытие шторки = «Показать» (D91 п. 2): выход шторки → yieldToMain → рендер → фокус на H2 «Найдено».
import { afterPaint, load, yieldToMain, type Loaded } from './data';
import { ordered, select, state, type FilterState, type Group } from '~/lib/catalog/filter';
import type { LandingRef } from '~/lib/catalog/url-state';
import type { Item } from '~/lib/catalog/view';
import type { ProjectId } from '~/types/catalog';
import type { CardCfg } from './cards';
import type { LotFilter } from './islands/lot-filter';

export interface Config extends CardCfg {
  t: 'T04' | 'T05' | 'T15' | 'T16';
  z: ProjectId | null;
  /** Пресет посадочной */
  p: Partial<FilterState>;
  /** Сортировка страницы по умолчанию */
  s: FilterState['sort'];
  /** Родитель посадочной (T04 / T15) */
  pa: string;
  /** Опубликованные посадочные области с пресетами — уход с пресета */
  l: LandingRef[];
  /** Круг ЖК T15 — сортировка «По проектам» (D91 п. 4, D139 п. 2) */
  rr: ProjectId[] | null;
  /** Порядок SSR-выдачи (индексы строк JSON) — «Показать ещё» без движка (more.ts) */
  o: number[];
  /** URL catalog.json (оболочка) */
  j: string;
}
type Url = typeof import('./url');

/** Форма шторки (sheet.ts) */
export interface Form {
  write(): void;
  read(): FilterState;
  facets(): void;
  /** Ошибка JSON: чипы aria-disabled, строка ошибки в шторке */
  lock(on: boolean): void;
}

/** Состояние движка — общее для render, sheet и desk */
export interface Ctx {
  root: LotFilter;
  cfg: Config;
  data: Loaded | null;
  s: FilterState;
  /** Показано карточек («Показать ещё 24», history.state) */
  shown: number;
  /** URL отрисованной выдачи (SSR — чистый путь) */
  rendered: string;
  form: Form | null;
  /** url-state, когда загружен (до того состояние = SSR) */
  u: Url | null;
  flats(n: number): string;
  scope(): Item[];
  results(): Item[];
  url(): string;
  writeUrl(): void;
  apply(focus?: boolean): Promise<void>;
  /** Состояние = пресет страницы (без своих фильтров) */
  pristine(): boolean;
  param(name: string, value: unknown): void;
  /** Первый ввод в шторке: url-state и карточки — заранее, «Показать» потом ждёт только вид */
  warm(): void;
}

export const PAGE = 24;
const FLATS = ['квартира', 'квартиры', 'квартир'] as const;
const HOUSES = ['таунхаус', 'таунхауса', 'таунхаусов'] as const;
/**
 * Форма слова к целому n — правила русского языка браузера (= pluralForm() core на целых, тест engine.test): без чанка
 * plural, который движок делил бы с квизом convert
 */
const PR = new Intl.PluralRules('ru');
export const plural = (n: number, forms: readonly [string, string, string]) =>
  forms[({ one: 0, few: 1 } as Record<string, number>)[PR.select(n)] ?? 2];
/** «Показано» из history.state (возврат «лот → назад», bfcache): не меньше страницы */
export const shownOf = (st: unknown) => Math.max(PAGE, Number((st as { shown?: unknown } | null)?.shown) || PAGE);

export function start(root: LotFilter) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Config;
  const pc = { sort: cfg.s, preset: cfg.p };
  const path = location.pathname;
  const sheet = root.querySelector('dialog') as HTMLDialogElement;
  const list = root.querySelector('.cat-results') as HTMLOListElement;
  const sort = root.querySelector('.flt-sort__sel') as HTMLSelectElement;
  const found = root.querySelector('.flt-found') as HTMLElement;
  const forms = cfg.p.kind === 'townhouse' ? HOUSES : FLATS;
  let render: Promise<typeof import('./render')> | undefined;
  let sheetMod: Promise<typeof import('./sheet')> | undefined;
  let urlMod: Promise<Url> | undefined;
  const view = () => (render ??= import('./render'));
  // вид — всегда с url-state: «Применённые», URL и пресет нужны каждой перерисовке
  // auto — перерисовка без ввода (boot): строки Dz hero не снимаются, сдвиг без ввода — CLS (render.ts)
  const draw = (append = false, auto = false) => Promise.all([view(), url()]).then(([m]) => m.render(c, append, auto));
  /** url-state: до первого ухода от SSR (или захода с ?) не нужен — его нет и в «открыть шторку» */
  // import() — отдельным выражением, без .then на нём: иначе Vite оборачивает всю цепочку и no-preload-helper core
  // её не снимает — в чанк попадает __vitePreload из L1 (ломается встраивание boot)
  const loadUrl = () => import('./url');
  const loadCards = () => import('./cards');
  const url = () => (urlMod ??= loadUrl().then((m) => (c.u = m)));

  const c: Ctx = {
    root,
    cfg,
    data: null,
    s: state({ ...cfg.p, sort: cfg.s }),
    shown: shownOf(history.state),
    rendered: path,
    form: null,
    u: null,
    flats: (n) => `${n} ${plural(n, forms)}`,
    scope: () => (c.data ? (cfg.z ? c.data.items.filter((it) => it.zhk === cfg.z) : c.data.items) : []),
    // «По проектам» — круг ЖК только без фильтров (D139 п. 2); с фильтрами — по цене (D91 п. 4, ревью сайта r1
    // functional P2-2): proj сортирует ценой, подпись select ставит оболочка (lot-filter.ts)
    results: () =>
      c.data ? ordered(select(c.scope(), c.s, c.data.promos), c.s.sort === 'proj' && c.pristine() ? cfg.rr : null, PAGE / 4) : [],
    url: () => {
      const q = c.u?.search(c.s, pc);
      return q ? `${path}?${q}` : path;
    },
    writeUrl: () => history.replaceState({ ...(history.state as object), shown: c.shown }, '', c.url()),
    apply,
    pristine: () => !c.u || (!c.u.activeGroups(c.s, cfg.p).length && c.s.sort === cfg.s),
    param: (name, value) => document.dispatchEvent(new CustomEvent('param', { detail: { name, value } })), // 80 §80.14
    // карточки (слоты и маршруты) — с первым вводом, а не с «Показать»: шаги намерения ≤ 8 КБ каждый (§7.3 Ж) и
    // «Показать» ждёт только вид выдачи
    warm: () => {
      void url();
      void loadCards();
    },
  };
  // состояние из URL: перенос фильтра ссылкой (data-carry) frame core пишет в query — заход с «?» (html.q). Query против
  // пресета посадочной (/kvartiry/2-komnatnye/?rooms=3) — на посадочную нового значения, как при смене пресета вводом:
  // H1 «2-комнатные» над трёхкомнатными не показываем (20 §20.8.3, ревью r3 spec P2-5)
  let leaving = false; // уход на посадочную: выдачу не перерисовываем
  const fromUrl = location.search
    ? url().then((u) => {
        c.s = u.fromSearch(location.search, pc);
        const to = away();
        if (to) {
          leaving = true;
          return location.replace(to);
        }
        c.form?.write();
      })
    : null;
  // поля, изменённые до движка (оболочка держит touched): сортировка — в состояние, форма — в sheet.ts
  const early = root.touched.get(sort);
  if (typeof early === 'string') {
    c.s = { ...c.s, sort: early as FilterState['sort'] };
    void url();
  }
  sort.value = c.s.sort;
  // выдача будет перерисована (заход с ?, возврат «Показано», ввод до движка) — вид грузим вместе с данными
  if (fromUrl || c.shown > PAGE || root.touched.size) void view();

  // ── Применить: пресет посадочной, рендер, фокус ──
  /** Куда уйти с посадочной при смене пресета (T05, T16); null — остаёмся */
  const away = () =>
    c.u && (cfg.t === 'T05' || cfg.t === 'T16')
      ? c.u.leavePreset(c.s, { preset: cfg.p, parent: cfg.pa, landings: cfg.l, ctx: { sort: cfg.s } })
      : null;
  async function apply(focus = false) {
    void view();
    await url();
    const to = away();
    if (to) {
      c.param('preset_change', { from: path, to });
      return location.assign(to);
    }
    await yieldToMain();
    if (!c.data) return; // данные придут — boot() перерисует по URL
    if (c.url() !== c.rendered) {
      c.shown = PAGE;
      await draw();
      c.param('catalog_filter', { q: c.u?.search(c.s, pc) });
    }
    if (focus) {
      // фокус и прокрутка — кадром после отрисовки выдачи: раскладку новых карточек уже посчитал кадр, а не
      // принудительное чтение в нём же (LoAF «Показать N» 60–70 → два кадра, ревью r3 perf P1-2)
      await afterPaint();
      found.focus({ preventScroll: true });
      found.scrollIntoView({ block: 'start' });
    }
  }

  // ── Шторка: форма и фасеты (sheet.ts), запись шторки в истории; любое закрытие = «Показать» ──
  let pushed = false;
  let closing = false; // шторка закрывается: «назад» по её записи — URL пишет apply() после кадра закрытия
  /** Форма — при первом открытии (bind: состояние → поля → ввод до движка); дальше — запись состояния */
  let failed = false; // сбой JSON: чипы формы aria-disabled — и если форма появилась после сбоя
  const bindForm = () =>
    (sheetMod ??= import('./sheet')).then((m) => {
      if (c.form) c.form.write();
      else c.form = m.bind(c);
      lock(failed); // и строка ошибки шторки — она пришла с формой
      return c.form;
    });
  // запись состояния в форму и фасеты — кадром после вставки формы оболочкой (LoAF ≤ 50, ревью r2 perf P1-1): кадр
  // вычисления модулей движка, кадр формы и кадр записи — разные
  const formIn = () =>
    sheet.querySelector('form')
      ? Promise.resolve()
      : new Promise<void>((r) => root.addEventListener('lot-filter:form', () => r(), { once: true }));
  const opened = () => {
    if (!sheet.open || !sheet.matches(':modal')) return;
    void formIn()
      .then(afterPaint)
      .then(bindForm)
      .then((f) => f.facets());
    if (!pushed) {
      history.pushState({ ...(history.state as object), sheet: 1 }, '', location.href);
      pushed = true;
    }
  };
  sheet.addEventListener('toggle', opened);
  document.addEventListener('click', () => requestAnimationFrame(opened));
  opened();
  // поля изменили до движка, а шторку уже закрыли («Показать» раньше движка) — применить
  if (!sheet.open && [...root.touched.keys()].some((el) => sheet.contains(el))) void bindForm().then(() => apply());
  sheet.addEventListener('close', async () => {
    if (!pushed) return void apply(); // поповер ≥ 64em закрыт — применено по ходу
    void view();
    await url();
    const to = away();
    // уход с посадочной из записи шторки — replace: «назад» ведёт на посадочную, а не на её копию
    if (to) return location.replace(to);
    pushed = false;
    // «назад» по записи шторки браузер завершает возвратом прокрутки к месту открытия — фокус и прокрутка к «Найдено»
    // после неё, иначе страница уезжала обратно наверх (D91 п. 2); popstate может не прийти — страховка 400 мс
    const popped = new Promise<void>((r) => {
      addEventListener('popstate', () => r(), { once: true });
      setTimeout(r, 400);
    });
    closing = true;
    history.back(); // запись шторки; URL выдачи запишет перерисовка (render.ts), а не popstate ниже
    await popped;
    closing = false;
    // кадр закрытия (снятие inert — пересчёт стиля всей страницы) — без перерисовки выдачи и без replaceState: запись
    // URL в нём же принудительно считала раскладку (18–20 мс), и кадр «Показать N» выходил за 50 мс (LoAF show-n 67,
    // интеграция r1); выдача и URL — задачей следующего кадра, раскладка к ней уже посчитана
    await afterPaint();
    void apply(true);
  });
  addEventListener('popstate', () => {
    if (sheet.open && pushed) {
      pushed = false;
      sheet.close();
    } else if (!closing) c.writeUrl(); // поповер ≥ 64em (desk.ts) и «назад» пользователя — URL выдачи
  });

  // ── Делегирование: сброс, «Ещё», чипы «Применённые», ослабления, вид дальше 5 км, повтор ──
  const reset = () => {
    c.s = state({ ...cfg.p, sort: c.s.sort });
    c.form?.write();
    c.form?.facets();
  };
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.classList.contains('flt-reset')) reset();
    else if (b.matches('.flt-applied__reset, .flt-reset-all')) {
      reset();
      void apply(true);
    } else if (b.classList.contains('cat-more__btn')) {
      c.shown += PAGE;
      void draw(true);
    } else if (b.closest('.flt-applied__list, .cat-empty__relax') && c.u) {
      c.s = c.u.clearGroup(c.s, b.value as Group, cfg.p);
      c.form?.write();
      void apply(true);
    } else if (b.classList.contains('flt-bar__far')) {
      const v = c.s.view;
      c.s = { ...c.s, view: v.includes('far') ? v.filter((x) => x !== 'far') : [...v, 'far'] };
      c.form?.write();
      void apply();
    } else if (b.classList.contains('flt-retry')) void boot(true);
  });
  sort.addEventListener('change', () => {
    c.s = { ...c.s, sort: sort.value as FilterState['sort'] };
    void apply();
  });
  // ≥ 64em — поповеры групп и sticky-сводка (desk.ts): чанк — по первому клику группы или когда полоса ушла из окна
  // (сводке пора показаться), а не при старте — заход с «?» на десктопе его не тянет (ревью r2 perf P0-1)
  if (matchMedia('(width >= 64em)').matches) {
    const loadDesk = () => import('./desk');
    let desk: Promise<void> | undefined;
    const deskUp = () => (desk ??= loadDesk().then((m) => m.start(c)));
    root.pop = (g, b) =>
      void deskUp().then(
        () => root.pop?.(g, b), // start() поставил свой поповер
        () => sheet.showModal(),
      );
    const io = new IntersectionObserver(([e]) => {
      if (e && !e.isIntersecting) {
        io.disconnect();
        void deskUp();
      }
    });
    io.observe(root.querySelector('.flt-bar') as HTMLElement);
  }

  // ── Данные: сбой — строка ошибки (и в шторке), кнопки полосы и чипы aria-disabled, SSR остаётся (D91 п. 3) ──
  const ready = () => {
    list.dataset.state = 'ready';
    document.documentElement.classList.remove('q');
  };
  // строка ошибки — и в шторке (20 §20.8.4): тот же текст D91 п. 3 приходит с формой (<template id="tpl-filters">) и
  // липнет к низу тела над «Сбросить · Показать» — видна при любой прокрутке (ревью r1 design P2-1); закрытая шторка
  // её не показывает. Узлов в DOM до первого открытия нет (бюджет 1 400 §6.1)
  const lock = (on: boolean) => {
    failed = on;
    for (const x of root.querySelectorAll<HTMLElement>('.flt-error')) x.hidden = !on;
    for (const b of root.querySelectorAll('.flt-bar__btn'))
      on ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled');
    c.form?.lock(on);
  };
  async function boot(again = false) {
    list.setAttribute('aria-busy', 'true');
    const skel = setTimeout(() => list.classList.add('is-wait'), 300); // скелетон — только при долгом ожидании
    try {
      c.data = await load(again, root.res);
      await fromUrl;
      if (leaving) return;
      if (urlMod) await urlMod; // ввод до данных (сортировка, шторка) уже в c.s — сравнить URL можно только с url-state
      lock(false);
      // SSR-выдача уже та (в т. ч. после «Ещё» без движка) — не перерисовываем
      const n = c.results().length;
      const want = Math.min(n, c.shown - (list.querySelector('.cat-quiz') && n > 8 ? 1 : 0));
      if (again || c.url() !== c.rendered || list.querySelectorAll('.cat-results__li').length < want)
        await draw(false, !again && !root.touched.size);
      else ready();
      c.form?.facets();
    } catch {
      ready();
      lock(true);
    } finally {
      clearTimeout(skel);
      list.classList.remove('is-wait');
      list.removeAttribute('aria-busy');
    }
  }
  void boot();
}
