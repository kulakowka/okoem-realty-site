// 12 форм (80 §80.4, 70 §70.14.6, D86): поля, обязательность, сегмент, цель и тексты; сборка разметки — LeadForm.astro.
// Только SSR (данные — chrome-data и lib/catalog); остров читает готовую разметку и ctx.
import type { FormId, LeadContext, ZhkId } from '~/types/contracts';
import { leadGoal, type GoalName } from '~/data/goals';
import { dateLegal, hoursText } from '~/lib/format';
import { FORMS as PL, plural } from '~/lib/plural';
import { lotView, planView } from '~/lib/catalog/indexes';
import type { LotView, PlanView, ZhkView } from '~/types/catalog';
import { company, ZHK, zhkById } from '../layout/chrome-data';
import type { LeadRules } from '~/lib/lead';
import { tp } from '~/lib/typograf';

/** Адрес через типограф: номер дома не отрывается от улицы («бульвар, 12»; ревью r2 design P2-8) */
export const addr = (s: string) => tp(s).replace(/, (?=\d)/g, ',\u00a0');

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

/** Поля формы по намерению: `lot` `notify` — только телефон (D86 п. 2, 80 §80.4: лишнее обязательное поле ПДн) */
export const fieldsOf = (form: FormId, intent?: 'book' | 'notify'): readonly FieldId[] =>
  form === 'lot' && intent === 'notify' ? ['phone'] : FORMS[form].fields;
export const requiredOf = (form: FormId, intent?: 'book' | 'notify'): readonly FieldId[] =>
  form === 'lot' && intent === 'notify' ? ['phone'] : FORMS[form].required;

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
const CALLBACK_NOTE = `Менеджер позвонит в рабочее время: ${HOURS}`;
const zhkName = (id?: ZhkId) => (id ? zhkById(id)?.name : undefined);

/** Варианты по data-ctx кнопки (70 §70.14.6): [заголовок, кнопка?, подпись?]; {zhk} — имя ЖК контекста */
export type Variant = 'showroom' | 'vip' | 'prices';
export const V = {
  showroom: ['Запись в демонстрационный зал', 'Записаться в демонстрационный зал', ''],
  vip: ['Приватный показ с персональным менеджером'],
  prices: ['Пришлём планировки и цены «{zhk}»', 'Прислать планировки и цены', 'Менеджер пришлёт в MAX или СМС'],
} as const satisfies Record<Variant, readonly string[]>;

/**
 * Кнопки зала и VIP (D134 п. 10, 70 §70.14.6): < 37.5em — «Записаться в зал», «Приватный показ» (кнопка 30 §30.7.1 —
 * в строку; полное — H2 диалога). HTML для set:html: хвост в span.lead__lg, его прячет forms.css. В кнопку — только
 * внутри <span set:html>: .btn — flex, и без обёртки «Записаться в», хвост и «зал» становятся тремя flex-элементами без
 * переноса между ними (/kontakty/ 1024: кнопка павильона 331 > 267 px колонки — layout [overflow], интеграция r1)
 */
export const BTN_HTML = {
  showroom: 'Записаться в<span class="lead__lg">\u00a0демонстрационный</span> зал',
  vip: 'Приватный показ<span class="lead__lg"> с\u00a0персональным менеджером</span>',
} as const;

/** vl-1 после старта (70 §70.6.4 п. 2) */
export const SALES_OPEN = 'Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж';
/** Подпись зала (D9) до и после старта продаж (D83) */
export const showroomSub = (date: string) => ({
  date,
  before: `Покажем макет, материалы и вид с участка. Квартиры начнём бронировать со старта продаж — ${dateLegal(date)}.`,
  after: SALES_OPEN,
});
/** Успех и /spasibo/ в проде (80 §80.5; в демо ссылки нет, D84) */
export const CONTINUE_MAX = 'Продолжить в MAX';
/** Трансфер (80 §80.7): VIP · ЖК дальше 40 км */
export const TRANSFER = [
  'Покажет персональный менеджер в удобное вам время. Можем привезти и отвезти',
  'Можем привезти и отвезти',
] as const;

export interface FormTexts {
  heading: string;
  button: string;
  note: string;
  /** Подпись showroom до и после старта продаж (D9, D83) */
  showroom?: { before: string; after: string; date: string };
  /** `waitlist` после старта продаж (D83): тексты версии data-after */
  after?: { heading: string; button: string; note: string };
  goal: GoalName;
}

/**
 * Варианты формы по data-ctx (80 §80.2.2, §80.4): тексты всех вариантов — в разметке (span .lead__v--{вариант}),
 * видимый выбирает CSS по классу формы `lead--{вариант}`; класс ставит SSR по контексту страницы и open.ts по data-ctx
 * кнопки до showModal — без сети и без текстов в JS. data-json формы — только признаки для этого решения.
 */
export interface FormJson {
  /** VIP (D52): порог цены лота и ЖК класса premium */
  vip?: [number, ...string[]];
  /** ЖК дальше 40 км — трансфер (80 §80.7) */
  far?: string[];
  /** Старт продаж ЖК с залом: подпись D9 — до или после (lead--after) */
  sr?: string;
  /** Имена ЖК для «Пришлём планировки и цены «{zhk}»»; '' — бренд */
  z?: Record<string, string>;
  /** H2 клона формы без своего заголовка */
  h?: string;
  /** Почта продаж для провайдера mailto (прод, 80 §80.6.1): не первая mailto-ссылка страницы (ревью r3 spec P2-6) */
  mail?: string;
}

/** Варианты, тексты которых рисует форма (зал — только если в данных есть ЖК с залом) */
export function variantsOf(form: FormId): Variant[] {
  if (form === 'callback') return ['prices'];
  if (form !== 'viewing') return [];
  return showroomZhk() ? ['showroom', 'vip'] : ['vip'];
}
const showroomZhk = () => ZHK.find((z) => z.salesStart && company.salesOffices.some((x) => x.showroom && x.projectIds.includes(z.id)));

/** Классы варианта по контексту (SSR и open.ts — одно правило; FormJson — для клиента) */
export function variantClasses(form: FormId, ctx: LeadContext): string[] {
  const z = ctx.zhk ? zhkById(ctx.zhk) : undefined;
  const c: string[] = [];
  if (form === 'viewing') {
    if (ctx.format === 'showroom' || z?.saleState === 'presale') c.push('lead--showroom');
    if (isVip(ctx)) c.push('lead--vip');
    if ((z?.km ?? 0) > 40) c.push('lead--far');
  }
  if (form === 'callback' && ctx.topic === 'prices') c.push('lead--prices');
  return c;
}

export function formJson(form: FormId, o: { heading?: string | false; ctx?: LeadContext; mailto?: boolean } = {}): FormJson | undefined {
  const j: FormJson = {};
  if (o.heading === false) j.h = textsFor(form, o.ctx).heading;
  if (o.mailto) j.mail = company.email.sales;
  if (form === 'viewing') {
    j.vip = [company.sales.vipThreshold, ...ZHK.filter((z) => z.class === 'premium').map((z) => z.id)];
    j.far = ZHK.filter((z) => z.km > 40).map((z) => z.id);
    const start = showroomZhk()?.salesStart;
    if (start) j.sr = start;
  }
  if (form === 'callback') j.z = { '': company.brand, ...Object.fromEntries(ZHK.map((z) => [z.id, z.name])) };
  return Object.keys(j).length ? j : undefined;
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
        ? { heading: V.prices[0].replace('{zhk}', zhkName(ctx.zhk) ?? company.brand), button: V.prices[1], note: V.prices[2], goal }
        : { heading: 'Перезвоним вам', button: 'Жду звонка', note: CALLBACK_NOTE, goal };
    case 'viewing': {
      const showroom = ctx.format === 'showroom' || z?.saleState === 'presale';
      const start = z?.salesStart ?? undefined;
      return {
        heading: showroom ? V.showroom[0] : isVip(ctx) ? V.vip[0] : 'Запись на показ',
        button: showroom ? V.showroom[1] : 'Записаться на показ',
        // у зала вместо «Онлайн-показ…» — подпись D9 (ревью r1: человек выбрал зал, не видео)
        note: showroom ? '' : 'Онлайн-показ — по видео в MAX, Телемосте или VK Звонках',
        showroom: showroom && start ? showroomSub(start) : undefined,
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
          ? `Позвоним или напишем, когда откроются продажи — ${dateLegal(start)}`
          : 'Позвоним или напишем, когда откроются продажи',
        // после старта (D83, 70 §70.6.4 п. 2): форма уходит звонком — текст 70 и [Перезвоните мне]
        after: start ? { heading: SALES_OPEN, button: 'Перезвоните мне', note: CALLBACK_NOTE } : undefined,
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

/** Заголовок успеха — как H1 T29 той же заявки (ревью r1 design P2-6); демо-оговорка 70 — абзацем под ним */
export const OK_H = 'Заявка принята';

export interface OkTexts {
  title: string;
  text?: string;
  /** waitlist после старта продаж (D83) */
  after?: string;
  /** Показ с выбранным днём: демо — «Вы выбрали: {choice}.», прод — заголовок с днём, слотом и местом */
  choice?: string;
  /** Прод-показ без дня (80 §80.5): «…и предложит время» */
  none?: { title: string; text: string };
}

/**
 * Тексты успеха (70 §70.14.6, D86 п. 4): демо — без кода; прод — с плейсхолдерами {code} {when} {email} {choice}, их
 * подставляет остров. Показ: демо — строка «Вы выбрали: {choice}.» (нет выбора — строки нет); прод — «Готово, вы
 * записаны: {day}, {slot}, {place}…», без дня — `none`.
 */
export function okTexts(form: FormId, o: { intent?: 'book' | 'notify'; demo: boolean; lot?: LotView; zhk?: ZhkView }): OkTexts {
  if (o.demo)
    return o.intent === 'book'
      ? {
          title: 'Заявка на бронь принята',
          text: 'Это демо: бронь не оформляется. Бронь начинает действовать, когда менеджер подтверждает её по телефону.',
        }
      : {
          title: OK_H,
          text: 'Это демо: заявка никуда не ушла. В настоящем проекте здесь был бы номер заявки и время звонка.',
          choice: form === 'viewing' ? 'Вы выбрали: {choice}.' : undefined,
        };
  const generic = { title: 'Готово. Заявка № {code}.', text: 'Менеджер позвонит в рабочее время — {when}' };
  switch (form) {
    case 'viewing':
      return {
        title: 'Готово, вы записаны: {choice}.',
        text: 'Менеджер позвонит подтвердить время — {when}',
        none: { title: 'Готово, вы записаны.', text: 'Менеджер позвонит и предложит время — {when}' },
      };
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
        ? {
            title: 'Готово.',
            text: `Сообщим о старте продаж «${o.zhk.name}» — ${dateLegal(o.zhk.salesStart)}`,
            after: 'Продажи уже открыты — менеджер позвонит и расскажет о квартирах {when}',
          }
        : generic;
    default:
      return generic;
  }
}
