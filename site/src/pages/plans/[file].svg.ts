// /plans/{zhk}-{plan}{-m}.svg — миниатюра плана для <img> (30 §30.14.1): только атрибуты, без текста и мебели.
// Заголовки (noindex в closed, кеш) — FILES в lib/routes.ts.
import type { APIRoute, GetStaticPaths } from 'astro';
import { planSvg } from '~/lib/plan';
import { planFileRefs, type PlanFileRef } from '~/lib/plan/files-catalog';

export const getStaticPaths = (() => planFileRefs().map((r) => ({ params: { file: r.file }, props: r }))) satisfies GetStaticPaths;

export const GET: APIRoute<PlanFileRef> = ({ props }) =>
  new Response(planSvg(props.layoutId, { mode: 'thumb', mirrored: props.mirrored }), {
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
  });
