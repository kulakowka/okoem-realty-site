// <lead-form> (§7.3 Ж, intent, ≤ 6 КБ br с зависимостями; 80 §80.3, §80.5, 40 §40.7.6): маска телефона и «Номер
// другой страны», проверка на blur после изменения и на submit (сводка, фокус на первое неверное, aria-invalid),
// префилл строкой «{name}, {phone} · Изменить» (3.3.7), черновик form:draft (300 мс, без согласий), отправка через
// submitLead(), успех с CLS 0 (min-block-size формы), ошибка с [Повторить] тем же кодом, сегменты B14, waitlist после
// старта продаж. Делегирование на <lead-form>: клоны форм (диалог, сегменты) обслуживаются без повторной привязки.
// Цели и параметры — DOM-событиями (их слушает lib/metrika.ts после согласия): импорт frame или metrika утяжелил бы
// остров. Тексты успеха и ошибки отправки — SSR (<template> формы), здесь только подстановки.
import { dayLong, slotDate, whenText, type Hours } from '~/lib/hours';
import { applyMask, phoneError, phoneOf, phonePretty } from '~/lib/mask';
import { leadCode } from '~/lib/code';
import { lsGet, ssGet, ssSet } from '~/lib/storage';
import { leadGoal } from '~/data/goals';
import type { FormId, LeadContext, Place } from '~/types/contracts';
import type { Values } from '../payload';
import type { Provider } from '../submit';
import { summaryText, type MsgKey } from '../texts';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
interface State {
  t0: number;
  started?: boolean;
  done?: boolean;
  code?: string;
  dirty: Set<Field>;
}
type Contact = { name?: string; phone?: string };
type Drafts = Record<string, Values>;

const NAME_RE = /^[\p{L}][\p{L}\s'’.-]{1,59}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Тексты (texts.ts) — из #tpl-lead-err LeadDialog: <li class="{ключ}">; кириллица — в HTML, не в острове */
const TPL = document.getElementById('tpl-lead-err') as HTMLTemplateElement | null;
const MSGS = Object.fromEntries([...(TPL?.content.querySelectorAll('li') ?? [])].map((li) => [li.className, li.textContent ?? '']));
const t = (k: MsgKey) => MSGS[k] ?? '';
/** Ключ текста «пусто» по имени поля (70 §70.14.6); телефон — lib/mask.ts */
const EMPTY: Record<string, MsgKey> = {
  name: 'nameEmpty',
  clientName: 'nameEmpty',
  email: 'emailEmpty',
  agency: 'agency',
  inn: 'inn',
  consent_pd: 'consentPd',
  clientConsent: 'clientConsent',
};
const SKIP = ['consent_pd', 'consent_ad', 'clientConsent', 'website', 'lead', 'ctx'];
const states = new WeakMap<HTMLFormElement, State>();
/** Телефоны с кодом другой страны: маска выключена */
const intl = new WeakSet<HTMLInputElement>();
const root = document.documentElement;
const emit = (type: 'goal' | 'param', detail: object) => document.dispatchEvent(new CustomEvent(type, { detail }));

const isField = (el: unknown): el is Field =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
const named = <T = HTMLInputElement>(f: HTMLFormElement, n: string) => f.elements.namedItem(n) as T | null;
/** «{form} {segment} {provider}» */
const lead = (f: HTMLFormElement) => named(f, 'lead')!.value.split(' ') as [FormId, string, Provider];
const ctxOf = (f: HTMLFormElement): LeadContext => {
  try {
    return JSON.parse(named(f, 'ctx')!.value || '{}');
  } catch {
    return {};
  }
};
const setCtx = (f: HTMLFormElement, c: LeadContext) => (named(f, 'ctx')!.value = JSON.stringify(c));
const hours = (): Hours =>
  JSON.parse(document.querySelector<HTMLElement>('.write__air')?.dataset.json ?? '{"from":"10:00","to":"21:00","off":[]}');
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

// ── Проверка ──

const BAD: Record<string, MsgKey> = {
  name: 'nameBad',
  clientName: 'nameBad',
  email: 'emailBad',
  inn: 'inn',
  agency: 'agency',
  tradeArea: 'area',
};
function message(x: Field, f: HTMLFormElement): string {
  const v = x.value.trim();
  const empty = () =>
    t(x.name === 'consent_ad' ? (lead(f)[0] === 'subscribe' ? 'consentAdSubscribe' : 'consentAdWaitlist') : (EMPTY[x.name] ?? 'required'));
  if (x instanceof HTMLInputElement && x.type === 'checkbox') return x.required && !x.checked ? empty() : '';
  if (x.type === 'tel') {
    const e = phoneError(v, x.name === 'phone' ? (named<HTMLSelectElement>(f, 'phoneCode')?.value ?? '') : '', x.required);
    return e && t(e);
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
  return bad[x.name] ? t(BAD[x.name]!) : '';
}

function setError(x: Field, msg: string) {
  const id = `${x.id}-err`;
  let err = document.getElementById(id);
  const ids = new Set((x.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean));
  if (msg) {
    if (!err) {
      err = (TPL?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined) ?? el('p', 'field__err');
      err.id = id;
      (x.closest('.field') ?? x.parentElement!).append(err);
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
const check = (x: Field, f: HTMLFormElement) => {
  const m = message(x, f);
  setError(x, m);
  return m;
};
const status = (f: HTMLFormElement, ...kids: Node[]) => f.querySelector('.lead__status')!.replaceChildren(...kids);

// ── Префилл, черновик, чип, старт продаж ──

function prefill(f: HTMLFormElement) {
  const c = ssGet<Contact>('form:contact');
  const name = named(f, 'name');
  const phone = named(f, 'phone');
  if (!c?.phone || !phone || phone.value) return;
  if (name && c.name && !name.value) name.value = c.name;
  phone.value = phonePretty(c.phone);
  if ((name && message(name, f)) || message(phone, f)) return;
  const boxes = [name, phone].flatMap((x) => (x ? [x.closest<HTMLElement>('.field')!] : []));
  boxes.forEach((b) => b.classList.add('lead__who'));
  const btn = el('button', '', t('edit'));
  btn.type = 'button';
  const line = el('p', 'lead__me', [c.name, phone.value].filter(Boolean).join(', '), ' · ', btn);
  btn.onclick = () => {
    boxes.forEach((b) => b.classList.remove('lead__who'));
    line.remove();
    (name ?? phone).focus();
  };
  boxes[0]!.before(line);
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
  // waitlist после старта продаж (D83): форма уходит звонком, рекламное согласие — по желанию
  const d = lf.dataset.start;
  if (d && root.classList.contains(`started-${d.replaceAll('-', '')}`)) {
    const [, seg, prov] = lead(f);
    named(f, 'lead')!.value = `callback ${seg} ${prov}`;
    const ad = named(f, 'consent_ad');
    if (ad) ad.required = false;
  }
  draft(f);
  prefill(f);
  const c = ctxOf(f);
  if (c.label && !f.querySelector('.lead__chip'))
    (f.querySelector('.lead__h') ?? f.firstElementChild)!.after(el('div', 'lead__ctx', el('p', 'lead__chip', c.label)));
  const cc = f.querySelector<HTMLDetailsElement>('.lead__cc');
  if (cc?.open) countries(cc);
}

/** «Номер другой страны»: <select name="phoneCode"> из #tpl-lead-err — при раскрытии */
function countries(d: HTMLDetailsElement) {
  if (!d.querySelector('select')) d.append(TPL!.content.querySelector('select')!.cloneNode(true));
}
/** Сборка заявки и транспорт — отдельным чанком без зависимостей, по первой отправке (80 §80.6.1) */
const sender = () => import('../payload');

// ── Отправка ──

/** «онлайн, суббота, 7 ноября, 13–16» — день или интервал выбраны; формат — подпись радио, дата — как в payload */
function chosen(f: HTMLFormElement, v: Values, h: Hours): string {
  const day = Number(v.day?.[0]);
  const slot = v.slot?.[0];
  if (!day && !slot) return '';
  const fmt = f.querySelector('[name=format]:checked')?.parentElement?.textContent?.trim() ?? '';
  return [fmt && fmt[0]!.toLowerCase() + fmt.slice(1), day && dayLong(slotDate(day, slot, Date.now(), h)), slot?.replace('-', '–')]
    .filter(Boolean)
    .join(', ');
}

/** Клон <template class="{cls}"> формы с подстановкой {code} {when} {email} {choice} */
function fill(f: HTMLFormElement, cls: string, vals: Record<string, string>): HTMLElement {
  const node = f.querySelector<HTMLTemplateElement>(`template.${cls}`)!.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeValue = n.nodeValue!.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
  return node;
}

async function send(lf: HTMLElement, f: HTMLFormElement) {
  const s = st(f);
  const [form, segment, provider] = lead(f);
  const btn = f.querySelector<HTMLButtonElement>('.lead__btn')!;
  const label = [...btn.childNodes];
  btn.style.minInlineSize = `${btn.offsetWidth}px`;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.replaceChildren(t('sending'));
  status(f);
  const v = values(f);
  const h = hours();
  const now = Date.now();
  const ctx = ctxOf(f);
  const intent =
    form === 'lot'
      ? ((lf.dataset.intent as 'book' | 'notify' | undefined) ?? (ctx.lotStatus === 'reserved' ? 'notify' : 'book'))
      : undefined;
  const { attrOf, buildPayload, paramsFor, submitLead } = await sender();
  const p = buildPayload(
    v,
    {
      form,
      segment: segment as 'retail',
      intent,
      place: (f.dataset.place as Place) || 'page',
      page: location.pathname,
      code: (s.code ??= leadCode()),
      ctx,
      attr: attrOf(lsGet('attr.v1', null), now),
      pdDoc: root.dataset.pdVer ?? 'soglasie-pd@1',
      adDoc: root.dataset.adVer ?? 'soglasie-reklama@1',
      now,
      fillMs: performance.now() - s.t0,
      hours: h,
    },
    { phoneOf, slotDate },
  );
  const mailto = document.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')?.href.slice(7).split('?')[0];
  const r = await submitLead(p, { provider, endpoint: f.action, mailto });
  btn.replaceChildren(...label);
  btn.disabled = false;
  btn.removeAttribute('aria-busy');
  if (!r.ok) {
    const fail = fill(f, 'lead__fail', {});
    if (r.error === 'validation') fail.querySelector('span')!.textContent = t('invalid');
    fail.querySelector('button')!.onclick = () => f.requestSubmit();
    return status(f, fail);
  }
  s.done = true;
  if (p.phone) ssSet('form:contact', { name: p.name, phone: p.phone } satisfies Contact);
  const all = ssGet<Drafts>('form:draft');
  if (all?.[form]) {
    delete all[form];
    ssSet('form:draft', all);
  }
  emit('goal', { name: leadGoal(form, intent), params: paramsFor(p, ctx.quizLots ? 'quiz' : undefined) });
  const choice = form === 'viewing' ? chosen(f, v, h) : '';
  const ok = fill(f, 'lead__done', { code: r.code, when: whenText(now, h), email: p.email ?? '', choice });
  if (!choice) ok.querySelector('.lead__ok-c')?.remove();
  f.style.minBlockSize = `${f.offsetHeight}px`;
  for (const c of f.children) (c as HTMLElement).hidden = true;
  f.append(ok);
  ok.querySelector<HTMLElement>('.lead__ok-h')?.focus();
}

function submit(lf: HTMLElement, f: HTMLFormElement) {
  const s = st(f);
  if (s.done || f.querySelector('[aria-busy]')) return;
  const bad = fields(f).filter((x) => x.type !== 'radio' && check(x, f));
  if (!bad.length) return void send(lf, f);
  const links = bad.flatMap((x, i) => {
    const a = el('a', '', (x.labels?.[0]?.textContent ?? x.name).replace(/\(необязательно\)/, '').trim());
    a.href = `#${x.id}`;
    return i ? [', ', a] : [a];
  });
  status(f, el('div', 'status status--err', summaryText(bad.length, t('summary')), ' ', ...links));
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
      if (f && isField(e.target) && st(f).dirty.has(e.target)) check(e.target, f);
    });
    this.addEventListener('change', (e) => this.#change(e));
    this.addEventListener('toggle', (e) => (e.target as Element).matches('.lead__cc') && countries(e.target as HTMLDetailsElement), true);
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
      submit(this, e.target as HTMLFormElement);
    });
    this.closest('dialog')?.addEventListener('close', () => {
      const f = this.querySelector('form');
      const s = f && states.get(f);
      if (f && s?.started && !s.done) emit('param', { name: 'form_abandon', value: { form: lead(f)[0] } });
    });
  }
  #input(e: Event) {
    const x = e.target;
    const f = (x as Element).closest?.('form');
    if (!isField(x) || !f) return;
    const s = st(f);
    if (!s.started) {
      s.started = true;
      emit('goal', { name: 'form_start', params: { form: lead(f)[0], place: f.dataset.place || 'page' } });
      void sender(); // чанк отправки — заранее: в момент отправки stub не делает ни одного запроса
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
      if (ph.value) check(ph, f);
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
