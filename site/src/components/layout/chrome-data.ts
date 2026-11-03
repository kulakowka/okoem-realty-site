// Данные каркаса: шапка, мега-меню, #menu, подменю ЖК, бар, футер, оговорки.
// TODO(data): фикстуры с контрактными полями до прихода src/data/company.ts (§7.3 А3), projects.yaml и проекций
// ZhkView/QueueLegal (§7.3 А2). Когда data сдаст `companyFacts()`, `getQueueLegal()`, `zhkFacts()`, этот модуль
// становится адаптером: те же экспорты, источник — lib/catalog. Числа и даты легенды здесь — только для витрины.
import type { SaleState, ZhkId } from '~/types/contracts';
import type { Hours } from '~/lib/format';

export interface CompanyChrome {
  brand: string;
  legal: { name: string; address: string };
  phone: string;
  email: { sales: string; privacy: string };
  hours: Hours & { tz: 'Europe/Moscow' };
  channels: { max: { enabled: boolean; url: string }; vk: { enabled: boolean; url: string }; telegram: { url: string; chat: false } };
  bank: { name: string; license: string };
  salesOffices: { id: string; name: string; address: string; projectIds: ZhkId[]; showroom?: boolean }[];
  founded: number;
}

// TODO(data): src/data/company.ts (D96). При site.demo все channels.*.url — /o-proekte/#messendzhery (D34, D84)
export const company: CompanyChrome = {
  brand: 'Окоём',
  legal: { name: 'ООО «ГК „Окоём“»', address: '123000, Москва, Ольшаный бульвар, 12' },
  phone: '+7 (495) 000-00-00',
  email: { sales: 'sales@okoem.example', privacy: 'privacy@okoem.example' },
  hours: { tz: 'Europe/Moscow', from: '10:00', to: '21:00', off: [] },
  channels: {
    max: { enabled: true, url: '/o-proekte/#messendzhery' },
    vk: { enabled: true, url: '/o-proekte/#messendzhery' },
    telegram: { url: '/o-proekte/#messendzhery', chat: false },
  },
  bank: { name: 'АО «Банк-партнёр» (демо)', license: '№ 0000' },
  salesOffices: [
    { id: 'office-main', name: 'Офис продаж', address: 'Москва, Ольшаный бульвар, 12', projectIds: ['sg', 'sl', 'tz', 'oy', 'vl'] },
    { id: 'office-tz', name: 'Павильон продаж «Тихий затон»', address: 'Дмитровское шоссе, 26 км', projectIds: ['tz'] },
    { id: 'office-oy', name: 'Павильон продаж «Ольховый яр»', address: 'Апрелевка, Киевское шоссе, 24 км', projectIds: ['oy'] },
    { id: 'office-vl', name: 'Демонстрационный зал «Высокий луг»', address: 'Звенигород', projectIds: ['vl'], showroom: true },
  ],
  founded: 2011,
};

/** Сайт в демо-режиме (§8 п. 1): DemoBar, «(демо…)», «Демо-проект.» */
export const SITE_DEMO = true;

/** Рынок: дата снимка market.json (не сдвигается, D7). TODO(data): src/data/market.json `fetchedAt` */
export const MARKET_FETCHED_AT = '2026-10-28';

export interface ZhkChrome {
  id: ZhkId;
  slug: string;
  name: string;
  saleState: Exclude<SaleState, 'concept'>;
  format: 'midrise' | 'club';
  highway: string;
  km: number;
  /** Квартал ключей ближайшей очереди (`keysByDdu`) — бейдж «Строится · {quarter}», легенда: сдвиг — lib/legend */
  keysQuarter?: string;
  /** Старт продаж (presale), дата легенды */
  salesStart?: string;
  /** Гейты страниц ЖК (50 §50.3): chess — sale + midrise + свободных > 24; hod — ConstructionUpdate у unfinished; gallery — ≥ 6 кадров */
  gates: { chess: boolean; hod: boolean; gallery: boolean };
  queues: string[];
}

// TODO(data): ZhkView из zhkFacts() (D82: ВЛ — только vl-1). Порядок — как в портфеле (20 §20.6)
export const ZHK: readonly ZhkChrome[] = [
  {
    id: 'tz',
    slug: 'tihiy-zaton',
    name: 'Тихий затон',
    saleState: 'sale',
    format: 'midrise',
    highway: 'Дмитровское шоссе',
    km: 26,
    keysQuarter: '2027-Q3',
    gates: { chess: true, hod: true, gallery: true },
    queues: ['tz-1', 'tz-2'],
  },
  {
    id: 'oy',
    slug: 'olhovyy-yar',
    name: 'Ольховый яр',
    saleState: 'sale',
    format: 'midrise',
    highway: 'Киевское шоссе',
    km: 24,
    keysQuarter: '2028-Q1',
    gates: { chess: true, hod: true, gallery: true },
    queues: ['oy-1', 'oy-2'],
  },
  {
    id: 'vl',
    slug: 'vysokiy-lug',
    name: 'Высокий луг',
    saleState: 'presale',
    format: 'club',
    highway: 'Звенигород',
    km: 46,
    salesStart: '2026-11-14',
    gates: { chess: false, hod: false, gallery: true },
    queues: ['vl-1'],
  },
  {
    id: 'sl',
    slug: 'starye-lipy',
    name: 'Старые липы',
    saleState: 'built',
    format: 'club',
    highway: 'Рублёво-Успенское шоссе',
    km: 14,
    gates: { chess: false, hod: false, gallery: true },
    queues: ['sl-1'],
  },
  {
    id: 'sg',
    slug: 'sosnovaya-gryada',
    name: 'Сосновая гряда',
    saleState: 'built',
    format: 'club',
    highway: 'Новорижское шоссе',
    km: 27,
    gates: { chess: false, hod: false, gallery: true },
    queues: ['sg-1', 'sg-2'],
  },
];

export const zhkBySlug = (slug: string) => ZHK.find((z) => z.slug === slug);
export const zhkById = (id: ZhkId) => ZHK.find((z) => z.id === id);

/** Проекция QueueLegal (§7.3 А2) в объёме оговорок 70 §70.3.3 */
export interface QueueLegalChrome {
  id: string;
  zhk: ZhkId;
  n: number;
  status: Exclude<SaleState, 'concept'>;
  developerName: string;
  commercialName: string;
  declaration?: { url: string };
  rve?: { number: string; date: string };
}

const DOM_RF = 'https://xn--80az8a.xn--d1aqf.xn--p1ai/'; // наш.дом.рф (демо — главная ЕИСЖС)
const SZ = (n: string) => `ООО «СЗ „Окоём ${n}“»`;
// TODO(data): getQueueLegal(id) — 10 §10.26; номера и даты РВЭ — заглушки «Образец · демо»
const QUEUES: readonly QueueLegalChrome[] = [
  { id: 'tz-1', zhk: 'tz', n: 1, status: 'sale', developerName: SZ('Затон'), commercialName: 'Тихий затон', declaration: { url: DOM_RF } },
  { id: 'tz-2', zhk: 'tz', n: 2, status: 'sale', developerName: SZ('Затон'), commercialName: 'Тихий затон', declaration: { url: DOM_RF } },
  { id: 'oy-1', zhk: 'oy', n: 1, status: 'sale', developerName: SZ('Яр'), commercialName: 'Ольховый яр', declaration: { url: DOM_RF } },
  { id: 'oy-2', zhk: 'oy', n: 2, status: 'sale', developerName: SZ('Яр'), commercialName: 'Ольховый яр', declaration: { url: DOM_RF } },
  { id: 'vl-1', zhk: 'vl', n: 1, status: 'presale', developerName: SZ('Луг'), commercialName: 'Высокий луг', declaration: { url: DOM_RF } },
  {
    id: 'sl-1',
    zhk: 'sl',
    n: 1,
    status: 'built',
    developerName: SZ('Липы'),
    commercialName: 'Старые липы',
    rve: { number: '50-00-000011-2025', date: '2025-12-15' },
  },
  {
    id: 'sg-1',
    zhk: 'sg',
    n: 1,
    status: 'built',
    developerName: SZ('Гряда'),
    commercialName: 'Сосновая гряда',
    rve: { number: '50-00-000012-2022', date: '2022-12-20' },
  },
  {
    id: 'sg-2',
    zhk: 'sg',
    n: 2,
    status: 'built',
    developerName: SZ('Гряда'),
    commercialName: 'Сосновая гряда',
    rve: { number: '50-00-000013-2024', date: '2024-09-25' },
  },
];

export function getQueueLegal(id: string): QueueLegalChrome {
  const q = QUEUES.find((x) => x.id === id);
  if (!q) throw new Error(`QueueLegal: нет очереди «${id}»`);
  return q;
}
export const queuesOf = (zhk: ZhkId) => QUEUES.filter((q) => q.zhk === zhk);
