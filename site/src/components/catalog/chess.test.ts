// Query шахматки T09 (D91 п. 7, 20 §20.11): свои ключи rooms, price, view; чужие (cell и прочие) остаются на месте.
import { describe, expect, it } from 'vitest';
import { normalize, parse } from '~/lib/query';
import { chessFrom, chessSearch } from './chess';

describe('query шахматки', () => {
  it('разбор: грамматика своих ключей, мусор — прочь', () => {
    expect(chessFrom('?rooms=3,2,9&view=far,water&price=15.5-30')).toEqual({
      rooms: [2, 3],
      view: ['far'],
      price: { min: 15.5e6, max: 30e6 },
    });
    expect(chessFrom('?price=abc&rooms=x')).toEqual({ rooms: [], view: [], price: {} });
    expect(chessFrom('?price=-30').price).toEqual({ max: 30e6 });
  });
  it('запись сохраняет чужие ключи (cell «В ячейке» — первым же фильтром не стирается, просьба lot)', () => {
    expect(chessSearch('?cell=area', { rooms: [2], view: [], price: {} })).toBe('rooms=2&cell=area');
    expect(chessSearch('?rooms=2&cell=area', { rooms: [], view: [], price: {} })).toBe('cell=area');
    expect(chessSearch('', { rooms: [1, 2], view: ['far'], price: { max: 30e6 } })).toBe('rooms=1,2&price=-30&view=far');
  });
  it('порядок = normalize() lib/query.ts', () => {
    for (const q of ['?cell=area&rooms=2', '?zhk=tz&mode=table&cell=area', '?korpus=4&note=x', ''])
      for (const s of [
        { rooms: [0, 3], view: ['far' as const], price: { min: 10e6 } },
        { rooms: [], view: [], price: {} },
      ]) {
        const out = chessSearch(q, s);
        expect(out, `${q} ${JSON.stringify(s)}`).toBe(normalize(parse(out)));
      }
  });
});
