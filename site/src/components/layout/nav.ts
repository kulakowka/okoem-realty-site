// Состав навигации (20 §20.2.2–20.2.8): мега-меню, #menu, футер, подменю ЖК, бар. Пункт есть, только если
// страница опубликована (`published()`, D79): «нет опубликованной страницы — нет пункта». Без цен и счётчиков (D89 п. 6).
import { COMPANY_LABELS, LABELS, WAY_LABELS, ZHK_SECTION_LABELS, isPublished } from '~/lib/published';
import { WAYS, match, url, type CompanyPage } from '~/lib/routes';
import { quarterText, dayMonth } from '~/lib/format';
import { legend } from '~/lib/legend';
import { ZHK, type ZhkChrome } from './chrome-data';

export interface NavLink {
  href: string;
  label: string;
  /** Только ≥ 64em и < 80em: «Акции» и «Стройка» уходят в «О компании ▾» (D88 п. 1) */
  narrow?: boolean;
}
export interface NavGroup {
  key: 'proekty' | 'kvartiry' | 'pokupka' | 'o-kompanii';
  label: string;
  links: NavLink[];
}

const pub = (links: (NavLink | undefined | false)[]): NavLink[] => links.filter((l): l is NavLink => !!l && isPublished(l.href));
const company = (s: CompanyPage, label = COMPANY_LABELS[s]): NavLink => ({ href: url.company(s), label });

/** Бейдж стадии ЖК (30 §30.10): «Сдан · ключи сразу», «Строится · {quarter}», «Старт продаж · {date}» */
export function stage(z: ZhkChrome): { kind: 'ok' | 'neutral' | 'brand'; text: string; date?: string } {
  const l = legend();
  if (z.saleState === 'built') return { kind: 'ok', text: 'Сдан · ключи сразу' };
  if (z.saleState === 'presale' && z.salesStart)
    return { kind: 'brand', text: `Старт продаж · ${dayMonth(l.d(z.salesStart))}`, date: l.d(z.salesStart) };
  return { kind: 'neutral', text: z.keysQuarter ? `Строится · ${quarterText(l.q(z.keysQuarter))}` : 'Строится' };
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
        // TODO(data): T16 ≤ 6 — из site/seo/landings.json
        ...sale.map((z) => ({ href: url.catalog(z), label: `Квартиры в ЖК «${z.name}»` })),
        ...ZHK.filter((z) => z.gates.chess).map((z) => ({ href: url.chess(z), label: `Шахматка «${z.name}»` })),
      ]),
    },
    {
      key: 'pokupka',
      label: 'Покупка',
      links: pub([{ href: url.kakKupit(), label: LABELS.T17 }, ...WAYS.map((w) => ({ href: url.way(w), label: WAY_LABELS[w] }))]),
    },
    {
      key: 'o-kompanii',
      label: 'О компании',
      links: pub([
        company('o-kompanii'),
        { href: url.news(), label: LABELS.T21 },
        { href: url.journal(), label: LABELS.T23 },
        company('dokumenty'),
        company('vladelcam'),
        company('partneram'),
        company('faq'),
        company('kontakty'),
        company('o-proekte', 'О проекте (демо)'),
        { href: url.hodHub(), label: 'Стройка', narrow: true },
        { href: url.akcii(), label: LABELS.T19, narrow: true },
      ]),
    },
  ];
}

/** Пункты шапки без раскрытия (≥ 80em; 64–79.99em — в «О компании ▾») */
export const topLinks = (): NavLink[] =>
  pub([
    { href: url.hodHub(), label: 'Стройка' },
    { href: url.akcii(), label: LABELS.T19 },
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
export function subnav(z: ZhkChrome, path: string): SubnavItem[] {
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
