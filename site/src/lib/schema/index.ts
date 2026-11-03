// JSON-LD сайта (50 §50.9, D79): graph(t, ctx) → Graph schema-dts для <Head jsonld>. Контракт D120: страницы зон
// передают результат в Head с первого дня. TODO(core): схемы по шаблонам 50 §50.9 (Organization, RealEstateAgent,
// Residence, Apartment, Offer, BreadcrumbList, FAQPage — только /faq/ и T03), @id и [schema-req] — фаза 1.
import type { Graph, Thing } from 'schema-dts';
import type { MetaCtx } from '../seo.ts';

export type SchemaCtx = MetaCtx & { path?: string };

/** Граф шаблона t: пока пустой @graph — Head его не выводит */
export function graph(_t: string, _ctx: SchemaCtx = {}): Graph {
  const nodes: Thing[] = [];
  return { '@context': 'https://schema.org', '@graph': nodes as Graph['@graph'] };
}
