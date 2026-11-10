// Вторая ступень острова lead-form (80 §80.5, 70 §70.14.6; ревью r1 perf P0-2, P1-1) — чанк по первому вводу или
// отправке: тексты ошибок и сводки, сборка LeadPayload (payload.ts), транспорт (submit.ts), «Отправляем…», успех,
// ошибка с [Повторить] тем же кодом, form:contact, цель успеха; msg:code и код в адресах мессенджеров страницы — только
// в проде (80 §80.9, §80.12, D84).
// Успех — на месте формы: заголовок «Заявка принята» и фокус на нём; форма держит свою высоту (min-block-size — CLS 0,
// 80 §80.5, всегда: окно hadRecentInput 500 мс stub 400 мс не гарантирует — сдвиг 0,0137 на 468–540 мс, ревью r2 perf
// P2-3), успех — по её центру (CSS). Скрытые успехом дети формы помечены классом lead__hid — клон в #lead их вернёт.
// Функции lib, которые есть в острове (маска, код, цель), и часы (чанк hours; в демо — только у показа с выбранным
// днём) — аргументами: у чанка нет зависимостей (60 §60.8.1).
import type { FormId, LeadContext, Place } from '~/types/contracts';
import type { phoneOf } from '~/lib/mask';
import type * as Hours from '~/lib/hours';
import { DEMO } from './demo';
import { attrOf, buildPayload, DOCS, paramsFor, type Values } from './payload';
import { submitLead, type Provider } from './submit';
import { MSG } from './texts';

/** Код заявки в адресах мессенджеров страницы (прод; 80 §80.9) — чанк без зависимостей */
const msg = () => import('./msg');

export { MSG, summaryText } from './texts';

export interface SendState {
  t0: number;
  done?: boolean;
  code?: string;
}
export interface SendDeps {
  s: SendState;
  lead: [FormId, string, Provider?];
  ctx: LeadContext;
  values: Values;
  leadCode: () => string;
  phoneOf: typeof phoneOf;
  leadGoal: (form: FormId, intent?: 'book' | 'notify') => string;
  /** Часы: прод — всегда ({when}); демо — показ с выбранным днём (дата слота, «Вы выбрали») */
  hours?: typeof Hours;
}

/** {place} прод-успеха показа по формату (70 §70.14.6); в демо успех без места */
const PLACE: Record<string, string> = {
  office: 'офис продаж',
  site: 'павильон в ЖК',
  showroom: 'демонстрационный зал',
  online: 'онлайн по видео',
};
const root = document.documentElement;
const json = <T>(area: 'sessionStorage' | 'localStorage', k: string): T | null => {
  try {
    return JSON.parse(window[area].getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const ssSet = (k: string, v: unknown) => {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

/** Клон <template class="{cls}"> формы с подстановкой {code} {when} {email} {choice} */
function fill(f: HTMLFormElement, cls: string, vals: Record<string, string>): HTMLElement {
  const node = f.querySelector<HTMLTemplateElement>(`template.${cls}`)!.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeValue = n.nodeValue!.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
  return node;
}

/**
 * Выбор показа для успеха (70 §70.14.6): демо — «онлайн, суббота, 7 ноября, 13–16» (выбран день или интервал);
 * прод — «суббота, 7 ноября, 13:00–16:00, офис продаж» (только с днём; место — по формату)
 */
function chosen(f: HTMLFormElement, v: Values, date: string | undefined, H?: typeof Hours): string {
  const slot = v.slot?.[0];
  const day = date && H ? H.dayLong(date).replace(/ (?=\D+$)/, '\u00a0') : ''; // «10 ноября» одной строкой
  const fmt = f.querySelector<HTMLInputElement>('[name=format]:checked');
  if (!DEMO) return day && [day, slot?.replace(/(\d+)-(\d+)/, '$1:00–$2:00'), PLACE[fmt?.value ?? '']].filter(Boolean).join(', ');
  if (!day && !slot) return '';
  const t = fmt?.parentElement?.textContent?.trim() ?? '';
  return [t && t[0]!.toLowerCase() + t.slice(1), day, slot?.replace('-', '–')].filter(Boolean).join(', ');
}

export async function send(lf: HTMLElement, f: HTMLFormElement, d: SendDeps): Promise<void> {
  const { s, ctx, values: v, hours: H } = d;
  const [form, segment, provider = 'stub'] = d.lead;
  const btn = f.querySelector<HTMLButtonElement>('.lead__btn')!;
  const label = [...btn.childNodes];
  btn.replaceChildren(MSG.sending);
  // часы офиса — data-json строки «Сейчас на связи» (#napisat есть на каждой странице)
  const h = JSON.parse(document.querySelector<HTMLElement>('.write__air')?.dataset.json ?? '{"from":"10:00","to":"21:00","off":[]}');
  const now = Date.now();
  const intent =
    form === 'lot'
      ? ((lf.dataset.intent as 'book' | 'notify' | undefined) ?? (ctx.lotStatus === 'reserved' ? 'notify' : 'book'))
      : undefined;
  const p = buildPayload(
    v,
    {
      form,
      segment: segment as 'retail',
      intent,
      place: (f.dataset.place as Place) || 'page',
      page: location.pathname,
      code: (s.code ??= d.leadCode()),
      ctx,
      attr: attrOf(json('localStorage', 'attr.v1'), now),
      pdDoc: root.dataset.pdVer ?? DOCS.pd,
      adDoc: root.dataset.adVer ?? DOCS.ad,
      now,
      fillMs: performance.now() - s.t0,
      hours: h,
    },
    { phoneOf: d.phoneOf, slotDate: H?.slotDate },
  );
  const mailto = document.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')?.href.slice(7).split('?')[0];
  const r = await submitLead(p, { provider, endpoint: f.action, mailto });
  btn.replaceChildren(...label);
  btn.removeAttribute('aria-disabled');
  btn.removeAttribute('aria-busy');
  btn.style.minInlineSize = '';
  const status = f.querySelector('.lead__status')!;
  if (!r.ok) {
    const fail = fill(f, 'lead__fail', {});
    if (r.error === 'validation') fail.querySelector('span')!.textContent = MSG.invalid;
    fail.querySelector('button')!.onclick = () => f.requestSubmit();
    return void status.replaceChildren(fail);
  }
  s.done = true;
  if (p.phone) ssSet('form:contact', { name: p.name, phone: p.phone });
  if (!DEMO) ssSet('msg:code', r.code); // мессенджер после заявки — с её кодом (80 §80.9, §80.12: только прод)
  const all = json<Record<string, Values>>('sessionStorage', 'form:draft');
  if (all?.[form]) {
    delete all[form];
    ssSet('form:draft', all);
  }
  document.dispatchEvent(
    new CustomEvent('goal', { detail: { name: d.leadGoal(form, intent), params: paramsFor(p, ctx.quizLots ? 'quiz' : undefined) } }),
  );
  const choice = form === 'viewing' ? chosen(f, v, p.viewing?.date, H) : '';
  const ok = fill(f, 'lead__done', { code: r.code, when: H?.whenText(now, h) ?? '', email: p.email ?? '', choice });
  ok.querySelectorAll(choice ? '.lead__ok-n' : '.lead__ok-y').forEach((e) => e.remove());
  f.style.minBlockSize = `${f.offsetHeight}px`;
  for (const c of f.children as HTMLCollectionOf<HTMLElement>)
    if (!c.hidden) {
      c.hidden = true;
      c.classList.add('lead__hid');
    }
  f.append(ok);
  if (!DEMO) void msg().then((m) => m.codeLinks(r.code));
  ok.querySelector<HTMLElement>('.lead__ok-h')?.focus();
}
