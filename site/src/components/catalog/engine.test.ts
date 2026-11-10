// Чистые части движка выдачи: «Показано» из history.state (возврат «лот → назад»), «Только различия» сравнения.
import { describe, expect, it } from 'vitest';
import { oddCells } from '../compare/rows';
import { shownOf } from './engine';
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

describe('oddCells («Только различия»)', () => {
  it('выделены отличные от большинства; все разные или ничьи — ничего', () => {
    expect(oddCells(['а', 'а', 'б'])).toEqual([false, false, true]);
    expect(oddCells(['а', 'б', 'в', 'г'])).toEqual([false, false, false, false]);
    expect(oddCells(['а', 'а', 'б', 'б'])).toEqual([false, false, false, false]);
    expect(oddCells(['а', 'а'])).toEqual([false, false]);
  });
});
