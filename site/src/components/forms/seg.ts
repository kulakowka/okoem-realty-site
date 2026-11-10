// Сегменты T01 B14 «Офис и запись» (80 §80.2.1, ревью r1 spec) — чанк острова lead-form по первому выбору сегмента:
// клон шаблона формы вместо текущей (имя и телефон переносятся), новая форма — init() острова (аргументом: у чанка нет
// зависимостей, 60 §60.8.1). Сегменты есть только на T01 — прочим формам код не нужен (ревью r3 perf P0-1).

const lead = (f: HTMLFormElement) => (f.elements.namedItem('lead') as HTMLInputElement).value;

export function segment(lf: HTMLElement, x: HTMLInputElement, init: (lf: HTMLElement, f: HTMLFormElement) => void): void {
  const forms = [...lf.querySelectorAll('form')];
  const cur = forms.find((f) => !f.hidden)!;
  let next = forms.find((f) => lead(f).startsWith(`${x.value} `));
  if (!next) {
    const tpl = [...lf.querySelectorAll<HTMLTemplateElement>('template.lead__tpl')].find((t) =>
      t.content.querySelector<HTMLInputElement>('[name=lead]')?.value.startsWith(`${x.value} `),
    );
    next = tpl?.content.firstElementChild?.cloneNode(true) as HTMLFormElement | undefined;
    if (!next) return;
    cur.after(next);
    init(lf, next);
  }
  for (const k of ['name', 'phone']) {
    const a = cur.elements.namedItem(k) as HTMLInputElement | null;
    const b = next.elements.namedItem(k) as HTMLInputElement | null;
    if (a?.value && b && !b.value) b.value = a.value;
  }
  cur.hidden = true;
  next.hidden = false;
}
