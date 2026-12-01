// Состав нижнего бара (D53, §1.2 А–Б, 20 §20.2.7): иконочные слоты и Primary по профилю и странице. Чистая функция —
// её рисует MobileBar.astro и проверяет bar.test.ts (каждый `#…` бара — цель, которую страница обязана держать в DOM).
import type { BarProfile, FormId } from '~/types/contracts';
import type { ZhkView } from '~/types/catalog';
import { telHref } from '~/lib/phone';
import { url } from '~/lib/routes';
import type { ViewingTo } from './cta';

/** Малый остаток (20 §20.8.5): в продаже ≤ 24 — выдача без полосы и шторки #filters */
export const SMALL_REMAINDER = 24;

export interface BarSlot {
  href?: string;
  command?: 'napisat';
  icon: string;
  label: string;
  fav?: boolean;
}
export interface BarPrimary {
  short: string;
  full: string;
  form?: FormId;
  ctx?: string;
  /** Диалог страницы: `filters` (шторка выдачи), `quiz` */
  command?: 'filters' | 'quiz';
  href?: string;
  intent?: 'notify';
  /** Хвост « на показ» у кнопки (профиль lot, ≥ 22.5em) */
  tail?: boolean;
}
export interface BarModel {
  slots: BarSlot[];
  primary: BarPrimary;
  /** Вариант Primary после старта продаж (D83, presale) */
  after?: BarPrimary;
  /** Иконочных слотов в сетке (у lot — одна, Звонок) */
  icons: number;
  /** Класс профиля: у проданного лота — zhk */
  profile: BarProfile;
}
export interface BarInput {
  profile: BarProfile;
  /** Шаблон страницы (match(path).route.t) и способ покупки T18 */
  t?: string;
  way?: string;
  zhk?: Pick<ZhkView, 'slug' | 'saleState' | 'counts'>;
  phone: string;
  /** На странице есть <Quiz> (#quiz) */
  quiz?: boolean;
  /** Статус лота страницы T08, T08t */
  lotStatus?: 'free' | 'reserved' | 'sold' | 'closed';
  /** Куда ведёт «Записаться на показ» (80 §80.1) */
  viewing?: ViewingTo;
}

export function barModel(i: BarInput): BarModel {
  const call: BarSlot = { href: telHref(i.phone), icon: 'phone', label: 'Звонок' };
  const write: BarSlot = { command: 'napisat', icon: 'message-circle', label: 'Написать' };
  const z = i.zhk;
  // Квартиры → T04 ЖК страницы (вне ЖК — T15); на /zhk/vysokiy-lug/** — Планы → T06 ВЛ (20 §20.2.7)
  const flats: BarSlot =
    z?.saleState === 'presale'
      ? { href: url.plans(z), icon: 'plan', label: 'Планы' }
      : { href: z ? url.catalog(z) : url.kvartiry(), icon: 'plan', label: 'Квартиры' };
  const to = i.viewing ?? 'dialog';
  const viewing: BarPrimary = {
    short: 'Записаться',
    full: 'Записаться на показ',
    ...(to === 'dialog' ? { form: 'viewing' as const } : { href: to === 'anchor' ? '#zayavka' : url.company('zapis-na-prosmotr') }),
  };
  // проданный лот — профиль zhk (20 §20.2.7)
  const profile: BarProfile = i.profile === 'lot' && (i.lotStatus === 'sold' || i.lotStatus === 'closed') ? 'zhk' : i.profile;
  let slots: BarSlot[];
  let primary = viewing;
  let after: BarPrimary | undefined;
  switch (profile) {
    case 'home':
      slots = [flats, call, write];
      primary = i.quiz
        ? { short: 'Подобрать', full: 'Подобрать квартиру', command: 'quiz' }
        : { short: 'Подобрать', full: 'Подобрать квартиру', href: `${url.kvartiry()}#podbor` };
      break;
    case 'presale':
      slots = [flats, call];
      primary = { short: 'Узнать о старте', full: 'Узнать о старте продаж', form: 'waitlist' };
      after = { short: 'Перезвоните', full: 'Перезвоните мне', form: 'callback' };
      break;
    case 'catalog': {
      // подпись ♡ — «Избранное» (9 знаков — исключение 30 §30.8, D134 п. 13): видимое имя, число счётчика — в нём же (2.5.3)
      slots = [{ href: url.service('izbrannoe'), icon: 'heart', label: 'Избранное', fav: true }, call, write];
      // шторка #filters — только у выдачи с фильтрами: не T29 и не малый остаток ЖК (20 §20.8.5)
      const small = !!z && z.counts.free <= SMALL_REMAINDER;
      if (i.t !== 'T29' && !small) primary = { short: 'Фильтры', full: 'Фильтры', command: 'filters' };
      break;
    }
    case 'lot':
      slots = [call];
      primary =
        i.lotStatus === 'reserved'
          ? { short: 'Сообщить', full: 'Сообщить, если освободится', form: 'lot', intent: 'notify' }
          : { ...viewing, tail: true };
      break;
    case 'buy':
      slots = [{ href: '#raschet', icon: 'calculator', label: 'Расчёт' }, call, write];
      primary =
        i.way === 'rassrochka'
          ? { short: 'Обсудить', full: 'Обсудить рассрочку', form: 'callback', ctx: '{"purchase":"installment"}' }
          : { short: 'Подобрать', full: 'Подобрать программу', form: 'mortgage' };
      break;
    case 'kontakty':
      slots = [{ href: '#marshrut', icon: 'map-pin', label: 'Маршрут' }, call, write];
      break;
    default:
      slots = [flats, call, write];
      if (i.t === 'T17')
        primary = { short: 'Подобрать', full: 'Подобрать способ покупки', form: 'mortgage', ctx: '{"purchase":"unknown"}' };
      if (i.way === 'trade-in') primary = { short: 'Оценить', full: 'Оценить квартиру', form: 'tradein' };
      if (i.way === 'distancionno') primary = { short: 'Обсудить', full: 'Обсудить покупку', form: 'remote' };
  }
  return { slots, primary, after, icons: profile === 'lot' ? 1 : slots.length, profile };
}

/** Якоря и диалоги, которые бар ждёт на странице: `#raschet`, `#marshrut`, `#zayavka` · `filters`, `quiz`, `napisat`, `lead` */
export function barTargets(m: BarModel): { anchors: string[]; dialogs: string[] } {
  const all = [m.primary, ...(m.after ? [m.after] : [])];
  const anchors = [...m.slots.map((s) => s.href), ...all.map((p) => p.href)].filter((h): h is string => !!h?.startsWith('#'));
  const dialogs = [
    ...m.slots.flatMap((s) => (s.command ? [s.command] : [])),
    ...all.flatMap((p) => (p.command ? [p.command] : p.form ? ['lead'] : [])),
  ];
  return { anchors: [...new Set(anchors)], dialogs: [...new Set(dialogs)] };
}

/** Формы #lead, которые открывает Primary бара (и его вариант после старта продаж) */
export const barForms = (m: BarModel): FormId[] => [...new Set([m.primary.form, m.after?.form].filter((f): f is FormId => !!f))];

/** На странице есть inline-форма этого типа: <lead-form class="… lead--{form}"> (convert, 80 §80.1) */
export const hasInlineForm = (html: string, form: FormId) =>
  new RegExp(`<lead-form\\b[^>]*\\bclass="(?:[^"]*\\s)?lead--${form}[\\s"]`).test(html);

/**
 * Шаблоны #lead страницы (§7.3 Г `Base.leadForms`, 80 §80.1): свои формы страницы + формы Primary бара, если на
 * странице нет inline-формы того же типа. `callback` — в DOM всегда, шаблона ему не нужно. Без этого бар `mortgage`,
 * `tradein`, `remote`, `waitlist`, `lot` молча открывал бы «Перезвоним вам» (ревью r2)
 */
export function pageLeadForms(leadForms: readonly FormId[], bar: BarModel, html: string, need: readonly FormId[] = []): FormId[] {
  const extra = [...barForms(bar), ...need].filter((f) => f !== 'callback' && !hasInlineForm(html, f));
  return [...new Set([...leadForms, ...extra])];
}
