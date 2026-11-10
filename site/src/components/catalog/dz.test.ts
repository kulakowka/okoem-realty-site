// Dz строками = zhkText() core побуквенно (70 §70.3.3, гейт [legal-zhk]) на всех наборах очередей сайта.
import { describe, expect, it } from 'vitest';
import { ZHK_ORDER, queuesOf } from '../layout/chrome-data';
import { zhkText } from '../ui/disclaimer';
import { getQueueLegal } from '../layout/chrome-data';
import { dzHtml, dzOf, dzText, partsText } from './dz';

const ALL = ZHK_ORDER.flatMap((z) => queuesOf(z).map((q) => q.id));
/** Все непустые подмножества (порядок ZHK_ORDER) */
const subsets = (xs: string[]) => Array.from({ length: 2 ** xs.length - 1 }, (_, m) => xs.filter((_, i) => (m + 1) & (1 << i)));

describe('Dz строками', () => {
  it(`текст = zhkText на ${2 ** ALL.length - 1} наборах очередей`, () => {
    for (const ids of subsets(ALL)) expect(dzText(dzOf(ids)), ids.join(' ')).toBe(partsText(zhkText(ids.map((id) => getQueueLegal(id)))));
  });
  it('один застройщик и один сданный ЖК — одной строкой; иначе строки по ЖК', () => {
    expect('one' in dzOf(['tz-1', 'tz-2'])).toBe(true);
    expect('one' in dzOf(['sg-1', 'sg-2'])).toBe(true);
    const d = dzOf(['tz-1', 'tz-2', 'oy-1', 'sl-1', 'sg-1']);
    expect('groups' in d && d.groups.map((g) => g.items.map((i) => i.queues.join(' ')))).toEqual([
      ['tz-1 tz-2', 'oy-1'],
      ['sl-1', 'sg-1'],
    ]);
  });
  it('номер разрешения «№ …» — одним куском (.nowrap), текст HTML = текст Dz', () => {
    for (const ids of [['tz-1', 'oy-1', 'sl-1', 'sg-1'], ['sg-1', 'sg-2'], ['sl-1']]) {
      const d = dzOf(ids);
      const html = dzHtml(d);
      const nums = [...dzText(d).matchAll(/№[\s\u00a0][\d-]+/gu)].map((m) => m[0]);
      expect(nums.length, ids.join(' ')).toBeGreaterThan(0);
      for (const n of nums) expect(html).toContain(`<span class="nowrap">${n}</span>`);
      const plain = html
        .replace(/<span class="vh">[^<]*<\/span>/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&');
      expect(plain).toBe(dzText(d));
    }
  });
});
