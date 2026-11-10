// TODO(content): заглушка zhkText(id) с сигнатурой content (components/content/content.ts, D94): секции B04 T03
// «Концепция · Двор и холлы · Архитектура · Отделка · Сервис» и свои вопросы ЖК (≤ 2). До текстов src/content/zhk/*.md —
// короткие абзацы из данных (не тексты для уникальности 0,8 и 900–1500 слов, 50 §50.13 — их пишет content).
import { finishLabel, getCatalog } from '~/lib/catalog/load';
import { zhkFacts } from '~/lib/catalog/indexes';
import { NBSP } from '~/lib/format';
import { FORMS, plural, pluralForm } from '~/lib/plural';
import { tp } from '~/lib/typograf';
import type { ProjectId } from '~/types/catalog';
import { zhkById } from '../../layout/chrome-data';
import { byHighway, finishWith, readyByQueue } from '../data';

export const ZHK_SECTIONS = ['concept', 'architecture', 'yard', 'finish', 'service'] as const;
export type ZhkSection = (typeof ZHK_SECTIONS)[number];
export interface Rendered {
  html: string;
  text: string;
  words: number;
}
export interface FaqItem {
  id: string;
  n: number;
  q: string;
  a: Rendered;
}
export interface ZhkText {
  zhk: ProjectId;
  sections: Record<ZhkSection, Rendered>;
  faq: FaqItem[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const words = (s: string) => (s.match(/[\p{L}\d]+(?:[-‑][\p{L}\d]+)*/gu) ?? []).length;
function rendered(paras: readonly string[]): Rendered {
  const ps = paras.filter(Boolean).map((p) => tp(p));
  const text = ps.join('\n\n');
  return { html: ps.map((p) => `<p>${esc(p)}</p>`).join(''), text, words: words(text) };
}
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function zhkText(id: ProjectId): Promise<ZhkText> {
  const z = zhkById(id);
  const p = getCatalog().projects.find((x) => x.id === id); // сырой Project — только заглушка до текстов content (classSpec, upgrades)
  if (!z || !p) throw new Error(`[zhk] нет ЖК ${id}`);
  const f = zhkFacts(id);
  const spec = p.classSpec;
  const club = z.format === 'club';
  const homes = plural(f.buildings, club ? ['дом', 'дома', 'домов'] : FORMS.building);
  const floors = f.floors[0] === f.floors[1] ? `${f.floors[0]}` : `${f.floors[0]}–${f.floors[1]}`;
  const built = z.saleState === 'built';
  const ups = p.finish.upgrades.map((u) => lc(finishLabel(u.id)));
  const sections: Record<ZhkSection, Rendered> = {
    concept: rendered([
      `«${z.name}» — ${homes} в${NBSP}${floors} ${pluralForm(f.floors[1], FORMS.floor)} ${z.seo.place.text}, ${z.km}${NBSP}км ${byHighway(z.highway)}. ${
        f.townhouses ? `${plural(f.units, FORMS.apartment)} и ${plural(f.townhouses, FORMS.townhouse)}` : plural(f.units, FORMS.apartment)
      } — от ${f.area[0] < 50 ? 'студий' : 'просторных квартир'} до ${f.penthouses ? 'пентхаусов с террасами' : 'квартир с собственным выходом на воздух'}.`,
      `Квартал собран вокруг природы: ${z.usp.map(lc).join(', ')}. ${
        built
          ? 'Дома уже введены в эксплуатацию: квартиры продаём по договору купли-продажи, ключи — сразу после сделки.'
          : `Срок ввода по проектной декларации${z.queues.length > 1 ? ':' : ' —'} ${readyByQueue(z) || 'в декларации'}${z.conceptQueues.length ? '; вторая очередь — на стадии проектирования' : ''}.`
      }`,
    ]),
    architecture: rendered([
      // «8 квартир», «6–7 квартир», «до 3 квартир»: у строки (диапазон, «до N») — родительный множественного
      `Фасады — ${spec.facade}, окна высотой ${spec.windows}, потолки — ${spec.ceilings}. На этаже — ${spec.unitsPerFloor} ${
        typeof spec.unitsPerFloor === 'number' ? pluralForm(spec.unitsPerFloor, FORMS.apartment) : 'квартир'
      }, в подъезде — ${plural(Number(spec.lifts), ['лифт', 'лифта', 'лифтов'])}.`,
      `Звукоизоляция по проекту — ${spec.rw}${NBSP}дБ между квартирами, вентиляция — ${spec.ventilation}, кондиционирование — ${spec.conditioning}.`,
    ]),
    yard: rendered([
      `Двор — для людей: детские и спортивные площадки, газоны и деревья. ${club ? 'Домов немного, и двор знают в лицо.' : 'Машины паркуются под землёй и у въезда.'}`,
      `В доме — ${spec.lobby}. До природы — пешком через двор.`,
    ]),
    finish: rendered([
      `Квартиры передаются ${z.finish === 'none' ? 'без отделки — под ваш дизайн-проект' : finishWith(z.finish)}.${
        ups.length ? ` За доплату — ${ups.join(' или ')}, по дополнительному соглашению.` : ''
      }`,
      `Образцы — в ${z.office.kind === 'showroom' ? 'демонстрационном зале' : z.office.kind === 'pavilion' ? 'павильоне продаж на территории квартала' : 'офисе продаж'}.`,
    ]),
    service: rendered([
      'Квартал обслуживает управляющая компания группы: диспетчер круглосуточно, уборка двора, охрана и видеонаблюдение, доступ по карте.',
      'Тариф фиксирует договор управления, его подписывают при получении ключей; менять тариф вправе только общее собрание собственников.',
    ]),
  };
  return Promise.resolve({ zhk: id, sections, faq: [] });
}
