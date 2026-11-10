// «Номер другой страны» (80 §80.3) — чанк острова lead-form по раскрытию <details class="lead__cc">: список кодов в
// <select name="phoneCode"> перед полем номера, при закрытии — убрать (маску остров выключает по значению select).
// В закрытом виде видно только код («+375»): текст select прозрачный, поверх — подпись .lead__code-v (ревью r2 design
// P2-3), шеврон — иконка кита из <template> поля в обёртке .field__select (ревью r3 design P2-14). Имена стран — Intl.DisplayNames (ru). Ревью r3 perf P0-1: на пути «+7» этот код не грузится. Коды — аргументом
// (lib/mask уже в острове): у чанка нет зависимостей (60 §60.8.1).
import type { PHONE_CODES } from '~/lib/mask';

const el = (tag: string, cls: string, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
};

export function countries(d: HTMLDetailsElement, codes: typeof PHONE_CODES): void {
  const box = d.closest('.field');
  const ph = box?.querySelector<HTMLInputElement>('input[type=tel]');
  const w = box?.querySelector('.lead__code');
  if (!ph || !d.open) return void w?.remove();
  if (w) return;
  const region = new Intl.DisplayNames('ru', { type: 'region' });
  const opt = (v: string, t: string) => Object.assign(document.createElement('option'), { value: v, textContent: t });
  const sel = el(
    'select',
    'field__input',
    opt('', '+7 · Россия и Казахстан'),
    ...codes.map(([c, n]) => opt(c, `+${n} · ${region.of(c)}`)),
    opt('ZZ', 'Другой код'),
  ) as HTMLSelectElement;
  sel.name = 'phoneCode';
  sel.setAttribute('aria-label', 'Код страны');
  const v = el('span', 'lead__code-v', '+7');
  v.ariaHidden = 'true';
  const icon = d.querySelector('template')?.content.firstElementChild?.cloneNode(true);
  // в закрытом виде — только код выбранной строки; проверку номера по новому коду делает остров (change всплывает)
  sel.addEventListener('change', () => (v.textContent = sel.selectedOptions[0]!.text.split(' ')[0]!));
  ph.before(el('span', 'lead__code field__select', sel, v, icon ?? ''));
}
