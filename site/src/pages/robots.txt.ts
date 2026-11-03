// robots.txt (50 §50.11, D32, D106): closed — группа ИИ-ботов `Disallow: /`; open/prod — Sitemap. Общий агент открыт
// (робот должен видеть bot-meta noindex), Clean-param = QUERY_KEYS ∪ AD_KEYS ([clean-param-sync]).
import type { APIRoute } from 'astro';
import { INDEXING_MODE } from 'astro:env/server';
import { PUBLIC_SITE_URL } from 'astro:env/client';
import { cleanParam } from '~/lib/query';
import { robotsTxt } from '~/lib/seo';

export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt(INDEXING_MODE, PUBLIC_SITE_URL ?? site?.href ?? 'https://localhost', cleanParam()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
