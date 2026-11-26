// Мета страниц T27 зоны (kontakty, zapis-na-prosmotr, partneram; 50 §50.8, D113): H1 = meta().h1.main + .rest в 2–4
// строки на 360–412 — LCP-узел h1. .rest — в companyMeta core (zone/core 84ea955, SPEC 1.4): пока его нет в ветке,
// .rest задаёт страница, а WebPage.name JSON-LD получает тот же полный H1 ([jsonld-visible]). С .rest в meta()
// фолбэк и правка графа не срабатывают — после синка core это мёртвая ветка, её можно убрать.
import type { Graph, Thing } from 'schema-dts';
import { INDEXING_MODE } from 'astro:env/server';
import { PUBLIC_SITE_URL } from 'astro:env/client';
import { graph } from '~/lib/schema';
import { h1Text, meta, type H1Parts, type PageMeta } from '~/lib/seo';
import { tpMeta } from '~/lib/typograf';

export interface ZoneMeta {
  m: PageMeta;
  h1: Required<H1Parts>;
  jsonld: Graph;
}

/** meta('T27') + H1 с .rest и граф с тем же именем страницы; site и mode — как у <Head> (`Astro.site`) */
export function t27Meta(path: string, rest: string, astroSite?: URL): ZoneMeta {
  const m = meta('T27', { path });
  const h1 = { main: m.h1.main, rest: m.h1.rest ?? rest };
  const site = (PUBLIC_SITE_URL ?? astroSite?.href ?? 'https://localhost').replace(/\/$/, '');
  const jsonld = graph('T27', { path, site, mode: INDEXING_MODE });
  if (!m.h1.rest) {
    // узлы графа — обычные объекты сборки: правим имя WebPage на месте
    for (const n of jsonld['@graph'] as readonly Thing[]) {
      const node = n as { '@id'?: string; name?: string };
      if (node['@id']?.endsWith('#webpage')) node.name = tpMeta(h1Text(h1));
    }
  }
  return { m, h1, jsonld };
}
