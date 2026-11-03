// Куда ведёт «Записаться на показ» каркаса (80 §80.1): на странице есть форма viewing (шаблон #lead или inline) — ◇
// диалог; на /zapis-na-prosmotr/ — якорь #zayavka; иначе — ссылка на /zapis-na-prosmotr/. Шапка, #menu, футер, бар.
import type { FormId } from '~/types/contracts';
import { url } from '~/lib/routes';

export type ViewingTo = 'dialog' | 'anchor' | 'link';

/** Inline-форма viewing в разметке страницы: <lead-form class="lead lead--viewing"> или сегмент «Показ» (T01 B14) */
const INLINE_VIEWING = /<lead-form\b[^>]*\bclass="[^"]*\blead--viewing\b|\bname="seg" value="viewing"/;

export function viewingTo(o: { path: string; leadForms?: readonly FormId[]; html?: string }): ViewingTo {
  if (o.path === url.company('zapis-na-prosmotr')) return 'anchor';
  if (o.leadForms?.includes('viewing') || INLINE_VIEWING.test(o.html ?? '')) return 'dialog';
  return 'link';
}

/** Тег и атрибуты кнопки «Записаться…» по ViewingTo; ctx — data-ctx диалога (у ссылки не нужен) */
export function viewingCta(to: ViewingTo, place: string, ctx?: string) {
  if (to === 'dialog')
    return {
      tag: 'button',
      attrs: { type: 'button', commandfor: 'lead', command: 'show-modal', value: 'viewing', 'data-place': place, 'data-ctx': ctx },
    } as const;
  return { tag: 'a', attrs: { href: to === 'anchor' ? '#zayavka' : url.company('zapis-na-prosmotr'), 'data-place': place } } as const;
}
