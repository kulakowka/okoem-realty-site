// Схема заявки (D59, 80 §80.6.2, 70 §70.10.4): zod для тестов, сборки и эндпоинта (P1). В клиенте — только
// `import type` (гейт [client-deps]): остров собирает payload сам (components/forms/payload.ts), тест сверяет его здесь.
// Обязательность по формам — superRefine; ЖК с демонстрационным залом и ЖК `presale` — из данных (контекст схемы).
import { z } from 'zod';
import { FORM_IDS, ZHK_IDS, type FormId, type Place, type ZhkId } from '../types/contracts.ts';
import { CODE_RE } from './code.ts';

/** Place рантаймом (§7.3, 80 §80.2.1); тип сверяется с contracts.ts в обе стороны */
export const PLACES = [
  'page',
  'header',
  'subnav',
  'bar',
  'hero',
  'menu',
  'napisat',
  'final',
  'zhk',
  'plan',
  'lot',
  'catalog',
  'empty',
  'chess',
  'quiz',
  'kak-kupit',
  'akcii',
  'novosti',
  'zhurnal',
  'stroyka',
  'dokumenty',
  'kommerciya',
  'parking',
  'kontakty',
  'partneram',
  'izbrannoe',
  'sravnenie',
  'faq',
  'footer',
  'success',
  '404',
] as const satisfies readonly Place[];
type Exact = Exclude<Place, (typeof PLACES)[number]> extends never ? true : never;
export const PLACES_EXACT: Exact = true;

export const SEGMENTS = ['retail', 'vip', 'commercial', 'partner'] as const;
export const VIEWING_FORMATS = ['office', 'site', 'showroom', 'online'] as const;
export const VIEWING_APPS = ['max', 'telemost', 'vk'] as const;
export const SLOTS = ['10-13', '13-16', '16-19', '19-21'] as const;
export const PURCHASES = ['mortgage', 'family', 'installment', 'cash', 'tradein', 'unknown'] as const;
export const BODY_MAX = 32 * 1024;

const NAME_RE = /^[\p{L}][\p{L}\s'’.-]{1,59}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+\d{8,15}$/;
const ISO_MSK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?\+03:00$/;
const PATH = z.string().regex(/^\/[^\s?#]*$/);
const str = (max: number) => z.string().min(1).max(max);
const ids = (max: number) => z.array(str(80)).max(max);

export const Channel = z
  .object({
    src: str(100).optional(),
    med: str(100).optional(),
    cmp: str(100).optional(),
    cnt: str(100).optional(),
    trm: str(100).optional(),
    erid: str(100).optional(),
    ref: str(100).optional(),
    landing: PATH,
    ts: z.iso.datetime({ offset: true }),
  })
  .strict();

const Viewing = z
  .object({
    format: z.enum(VIEWING_FORMATS),
    app: z.enum(VIEWING_APPS).optional(),
    date: z.iso.date().optional(),
    slot: z.enum(SLOTS).optional(),
    city: str(60).optional(),
    transfer: z.boolean().optional(),
  })
  .strict();

const Base = z
  .object({
    kind: z.literal('lead'),
    v: z.literal(1),
    form: z.enum(FORM_IDS),
    intent: z.enum(['book', 'notify']).optional(),
    segment: z.enum(SEGMENTS),
    place: z.enum(PLACES),
    code: z.string().regex(CODE_RE),
    page: PATH,
    topic: z.literal('prices').optional(),
    label: str(80).optional(),
    complex: z.enum(ZHK_IDS).optional(),
    korpus: str(10).optional(),
    lotId: str(40).optional(),
    lotPrice: z.int().positive().optional(),
    lotStatus: z.enum(['free', 'reserved']).optional(),
    lotStatusChecked: z.literal(false), // D19: статус не перепроверен (status.json — P1)
    plan: str(80).optional(),
    unit: str(40).optional(),
    name: z.string().regex(NAME_RE).optional(),
    phone: z.string().regex(PHONE_RE).optional(),
    phoneCountry: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    email: z.string().max(120).regex(EMAIL_RE).optional(),
    viewing: Viewing.optional(),
    addons: z.object({ parking: z.boolean().optional(), storage: z.boolean().optional() }).strict().optional(),
    purchase: z.enum(PURCHASES).optional(),
    calc: z
      .object({
        program: z.enum(['market', 'family', 'combo']).optional(),
        downPct: z.number().min(0).max(90).optional(),
        kids: z.int().min(1).max(5).optional(),
      })
      .strict()
      .optional(),
    tradein: z
      .object({ rooms: z.int().min(0).max(4).optional(), city: str(60).optional(), area: z.number().min(10).max(500).optional() })
      .strict()
      .optional(),
    partner: z
      .object({
        agency: z.string().min(2).max(120),
        inn: z.string().regex(/^\d{10}(\d{2})?$/),
        clientName: z.string().regex(NAME_RE),
        clientPhone: z.string().regex(PHONE_RE),
        clientConsent: z.literal(true),
      })
      .strict()
      .optional(),
    quiz: ids(16).optional(),
    quizLots: ids(12).optional(),
    favorites: ids(50).optional(),
    compare: ids(4).optional(),
    attr: z.object({ first: Channel.optional(), last: Channel.optional() }).strict(), // ids, touches — P1 (D87)
    consent: z
      .object({
        pd: z.literal(true),
        ad: z.boolean(),
        pdDoc: z.string().regex(/^soglasie-pd@\d+$/),
        adDoc: z
          .string()
          .regex(/^soglasie-reklama@\d+$/)
          .optional(),
        ts: z.string().regex(ISO_MSK),
      })
      .strict(),
    hp: z.string().max(200),
    fillMs: z.int().min(0),
    suspect: z.boolean().optional(),
  })
  .strict();

export type LeadPayload = z.infer<typeof Base>;
/** P1: discriminatedUnion('kind', [LeadPayload, HeardFromPayload, TouchPayload]) */
export type Submission = LeadPayload;

export interface LeadRules {
  /** ЖК с демонстрационным залом (company.salesOffices[].showroom) */
  showroom: readonly ZhkId[];
  /** ЖК в `presale` — только у них `waitlist` (D86 п. 2) */
  presale: readonly ZhkId[];
}

/** Обязательные поля по формам (80 §80.6.2): ключ — путь в payload */
const REQUIRED: Record<FormId, readonly string[]> = {
  callback: ['phone'],
  commercial: ['phone'],
  parking: ['phone'],
  viewing: ['name', 'phone', 'viewing'],
  lot: ['intent', 'lotId', 'phone'],
  quiz: ['phone', 'quiz', 'quizLots'],
  mortgage: ['name', 'phone'],
  remote: ['name', 'phone'],
  tradein: ['name', 'phone'],
  partner: ['name', 'phone', 'partner'],
  waitlist: ['phone', 'complex'],
  subscribe: ['email'],
};

/** Схема заявки с правилами данных; вне Node (эндпоинт P1) правила передаются явно */
export function leadSchema(rules: LeadRules) {
  return Base.superRefine((p, ctx) => {
    const miss = (path: string, message = 'обязательное поле') => ctx.addIssue({ code: 'custom', path: [path], message });
    for (const k of REQUIRED[p.form]) {
      const v = (p as Record<string, unknown>)[k];
      if (v == null || (Array.isArray(v) && !v.length)) miss(k);
    }
    if (p.consent.ad !== !!p.consent.adDoc) miss('consent', 'adDoc только вместе с ad');
    if (p.form === 'viewing' && p.viewing?.format === 'showroom' && !(p.complex && rules.showroom.includes(p.complex)))
      miss('complex', 'демонстрационный зал — только ЖК с залом');
    if (p.form === 'lot' && p.intent === 'book') for (const k of ['name', 'lotPrice'] as const) if (p[k] == null) miss(k);
    if (p.form === 'partner' && p.segment !== 'partner') miss('segment', 'partner');
    if (p.form === 'commercial' && p.segment !== 'commercial') miss('segment', 'commercial');
    if ((p.form === 'waitlist' || p.form === 'subscribe') && !p.consent.ad) miss('consent', 'согласие на рекламу обязательно');
    if (p.form === 'waitlist' && p.complex && !rules.presale.includes(p.complex)) miss('complex', 'лист ожидания — только presale');
    if (p.form === 'subscribe' && (p.phone || p.name)) miss('phone', 'подписка — только почта');
    if (JSON.stringify(p).length > BODY_MAX) miss('kind', 'тело > 32 КБ');
  });
}
