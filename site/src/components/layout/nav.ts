// Состав навигации (20 §20.2.2–20.2.8): мега-меню, #menu, футер, подменю ЖК, бар. Пункт есть, только если
// страница опубликована (`published()`, D79): «нет опубликованной страницы — нет пункта». Без цен и счётчиков (D89 п. 6).
import { COMPANY_LABELS, LABELS, WAY_LABELS, ZHK_SECTION_LABELS, isPublished, topFacets } from '~/lib/published';
import { WAYS, match, url, type CompanyPage } from '~/lib/routes';
import { zhkStage, type BadgeView } from '~/lib/catalog/status';
import type { ZhkView } from '~/types/catalog';
import { ZHK } from './chrome-data';

export interface NavLink {
  href: string;
  label: string;
  /** Пункт «при нехватке» (D88 п. 1): в «О компании ▾», пока шапке не хватает места */
  narrow?: boolean;
  /** С какой ширины пункт — в верхнем уровне шапки (D116): «Акции» — 80em, «Стройка» — 100em */
  wide?: 80 | 100;
  /** Колонка мега-меню (подпись над столбцом); без подписи — обзорная ссылка группы слева; #menu и футер — плоско */
  sec?: string;
  /** Подпись в колонке мега-меню, когда подпись колонки уже говорит остальное; полная — aria-label, #menu и футер */
  short?: string;
}
export interface NavGroup {
  key: 'proekty' | 'kvartiry' | 'pokupka' | 'o-kompanii';
  label: string;
  links: NavLink[];
}

const pub = (links: (NavLink | undefined | false)[]): NavLink[] => links.filter((l): l is NavLink => !!l && isPublished(l.href));
const company = (s: CompanyPage, label = COMPANY_LABELS[s]): NavLink => ({ href: url.company(s), label });

/** Стадия ЖК для бейджа и строки #menu — zhkStage() data (30 §30.10); даты ZhkView уже со сдвигом эпохи */
export function stage(z: Pick<ZhkView, 'saleState' | 'salesStart' | 'keysQuarter'>): BadgeView {
  const s = zhkStage(z);
  if (!s) throw new Error('[nav] concept-ЖК в каркасе (D10)');
  return s;
}

/** ЖК, у которых есть страница */
export const zhkList = () => ZHK.filter((z) => isPublished(url.zhk(z)));

export function groups(): NavGroup[] {
  const sale = ZHK.filter((z) => z.saleState === 'sale' || z.saleState === 'built');
  return [
    {
      key: 'proekty',
      label: 'Проекты',
      links: pub([
        { href: url.zhkList(), label: 'Все проекты' },
        { href: url.commercial(), label: LABELS.T25 },
        { href: url.parking(), label: LABELS.T26 },
      ]),
    },
    {
      key: 'kvartiry',
      label: 'Квартиры',
      links: pub([
        { href: url.kvartiry(), label: 'Все квартиры' },
        // T16 ≤ 6 (20 §20.2.3): комнатность и самые большие подборки, порядок — KV_FACET
        ...topFacets(6).map((p) => ({ href: p.path, label: p.label, sec: 'Подборки' })),
        ...sale.map((z) => ({
          href: url.catalog(z),
          label: `Квартиры в ЖК «${z.name}»`,
          short: `ЖК «${z.name}»`,
          sec: 'В жилом комплексе',
        })),
        ...ZHK.filter((z) => z.gates.chess).map((z) => ({ href: url.chess(z), label: `Шахматка «${z.name}»`, sec: 'Шахматки' })),
      ]),
    },
    {
      key: 'pokupka',
      label: 'Покупка',
      links: pub([
        { href: url.kakKupit(), label: LABELS.T17 },
        ...WAYS.map((w) => ({ href: url.way(w), label: WAY_LABELS[w], sec: WAY_SEC[w] })),
      ]),
    },
    {
      key: 'o-kompanii',
      label: 'О компании',
      links: pub([
        company('o-kompanii'),
        { href: url.news(), label: LABELS.T21, sec: 'Новости и журнал' },
        { href: url.journal(), label: LABELS.T23, sec: 'Новости и журнал' },
        { ...company('dokumenty'), sec: 'Компания' },
        { ...company('vladelcam'), sec: 'Компания' },
        { ...company('partneram'), sec: 'Компания' },
        { ...company('faq'), sec: 'Помощь' },
        { ...company('kontakty'), sec: 'Помощь' },
        { ...company('o-proekte', 'О проекте (демо)'), sec: 'Помощь' },
        { href: url.hodHub(), label: 'Стройка', narrow: true, wide: 100, sec: 'Компания' },
        { href: url.akcii(), label: LABELS.T19, narrow: true, wide: 80, sec: 'Новости и журнал' },
      ]),
    },
  ];
}

/** Колонки «Покупки» в мега-меню: способы оплаты и сделка */
const WAY_SEC: Record<(typeof WAYS)[number], string> = {
  ipoteka: 'Способы оплаты',
  'semeynaya-ipoteka': 'Способы оплаты',
  rassrochka: 'Способы оплаты',
  'trade-in': 'Способы оплаты',
  eskrou: 'Сделка',
  bronirovanie: 'Сделка',
  distancionno: 'Сделка',
};

/** Порядок колонок мега-меню; прочие подписи — после, в порядке первого появления */
const SEC_ORDER = ['Подборки', 'В жилом комплексе', 'Шахматки', 'Способы оплаты', 'Сделка', 'Компания', 'Новости и журнал', 'Помощь'];

/** Колонки мега-меню по подписи `sec`; ссылки внутри колонки — в порядке groups() */
export function columns(links: NavLink[]): { sec: string; links: NavLink[] }[] {
  const by = new Map<string, NavLink[]>();
  for (const l of links) by.set(l.sec ?? '', [...(by.get(l.sec ?? '') ?? []), l]);
  const rank = (sec: string) => (SEC_ORDER.includes(sec) ? SEC_ORDER.indexOf(sec) : SEC_ORDER.length);
  return [...by].map(([sec, links]) => ({ sec, links })).sort((a, b) => rank(a.sec) - rank(b.sec));
}

export interface FooterCol {
  key: 'proekty' | 'kvartiry' | 'pokupka' | 'kompaniya';
  title: string;
  /** `noteDate` — старт продаж presale-ЖК: строка «Старт продаж · {d}» парой D83 с «Продажи 1-й очереди открыты» */
  links: (NavLink & { note?: string; noteDate?: string })[];
}
/** Колонки футера (20 §20.2.8) после «Связи»: группы мега-меню + «Стройка» и «Акции» — каждая ссылка #menu есть здесь */
export function footerColumns(): FooterCol[] {
  const [proekty, kvartiry, pokupka, about] = groups();
  return [
    {
      key: 'proekty',
      title: 'Проекты',
      links: [
        ...zhkList().map((z) => {
          const s = stage(z);
          return { href: url.zhk(z), label: `ЖК «${z.name}»`, note: s.text, ...(s.kind === 'brand' && s.date ? { noteDate: s.date } : {}) };
        }),
        ...(proekty?.links ?? []),
      ],
    },
    {
      key: 'kvartiry',
      title: 'Квартиры',
      links: [
        ...(kvartiry?.links ?? []),
        ...(isPublished(url.kvartiry()) ? [{ href: `${url.kvartiry()}#podbor`, label: 'Подобрать квартиру' }] : []),
      ],
    },
    { key: 'pokupka', title: 'Покупка', links: [...(pokupka?.links ?? []), ...topLinks().filter((l) => l.href === url.akcii())] },
    {
      key: 'kompaniya',
      title: 'Компания',
      links: [...(about?.links.filter((l) => !l.narrow) ?? []), ...topLinks().filter((l) => l.href === url.hodHub())],
    },
  ];
}

/** Все внутренние ссылки #menu (20 §20.2.4) — для проверки «каждая ссылка #menu есть в футере» (§6.3, link-graph) */
export function menuHrefs(): string[] {
  const [proekty, kvartiry, pokupka, about] = groups();
  return [
    ...zhkList().map((z) => url.zhk(z)),
    ...(proekty?.links ?? []).map((l) => l.href),
    ...[kvartiry, pokupka, about].flatMap((g) => g?.links.filter((l) => !l.narrow).map((l) => l.href) ?? []),
    ...topLinks().map((l) => l.href),
  ];
}

/** Пункты шапки без раскрытия (D116): «Акции» — с 80em, «Стройка» — с 100em; уже — в «О компании ▾» */
export const topLinks = (): NavLink[] =>
  pub([
    { href: url.hodHub(), label: 'Стройка', wide: 100 },
    { href: url.akcii(), label: LABELS.T19, wide: 80 },
  ]);

export interface SubnavItem {
  href?: string;
  label: string;
  current: boolean;
  /** «Демонстрационный зал» — кнопка формы viewing (showroom), §1.2 Б */
  showroom?: boolean;
}
/** Цепочка canonical → раздел (20 §20.2.5): T04, T05 → Квартиры; T06–T08t → Планировки; T09 → Шахматка */
const SECTION_OF: Record<string, keyof typeof ZHK_SECTION_LABELS> = {
  T03: 'T03',
  T04: 'T04',
  T05: 'T04',
  T05t: 'T04',
  T06: 'T06',
  T07: 'T06',
  T08: 'T06',
  T08t: 'T06',
  T09: 'T09',
  T09k: 'T09',
  T10: 'T10',
  T11: 'T11',
  T12: 'T12',
  T13: 'T13',
  T14: 'T14',
};
export function subnav(z: ZhkView, path: string): SubnavItem[] {
  const cur = SECTION_OF[match(path)?.route.t ?? ''];
  const L = ZHK_SECTION_LABELS;
  const rows: [keyof typeof L, string][] = [
    ['T03', url.zhk(z)],
    ['T04', url.catalog(z)],
    ['T06', url.plans(z)],
    ['T09', url.chess(z)],
    ['T10', url.genplan(z)],
    ['T11', url.hod(z)],
    ['T12', url.location(z)],
    ['T13', url.gallery(z)],
    ['T14', url.docs(z)],
  ];
  const items: SubnavItem[] = rows.filter(([, href]) => isPublished(href)).map(([t, href]) => ({ href, label: L[t], current: cur === t }));
  if (z.saleState === 'presale') items.push({ label: 'Демонстрационный зал', current: false, showroom: true });
  return items;
}
