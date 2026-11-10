// FamilyCheck (80 §80.11, 70 §70.4.7): итог по ответам и состав кнопок результата
import { describe, expect, it } from 'vitest';
import { famActions, famVerdict, type FamVerdict } from './family';

describe('famVerdict', () => {
  it('«нет ребёнка» — сразу после первого вопроса', () => {
    expect(famVerdict({ under7: 'no' }, 0)).toBe('no-child');
    expect(famVerdict({ under7: 'yes' }, 0)).toBeNull();
  });
  it('«льготная есть» — после третьего, раньше — спрашиваем дальше', () => {
    expect(famVerdict({ under7: 'yes', children: '2', pref: 'yes' }, 1)).toBeNull();
    expect(famVerdict({ under7: 'yes', children: '2', pref: 'yes' }, 2)).toBe('pref');
    expect(famVerdict({ under7: 'yes', children: '2', pref: 'no' }, 2)).toBeNull();
  });
  it('четвёртый: «нет» — spouse, «да» и «не в браке» — fit', () => {
    const a = { under7: 'yes', children: '3', pref: 'no' } as const;
    expect(famVerdict({ ...a, spouse: 'no' }, 3)).toBe('spouse');
    expect(famVerdict({ ...a, spouse: 'yes' }, 3)).toBe('fit');
    expect(famVerdict({ ...a, spouse: 'single' }, 3)).toBe('fit');
  });
});

describe('famActions', () => {
  const ids = (v: FamVerdict, z: boolean) => famActions(v, z).map((a) => a.id);
  it('fit — только расчёт семейной и «Пройти заново»', () => {
    expect(ids('fit', true)).toEqual(['calc-family', 'again']);
  });
  it('каждый not_fit с B14 на странице — [Подобрать программу], рыночная и «Другие способы» (80 §80.11)', () => {
    for (const v of ['no-child', 'pref', 'spouse'] as const) expect(ids(v, true).sort()).toEqual(['again', 'calc-market', 'pick', 'ways']);
    expect(ids('spouse', true)[0]).toBe('pick'); // «обсудите с менеджером»
    expect(ids('no-child', true)[0]).toBe('calc-market');
  });
  it('без #zayavka на странице — без [Подобрать программу]', () => {
    for (const v of ['no-child', 'pref', 'spouse'] as const) expect(ids(v, false)).not.toContain('pick');
  });
  it('ровно одна Primary — первая; «Другие способы» и «Пройти заново» — Tertiary', () => {
    for (const v of ['fit', 'no-child', 'pref', 'spouse'] as const)
      for (const z of [true, false]) {
        const a = famActions(v, z);
        expect(a.filter((x) => x.tone === 'primary')).toEqual([a[0]]);
        expect(a.filter((x) => x.id === 'ways' || x.id === 'again').every((x) => x.tone === 'tertiary')).toBe(true);
      }
  });
});
