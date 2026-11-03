// llms.txt (50 §50.11) — только в open/prod: компания, ЖК с фактами и концовкой feedDescription() (ч. 7 ст. 28, D92),
// квартиры, покупка, компания; ссылки — только на опубликованное. text/plain; charset=utf-8 (FILES).
import type { APIRoute } from 'astro';
import { INDEXING_MODE } from 'astro:env/server';
import { PUBLIC_SITE_URL } from 'astro:env/client';
import { SITE_DEMO } from '~/components/layout/chrome-data';
import { feedDescription } from '~/lib/catalog/indexes';
import { llmsTxt } from '~/lib/seo';

export const GET: APIRoute = ({ site }) => {
  if (INDEXING_MODE === 'closed') return new Response(null, { status: 404 });
  const s = PUBLIC_SITE_URL ?? site?.href ?? 'https://localhost';
  const body = llmsTxt(s, INDEXING_MODE, { feedDescription: (zhk) => feedDescription(zhk, { demo: SITE_DEMO }) });
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
