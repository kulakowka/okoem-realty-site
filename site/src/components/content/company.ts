// Данные страниц компании (70 §70.14.2 п. 4–5, D100, D81, D32, 20 §20.19): «О компании» — таблица «Сданные дома»
// (ранние очереди `early.queues[]` и сданные очереди ЖК, 9 строк) и застройщики по ЖК; «Владельцам» — тарифы УК.
// Только проекции data, ВЛ — vl-1. Голый Node (тесты).
import { getCatalog } from '../../lib/catalog/load.ts';
import { queuesOf, zhkView } from '../../lib/catalog/indexes.ts';
import { dateShort, quarterText } from '../../lib/format.ts';
import { ZHK_IDS, type ZhkId } from '../../types/contracts.ts';
import { ukMonthText } from './dict.ts';
import { publishedOrParent } from './render.ts';

export interface DeliveredRow {
  /** «Дом на Речной» · «Сосновая гряда», 1-я очередь */
  name: string;
  place: string;
  year: number;
  units: number;
  m2: number;
  rve: string;
  keysByDdu: string;
  keysFact: string;
  onTime: boolean;
}

/** Место ЖК для таблицы без сокращения «г. о.» (50 §50.8 п. 5): город из `locality`, иначе полное имя округа */
function placeOf(z: { locality: string; seo: { okrug: string } }): string {
  const parts = z.locality.split(', ');
  const town = parts.find((x) => !x.includes('г. о.'));
  if (town) return town;
  const only = /^г\. о\. (.+)$/.exec(z.locality)?.[1];
  return only ?? z.seo.okrug;
}

/**
 * «Что строим сейчас» (/o-kompanii/): ЖК, у которых есть недостроенная очередь сайта (`unfinished`, без concept, D82 —
 * как `buildingM2` в companyFacts()), в порядке projects; `concept` — очереди на стадии проектирования для фразы D10.
 */
export function buildingNow(cat = getCatalog()): { building: ZhkId[]; concept: { n: number; zhk: string }[] } {
  const building = cat.projects
    .filter((p) => cat.phases.some((q) => q.projectId === p.id && q.state === 'unfinished' && q.saleState !== 'concept'))
    .map((p) => p.id as ZhkId);
  const concept = cat.phases
    .filter((q) => q.saleState === 'concept')
    .map((q) => ({ n: q.n, zhk: cat.projects.find((p) => p.id === q.projectId)?.name ?? q.projectId }));
  return { building, concept };
}

const IN_N = ['', 'в одном жилом комплексе', 'в двух жилых комплексах', 'в трёх жилых комплексах', 'в четырёх жилых комплексах'];
/** «в трёх жилых комплексах» — число ЖК словом в предложном падеже (70 §70.17: до десяти — словами) */
export const inZhk = (k: number) => IN_N[k] ?? `в ${k} жилых комплексах`;

/** «Сданные дома» (#sdannye): ранние очереди и сданные очереди ЖК, по году ввода */
export function deliveredRows(cat = getCatalog()): DeliveredRow[] {
  const early = cat.early.map((q) => ({
    name: q.name,
    place: q.city,
    year: Number(q.rve.date.slice(0, 4)),
    units: q.units,
    m2: q.m2,
    rve: `№ ${q.rve.number} от ${dateShort(q.rve.date)}`,
    keysByDdu: quarterText(q.keysByDdu),
    keysFact: quarterText(q.keysFact),
    onTime: q.keysFact <= q.keysByDdu,
  }));
  const built = cat.phases
    .filter((p) => p.saleState === 'built' && p.rve && p.keysByDdu && p.keysFact)
    .map((p) => {
      const z = zhkView(p.projectId, cat);
      const units = cat.lots.filter((l) => l.phaseId === p.id && (l.kind === 'apartment' || l.kind === 'townhouse'));
      const rve = p.rve as { number: string; date: string };
      return {
        name: `«${z.name}», ${p.n}-я очередь`,
        place: placeOf(z),
        year: Number(rve.date.slice(0, 4)),
        units: units.length,
        m2: Math.round(units.reduce((s, l) => s + l.area, 0)),
        rve: `№ ${rve.number} от ${dateShort(rve.date)}`,
        keysByDdu: quarterText(p.keysByDdu as string),
        keysFact: quarterText(p.keysFact as string),
        onTime: (p.keysFact as string) <= (p.keysByDdu as string),
      };
    });
  return [...early, ...built].sort((a, b) => a.year - b.year || (a.name < b.name ? -1 : 1));
}

/** Застройщики по ЖК (D81): СЗ — сторона ДДУ и ДКП; договор — по статусу очередей сайта */
export function developers(cat = getCatalog()) {
  return (ZHK_IDS as readonly ZhkId[]).map((id) => {
    const z = zhkView(id, cat);
    const qs = queuesOf(id, cat);
    return {
      id,
      zhk: `ЖК «${z.name}»`,
      name: z.developerName,
      contract: qs.every((q) => q.saleState === 'built') ? 'договор купли-продажи' : 'договор участия в долевом строительстве',
    };
  });
}

export interface UkRow {
  id: ZhkId;
  /** «Ольховый яр» — ссылка на обзор ЖК */
  name: string;
  href: string;
  /** «65–75 ₽/м² в месяц» */
  tariff: string;
  services: string;
}

/**
 * Тарифы «Окоём Сервис» (/vladelcam/, 20 §20.19): ЖК · тариф из данных · состав из frontmatter `uk`; порядок — по
 * тарифу снизу. Состав нужен каждому ЖК — пропуск ошибкой сборки.
 */
export function ukRows(services: Partial<Record<ZhkId, string>>, cat = getCatalog()): UkRow[] {
  const from = (id: ZhkId) => zhkView(id, cat).ukTariff[0];
  return [...(ZHK_IDS as readonly ZhkId[])]
    .sort((a, b) => from(a) - from(b) || ZHK_IDS.indexOf(a) - ZHK_IDS.indexOf(b))
    .map((id) => {
      const text = services[id];
      if (!text) throw new Error(`[content] pages/vladelcam.md: нет состава услуг УК для ${id} (uk.${id})`);
      const z = zhkView(id, cat);
      return { id, name: z.name, href: publishedOrParent(z.url, 'vladelcam').path, tariff: ukMonthText(id, cat), services: text };
    });
}
