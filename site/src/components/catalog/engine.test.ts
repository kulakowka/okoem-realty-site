// Чистые части движка выдачи: «Показано» из history.state (возврат «лот → назад»).
import { describe, expect, it } from 'vitest';
import { plural, shownOf } from './engine';
import { FORMS, pluralForm } from '~/lib/plural';
import { nextShown } from './more';

describe('shownOf', () => {
  it('не меньше страницы; мусор — страница', () => {
    expect(shownOf({ shown: 72 })).toBe(72);
    expect(shownOf({ shown: 10 })).toBe(24);
    expect(shownOf(null)).toBe(24);
    expect(shownOf({ shown: 'x' })).toBe(24);
  });
});

describe('nextShown («Показать ещё» и возврат без bfcache)', () => {
  it('следующая страница или «Показано» из history.state', () => {
    expect(nextShown(24)).toBe(48); // 23 карточки + квиз → 48 ячеек
    expect(nextShown(24, 72)).toBe(72); // возврат: дорисовать до 72 за раз
    expect(nextShown(48, 24)).toBe(72); // «Показано» меньше уже показанного — просто страница
  });
});

describe('plural движка (Intl.PluralRules)', () => {
  it('= pluralForm() core на целых 0…1 000', () => {
    for (let n = 0; n <= 1000; n++) expect(plural(n, FORMS.apartment), String(n)).toBe(pluralForm(n, FORMS.apartment));
  });
});
