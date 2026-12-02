// Вид выдачи <lot-filter> (20 §20.8.1–20.8.4): карточки (клон <template id="tpl-lot-tile">, ≤ 24 за кадр), квиз —
// 9-я ячейка, «Найдено {n}», «Показано {k} из {n}», «Применённые», полоса (группа задана — инверсия и счётчик, пресет
// посадочной тоже), «Пусто» с ослаблениями, строки Dz по очередям выдачи (движок только удаляет строки, 20 §20.8.3).
// Перерисовка без ввода (заход с ?, возврат «Показано») строки Dz не трогает: Dz SSR — все очереди пресета, текст =
// zhkText(data-queues), а лишний застройщик — избыток раскрытия, не нарушение (70 §70.3.6 «⊇»); сдвиг hero без ввода
// был бы CLS, а удержание высоты давало дыру в hero (ревью r3 design P1-1). Строки снимает первый ввод. Пока открыт
// поповер или шторка, строки Dz не трогаем — полоса с поповером не уезжает из-под пальца (ревью r2 design P1-2), их
// снимает закрытие. Раскладку перерисовка читает только на заходе с ? и до первой записи в DOM (ревью r3 perf P1-2).
// Чанк — с первой перерисовкой или «Показать ещё».
import { afterPaint } from './data';
import { relax } from '~/lib/catalog/filter';
import { cardNode } from './cards';
import { focusFirst, pressedIds } from './pressed';
import { buildingOf, finishMask, type Item } from '~/lib/catalog/view';
import { barCount, label, priceFrom, type BarGroup } from './chips';
import type { Ctx } from './engine';

const PAGE = 24;
let quiz: Element | null | undefined; // 9-я ячейка (T15, T16): узел переживает перерисовки
let held = true; // заход с ?: обёртка держит высоту SSR до первого ввода (CLS 0)
let seq = 0; // перерисовка по кадрам: новый ввод до её конца — прежняя дальше не пишет

/** auto — перерисовка без ввода пользователя (boot движка): строки Dz остаются как в SSR */
export async function render(c: Ctx, append = false, auto = false) {
  if (!c.data) return;
  const root = c.root;
  const list = root.querySelector('.cat-results') as HTMLOListElement;
  const box = list.parentElement as HTMLElement;
  const all = c.results();
  const n = all.length;
  quiz ??= list.querySelector('.cat-quiz');
  const q = document.documentElement.classList.contains('q');
  // чтения раскладки — до первой записи и только там, где нужны: высота SSR — заход с ? до первого ввода, позиция —
  // возврат без bfcache («Показано» больше страницы); остальные перерисовки («Показать N», ввод) раскладку не читают
  const hold = !append && q && held;
  const ssrH = hold ? box.offsetHeight : 0;
  // факты hero T15q пишет первая же перерисовка (ревью сайта r1 functional P2-1): высота строки SSR — до первого ввода,
  // иначе «627 в продаже: …» в две строки → «110 квартир …» в одну сдвигали всё ниже (CLS 0, 20 §20.8.3)
  const fp = document.querySelector<HTMLElement>('.cat-hero__facts');
  if (hold && fp) fp.style.minBlockSize = `${fp.offsetHeight}px`;
  // возврат без bfcache на заходе с «?»: позиция до дорисовки (чанк more — только на этом пути)
  const back = auto && c.shown > PAGE ? await import('./more') : null;
  const before = back?.markY();
  c.rendered = c.url();
  // URL — до записи в DOM: replaceState после неё — принудительная раскладка 18–20 мс в кадре (ревью final perf P2-1)
  c.writeUrl();
  if (!append) list.replaceChildren();
  const tpl = root.querySelector('#tpl-lot-tile') as HTMLTemplateElement;
  const pressed = pressedIds();
  const fm = finishMask(c.s.finish); // «Отделка — опция» у лотов, попавших в выдачу опцией
  const from = append ? list.querySelectorAll('.cat-results__li').length : 0;
  const to = Math.min(n, c.shown - (quiz && n > 8 ? 1 : 0)); // квиз — 9-я ячейка: карточек на одну меньше
  // выдача по вводу («Показать N», чипы, сортировка) — по 8 карточек за кадр, «Ещё» и возврат — по 24: вставка ссылок
  // будит document rules speculationrules core, и Chrome микрозадачей считает стиль и раскладку всей страницы (≈ 860
  // элементов, 20–25 мс под CPU × 4) — с 24 карточками кадр «Показать» выходил за 50 (LoAF show-n 52–57, интеграция r1)
  const step = append || auto ? PAGE : 8;
  const g = ++seq;
  for (let k = from; k < to; k += step) {
    if (k > from) await afterPaint(); // часть за кадр (не yieldToMain: продолжение успевало до отрисовки)
    if (g !== seq) return;
    const frag = document.createDocumentFragment();
    for (const it of all.slice(k, Math.min(to, k + step))) {
      const li = cardNode(tpl, c.data.c, it, c.cfg, pressed, fm);
      if (!auto) li.classList.add('is-in'); // fade — только карточкам по вводу (40 §40.7.1)
      frag.append(li);
    }
    list.append(frag);
  }
  if (quiz) {
    if (n > 8) list.children[8]?.before(quiz);
    else quiz.remove();
  }
  // квиз с контекстом ЖК, если фильтр выбрал один (ящик convert: Z = 1 в оценке)
  for (const b of root.querySelectorAll<HTMLElement>('.cat-quiz [commandfor="quiz"]'))
    if (c.s.zhk.length === 1) b.dataset.ctx = JSON.stringify({ zhk: c.s.zhk[0] });
    else delete b.dataset.ctx;
  list.dataset.state = 'ready';
  document.documentElement.classList.remove('q');
  (root.querySelector('.flt-found__n') as HTMLElement).textContent = c.flats(n);
  (root.querySelector('.flt-sort__sel') as HTMLSelectElement).value = c.s.sort;
  const more = root.querySelector('.cat-more') as HTMLElement;
  more.hidden = n <= to;
  (more.querySelector('.cat-more__n') as HTMLElement).textContent = `Показано ${to} из ${n}`;
  const empty = root.querySelector<HTMLElement>('.cat-empty');
  if (empty) empty.hidden = n > 0;
  if (!n) {
    emptyState(c);
    c.param('empty_result', { q: c.url() });
  }
  chips(c, auto);
  dz(c, auto, all);
  // высота: заход с ? (T15q) — низ выдачи не выше низа окна, пока не было ввода: блоки под ней остаются за краем
  // экрана, а сдвиг вне вьюпорта в CLS не идёт; не больше SSR и без экрана пустоты под «Пусто» (ревью r1 design P2-2);
  // дальше — по содержимому (20 §20.8.3)
  if (hold) {
    const h = box.offsetHeight;
    const fold = innerHeight - box.getBoundingClientRect().top;
    if (h < ssrH && h < fold) box.style.minBlockSize = `${Math.min(ssrH, Math.ceil(fold))}px`;
    else held = false;
  } else if (!append && !q) {
    held = false;
    box.style.minBlockSize = '';
    if (fp) fp.style.minBlockSize = '';
  }
  // «Показано» больше страницы — позиция перед уходом; возврат без bfcache (заход с «?») — позиция после дорисовки
  if (c.shown > PAGE) void import('./more').then((m) => m.keepY());
  if (back && before) back.restoreY(before);
  // «Показать ещё»: фокус — на первую новую карточку (кнопка уехала на 24 карточки вниз, 2.4.3), «Показано k из n» —
  // живая область (ревью r2 design P2-7)
  if (append && !auto) focusFirst(list, from);
  root.dispatchEvent(new Event('lot-filter:render'));
}

// ── «Применённые», полоса, «Пусто» ──
/** auto (без ввода, T15q): инверсия кнопок полосы и чипы — без перехода, в 1Э анимаций без ввода нет (D98 п. 4) */
function chips(c: Ctx, auto = false) {
  const root = c.root;
  if (auto) {
    root.classList.add('is-still');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-still')));
  }
  const groups = c.u?.activeGroups(c.s, c.cfg.p) ?? [];
  const applied = root.querySelector('.flt-applied') as HTMLElement;
  const x = root.querySelector('#tpl-flt-x') as HTMLTemplateElement;
  (applied.querySelector('ul') as HTMLElement).replaceChildren(
    ...groups.map((g) => {
      const li = x.content.firstElementChild?.cloneNode(true) as HTMLElement;
      const b = li.querySelector('button') as HTMLButtonElement;
      const t = label(c, g);
      b.value = g;
      b.prepend(t);
      b.setAttribute('aria-label', `Убрать фильтр: ${t}`);
      return li;
    }),
  );
  applied.hidden = !groups.length;
  for (const b of root.querySelectorAll<HTMLButtonElement>('.flt-bar__btn')) {
    const g = b.value;
    if (g === 'far') b.setAttribute('aria-pressed', String(c.s.view.includes('far')));
    else if (g) {
      // задана своим фильтром или пресетом посадочной (20 §20.8.3) — инверсия и число значений (диапазон — 1)
      const k = barCount(c.s, g as BarGroup);
      b.classList.toggle('is-on', k > 0);
      let n = b.querySelector<HTMLElement>('.flt-bar__n');
      if (k && !n) b.append((n = Object.assign(document.createElement('span'), { className: 'flt-bar__n' })));
      if (n) {
        n.hidden = !k;
        n.textContent = String(k);
      }
    }
  }
  // «Ещё · {n}», «Фильтры · {n}» бара, сортировка и «Ещё 2 таунхауса» — по чипам «Применённые»: пишет оболочка по
  // событию lot-filter:render (граф движка — у потолка D127)
}

/** Блок «Пусто» — из <template id="tpl-cat-empty"> при первой пустой выдаче, перед «Показать ещё» */
function emptyBox(root: Element): HTMLElement {
  let box = root.querySelector<HTMLElement>('.cat-empty');
  if (!box) {
    const tpl = root.querySelector('#tpl-cat-empty') as HTMLTemplateElement;
    root.querySelector('.cat-more')?.before(tpl.content.cloneNode(true));
    box = root.querySelector('.cat-empty') as HTMLElement;
  }
  box.hidden = false;
  return box;
}

function emptyState(c: Ctx) {
  const data = c.data;
  if (!data) return;
  const empty = emptyBox(c.root);
  const active = c.u?.activeGroups(c.s, c.cfg.p) ?? [];
  const tips = relax(c.scope(), c.s, data.promos, active);
  (empty.querySelector('ul') as HTMLElement).replaceChildren(
    ...tips.map((r) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip cat-empty__chip';
      b.value = r.group;
      b.textContent = `Убрать «${label(c, r.group)}» → ${r.n}`;
      li.append(b);
      return li;
    }),
  );
  // подсказка — SSR шаблона: «Уберите один из фильтров:» над ослаблениями, без них — «Сбросьте фильтры…» (CSS :empty)
  const cb = empty.querySelector<HTMLElement>('[value="callback"]');
  if (cb) cb.dataset.ctx = JSON.stringify({ label: `Подбор: ${active.map((g) => label(c, g)).join(', ')}` });
}

let dzLater = false;
/**
 * Факты hero — по выдаче сразу, и без ввода (T15q), и при открытом поповере; строки Dz HeroUi — только очередей
 * выдачи; пустая выдача — все строки пресета (цены hero остаются). auto (без ввода) — строки SSR до первого ввода: их
 * снятие без ввода — сдвиг всего ниже (CLS, 20 §20.8.3), а Dz с избытком законен (70 §70.3.6 «⊇»); открыт поповер или
 * шторка — после закрытия. Раскладку не читает; Dz из одной строки (T04, T05 — один ЖК) не трогает
 */
function dz(c: Ctx, auto: boolean, all: readonly Item[] = c.results()) {
  const live = new Set(all.map((it) => c.cfg.q[buildingOf(it.id)] ?? ''));
  facts(c, all, [...live].join(' '));
  const p = document.querySelector<HTMLElement>('.cat-hero [data-disclaimer="zhk"]');
  // строк нет (T04, T05 — один ЖК): чанк dz-live не нужен; <template> строк за абзацем — только у Dz со строками
  if (!p || auto || !(p.nextElementSibling instanceof HTMLTemplateElement)) return;
  const sheet = c.root.querySelector('dialog') as HTMLDialogElement;
  if (sheet.open) {
    if (!dzLater) {
      dzLater = true;
      sheet.addEventListener(
        'close',
        () => {
          dzLater = false;
          dz(c, false);
        },
        { once: true },
      );
    }
    return;
  }
  // чанк строк Dz — с первым вводом: заход с ? (T15q) их не снимает и его не грузит. ≥ 64em поповер применяет сразу —
  // строки снимает первая прокрутка: полоса не уезжает из-под курсора, сдвиг над видимым гасит якорь прокрутки (ревью
  // final design P2-1); до того Dz — с избытком (70 §70.3.6 «⊇»)
  const go = () => void import('./dz-live').then((m) => m.pruneDz(p, live));
  if (matchMedia('(width >= 64em)').matches) addEventListener('scroll', go, { once: true });
  else go();
}

let ssr: string[] | undefined;
/**
 * Факты hero «{n} в продаже · от X» и порог лида — цены под Dz hero (70 §70.2.2 п. 3): Dz снимает строки ЖК вне выдачи,
 * поэтому после ввода факты — по выдаче, data-queue цен hero — её очереди `q`; пресет и пустая выдача — как в SSR
 * (ревью final spec P1-1). Текстовые узлы SSR: число, хвост «… в продаже», «от X»
 */
function facts(c: Ctx, all: readonly Item[], q: string) {
  const hero = document.querySelector('.cat-hero') as Element;
  const n = hero.querySelector('.cat-hero__facts [data-count]');
  if (!n) return;
  const text = [n.firstChild, n.nextSibling, hero.querySelector('.cat-hero__facts [data-price]')?.firstChild] as Text[];
  const priced = [...hero.querySelectorAll<HTMLElement>('[data-queue]')];
  ssr ??= [...text.map((t) => t?.data), ...priced.map((e) => e.dataset.queue)] as string[];
  const k = String(all.length);
  const v =
    all.length && !c.pristine()
      ? [
          k,
          c.flats(all.length).slice(k.length) + ' в\u00a0продаже',
          priceFrom(Math.min(...all.map((it) => it.price))),
          ...priced.map(() => q),
        ]
      : ssr;
  text.forEach((t, i) => t && (t.data = v[i] ?? ''));
  priced.forEach((e, i) => (e.dataset.queue = v[i + 3]));
}
