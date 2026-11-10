// Сборка заявки (80 §80.5 п. 2, §80.6.2): значения формы + контекст + код + место + атрибуция + согласия → LeadPayload.
// Чистая функция без DOM: её зовёт остров lead-form на отправке, тест сверяет итог со схемой lib/lead.ts (zod) по
// 12 формам. Метрика получает только paramsFor() — без ПДн, детей и семейного положения (D87).
// Часть второй ступени острова (чанк send.ts: первый ввод или отправка, ревью r1 perf P1-1). Без рантайм-импортов
// (phoneOf, slotDate — аргументом `lib`): у чанка не должно быть зависимостей — иначе обёртка __vitePreload не
// снялась бы (60 §60.8.1).
import type { FormId, LeadContext, Place, ViewingFormat, ZhkId } from '~/types/contracts';
import type { LeadPayload } from '~/lib/lead';
import type { Channel } from '~/lib/attr';
import type { phoneOf } from '~/lib/mask';
import type { slotDate, Hours } from '~/lib/hours';

/** Функции lib, которые сборке нужны (передаёт остров); часов в демо нет, пока у показа не выбран день */
export interface PayloadLib {
  phoneOf: typeof phoneOf;
  slotDate?: typeof slotDate;
}

/** Значения формы: имя поля → непустые значения (FormData без пустых строк) */
export type Values = Record<string, string[]>;

export interface Meta {
  form: FormId;
  segment: LeadPayload['segment'];
  intent?: 'book' | 'notify';
  place: Place;
  page: string;
  code: string;
  ctx: LeadContext;
  attr: { first?: Channel; last?: Channel };
  /** Версии документов из <html data-pd-ver data-ad-ver> */
  pdDoc: string;
  adDoc: string;
  now: number;
  fillMs: number;
  /** Часы офиса — для даты дня показа (нет — дня нет: часы грузятся с «Выбрать формат и время») */
  hours?: Hours;
  /** VIP формы показа (FormJson.vip): порог цены лота и ЖК класса premium — сегмент по итоговому ЖК заявки */
  vip?: readonly [number, ...string[]];
}

/** Версии согласий, если <html data-pd-ver data-ad-ver> не задан (D59; тест сверяет с frontmatter content/legal) */
export const DOCS = { pd: 'soglasie-pd@1', ad: 'soglasie-reklama@1' } as const;

const ZK = new Set<string>(['sg', 'sl', 'tz', 'oy', 'vl']);
const FORMATS = new Set<string>(['office', 'site', 'showroom', 'online']);
const APPS = new Set<string>(['max', 'telemost', 'vk']);

/** attr.v1 → {first, last} для заявки: то же правило, что lib/attr.ts (TTL 90 дней от last ?? first) */
export function attrOf(s: { v?: number; first?: Channel; last?: Channel } | null, now: number): Meta['attr'] {
  const t = s?.v === 1 && s.first ? Date.parse((s.last ?? s.first).ts) : NaN;
  return now - t < 90 * 864e5 ? { first: s!.first, last: s!.last } : {};
}

/** «2026-11-03T21:00:00.000+03:00» */
export const isoMskNow = (now: number) => new Date(now + 3 * 36e5).toISOString().replace('Z', '+03:00');

export function buildPayload(v: Values, m: Meta, { phoneOf, slotDate }: PayloadLib): LeadPayload {
  const one = (k: string) => v[k]?.[0]?.trim() || undefined;
  const has = (k: string, x: string) => !!v[k]?.includes(x);
  const c = m.ctx;
  const ad = !!one('consent_ad');
  const hp = one('website') ?? '';
  const p: LeadPayload = {
    kind: 'lead',
    v: 1,
    form: m.form,
    segment: m.segment,
    place: m.place,
    code: m.code,
    page: m.page,
    lotStatusChecked: false,
    attr: m.attr,
    consent: { pd: true, ad, pdDoc: m.pdDoc, ...(ad ? { adDoc: m.adDoc } : {}), ts: isoMskNow(m.now) },
    hp,
    fillMs: Math.max(0, Math.round(m.fillMs)),
  };
  if (m.intent) p.intent = m.intent;
  for (const k of ['topic', 'label', 'korpus', 'lotId', 'lotPrice', 'lotStatus', 'plan', 'unit', 'purchase', 'calc'] as const)
    if (c[k] !== undefined) (p as Record<string, unknown>)[k] = c[k];
  // чип любого источника (кнопка, квиз, сегмент) — не длиннее схемы (D59: label ≤ 80), иначе endpoint ответит 422
  if (c.label) p.label = c.label.length > 80 ? `${c.label.slice(0, 79).trimEnd()}…` : c.label;
  for (const k of ['quiz', 'quizLots', 'favorites', 'compare'] as const) if (c[k]?.length) p[k] = c[k];
  const zk = c.zhk ?? one('zhk');
  if (zk && ZK.has(zk)) p.complex = zk as ZhkId;
  // VIP (80 §80.4, D52): флаг контекста, цена лота от порога или ЖК класса premium — и выбранный в «Выбрать формат и
  // время», не только из data-ctx (ревью r3 spec P2-2: одна заявка — один сегмент)
  const [from = Infinity, ...prem]: readonly (number | string)[] = m.vip ?? [];
  if (m.segment === 'retail' && (c.vip || (c.lotPrice ?? 0) >= +from || prem.includes(p.complex ?? ''))) p.segment = 'vip';
  const name = one('name');
  if (name) p.name = name;
  const ph = one('phone') ? phoneOf(one('phone')!, one('phoneCode')) : null;
  if (ph) [p.phone, p.phoneCountry] = [ph.phone, ph.country];
  const email = one('email');
  if (email) p.email = email.toLowerCase();

  if (m.form === 'viewing') {
    const format = (one('format') ?? c.format ?? 'office') as ViewingFormat;
    const day = Number(one('day'));
    const slot = one('slot') as NonNullable<LeadPayload['viewing']>['slot'];
    p.viewing = { format: FORMATS.has(format) ? format : 'office' };
    if (format === 'online' && APPS.has(one('app') ?? '')) p.viewing.app = one('app') as 'max';
    if (day >= 1 && day <= 7 && slotDate && m.hours) p.viewing.date = slotDate(day, slot, m.now, m.hours);
    if (slot) p.viewing.slot = slot;
    if (one('transfer')) p.viewing.transfer = true;
  }
  if (m.form === 'remote') {
    p.viewing = { format: 'online' };
    if (APPS.has(one('app') ?? '')) p.viewing.app = one('app') as 'max';
    if (one('city')) p.viewing.city = one('city')!.slice(0, 60);
  }
  if (m.form === 'lot' && m.intent === 'book' && (has('addon', 'parking') || has('addon', 'storage')))
    p.addons = { parking: has('addon', 'parking'), storage: has('addon', 'storage') };
  if (m.form === 'parking') {
    const k = one('parkingKind') ?? 'parking';
    p.addons = { parking: k !== 'storage', storage: k !== 'parking' };
  }
  if (m.form === 'mortgage') {
    const prog = one('program');
    if (prog === 'family') [p.purchase, p.calc] = ['family', { ...c.calc, program: 'family' }];
    else if (prog === 'market') [p.purchase, p.calc] = [c.purchase ?? 'mortgage', { ...c.calc, program: c.calc?.program ?? 'market' }];
    else p.purchase = c.purchase ?? 'unknown';
  }
  if (m.form === 'tradein') {
    const rooms = Number(one('tradeRooms'));
    const area = Number(one('tradeArea')?.replace(',', '.'));
    const t: NonNullable<LeadPayload['tradein']> = {};
    if (one('tradeRooms') && rooms >= 0 && rooms <= 4) t.rooms = rooms;
    if (one('tradeCity')) t.city = one('tradeCity')!.slice(0, 60);
    if (area >= 10 && area <= 500) t.area = area;
    p.tradein = t;
  }
  if (m.form === 'partner') {
    const cp = phoneOf(one('clientPhone') ?? '');
    p.partner = {
      agency: one('agency') ?? '',
      inn: (one('inn') ?? '').replace(/\D/g, ''),
      clientName: one('clientName') ?? '',
      clientPhone: cp?.phone ?? '',
      clientConsent: true,
    };
  }
  if (hp || p.fillMs < 3000) p.suspect = true;
  return p;
}

/** Параметры цели успеха (80 §80.14): без ПДн; пустые ключи JSON отбрасывает */
export function paramsFor(p: LeadPayload, from?: string): Record<string, unknown> {
  return {
    zk: p.complex,
    lot: p.lotId,
    unit: p.unit,
    place: p.place,
    format: p.viewing?.format,
    vip: p.form === 'viewing' || p.form === 'quiz' ? p.segment === 'vip' : undefined,
    from,
    country: p.form === 'remote' ? p.phoneCountry : undefined,
    purchase: p.purchase,
    topic: p.topic,
    program: p.calc?.program,
    rooms: p.tradein?.rooms,
    count: p.quizLots?.length,
    kind: p.form === 'parking' ? (p.addons?.parking && p.addons.storage ? 'both' : p.addons?.storage ? 'storage' : 'parking') : undefined,
  };
}
