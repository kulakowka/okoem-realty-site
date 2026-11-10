// <lead-form> (§7.3 Ж, intent, ≤ 6 КБ br; 80 §80.3, §80.5, 40 §40.7.6): маска телефона и «Номер другой страны»,
// проверка на blur после изменения и на submit (сводка, фокус на первое неверное, aria-invalid), префилл строкой
// «{name}, {phone} · Изменить» (3.3.7), черновик form:draft (300 мс, без согласий), отправка через submitLead(),
// успех с CLS 0 (min-block-size формы), ошибка с [Повторить] тем же кодом, сегменты B14, waitlist после старта продаж.
// Делегирование на <lead-form>: клоны форм (диалог, сегменты) обслуживаются без повторной привязки. Контекст кнопки
// (тексты, чип, формат, VIP) применяет open.ts до вставки клона — остров его не перерисовывает.
// Отправка — две ступени (ревью r1 perf P0-2, P1-1): остров открывается без lib/hours, lib/storage и текстов; чанк
// send (сборка, транспорт, тексты 70 §70.14.6) грузится на первом вводе или отправке. Часы (lib/hours) в демо нужны
// только показу с днём (даты чипов, дата слота, «Вы выбрали») — грузятся при раскрытии «Выбрать формат и время»; в
// проде — на первом вводе ({when} успеха). Оба чанка без зависимостей и к нажатию «Отправить» уже есть (stub —
// 0 запросов при отправке).
// Хранилища — тем же форматом, что lib/storage.ts (JSON, try/catch), но без его чанка: ключи form:* сессионные,
// памяти вкладки вне страницы у них и так нет; attr.v1 читает payload (attrOf). Префилл и черновик — при пробуждении
// острова (первый pointerdown/focusin в форме, L1): если фокус уже в поле имени или телефона, поля не сворачиваются.
// Цели и параметры — DOM-событиями (их слушает lib/metrika.ts после согласия).
import { applyMask, phoneError, phoneOf, phonePretty, PHONE_CODES } from '~/lib/mask';
import { leadCode } from '~/lib/code';
import { leadGoal } from '~/data/goals';
import type { FormId, LeadContext } from '~/types/contracts';
import type { Values } from '../payload';
import type { Provider } from '../submit';
import type { MsgKey } from '../texts';
import { DEMO } from '../demo';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Texts = Record<MsgKey, string>;
interface State {
  t0: number;
  started?: boolean;
  done?: boolean;
  /** form_abandon уже отправлен */
  gone?: boolean;
  code?: string;
  dirty: Set<Field>;
}
type Contact = { name?: string; phone?: string };
type Drafts = Record<string, Values>;

const NAME_RE = /^[\p{L}][\p{L}\s'’.-]{1,59}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Прототип строки ошибки (иконка + текст) — #tpl-lead-err LeadDialog */
const TPL = document.getElementById('tpl-lead-err') as HTMLTemplateElement | null;
/** Ключ текста «пусто» по имени поля (70 §70.14.6); телефон — lib/mask.ts */
const EMPTY: Record<string, MsgKey> = {
  name: 'nameEmpty',
  clientName: 'clientNameEmpty',
  email: 'emailEmpty',
  agency: 'agency',
  inn: 'innEmpty',
  consent_pd: 'consentPd',
  clientConsent: 'clientConsent',
};
const BAD: Record<string, MsgKey> = {
  name: 'nameBad',
  clientName: 'nameBad',
  email: 'emailBad',
  inn: 'inn',
  agency: 'agency',
  tradeArea: 'area',
};
/** Короткие имена согласий в сводке */
const SUM: Record<string, MsgKey> = { consent_pd: 'sumPd', consent_ad: 'sumAd', clientConsent: 'sumClient' };
const SKIP = ['consent_pd', 'consent_ad', 'clientConsent', 'website', 'lead', 'ctx'];
const states = new WeakMap<HTMLFormElement, State>();
/** Диалоги со слушателем form_abandon */
const dialogs = new WeakSet<Element>();
/** Телефоны с кодом другой страны: маска выключена */
const intl = new WeakSet<HTMLInputElement>();
const root = document.documentElement;
const emit = (type: 'goal' | 'param', detail: object) => document.dispatchEvent(new CustomEvent(type, { detail }));
/** Тексты, сборка и транспорт — чанк send.ts по первому вводу; часы — на отправке (lib/hours, общий с frame) */
const sender = () => import('../send');
const clock = () => import('~/lib/hours');
let T: Texts | undefined;
const texts = async (): Promise<Texts> => (T ??= (await sender()).MSG);

/** sessionStorage / localStorage: JSON, ошибки — как пусто (приватный режим, запрет cookie) */
const get = <T>(area: 'sessionStorage' | 'localStorage', k: string): T | null => {
  try {
    return JSON.parse(window[area].getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const ssGet = <T>(k: string) => get<T>('sessionStorage', k);
const ssSet = (k: string, v: unknown) => {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

const isField = (el: unknown): el is Field =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
const named = <T = HTMLInputElement>(f: HTMLFormElement, n: string) => f.elements.namedItem(n) as T | null;
/** «{form} {segment} {provider}» */
const lead = (f: HTMLFormElement) => named(f, 'lead')!.value.split(' ') as [FormId, string, Provider?];
const ctxOf = (f: HTMLFormElement): LeadContext => {
  try {
    return JSON.parse(named(f, 'ctx')!.value || '{}');
  } catch {
    return {};
  }
};
const setCtx = (f: HTMLFormElement, c: LeadContext) => (named(f, 'ctx')!.value = JSON.stringify(c));
const st = (f: HTMLFormElement): State => {
  let s = states.get(f);
  if (!s) states.set(f, (s = { t0: performance.now(), dirty: new Set() }));
  return s;
};
const fields = (f: HTMLFormElement) =>
  [...f.elements].filter(
    (e): e is Field => isField(e) && !!e.name && e.type !== 'hidden' && e.name !== 'website' && !e.closest('[hidden]'),
  );
function values(f: HTMLFormElement): Values {
  const v: Values = {};
  for (const [k, x] of new FormData(f)) if (typeof x === 'string' && x.trim()) (v[k] ??= []).push(x.trim());
  return v;
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
};
const icon = () => TPL?.content.querySelector('svg')?.cloneNode(true) ?? '';

// ── Проверка: message() — ключ текста, сами тексты — из чанка payload ──

function message(x: Field, f: HTMLFormElement): MsgKey | '' {
  const v = x.value.trim();
  const empty = (): MsgKey =>
    x.name === 'consent_ad' ? (lead(f)[0] === 'subscribe' ? 'consentAdSubscribe' : 'consentAdWaitlist') : (EMPTY[x.name] ?? 'required');
  if (x instanceof HTMLInputElement && x.type === 'checkbox') return x.required && !x.checked ? empty() : '';
  if (x.type === 'tel') {
    const e = phoneError(v, x.name === 'phone' ? (named<HTMLSelectElement>(f, 'phoneCode')?.value ?? '') : '', x.required);
    return e === 'phoneEmpty' && x.name === 'clientPhone' ? 'clientPhoneEmpty' : e;
  }
  if (!v) return x.required ? empty() : '';
  const n = Number(v.replace(',', '.'));
  const bad: Record<string, boolean> = {
    name: !NAME_RE.test(v),
    clientName: !NAME_RE.test(v),
    email: !EMAIL_RE.test(v),
    inn: !/^\d{10}(\d{2})?$/.test(v),
    agency: v.length < 2,
    tradeArea: !(n >= 10 && n <= 500),
  };
  return bad[x.name] ? BAD[x.name]! : '';
}

/** Строка ошибки — сразу под полем (у флажка — в конце блока согласия), aria-describedby, aria-invalid */
function setError(x: Field, msg: string) {
  const id = `${x.id}-err`;
  let err = document.getElementById(id);
  const ids = new Set((x.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean));
  if (msg) {
    if (!err) {
      err = (TPL?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined) ?? el('p', 'field__err');
      err.id = id;
      if (x.type === 'checkbox') (x.closest('.field') ?? x.parentElement!).append(err);
      else x.after(err);
    }
    (err.querySelector('span') ?? err).textContent = msg;
    x.setAttribute('aria-invalid', 'true');
    ids.add(id);
  } else {
    err?.remove();
    x.removeAttribute('aria-invalid');
    ids.delete(id);
  }
  x.setAttribute('aria-describedby', [...ids].join(' '));
  if (!ids.size) x.removeAttribute('aria-describedby');
}
async function check(x: Field, f: HTMLFormElement) {
  const k = message(x, f);
  if (!k) return setError(x, '');
  const t = await texts();
  const now = message(x, f); // за время загрузки текстов поле могли поправить
  setError(x, now ? t[now] : '');
}
const status = (f: HTMLFormElement, ...kids: Node[]) => f.querySelector('.lead__status')!.replaceChildren(...kids);

// ── Префилл, черновик, старт продаж ──

function prefill(f: HTMLFormElement) {
  const c = ssGet<Contact>('form:contact');
  const name = named(f, 'name');
  const phone = named(f, 'phone');
  const line = f.querySelector<HTMLElement>('.lead__me');
  if (!c?.phone || !phone || phone.value || !line) return;
  if (name && c.name && !name.value) name.value = c.name;
  phone.value = phonePretty(c.phone);
  if ((name && message(name, f)) || message(phone, f)) return;
  const boxes = [name, phone].flatMap((x) => (x ? [x.closest<HTMLElement>('.field')!] : []));
  if (boxes.some((b) => b.contains(document.activeElement))) return; // остров проснулся от фокуса в поле — не прячем его
  boxes.forEach((b) => b.classList.add('lead__who'));
  line.firstElementChild!.textContent = [c.name, phone.value].filter(Boolean).join(', ');
  line.hidden = false;
  line.querySelector('button')!.onclick = () => {
    boxes.forEach((b) => b.classList.remove('lead__who'));
    line.hidden = true;
    (name ?? phone).focus();
  };
}

function draft(f: HTMLFormElement, save = false) {
  const form = lead(f)[0];
  const all = ssGet<Drafts>('form:draft') ?? {};
  if (save) {
    const v = values(f);
    for (const k of SKIP) delete v[k];
    return ssSet('form:draft', { ...all, [form]: v });
  }
  const v = all[form];
  if (v)
    for (const x of fields(f)) {
      const d = v[x.name];
      if (!d) continue;
      if (x instanceof HTMLInputElement && (x.type === 'radio' || x.type === 'checkbox')) x.checked = d.includes(x.value);
      else if (!x.value) x.value = d[0]!;
    }
}

function init(lf: HTMLElement, f: HTMLFormElement) {
  if (states.has(f)) return;
  st(f);
  f.querySelectorAll<HTMLButtonElement>('[data-nojs-off]').forEach((b) => (b.disabled = false));
  // waitlist после старта продаж (D83, 80 §80.4): форма уходит звонком с label «Старт продаж «{zhk}»», рекламное
  // согласие — по желанию; тексты и чип — версии data-after разметки
  const d = lf.dataset.start;
  if (d && root.classList.contains(`started-${d.replaceAll('-', '')}`)) {
    const [, seg, prov] = lead(f);
    named(f, 'lead')!.value = `callback ${seg} ${prov ?? 'stub'}`;
    const ad = named(f, 'consent_ad');
    if (ad) ad.required = false;
    const label = f.querySelector('.lead__ctx[data-after] span')?.textContent;
    if (label) setCtx(f, { ...ctxOf(f), label });
  }
  draft(f);
  prefill(f);
  // раскрытые до острова (касание summary будит его): код страны, дни с датами
  const cc = f.querySelector<HTMLDetailsElement>('.lead__cc');
  if (cc?.open) countries(cc);
  const more = f.querySelector<HTMLDetailsElement>('.lead__more');
  if (more?.open) void clock().then((h) => h.dayChips(more));
}

/**
 * «Номер другой страны» (80 §80.3): <select name="phoneCode"> перед полем номера — при раскрытии, убирается при
 * закрытии. В закрытом виде видно только код: текст select прозрачный, поверх — подпись .lead__code-v (CSS)
 */
function countries(d: HTMLDetailsElement) {
  const box = d.closest('.field');
  const ph = box?.querySelector<HTMLInputElement>('input[type=tel]');
  if (!ph) return;
  const w = box!.querySelector('.lead__code');
  if (!d.open) {
    w?.remove();
    intl.delete(ph);
    return;
  }
  if (w) return;
  const region = new Intl.DisplayNames('ru', { type: 'region' });
  const sel = el('select', 'field__input');
  sel.name = 'phoneCode';
  sel.setAttribute('aria-label', 'Код страны');
  const opt = (v: string, t: string) => Object.assign(document.createElement('option'), { value: v, textContent: t });
  sel.append(
    opt('', '+7 · Россия и Казахстан'),
    ...PHONE_CODES.map(([c, n]) => opt(c, `+${n} · ${region.of(c)}`)),
    opt('ZZ', 'Другой код'),
  );
  const v = el('span', 'lead__code-v', '+7');
  v.ariaHidden = 'true';
  ph.before(el('span', 'lead__code', sel, v));
}

// ── Отправка: вторая ступень — send.ts (сборка, транспорт, успех, ошибка) ──

async function send(lf: HTMLElement, f: HTMLFormElement) {
  const btn = f.querySelector<HTMLButtonElement>('.lead__btn')!;
  // «Отправляем…» (30 §30.7.1, 40 §40.6.6): Primary со спиннером, aria-disabled — фокус остаётся на кнопке
  btn.style.minInlineSize = `${btn.offsetWidth}px`;
  btn.setAttribute('aria-disabled', 'true');
  btn.setAttribute('aria-busy', 'true');
  status(f);
  const v = values(f);
  const [S, hours] = await Promise.all([sender(), !DEMO || v.day ? clock() : undefined]);
  await S.send(lf, f, { s: st(f), lead: lead(f), ctx: ctxOf(f), values: v, leadCode, phoneOf, leadGoal, hours });
}

/** Сводка (70 §70.14.6): «Проверьте N полей: Имя, Телефон»; больше трёх — первое и «и ещё N» */
async function submit(lf: HTMLElement, f: HTMLFormElement) {
  const s = st(f);
  if (s.done || f.querySelector('[aria-busy]')) return;
  const bad = fields(f).filter((x) => x.type !== 'radio' && message(x, f));
  if (!bad.length) return void send(lf, f);
  const [t, { summaryText }] = await Promise.all([texts(), sender()]);
  for (const x of bad) setError(x, t[message(x, f) as MsgKey]);
  const link = (x: Field) => {
    const a = el('a', '', SUM[x.name] ? t[SUM[x.name]!] : (x.labels?.[0]?.textContent ?? x.name).replace(/\(необязательно\)/, '').trim());
    a.href = `#${x.id}`;
    return a;
  };
  const n = bad.length;
  const p = el('p', '', summaryText(n, t.summary), ' ');
  if (n > 3) p.append(link(bad[0]!), ` ${t.more.replace('{n}', String(n - 1))}`);
  else bad.forEach((x, i) => p.append(...(i ? [', ', link(x)] : [link(x)])));
  status(f, el('div', 'status status--err', icon(), p));
  bad[0]!.focus();
  emit('param', { name: 'form_error', value: { form: lead(f)[0], field: bad[0]!.name } });
}

// ── Элемент ──

class LeadForm extends HTMLElement {
  #t = 0;
  #bound = false;
  connectedCallback() {
    this.querySelectorAll('form').forEach((f) => init(this, f));
    if (this.#bound) return;
    this.#bound = true;
    this.addEventListener('input', (e) => this.#input(e));
    this.addEventListener('focusout', (e) => {
      const f = (e.target as Element).closest?.('form');
      if (f && isField(e.target) && st(f).dirty.has(e.target)) void check(e.target, f);
    });
    this.addEventListener('change', (e) => this.#change(e));
    // «Номер другой страны»; «Выбрать формат и время» — дни с датами от сегодняшнего (чанк часов; в демо иначе он
    // нужен только показу с выбранным днём)
    this.addEventListener(
      'toggle',
      (e) => {
        const d = e.target as HTMLDetailsElement;
        if (d.matches('.lead__cc')) countries(d);
        else if (d.open && d.matches('.lead__more')) void clock().then((h) => h.dayChips(d));
      },
      true,
    );
    this.addEventListener('click', (e) => {
      const tg = e.target as Element;
      const a = tg.closest<HTMLAnchorElement>('.lead__status a[href^="#"]');
      if (a) {
        e.preventDefault();
        document.getElementById(a.hash.slice(1))?.focus();
      }
      const x = tg.closest('.lead__chip-x');
      const f = x?.closest('form');
      if (!f) return;
      const c = ctxOf(f);
      for (const k of ['lotId', 'plan', 'korpus', 'lotPrice', 'lotStatus'] as const) delete c[k];
      setCtx(f, c);
      x!.closest('.lead__ctx')?.remove();
      f.querySelector<HTMLElement>('.field__input')?.focus();
    });
    this.addEventListener('submit', (e) => {
      e.preventDefault();
      void submit(this, e.target as HTMLFormElement);
    });
    // form_abandon (80 §80.2.2): один слушатель на диалог — клон формы в #lead новый на каждое открытие, а событие —
    // одно на закрытие, по форме, что сейчас в нём (ревью r2 spec P2-2)
    const dlg = this.closest('dialog');
    if (dlg && !dialogs.has(dlg)) {
      dialogs.add(dlg);
      dlg.addEventListener('close', () => {
        const f = dlg.querySelector<HTMLFormElement>('lead-form form:not([hidden])');
        const s = f && states.get(f);
        if (s?.started && !s.done && !s.gone) {
          s.gone = true; // повторное закрытие той же формы — не новое прерывание
          emit('param', { name: 'form_abandon', value: { form: lead(f!)[0] } });
        }
      });
    }
  }
  #input(e: Event) {
    const x = e.target;
    const f = (x as Element).closest?.('form');
    if (!isField(x) || !f) return;
    const s = st(f);
    if (!s.started) {
      s.started = true;
      emit('goal', { name: 'form_start', params: { form: lead(f)[0], place: f.dataset.place || 'page' } });
      void texts(); // вторая ступень (и в проде часы) — заранее: при отправке stub не делает ни одного запроса (80 §80.18)
      if (!DEMO) void clock();
    }
    if (x instanceof HTMLInputElement && x.type === 'tel') applyMask(x, (e as InputEvent).inputType, intl.has(x));
    s.dirty.add(x);
    if (x.getAttribute('aria-invalid') && !message(x, f)) setError(x, '');
    clearTimeout(this.#t);
    this.#t = window.setTimeout(() => draft(f, true), 300);
  }
  #change(e: Event) {
    const x = e.target as HTMLInputElement;
    const f = x.closest('form');
    if (!f) return this.#segment(x);
    if (x.name === 'phoneCode') {
      const ph = named(f, 'phone')!;
      if (x.value) intl.add(ph);
      else intl.delete(ph);
      x.nextElementSibling!.textContent = (x as unknown as HTMLSelectElement).selectedOptions[0]!.text.split(' ')[0]!;
      if (ph.value) void check(ph, f);
    }
    // формат показа: выбранный ЖК скрыт фильтром (:has) — «Пока не решил» или единственный ЖК с залом
    if (x.name === 'format') {
      const z = f.querySelector<HTMLInputElement>('[name=zhk]:checked');
      const to = f.querySelector<HTMLInputElement>(x.value === 'showroom' ? '.lead__z--r input' : '[name=zhk][value=""]');
      if (z && to && !z.checkVisibility()) to.checked = true;
    }
    if (x.type !== 'text') this.#input(e);
  }
  /** Сегменты T01 B14: клон шаблона формы вместо текущей; имя и телефон переносятся */
  #segment(x: HTMLInputElement) {
    if (x.name !== 'seg') return;
    const forms = [...this.querySelectorAll('form')];
    const cur = forms.find((f) => !f.hidden)!;
    let next = forms.find((f) => lead(f)[0] === x.value);
    if (!next) {
      const tpl = [...this.querySelectorAll<HTMLTemplateElement>('template.lead__tpl')].find((t) =>
        t.content.querySelector<HTMLInputElement>('[name=lead]')?.value.startsWith(`${x.value} `),
      );
      next = tpl?.content.firstElementChild?.cloneNode(true) as HTMLFormElement | undefined;
      if (!next) return;
      cur.after(next);
      init(this, next);
    }
    for (const k of ['name', 'phone']) {
      const a = named(cur, k);
      const b = named(next, k);
      if (a?.value && b && !b.value) b.value = a.value;
    }
    cur.hidden = true;
    next.hidden = false;
  }
}

customElements.define('lead-form', LeadForm);
