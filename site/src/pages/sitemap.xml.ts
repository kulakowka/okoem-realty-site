// Один /sitemap.xml (D60, 50 §50.11) — только в open/prod: published() с ix = i, self-canonical, не below; без лотов,
// T09k, T21p, T28d, T29, 404 и источников 301. lastmod — максимум дат источников (D93). <image:image>: T07 — PNG плана
// (здесь), T03, T13, T22, T23a — JPEG-кадры собранной страницы (postbuild, шаг 6: ровно то, что видит робот).
import type { APIRoute } from 'astro';
import { INDEXING_MODE } from 'astro:env/server';
import { PUBLIC_SITE_URL } from 'astro:env/client';
import { indexable, pageCtx } from '~/lib/published';
import { sitemapXml } from '~/lib/seo';

export const GET: APIRoute = ({ site }) => {
  if (INDEXING_MODE === 'closed') return new Response(null, { status: 404 });
  const s = (PUBLIC_SITE_URL ?? site?.href ?? 'https://localhost').replace(/\/$/, '');
  const png = (path: string) => {
    const plan = pageCtx(path).plan;
    return plan ? [`${s}${plan.png}`] : [];
  };
  const entries = indexable().map((p) => ({ loc: `${s}${p.path}`, lastmod: p.lastmod, images: p.t === 'T07' ? png(p.path) : [] }));
  return new Response(sitemapXml(entries), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
