// 12 форм (80 §80.4, 70 §70.14.6, D86): поля, обязательность, сегмент, цель и тексты; сборка разметки — LeadForm.astro.
// Только SSR (данные — chrome-data и lib/catalog); остров читает готовую разметку и ctx.
import type { FormId, LeadContext, ZhkId } from '~/types/contracts';
import { leadGoal, type GoalName } from '~/data/goals';
import { dateText, hoursText } from '~/lib/format';
import { FORMS as PL, plural } from '~/lib/plural';
import { lotView, planView } from '~/lib/catalog/indexes';
import type { LotView, PlanView, ZhkView } from '~/types/catalog';
import { company, ZHK, zhkById } from '../layout/chrome-data';
import type { LeadRules } from '~/lib/lead';

export type FieldId =
  | 'name'
  | 'phone'
  | 'email'
  | 'program'
  | 'city'
  | 'app'
  | 'tradeRooms'
  | 'tradeCity'
  | 'tradeArea'
  | 'agency'
  | 'inn'
  | 'clientName'
  | 'clientPhone'
  | 'zhk'
  | 'parkingKind'
  | 'addons';

export interface FormDef {
  id: FormId;
  /** Поля по порядку; согласия и honeypot — у всех */
  fields: readonly FieldId[];
  required: readonly FieldId[];
  /** consent_ad обязателен (D86 п. 1) */
  adRequired?: true;
  /** Сегмент по форме; retail/vip — по контексту */
  segment?: 'partner' | 'commercial';
  /** Чип контекста над полями */
  chip?: true;
}

export const FORMS: Record<FormId, FormDef> = {
  callback: { id: 'callback', fields: ['phone'], required: ['phone'], chip: true },
  viewing: { id: 'viewing', fields: ['name', 'phone'], required: ['name', 'phone'], chip: true },
  lot: { id: 'lot', fields: ['name', 'phone', 'addons'], required: ['name', 'phone'], chip: true },
  quiz: { id: 'quiz', fields: ['phone', 'name'], required: ['phone'], chip: true },
  mortgage: { id: 'mortgage', fields: ['program', 'name', 'phone'], required: ['name', 'phone'] },
  remote: { id: 'remote', fields: ['name', 'phone', 'city', 'app'], required: ['name', 'phone'], chip: true },
  partner: {
    id: 'partner',
    fields: ['agency', 'inn', 'name', 'phone', 'clientName', 'clientPhone', 'zhk'],
    required: ['agency', 'inn', 'name', 'phone', 'clientName', 'clientPhone'],
    segment: 'partner',
  },
  waitlist: { id: 'waitlist', fields: ['phone', 'name'], required: ['phone'], adRequired: true },
  subscribe: { id: 'subscribe', fields: ['email'], required: ['email'], adRequired: true },
  tradein: { id: 'tradein', fields: ['tradeRooms', 'tradeCity', 'tradeArea', 'name', 'phone'], required: ['name', 'phone'] },
  commercial: { id: 'commercial', fields: ['phone', 'name'], required: ['phone'], segment: 'commercial', chip: true },
  parking: { id: 'parking', fields: ['zhk', 'parkingKind', 'phone'], required: ['phone'] },
};

/** ЖК с демонстрационным залом и ЖК `presale` — правила схемы lib/lead.ts из данных */
export function leadRules(): LeadRules {
  const showroom = company.salesOffices.filter((o) => o.showroom).flatMap((o) => o.projectIds) as ZhkId[];
  return { showroom, presale: ZHK.filter((z) => z.saleState === 'presale').map((z) => z.id) };
}

/** VIP (D52, D87): явный флаг, цена лота от порога или ЖК класса premium */
export const isVip = (ctx: LeadContext = {}) =>
  !!ctx.vip || (ctx.lotPrice ?? 0) >= company.sales.vipThreshold || (!!ctx.zhk && zhkById(ctx.zhk)?.class === 'premium');

export const segmentOf = (form: FormId, ctx: LeadContext = {}) => FORMS[form].segment ?? (isVip(ctx) ? 'vip' : 'retail');

const HOURS = `${hoursText(company.hours)} по${' '}Москве`;
const zhkName = (id?: ZhkId) => (id ? zhkById(id)?.name : undefined);

export interface FormTexts {
  heading: string;
  button: string;
  note: string;
  /** Подпись showroom до и после старта продаж (D9, D83) */
  showroom?: { before: string; after: string; date: string };
  goal: GoalName;
}

/** Тексты формы по контексту (70 §70.14.6 — финал) */
export function textsFor(
  form: FormId,
  ctx: LeadContext = {},
  o: { intent?: 'book' | 'notify'; mode?: 'inline' | 'template'; num?: number } = {},
): FormTexts {
  const z = ctx.zhk ? zhkById(ctx.zhk) : undefined;
  const goal = leadGoal(form, o.intent);
  switch (form) {
    case 'callback':
      return ctx.topic === 'prices'
        ? {
            heading: `Пришлём планировки и цены «${zhkName(ctx.zhk) ?? company.brand}»`,
            button: 'Прислать планировки и цены',
            note: 'Менеджер пришлёт в MAX или СМС',
            goal,
          }
        : { heading: 'Перезвоним вам', button: 'Жду звонка', note: `Менеджер позвонит в рабочее время: ${HOURS}`, goal };
    case 'viewing': {
      const showroom = ctx.format === 'showroom' || z?.saleState === 'presale';
      const start = z?.salesStart ?? undefined;
      return {
        heading: showroom ? 'Запись в демонстрационный зал' : isVip(ctx) ? 'Приватный показ с персональным менеджером' : 'Запись на показ',
        button: showroom ? 'Записаться в демонстрационный зал' : 'Записаться на показ',
        note: 'Онлайн-показ — по видео в MAX, Телемосте или VK Звонках',
        showroom:
          showroom && start
            ? {
                date: start,
                before: `Покажем макет, материалы и вид с участка. Квартиры начнём бронировать со старта продаж — ${dateText(start)}.`,
                after: 'Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж',
              }
            : undefined,
        goal,
      };
    }
    case 'lot':
      return o.intent === 'notify'
        ? { heading: 'Сообщим, если квартира освободится', button: 'Сообщить мне', note: 'Позвоним или напишем, если бронь снимут', goal }
        : {
            heading: o.num ? `Запросить бронь квартиры №${' '}${o.num}` : 'Запросить бронь квартиры',
            button: 'Запросить бронь',
            note: `Бесплатно · ${plural(company.sales.bookingHours, PL.hour)} после звонка менеджера`,
            goal,
          };
    case 'quiz':
      return { heading: 'Пришлём подборку', button: 'Прислать подборку', note: 'Менеджер пришлёт эти квартиры в MAX или СМС', goal };
    case 'mortgage': {
      const way = ctx.purchase === 'unknown';
      return {
        heading: way ? 'Подберём способ покупки' : 'Подберём ипотечную программу',
        button: way ? 'Подобрать способ покупки' : 'Подобрать программу',
        note: 'Подберём программу и банк. Данные банку без отдельного согласия не передаём',
        goal,
      };
    }
    case 'remote':
      return {
        heading: 'Покупка без визита',
        button: 'Обсудить покупку',
        note: 'Покажем квартиру по видео, договор подпишете электронной подписью',
        goal,
      };
    case 'partner':
      return {
        heading: 'Фиксация клиента',
        button: 'Зафиксировать клиента',
        note: `Фиксация — ${plural(company.partner.fixDays, ['день', 'дня', 'дней'])}, после показа — ${company.partner.fixAfterViewingDays}`,
        goal,
      };
    case 'waitlist': {
      const start = z?.salesStart;
      return {
        heading: o.mode === 'template' && z ? `Старт продаж «${z.name}»` : 'Узнать о старте продаж первым',
        button: 'Сообщить о старте продаж',
        note: start
          ? `Позвоним или напишем, когда откроются продажи — ${dateText(start)}`
          : 'Позвоним или напишем, когда откроются продажи',
        goal,
      };
    }
    case 'subscribe':
      return {
        heading: `Новости «${company.brand}а»`,
        button: `Подписаться на новости «${company.brand}а»`,
        note: 'Старты продаж, ход строительства, акции. Отписаться — в любом письме',
        goal,
      };
    case 'tradein':
      return { heading: 'Обмен вашей квартиры', button: 'Оценить квартиру', note: 'Оценим вашу квартиру и предложим схему обмена', goal };
    case 'commercial':
      return { heading: 'Коммерческое помещение', button: 'Жду звонка', note: 'Расскажем о помещении и условиях покупки', goal };
    case 'parking':
      return { heading: 'Машино-места и кладовые', button: 'Жду звонка', note: 'Расскажем, какие места и кладовые свободны', goal };
  }
}

/** ЖК для выбора в форме: `parking` — сданные и в продаже без ВЛ (80 §80.4), `partner` и показ — все ЖК каркаса */
export const zhkChoices = (form: FormId) => ZHK.filter((z) => (form === 'parking' ? z.saleState !== 'presale' : true));

export interface FormCtx {
  ctx: LeadContext;
  lot?: LotView;
  plan?: PlanView;
  zhk?: ZhkView;
  intent?: 'book' | 'notify';
  vip: boolean;
  /** Старт продаж ЖК формы `waitlist` (D83): после него форма — звонок */
  waitStart?: string;
}

/** Контекст формы: лот дополняется из LotView (ЖК, корпус, цена, статус), ЖК — из лота или планировки */
export function formCtx(form: FormId, context: LeadContext = {}): FormCtx {
  const lot = context.lotId ? lotView(context.lotId) : undefined;
  const plan = context.plan ? planView(context.plan) : undefined;
  const ctx: LeadContext = { ...context };
  if (lot)
    Object.assign(ctx, {
      zhk: lot.zhk.id,
      korpus: String(lot.building.n),
      lotPrice: lot.price,
      lotStatus: lot.status === 'reserved' ? 'reserved' : 'free',
    } satisfies LeadContext);
  if (plan && !ctx.zhk) ctx.zhk = plan.zhk.id as ZhkId;
  const zhk = ctx.zhk ? zhkById(ctx.zhk) : undefined;
  return {
    ctx,
    lot,
    plan,
    zhk,
    intent: form === 'lot' ? (ctx.lotStatus === 'reserved' ? 'notify' : 'book') : undefined,
    vip: isVip(ctx),
    waitStart: form === 'waitlist' ? (zhk?.salesStart ?? undefined) : undefined,
  };
}

/**
 * Тексты успеха (70 §70.14.6, D86 п. 4): демо — без кода; прод — с плейсхолдерами {code} {when} {email}, их
 * подставляет остров. «Вы выбрали: {choice}.» у показа — отдельной строкой (нет выбора — строки нет).
 */
export function okTexts(
  form: FormId,
  o: { intent?: 'book' | 'notify'; demo: boolean; lot?: LotView; zhk?: ZhkView },
): { title: string; text?: string } {
  if (o.demo)
    return o.intent === 'book'
      ? { title: 'Это демо: бронь не оформляется.', text: 'Бронь начинает действовать, когда менеджер подтверждает её по телефону.' }
      : { title: 'Это демо: заявка никуда не ушла.', text: 'В настоящем проекте здесь был бы номер заявки и время звонка.' };
  const generic = { title: 'Готово. Заявка № {code}.', text: 'Менеджер позвонит в рабочее время — {when}' };
  switch (form) {
    case 'viewing':
      return { title: 'Готово, вы записаны.', text: 'Менеджер позвонит подтвердить время — {when}' };
    case 'lot':
      return o.intent === 'notify'
        ? { title: 'Готово. Позвоним, если бронь снимут' }
        : {
            title: `Заявка на бронь квартиры № ${o.lot?.number ?? ''} в корпусе ${o.lot?.building.n ?? ''} принята.`,
            text: 'Бронь начнёт действовать, когда менеджер подтвердит её по телефону. До этого квартира и цена не закреплены',
          };
    case 'quiz':
      return { title: 'Готово.', text: 'Менеджер пришлёт подборку — {when}' };
    case 'partner':
      return { title: 'Заявка на фиксацию № {code} принята.', text: 'Менеджер подтвердит её по телефону' };
    case 'subscribe':
      return { title: 'Готово.', text: 'Новости будут приходить на {email}' };
    case 'waitlist':
      return o.zhk?.salesStart
        ? { title: 'Готово.', text: `Сообщим о старте продаж «${o.zhk.name}» — ${dateText(o.zhk.salesStart)}` }
        : generic;
    default:
      return generic;
  }
}
