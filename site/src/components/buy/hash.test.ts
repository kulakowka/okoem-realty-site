// hash калькулятора = грамматике GRAMMAR (lib/query.ts) и порядку HASH.calc
import { describe, expect, it } from 'vitest';
import { GRAMMAR, HASH } from '~/lib/query';
import { readHash, writeHash } from './hash';

describe('hash калькулятора', () => {
  it('разбор: значения по грамматике, чужое — мимо', () => {
    expect(readHash('#prog=family&children=2&down=20&term=30')).toEqual({ prog: 'family', children: 2, down: 20, term: 30 });
    expect(readHash('#prog=combo&children=9&down=0&term=31&x=1')).toEqual({ prog: 'family' });
    expect(readHash('#k2-e7')).toEqual({});
    expect(readHash('')).toEqual({});
  });
  it('запись — порядок HASH.calc, у рынка без детей', () => {
    expect(writeHash({ prog: 'family', children: 3, down: 25, term: 20 })).toBe('#prog=family&children=3&down=25&term=20');
    expect(writeHash({ prog: 'market', children: 3, down: 30, term: 15 })).toBe('#prog=market&down=30&term=15');
    const keys = [...new URLSearchParams(writeHash({ prog: 'family', children: 1, down: 20, term: 30 }).slice(1)).keys()];
    expect(keys).toEqual(HASH.calc.filter((k) => keys.includes(k)));
  });
  it('грамматика совпадает с GRAMMAR', () => {
    const samples: Record<'prog' | 'children' | 'down' | 'term', string[]> = {
      prog: ['market', 'family', 'combo', 'it', ''],
      children: ['0', '1', '5', '6', '12'],
      down: ['0', '1', '20', '99', '100', '05'],
      term: ['2', '3', '9', '10', '29', '30', '31'],
    };
    for (const [k, vs] of Object.entries(samples) as [keyof typeof samples, string[]][])
      for (const v of vs) {
        const ok = GRAMMAR[k].test(v);
        const parsed = readHash(`#${k}=${v}`)[k];
        expect(parsed !== undefined, `${k}=${v}`).toBe(ok);
      }
  });
});
