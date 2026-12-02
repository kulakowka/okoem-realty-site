// Открытие #lead и переход к #zayavka (80 §80.2.2) — чанк frame форм без зависимостей рантайма (обёртку __vitePreload
// плагин core снимает только у таких чанков). frame грузит его по намерению: pointerover или focusin кнопки ◇ #lead
// или ссылки #zayavka этой страницы (ревью r1 perf P1-1: не на любой прокрутке) — к клику он обычно уже в кеше.
// Клон: <template id="tpl-lead-{form}">, иначе inline-форма той же `form` (id → `lead-…`, обёрнута в свой
// <lead-form>; чистая — без успеха, ошибок и префилла: после заявки в B14 вторая из ◇ возможна, ревью r1 spec P1-1),
// для callback — шаблон самого #lead. Формы нужной `form` на странице нет — «Перезвоним вам» с чипом намерения
// («Запись на показ»): по 80 §80.1 такие кнопки — ссылки (правило core, cta.ts), это страховка.
// До вставки (остров ещё не видел клон): data-ctx источника главнее SSR — apply() ставит классы варианта формы
// (lead--showroom · vip · prices · far · after: тексты уже в разметке, выбирает CSS), ЖК, формат и программу
// (mortgage: калькулятор и способ покупки), сегмент vip, чип. Затем закрыть #napisat (фокус после #lead вернёт frame —
// на кнопку, открывшую шторку), showModal(), разбудить остров через L1 (focusin внутри [data-load]).
import type { FormJson } from './forms.config';
import type { LeadContext } from '~/types/contracts';
import { programOf } from './program';

let cb: Element | null | undefined;
const $ = (id: string) => document.getElementById(id);
const mk = (tag: string, cls: string) => Object.assign(document.createElement(tag), { className: cls });
const all = <T extends Element = HTMLElement>(n: ParentNode, s: string) => n.querySelectorAll<T>(s);
/** Чип по контексту кнопки (80 §80.7): «3 квартиры из избранного» */
const APT = ['квартира', 'квартиры', 'квартир'];
const FROM = { favorites: 'из избранного', compare: 'из сравнения', quizLots: 'из подборки' } as const;
const json = <T>(s?: string): T => {
  try {
    return JSON.parse(s || '{}') as T;
  } catch {
    return {} as T;
  }
};

// «Назад» закрывает #lead и #napisat < 37.5em (40 M16; ревью сайта r1 mobile P2-3, functional P1-2): запись истории
// при открытии, закрытие — back(), popstate — close(); «Перезвоните мне» (napisat → lead) — та же запись (шторка
// закрывается, когда #lead уже открыт). Здесь, а не в L2 (доля форм ≤ 0,8 КБ, D107): openLead() ставит сам, для
// #napisat track() зовёт frame. Чанк мог прийти после открытия — push() по факту; toggle не всплывает — на захвате
const S = ['lead', 'napisat'];
const opened = () => S.some((id) => ($(id) as HTMLDialogElement | null)?.open);
let hist = false;
let on = false;
const push = () => {
  if (hist || !opened() || !matchMedia('(width < 37.5em)').matches) return;
  history.pushState({ ...(history.state as object), sheet: 'forms' }, '');
  hist = true;
};
export function track(): void {
  push();
  if (on) return;
  on = true;
  document.addEventListener(
    'toggle',
    (e) => {
      if (!S.includes((e.target as Element).id)) return;
      if (opened()) push();
      else if (hist) {
        hist = false;
        history.back();
      }
    },
    true,
  );
  addEventListener('popstate', () => {
    if (!hist || (history.state as { sheet?: string } | null)?.sheet === 'forms') return;
    hist = false;
    for (const id of S) ($(id) as HTMLDialogElement | null)?.close();
  });
}

/** Разбудить остров через L1: focusin внутри [data-load] → import() острова */
export const wake = (el?: Element | null) => el?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

/** Контекст источника → видимая форма <lead-form> (у B14 с сегментами — текущая): зовётся до вставки клона и на #zayavka */
export function apply(lf: HTMLElement, src: HTMLElement, extra?: LeadContext): void {
  const f = [...lf.querySelectorAll('form')].find((x) => !x.hidden);
  if (!f) return;
  const c = f.elements.namedItem('ctx') as HTMLInputElement;
  const s = { ...json<LeadContext>(src.dataset.ctx), ...extra };
  const x: LeadContext = { ...json<LeadContext>(c.value), ...s };
  const j = json<FormJson>(f.dataset.json);
  const zk = x.zhk ?? '';
  // ЖК из контекста источника, а форма — без SSR-ЖК (шаблон, клон B14; 80 §80.7, ревью r2 spec P2-3): форматы и
  // умолчание — по стадии ЖК (sale/built — В ЖК · Офис · Онлайн, presale — зал · онлайн), группы «Жилой комплекс»
  // нет — ЖК заявки один (иначе зал + ЖК без зала — 422)
  const zr = f.querySelector<HTMLInputElement>(`.lead__zhk [value="${zk || '-'}"]`);
  const pre = !!zr?.parentElement!.classList.contains('lead__z--p');
  if (zr) {
    const box = f.querySelector('.lead__fmt')!;
    const keep = pre ? ['showroom', 'online'] : ['site', 'office', 'online'];
    const labels = [...all(box, 'label')];
    box.replaceChildren(...keep.flatMap((v) => labels.filter((l) => l.querySelector(`[value=${v}]`))));
    box.querySelector<HTMLInputElement>(`[value=${keep.includes(x.format!) ? x.format : keep[0]}]`)!.checked = true;
    zr.closest('fieldset')!.remove();
  }
  f.dataset.place = src.closest<HTMLElement>('[data-place]')?.dataset.place ?? 'page';
  if (src.dataset.intent) lf.dataset.intent = src.dataset.intent;
  // VIP (D52): флаг, цена лота от порога, ЖК класса premium — заголовок, трансфер, сегмент vip
  const [from, ...prem]: [number, ...string[]] = j.vip ?? [Infinity];
  const vip = !!(x.vip || (x.lotPrice ?? 0) >= from || prem.includes(zk));
  const l = f.elements.namedItem('lead') as HTMLInputElement;
  if (vip) [x.vip, l.value] = [true, l.value.replace(' retail ', ' vip ')];
  const cl = f.classList;
  cl.toggle('lead--showroom', x.format === 'showroom' || pre || cl.contains('lead--showroom'));
  cl.toggle('lead--vip', vip);
  cl.toggle('lead--prices', x.topic === 'prices');
  cl.toggle('lead--far', !!j.far?.includes(zk));
  cl.toggle('lead--after', !!j.sr && Date.now() >= Date.parse(`${j.sr}T00:00:00+03:00`)); // подпись зала D9
  all(f, '.lead__z').forEach((e) => (e.textContent = j.z?.[zk] ?? e.textContent));
  // радио формы по контексту источника: формат и ЖК показа, программа ипотеки (калькулятор {calc, purchase}, P2-3)
  for (const [k, v] of [
    ['format', x.format],
    ['zhk', x.zhk],
    ['program', (s.calc || s.purchase) && programOf(x)],
  ]) {
    const r = v && f.querySelector<HTMLInputElement>(`[name=${k}][value="${v}"]`);
    if (r) r.checked = true;
  }
  // чип: label → число квартир избранного, сравнения, подборки; иначе — чип SSR (у prices чипа нет: H2 «Пришлём
  // планировки и цены «{zhk}»» говорит то же — ревью r3 design P2-12)
  let chip = s.label;
  for (const k of ['favorites', 'compare', 'quizLots'] as const) {
    const n = s[k]?.length ?? 0;
    if (!chip && n)
      chip = `${n} ${APT[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2]} ${FROM[k]}`;
  }
  if (chip) {
    const box = mk('div', 'lead__ctx');
    const p = box.appendChild(mk('p', 'lead__chip'));
    p.appendChild(mk('span', '')).textContent = chip;
    const old = f.querySelector('.lead__ctx:not([data-after])');
    if (old) old.replaceWith(box);
    else (f.querySelector('.lead__h') ?? f.firstElementChild)?.after(box);
  }
  c.value = JSON.stringify(x);
}

/**
 * Клон inline-формы для #lead: только её <form> в своём <lead-form>, id `{p}-…` → `lead-…`. Форма — как до ввода:
 * без успеха (дети, скрытые им, — .lead__hid), резерва высоты, сводки, ошибок полей, префилла строкой и кода другой страны
 */
export function cloneInline(fm: HTMLFormElement, f: string): HTMLElement {
  const node = fm.cloneNode(true) as HTMLFormElement;
  const p = (node.elements.namedItem('ctx') as HTMLElement).id.slice(0, -3);
  for (const el of all(node, '*'))
    for (const a of ['id', 'for', 'aria-describedby']) {
      const v = el.getAttribute(a);
      if (v) el.setAttribute(a, v.replaceAll(p, 'lead-'));
    }
  all(node, '.lead__ok,.field__err,.lead__code').forEach((e) => e.remove());
  all(node, '.lead__hid').forEach((e) => {
    e.hidden = false;
    e.classList.remove('lead__hid');
  });
  all(node, '[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  all(node, '[aria-describedby]').forEach((e) => {
    const v = e
      .getAttribute('aria-describedby')!
      .split(' ')
      .filter((x) => !x.endsWith('-err'));
    if (v.length) e.setAttribute('aria-describedby', v.join(' '));
    else e.removeAttribute('aria-describedby');
  });
  all(node, '.lead__who').forEach((e) => e.classList.remove('lead__who'));
  node.querySelector('.lead__status')?.replaceChildren();
  const me = node.querySelector<HTMLElement>('.lead__me');
  if (me) me.hidden = true;
  node.removeAttribute('style');
  node.hidden = false;
  node.reset();
  const lf = mk('lead-form', `lead lead--${f}`);
  lf.dataset.load = 'intent';
  lf.append(node);
  return lf;
}

export function openLead(src?: HTMLElement): void {
  const d = $('lead') as HTMLDialogElement;
  const slot = d.querySelector<HTMLElement>('.lead-slot')!;
  cb ??= slot.querySelector('template')?.content.firstElementChild;
  const f = (src as HTMLButtonElement | undefined)?.value || 'callback';
  const tpl = $(`tpl-lead-${f}`) as HTMLTemplateElement | null;
  const fm = !tpl && f !== 'callback' ? (document.querySelector(`[name=lead][value^="${f} "]`) as HTMLInputElement | null)?.form : null;
  const miss = !tpl && !fm && f !== 'callback';
  const node = fm ? cloneInline(fm, f) : ((tpl?.content.firstElementChild ?? cb)?.cloneNode(true) as HTMLElement | undefined);
  d.classList.remove('lead-wait'); // frame открыл диалог до чанка — слот снова виден
  if (!node) return void (d.open || d.showModal());
  const form = node.querySelector('form')!;
  // H2 клона формы без своего заголовка (страница записи: heading={false}) — имя диалога aria-labelledby="lead-h"
  if (!form.querySelector('.lead__h')) {
    const h = form.insertBefore(mk('h2', 'lead__h'), form.firstChild);
    h.id = 'lead-h';
    h.textContent = json<FormJson>(form.dataset.json).h ?? '';
  }
  if (src) apply(node, src, miss ? { label: f === 'viewing' ? 'Запись на показ' : src.textContent!.trim() } : undefined);
  all<HTMLButtonElement>(node, '[data-nojs-off]').forEach((b) => (b.disabled = false));
  slot.replaceChildren(node);
  ($('napisat') as HTMLDialogElement | null)?.close(); // «Перезвоните мне» из шторки: один модальный слой
  if (!d.open) d.showModal();
  track();
  wake(node);
}

/**
 * Ссылка #zayavka: контекст ссылки — в inline-форму; черновик и префилл, появившиеся после её init (ввод в #lead), —
 * событием lead:fill острову (qa: «черновик #lead на 1440» — там ◇ шапки ведёт на #zayavka); фокус на первое пустое поле
 */
export function toZayavka(a: HTMLElement): void {
  const lf = $('zayavka');
  if (!lf) return;
  apply(lf, a);
  lf.dispatchEvent(new Event('lead:fill'));
  const el = [...all<HTMLInputElement>(lf, 'form:not([hidden]) .field__input')].find((x) => !x.value);
  requestAnimationFrame(() => el?.focus({ preventScroll: true }));
}
