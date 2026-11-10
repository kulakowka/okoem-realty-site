// Ошибки полей и сводка (80 §80.3, §80.5 п. 1; 70 §70.14.6) — чанк острова lead-form на первой ошибке (blur после
// изменения или отправка с ошибками): на пути без ошибок он не грузится (ревью r3 perf P0-1). Строка ошибки поля —
// прототип #tpl-lead-err (остров), здесь — тексты и сводка «Проверьте N полей: Имя, Телефон» (ревью r1 design P1-4):
// больше трёх — первое и «и ещё N», ссылки ведут фокус на поле (их ловит остров), имена согласий — короткие.
import { MSG, summaryText, type MsgKey } from './texts';

export { MSG };
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Короткие имена согласий в сводке */
const SUM: Record<string, MsgKey> = { consent_pd: 'sumPd', consent_ad: 'sumAd', clientConsent: 'sumClient' };

const el = (tag: string, cls: string, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
};

/** Строка статуса над кнопкой: иконка + «Проверьте N полей: …» */
export function summary(bad: readonly Field[]): HTMLElement {
  const link = (x: Field) => {
    const k = SUM[x.name];
    const a = el('a', '', k ? MSG[k] : (x.labels?.[0]?.textContent ?? x.name).replace(/\(необязательно\)/, '').trim()) as HTMLAnchorElement;
    a.href = `#${x.id}`;
    a.onclick = (e) => {
      e.preventDefault(); // фокус на поле, не прокрутка к якорю
      x.focus();
    };
    return a;
  };
  const n = bad.length;
  const p = el('p', '', summaryText(n, MSG.summary), ' ');
  if (n > 3) p.append(link(bad[0]!), ` ${MSG.more.replace('{n}', String(n - 1))}`);
  else bad.forEach((x, i) => p.append(...(i ? [', ', link(x)] : [link(x)])));
  const icon = (document.getElementById('tpl-lead-err') as HTMLTemplateElement | null)?.content.querySelector('svg')?.cloneNode(true);
  return el('div', 'status status--err', icon ?? '', p);
}
