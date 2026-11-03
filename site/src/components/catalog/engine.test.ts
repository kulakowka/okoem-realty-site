// Чистые части движка выдачи: «Показано» из history.state (возврат «лот → назад»), «Только различия» сравнения.
import { describe, expect, it } from 'vitest';
import { oddCells } from '../compare/rows';
import { shownOf } from './engine';

describe('shownOf', () => {
  it('не меньше страницы; мусор — страница', () => {
    expect(shownOf({ shown: 72 })).toBe(72);
    expect(shownOf({ shown: 10 })).toBe(24);
    expect(shownOf(null)).toBe(24);
    expect(shownOf({ shown: 'x' })).toBe(24);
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
