// /plans/{zhk}-{plan}{-m}.png — растр 2000 px для фидов (D92: YRL <image tag="plan">, YML picture), resvg с TTF (D77)
import type { APIRoute, GetStaticPaths } from 'astro';
import { planFile } from '~/lib/plan';
import { planFileRefs, type PlanFileRef } from '~/lib/plan/files-catalog';
import { renderPng } from '~/lib/plan/png';

export const getStaticPaths = (() => planFileRefs().map((r) => ({ params: { file: r.file }, props: r }))) satisfies GetStaticPaths;

export const GET: APIRoute<PlanFileRef> = ({ props }) =>
  new Response(new Uint8Array(renderPng(planFile(props.layoutId), props.mirrored)), { headers: { 'Content-Type': 'image/png' } });
