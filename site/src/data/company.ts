// Компания (D96, §7.3 А3, 10 §10.23) — вымышлена, контакты и реквизиты — заглушки «(демо)». Имена полей нормативны
// для 70 и 80. Числа компании на сайте — только companyFacts() (D100); литералов в шаблонах нет.
// ИНН и ОГРН из нулей видны только в /o-kompanii/#rekvizity и юр. документах (D32): проекции их не отдают.
// Стираемый TS: читают Astro, Node и тесты; `founded` — год легенды, сдвиг — при разборе схемой Company (lib/catalog).
import type { CompanyInput } from '../types/catalog.ts';

/** Пока site.demo: мессенджеры не подключены, ссылки ведут на «О проекте» (D34, D84); бот MAX — P1 */
const DEMO_CHANNEL = '/o-proekte/#messendzhery';

export const company = {
  brand: 'Окоём',
  alternateName: ['Окоем', 'Okoem'], // D1
  idea: 'Дом с горизонтом',
  founded: 2011,
  city: 'Красногорск',
  legal: { name: 'ООО «ГК „Окоём“»', inn: '0000000000', ogrn: '0000000000000', address: '123000, Москва, Ольшаный бульвар, 12' },
  phone: '+7 (495) 000-00-00',
  email: { sales: 'sales@okoem.example', privacy: 'privacy@okoem.example' },
  hours: { tz: 'Europe/Moscow', from: '10:00', to: '21:00', off: [] },
  channels: {
    max: { enabled: true, url: DEMO_CHANNEL },
    vk: { enabled: true, url: DEMO_CHANNEL },
    telegram: { url: DEMO_CHANNEL, chat: false }, // только «Новости в Telegram»
    whatsapp: { enabled: false },
  },
  bank: { name: 'АО «Банк-партнёр» (демо)', license: '№ 0000' }, // эскроу и ипотека во всех ЖК
  warranty: { structureYears: 5, equipmentYears: 3, finishYears: 2, lawMin: [3, 3, 1] }, // по договору; по закону — не менее (D55)
  partner: {
    commissionPct: { oy: [3, 4], tz: [3, 4], vl: [2.5, 3], sl: [2.5, 3], sg: [4, 5] }, // D57
    fixDays: 30,
    fixAfterViewingDays: 90,
  },
  sales: { vipThreshold: 80_000_000, bookingHours: 72, bookingExtendHours: 72, tradeInFixDays: 60 }, // VIP — только отсюда (D87)
  service: { warrantyVisitDays: 3 }, // гарантийный выезд УК, рабочих дней (01 §5.9, 20 §20.19)
  // Обработчики ПДн в демо — категории, без телефонии и записи звонков (70)
  processors: [
    { role: 'Хостинг и приём заявок', name: '(демо: категория)', address: 'Россия' },
    { role: 'Система учёта клиентов', name: '(демо: категория)', address: 'Россия' }, // D135: не «CRM» (70 §70.9)
    { role: 'Почтовый сервис', name: '(демо: категория)', address: 'Россия' },
    { role: 'Мессенджеры MAX и ВКонтакте', name: '(демо: категория)', address: 'Россия' },
  ],
  team: 400,
  landHa: 46,
  // Часы и телефон общие; у sg и sl основной — office-main
  salesOffices: [
    { id: 'office-main', name: 'Офис продаж', address: 'Москва, Ольшаный бульвар, 12', projectIds: ['sg', 'sl', 'tz', 'oy', 'vl'] },
    { id: 'office-tz', name: 'Павильон продаж «Тихий затон»', address: 'Дмитровское шоссе, 26 км', projectIds: ['tz'] },
    { id: 'office-oy', name: 'Павильон продаж «Ольховый яр»', address: 'Апрелевка, Киевское шоссе, 24 км', projectIds: ['oy'] },
    { id: 'office-vl', name: 'Демонстрационный зал «Высокий луг»', address: 'Звенигород', projectIds: ['vl'], showroom: true },
  ],
} satisfies CompanyInput;
