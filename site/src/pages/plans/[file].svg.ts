// Файлы /plans/*.svg (SPEC §7.3 З, 30 §30.14): только атрибуты, без <style>, class и внешних ссылок.
//   {zhk}-{plan}{-m}.svg        — миниатюра плана для <img> и <use href="…#plan"> (без текста и мебели);
//   genplan-{zhk}.svg           — превью генплана ЖК; genplan-{zhk}-k{n}.svg — корпус, genplan-{zhk}-t{n}.svg — блок ТХ
//                               (D141) залит pine-700 (вкладка «Генплан» лота);
//   lokaciya-{zhk|portfolio}.svg — схема района и портфеля.
// Заголовки (noindex в closed, кеш) — FILES в lib/routes.ts.
import type { APIRoute, GetStaticPaths } from 'astro';
import { planSvg } from '~/lib/plan';
import { planFileRefs, type PlanFileRef } from '~/lib/plan/files-catalog';
import { genplanFileRefs, genplanSvg, type GenplanFileRef } from '~/lib/plan/genplan';
import { locationFileRefs, locationSvg, type LocationFileRef } from '~/lib/plan/location';

type Props = ({ kind: 'plan' } & PlanFileRef) | ({ kind: 'genplan' } & GenplanFileRef) | ({ kind: 'location' } & LocationFileRef);

export const getStaticPaths = (() => [
  ...planFileRefs().map((r) => ({ params: { file: r.file }, props: { kind: 'plan' as const, ...r } })),
  ...genplanFileRefs().map((r) => ({ params: { file: r.file }, props: { kind: 'genplan' as const, ...r } })),
  ...locationFileRefs().map((r) => ({ params: { file: r.file }, props: { kind: 'location' as const, ...r } })),
]) satisfies GetStaticPaths;

function body(p: Props): string {
  switch (p.kind) {
    case 'plan':
      return planSvg(p.layoutId, { mode: 'thumb', mirrored: p.mirrored });
    case 'genplan':
      return genplanSvg(p.zk, { mode: 'file', ...(p.highlight ? { highlight: p.highlight } : {}) });
    case 'location':
      return locationSvg(p.id, { mode: 'file' });
  }
}

export const GET: APIRoute<Props> = ({ props }) =>
  new Response(body(props), { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
