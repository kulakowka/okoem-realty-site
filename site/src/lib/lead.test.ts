import { describe, expect, it } from 'vitest';
import { FORM_IDS, type FormId, type LeadContext } from '../types/contracts';
import { company } from '../data/company';
import { buildPayload as build, DOCS, paramsFor, type Meta, type Values } from '../components/forms/payload';
import { phoneOf } from './mask';
import { slotDate } from './hours';
import { FORMS, formJson, leadRules, segmentOf } from '../components/forms/forms.config';
import { lotsOf } from './catalog/indexes';
import { leadSchema, PLACES } from './lead';

const schema = leadSchema(leadRules());
const buildPayload = (v: Values, m: Meta) => build(v, m, { phoneOf, slotDate });
const NOW = Date.parse('2026-11-03T09:00:00Z'); // вторник, 12:00 МСК
const lot = lotsOf({ scope: 'pages' } as never).find((u) => u.status === 'free')!;

/** Значения «как заполнил человек» по полям формы */
function filled(form: FormId): Values {
  const v: Values = { consent_pd: ['1'] };
  for (const f of FORMS[form].fields) {
    if (f === 'name') v.name = ['Анна'];
    if (f === 'phone') v.phone = ['+7 (916) 123-45-67'];
    if (f === 'email') v.email = ['Anna@Example.ru'];
    if (f === 'agency') v.agency = ['Метры и квадраты'];
    if (f === 'inn') v.inn = ['7701234567'];
    if (f === 'clientName') v.clientName = ['Ольга'];
    if (f === 'clientPhone') v.clientPhone = ['8 (903) 000-11-22'];
    if (f === 'tradeArea') v.tradeArea = ['54,5'];
    if (f === 'tradeRooms') v.tradeRooms = ['2'];
    if (f === 'program') v.program = ['family'];
  }
  if (FORMS[form].adRequired) v.consent_ad = ['1'];
  if (form === 'partner') v.clientConsent = ['1'];
  return v;
}
const CTX: Partial<Record<FormId, LeadContext>> = {
  lot: { lotId: lot.id, lotPrice: lot.price, lotStatus: 'free', zhk: lot.projectId as 'tz' },
  quiz: { quiz: ['who:family', 'budget:15-25'], quizLots: [lot.id] },
  waitlist: { zhk: 'vl' },
  commercial: { unit: 'tz-k1-p3' },
};
const meta = (form: FormId, extra: Partial<Meta> = {}): Meta => ({
  form,
  segment: segmentOf(form, CTX[form]),
  intent: form === 'lot' ? 'book' : undefined,
  place: 'page',
  page: '/zapis-na-prosmotr/',
  code: 'K4F2Q7',
  ctx: CTX[form] ?? {},
  attr: {},
  pdDoc: 'soglasie-pd@1',
  adDoc: 'soglasie-reklama@1',
  now: NOW,
  fillMs: 8000,
  hours: company.hours,
  ...extra,
});
const ok = (form: FormId, v = filled(form), m = meta(form)) => schema.safeParse(buildPayload(v, m));

describe('lib/lead.ts + buildPayload (80 §80.6.2, §80.17)', () => {
  it.each(FORM_IDS)('%s: заполненная форма проходит схему', (form) => {
    const r = ok(form);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
  // каждое обязательное поле каждой из 12 форм (ревью r1 spec P2-8: раньше — только первое)
  it.each(FORM_IDS.flatMap((form) => FORMS[form].required.map((f) => [form, f] as const)))('%s без «%s» — отказ', (form, f) => {
    const v = filled(form);
    delete v[f];
    expect(ok(form, v).success).toBe(false);
  });
  it('label любого источника ≤ 80 (D59): длинный чип обрезается с «…» и проходит схему', () => {
    const label = `Подбор: ${'Для семьи с детьми, Две спальни, Семейная ипотека, '.repeat(3)}`;
    const p = buildPayload(filled('callback'), meta('callback', { ctx: { label } }));
    expect(p.label!.length).toBeLessThanOrEqual(80);
    expect(p.label!.endsWith('…')).toBe(true);
    expect(schema.safeParse(p).success).toBe(true);
    expect(buildPayload(filled('callback'), meta('callback', { ctx: { label: 'Запись на показ' } })).label).toBe('Запись на показ');
  });
  it('subscribe и waitlist без consent_ad — отказ; прочие — можно', () => {
    for (const form of ['subscribe', 'waitlist'] as const) {
      const v = filled(form);
      delete v.consent_ad;
      expect(ok(form, v).success).toBe(false);
    }
    expect(ok('callback').data?.consent).toMatchObject({ pd: true, ad: false });
    expect(ok('callback').data?.consent).not.toHaveProperty('adDoc');
    expect(ok('callback', { ...filled('callback'), consent_ad: ['1'] }).data?.consent.adDoc).toBe('soglasie-reklama@1');
  });
  it('showroom — только ЖК с демонстрационным залом (vl), waitlist — только presale', () => {
    expect(leadRules()).toEqual({ showroom: ['vl'], presale: ['vl'] });
    const v = { ...filled('viewing'), format: ['showroom'] };
    expect(ok('viewing', v, meta('viewing', { ctx: { zhk: 'vl' } })).success).toBe(true);
    expect(ok('viewing', v, meta('viewing', { ctx: { zhk: 'tz' } })).success).toBe(false);
    expect(ok('viewing', v).success).toBe(false);
    expect(ok('waitlist', filled('waitlist'), meta('waitlist', { ctx: { zhk: 'tz' } })).success).toBe(false);
  });
  it('показ: формат по умолчанию, день и интервал → дата; приложение только онлайн', () => {
    const p = ok('viewing', { ...filled('viewing'), format: ['online'], app: ['vk'], day: ['6'], slot: ['13-16'] }).data!;
    expect(p.viewing).toEqual({ format: 'online', app: 'vk', date: '2026-11-07', slot: '13-16' });
    expect(ok('viewing').data!.viewing).toEqual({ format: 'office' });
    expect(ok('viewing', { ...filled('viewing'), app: ['vk'] }).data!.viewing).toEqual({ format: 'office' });
  });
  it('телефон нормализуется, страна — RU/KZ/код; ПДн почты — в нижнем регистре', () => {
    expect(ok('callback').data).toMatchObject({ phone: '+79161234567', phoneCountry: 'RU' });
    const kz = ok('callback', { ...filled('callback'), phone: ['+7 701 234 56 78'] }).data!;
    expect(kz.phoneCountry).toBe('KZ');
    const by = ok('callback', { ...filled('callback'), phone: ['29 123 45 67'], phoneCode: ['BY'] }).data!;
    expect(by).toMatchObject({ phone: '+375291234567', phoneCountry: 'BY' });
    expect(ok('subscribe').data!.email).toBe('anna@example.ru');
  });
  it('бронь: lotStatusChecked=false, допы; notify — без имени', () => {
    const p = ok('lot', { ...filled('lot'), addon: ['storage'] }).data!;
    expect(p).toMatchObject({ intent: 'book', lotId: lot.id, lotStatusChecked: false, addons: { parking: false, storage: true } });
    const n = buildPayload(
      { phone: ['89161234567'], consent_pd: ['1'] },
      meta('lot', { intent: 'notify', ctx: { lotId: lot.id, lotStatus: 'reserved' } }),
    );
    expect(schema.safeParse(n).success).toBe(true);
    const noName = buildPayload({ phone: ['89161234567'], consent_pd: ['1'] }, meta('lot'));
    expect(schema.safeParse(noName).success).toBe(false); // бронь — с именем и ценой
  });
  it('VIP — по флагу, цене ≥ порога и классу premium; partner и commercial — по форме', () => {
    expect(segmentOf('viewing', { lotPrice: company.sales.vipThreshold })).toBe('vip');
    expect(segmentOf('viewing', { lotPrice: company.sales.vipThreshold - 1 })).toBe('retail');
    expect(segmentOf('viewing', { zhk: 'sl' })).toBe('vip');
    expect(segmentOf('viewing', { zhk: 'tz' })).toBe('retail');
    expect(segmentOf('partner')).toBe('partner');
    expect(segmentOf('commercial', { zhk: 'sl' })).toBe('commercial');
    expect(buildPayload(filled('viewing'), meta('viewing', { ctx: { vip: true } })).segment).toBe('vip');
  });
  it('VIP по ЖК, выбранному в «Выбрать формат и время», и по цене лота — как с карточки зала (ревью r3 spec P2-2)', () => {
    const vip = formJson('viewing')!.vip!;
    const seg = (zhk: string, ctx = {}) => buildPayload({ ...filled('viewing'), zhk: [zhk] }, meta('viewing', { ctx, vip })).segment;
    expect(seg('sl')).toBe('vip');
    expect(seg('vl')).toBe('vip');
    expect(seg('tz')).toBe('retail');
    expect(seg('tz', { lotPrice: company.sales.vipThreshold })).toBe('vip');
    expect(buildPayload({ ...filled('viewing'), zhk: ['sl'] }, meta('viewing')).segment).toBe('retail'); // без FormJson.vip — как было
    // форма partner — сегмент по форме, ЖК premium его не меняет
    expect(buildPayload(filled('partner'), meta('partner', { vip, ctx: { zhk: 'sl' } })).segment).toBe('partner');
  });
  it('дата дня — только с часами (в демо часы грузятся с «Выбрать формат и время»)', () => {
    const v = { ...filled('viewing'), day: ['6'], slot: ['13-16'] };
    expect(buildPayload(v, meta('viewing')).viewing!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(buildPayload(v, meta('viewing', { hours: undefined })).viewing!.date).toBeUndefined();
  });
  it('антиспам: honeypot или < 3 с — suspect, заявку не отбрасываем', () => {
    expect(ok('callback', { ...filled('callback'), website: ['spam.example'] }).data!.suspect).toBe(true);
    expect(ok('callback', filled('callback'), meta('callback', { fillMs: 1200 })).data!.suspect).toBe(true);
    expect(ok('callback').data!.suspect).toBeUndefined();
  });
  it('нет ids, gclid, under7, детей в quiz; параметры целей без ПДн', () => {
    const p = ok('quiz').data!;
    const s = JSON.stringify(p);
    expect(s).not.toMatch(/ids|gclid|ymClientId|under7|kids/);
    for (const form of FORM_IDS) {
      const params = JSON.stringify(paramsFor(ok(form).data!));
      expect(params).not.toMatch(/Анна|Ольга|\+7|@|7701234567/);
    }
    expect(paramsFor(ok('viewing').data!)).toMatchObject({ format: 'office', vip: false });
  });
  it('место — из списка Place; тело ≤ 32 КБ', () => {
    expect(PLACES).toContain('napisat');
    const big = buildPayload(filled('callback'), meta('callback', { ctx: { favorites: Array.from({ length: 51 }, (_, i) => `l${i}`) } }));
    expect(schema.safeParse(big).success).toBe(false);
  });
});

// pdDoc/adDoc = frontmatter (80 §80.17, D59): документы — зона content (src/content/legal); до их влития тест молчит
const LEGAL = import.meta.glob<string>('../content/legal/soglasie-*.md', { eager: true, query: '?raw', import: 'default' });
const version = (doc: string) => /^version:\s*(\d+)\s*$/m.exec(LEGAL[`../content/legal/${doc}.md`] ?? '')?.[1];
describe.skipIf(!Object.keys(LEGAL).length)('версии согласий в заявке = frontmatter content/legal (D59)', () => {
  it('soglasie-pd, soglasie-reklama', () => {
    expect(DOCS.pd).toBe(`soglasie-pd@${version('soglasie-pd')}`);
    expect(DOCS.ad).toBe(`soglasie-reklama@${version('soglasie-reklama')}`);
  });
});
