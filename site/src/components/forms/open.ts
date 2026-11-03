// Открытие #lead и переход к #zayavka (80 §80.2.2) — чанк frame форм без зависимостей (обёртку __vitePreload плагин
// core снимает только у таких чанков). frame грузит его на первом признаке присутствия (указатель, клавиша, прокрутка):
// к нажатию кнопки он обычно уже есть, и showModal не ждёт сети; «старт» страницы при этом не растёт.
// Клон: <template id="tpl-lead-{form}">, иначе inline-форма той же `form` (id → `lead-…`, обёрнута в свой
// <lead-form>), для callback — шаблон самого #lead. Формы нужной `form` на странице нет — «Перезвоним вам» с чипом
// намерения («Запись на показ»): по 80 §80.1 такие кнопки — ссылки (правило core, cta.ts), это страховка; переход со
// страницы здесь ломал бы проверки диалога (first-screen [dialog], e2e раннего клика).
// До вставки (остров ещё не видел клон): data-ctx источника главнее SSR — apply() ставит классы варианта формы
// (lead--showroom · vip · prices · far · after: тексты уже в разметке, выбирает CSS), ЖК и формат, сегмент vip, чип.
// Затем закрыть #napisat, showModal(), разбудить остров через L1 (focusin внутри [data-load]).
import type { FormJson } from './forms.config';
import type { LeadContext } from '~/types/contracts';

let cb: Element | null | undefined;
const $ = (id: string) => document.getElementById(id);
const mk = (tag: string, cls: string) => Object.assign(document.createElement(tag), { className: cls });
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
  f.dataset.place = src.closest<HTMLElement>('[data-place]')?.dataset.place ?? 'page';
  if (src.dataset.intent) lf.dataset.intent = src.dataset.intent;
  // VIP (D52): флаг, цена лота от порога, ЖК класса premium — заголовок, трансфер, сегмент vip
  const [from, ...prem]: [number, ...string[]] = j.vip ?? [Infinity];
  const vip = !!(x.vip || (x.lotPrice ?? 0) >= from || prem.includes(zk));
  const l = f.elements.namedItem('lead') as HTMLInputElement;
  if (vip) [x.vip, l.value] = [true, l.value.replace(' retail ', ' vip ')];
  const cl = f.classList;
  cl.toggle('lead--showroom', x.format === 'showroom' || cl.contains('lead--showroom'));
  cl.toggle('lead--vip', vip);
  cl.toggle('lead--prices', x.topic === 'prices');
  cl.toggle('lead--far', !!j.far?.includes(zk));
  cl.toggle('lead--after', !!j.sr && Date.now() >= Date.parse(`${j.sr}T00:00:00+03:00`)); // подпись зала D9
  f.querySelectorAll('.lead__z').forEach((e) => (e.textContent = j.z?.[zk] ?? e.textContent));
  for (const [k, v] of [
    ['format', x.format],
    ['zhk', x.zhk],
  ]) {
    const r = v && f.querySelector<HTMLInputElement>(`[name=${k}][value="${v}"]`);
    if (r) r.checked = true;
  }
  // чип: label → число квартир избранного, сравнения, подборки → «Планировки и цены «{zhk}»»; иначе — чип SSR
  let chip = s.label;
  for (const k of ['favorites', 'compare', 'quizLots'] as const) {
    const n = s[k]?.length ?? 0;
    if (!chip && n)
      chip = `${n} ${APT[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2]} ${FROM[k]}`;
  }
  if (!chip && s.topic === 'prices') chip = `Планировки и цены «${j.z?.[zk] ?? j.z?.['']}»`;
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

/** Клон inline-формы для #lead: только её <form> в своём <lead-form>, id `{p}-…` → `lead-…`, без ошибок ввода */
function cloneInline(fm: HTMLFormElement, f: string): HTMLElement {
  const node = fm.cloneNode(true) as HTMLFormElement;
  const p = (node.elements.namedItem('ctx') as HTMLElement).id.slice(0, -3);
  for (const el of node.querySelectorAll('*'))
    for (const a of ['id', 'for', 'aria-describedby']) {
      const v = el.getAttribute(a);
      if (v) el.setAttribute(a, v.replaceAll(p, 'lead-'));
    }
  node.querySelectorAll('.field__err').forEach((e) => e.remove());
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
  if (!node) return d.showModal();
  const form = node.querySelector('form')!;
  // H2 клона формы без своего заголовка (страница записи: heading={false}) — имя диалога aria-labelledby="lead-h"
  if (!form.querySelector('.lead__h')) {
    const h = form.insertBefore(mk('h2', 'lead__h'), form.firstChild);
    h.id = 'lead-h';
    h.textContent = json<FormJson>(form.dataset.json).h ?? '';
  }
  if (src) apply(node, src, miss ? { label: f === 'viewing' ? 'Запись на показ' : src.textContent!.trim() } : undefined);
  node.querySelectorAll<HTMLButtonElement>('[data-nojs-off]').forEach((b) => (b.disabled = false));
  slot.replaceChildren(node);
  ($('napisat') as HTMLDialogElement | null)?.close();
  d.showModal();
  wake(node);
}

/** Ссылка #zayavka: контекст ссылки — в inline-форму, фокус на первое пустое поле */
export function toZayavka(a: HTMLElement): void {
  const lf = $('zayavka');
  if (!lf) return;
  apply(lf, a);
  const el = [...lf.querySelectorAll<HTMLInputElement>('form:not([hidden]) .field__input')].find((x) => !x.value);
  requestAnimationFrame(() => el?.focus({ preventScroll: true }));
}
