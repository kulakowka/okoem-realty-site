// <lead-form> (§7.3 Ж, intent, ≤ 6 КБ br; 80 §80.3, §80.5, 40 §40.7.6): маска телефона, проверка на blur после
// изменения и на submit (сводка, фокус на первое неверное, aria-invalid), префилл строкой «{name}, {phone} · Изменить»
// (3.3.7), черновик form:draft (300 мс, без согласий), отправка, успех с CLS 0, ошибка с [Повторить] тем же кодом,
// form_abandon, waitlist после старта продаж. Делегирование на <lead-form>: клоны форм (диалог, сегменты) обслуживаются
// без повторной привязки. Контекст кнопки (тексты, чип, формат, VIP) применяет open.ts до вставки клона.
// Оболочка + чанки по пути (ревью r1 perf P0-2, r3 perf P0-1): путь без ошибок — оболочка и send.ts (сборка, транспорт,
// успех; грузится на первом вводе — к нажатию он есть, stub — 0 запросов при отправке). Прочее — только тем, кому
// нужно: errors.ts (тексты ошибок и сводка — на первой ошибке), details.ts («Выбрать формат и время»: даты дней, формат →
// ЖК, интервалы сегодня), cc.ts («Номер другой страны»), seg.ts (сегменты T01), lib/hours (дата дня; в проде — {when}).
// Все чанки без зависимостей: общее (маска, код, цель, хранилище) — аргументами (60 §60.8.1).
// Хранилища — тем же форматом, что lib/storage.ts (JSON, try/catch), без его чанка: ключи form:* сессионные. Префилл и
// черновик — при пробуждении острова (первый pointerdown/focusin в форме, L1): если фокус уже в поле имени или
// телефона, поля не сворачиваются. Цели и параметры — DOM-событиями (их слушает lib/metrika.ts после согласия).
import { applyMask, phoneError, phoneOf, phonePretty, PHONE_CODES } from '~/lib/mask';
import { leadCode } from '~/lib/code';
import { leadGoal } from '~/data/goals';
import type { FormId, LeadContext } from '~/types/contracts';
import type { Values } from '../payload';
import type { Provider } from '../submit';
import type { MsgKey } from '../texts';
import { DEMO } from '../demo';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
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
/** Ключ текста «пусто» и «неверно» по имени поля (70 §70.14.6); телефон — lib/mask.ts */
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
const SKIP = ['consent_pd', 'consent_ad', 'clientConsent', 'website', 'lead', 'ctx'];
/** Поля «Выбрать формат и время», которые правит details.ts */
const MORE = /^(format|zhk|day|slot)$/;
const states = new WeakMap<HTMLFormElement, State>();
/** Диалоги со слушателем form_abandon */
const dialogs = new WeakSet<Element>();
const root = document.documentElement;
const emit = (type: 'goal' | 'param', detail: object) => document.dispatchEvent(new CustomEvent(type, { detail }));
const sender = () => import('../send');
const errs = () => import('../errors');
const details = () => import('../details');
const ccs = () => import('../cc');
const segs = () => import('../seg');
const clock = () => import('~/lib/hours');
/** details.ts с часами (даты дней и интервалов); формы, где его звали, — fit() перед отправкой */
const moreUsed = new WeakSet<HTMLFormElement>();
const more = (f: HTMLFormElement) => {
  moreUsed.add(f);
  return Promise.all([details(), clock()]);
};

/** sessionStorage: JSON, ошибки — как пусто (приватный режим, запрет cookie); send.ts получает их аргументом */
const ssGet = <T>(k: string): T | null => {
  try {
    return JSON.parse(sessionStorage.getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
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
/** Код другой страны выбран — маска выключена, правило 8–15 цифр */
const code = (f: HTMLFormElement) => named<HTMLSelectElement>(f, 'phoneCode')?.value ?? '';

// ── Проверка: message() — ключ текста, сами тексты — чанк errors.ts ──

function message(x: Field, f: HTMLFormElement): MsgKey | '' {
  const v = x.value.trim();
  const empty = (): MsgKey =>
    x.name === 'consent_ad' ? (lead(f)[0] === 'subscribe' ? 'consentAdSubscribe' : 'consentAdWaitlist') : (EMPTY[x.name] ?? 'required');
  if (x instanceof HTMLInputElement && x.type === 'checkbox') return x.required && !x.checked ? empty() : '';
  if (x.type === 'tel') {
    const e = phoneError(v, x.name === 'phone' ? code(f) : '', x.required);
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

/** Строка ошибки (прототип #tpl-lead-err LeadDialog) — сразу под полем (у флажка — в конце блока согласия) */
function setError(x: Field, msg: string) {
  const id = `${x.id}-err`;
  let err = document.getElementById(id);
  const ids = new Set((x.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean));
  if (msg) {
    if (!err) {
      const tpl = document.getElementById('tpl-lead-err') as HTMLTemplateElement | null;
      err = (tpl?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined) ?? document.createElement('p');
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
  if (!message(x, f)) return setError(x, '');
  const { MSG } = await errs();
  const k = message(x, f); // за время загрузки текстов поле могли поправить
  setError(x, k ? MSG[k] : '');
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

/**
 * Черновик form:draft — один на `form` (все варианты показа). Радио — только значением, которое у этой формы есть
 * (клон зала без группы ЖК, «зал · онлайн»): иначе группа осталась бы без отметки. Формат и ЖК чужого варианта
 * сводит к правилам details.ts — fit() (ревью r3 spec P2-7: «зал без ЖК» → 422)
 */
function draft(f: HTMLFormElement, save = false) {
  const form = lead(f)[0];
  const all = ssGet<Drafts>('form:draft') ?? {};
  if (save) {
    const v = values(f);
    for (const k of SKIP) delete v[k];
    return ssSet('form:draft', { ...all, [form]: v });
  }
  const v = all[form];
  if (!v) return;
  for (const x of fields(f)) {
    const d = v[x.name];
    if (!d) continue;
    if (x instanceof HTMLInputElement && x.type === 'radio') x.checked ||= d.includes(x.value);
    else if (x instanceof HTMLInputElement && x.type === 'checkbox') x.checked = d.includes(x.value);
    else if (!x.value) x.value = d[0]!;
  }
  if (Object.keys(v).some((k) => MORE.test(k))) void more(f).then(([m, h]) => m.fit(f, h));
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
  // раскрытые до острова (касание summary будит его): код страны, «Выбрать формат и время»
  f.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(toggle);
}

/** «Номер другой страны» и «Выбрать формат и время» — чанки по раскрытию */
function toggle(d: HTMLDetailsElement) {
  const f = d.closest('form');
  if (d.matches('.lead__cc')) void ccs().then((m) => m.countries(d, PHONE_CODES));
  else if (f && d.open && d.matches('.lead__more')) void more(f).then(([m, h]) => m.open(f, h));
}

// ── Отправка: путь без ошибок — send.ts (сборка, транспорт, успех, ошибка отправки) ──

async function send(lf: HTMLElement, f: HTMLFormElement) {
  const btn = f.querySelector<HTMLButtonElement>('.lead__btn')!;
  // «Отправляем…» (30 §30.7.1, 40 §40.6.6): Primary со спиннером, aria-disabled — фокус остаётся на кнопке
  btn.style.minInlineSize = `${btn.offsetWidth}px`;
  btn.setAttribute('aria-disabled', 'true');
  btn.setAttribute('aria-busy', 'true');
  status(f);
  const [S, M] = await Promise.all([sender(), moreUsed.has(f) ? more(f) : undefined]);
  M?.[0].fit(f, M[1]);
  const v = values(f);
  const hours = M?.[1] ?? (!DEMO ? await clock() : undefined);
  await S.send(lf, f, { s: st(f), lead: lead(f), ctx: ctxOf(f), values: v, leadCode, phoneOf, leadGoal, hours, ssGet, ssSet });
}

/** Сводка (70 §70.14.6) и тексты ошибок — чанк errors.ts */
async function submit(lf: HTMLElement, f: HTMLFormElement) {
  const s = st(f);
  if (s.done || f.querySelector('[aria-busy]')) return;
  const bad = fields(f).filter((x) => x.type !== 'radio' && message(x, f));
  if (!bad.length) return void send(lf, f);
  const E = await errs();
  for (const x of bad) setError(x, E.MSG[message(x, f) as MsgKey]);
  status(f, E.summary(bad));
  bad[0]!.focus();
  emit('param', { name: 'form_error', value: { form: lead(f)[0], field: bad[0]!.name } });
}

// ── Элемент ──

class LeadForm extends HTMLElement {
  #t = 0;
  #bound = false;
  connectedCallback() {
    this.querySelectorAll('form').forEach((f) => init(this, f));
    // сегмент T01 выбран до define (первый клик будит остров — его change раньше слушателя): форма по выбору
    const sg = this.querySelector<HTMLInputElement>('[name=seg]:checked');
    if (sg && !sg.defaultChecked) void segs().then((m) => m.segment(this, sg, init));
    if (this.#bound) return;
    this.#bound = true;
    this.addEventListener('input', (e) => this.#input(e));
    // уход из поля (и закрытие #lead: фокус уходит на кнопку) — черновик сразу, не через 300 мс: повторное открытие
    // быстрее таймера видело пустую форму (e2e dialogs «черновик переживает Esc», 1440)
    this.addEventListener('focusout', (e) => {
      const f = (e.target as Element).closest?.('form');
      if (!f || !isField(e.target)) return;
      this.#save(f);
      if (st(f).dirty.has(e.target)) void check(e.target, f);
    });
    this.addEventListener('change', (e) => this.#change(e));
    this.addEventListener('toggle', (e) => toggle(e.target as HTMLDetailsElement), true);
    // переход по #zayavka (open.ts): черновик и префилл, записанные после init этой формы (ввод в #lead)
    this.addEventListener('lead:fill', () =>
      this.querySelectorAll<HTMLFormElement>('form:not([hidden])').forEach((f) => (draft(f), prefill(f))),
    );
    this.addEventListener('click', (e) => {
      const x = (e.target as Element).closest('.lead__chip-x');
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
      this.#save(e.target as HTMLFormElement); // до успеха: send.ts стирает черновик, таймер не вернёт его после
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
      void sender(); // путь отправки — заранее: при отправке stub не делает ни одного запроса (80 §80.17 п. 1)
      if (!DEMO) void clock();
    }
    if (x instanceof HTMLInputElement && x.type === 'tel') applyMask(x, (e as InputEvent).inputType, x.name === 'phone' && !!code(f));
    s.dirty.add(x);
    if (x.getAttribute('aria-invalid') && !message(x, f)) setError(x, '');
    clearTimeout(this.#t);
    this.#t = window.setTimeout(() => this.#save(f), 300);
  }
  /** Черновик, если ввод его ещё ждёт */
  #save(f: HTMLFormElement) {
    if (this.#t) draft(f, true);
    clearTimeout(this.#t);
    this.#t = 0;
  }
  #change(e: Event) {
    const x = e.target as HTMLInputElement;
    const f = x.closest('form');
    // сегменты T01 B14 — радио вне форм
    if (!f) return void (x.name === 'seg' && segs().then((m) => m.segment(this, x, init)));
    if (x.name === 'phoneCode') {
      const ph = named(f, 'phone');
      if (ph?.value) void check(ph, f);
    }
    if (MORE.test(x.name)) void more(f).then(([m, h]) => m.change(f, x, h));
    if (x.type !== 'text') this.#input(e);
  }
}

customElements.define('lead-form', LeadForm);
