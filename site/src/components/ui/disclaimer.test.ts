// <Disclaimer kind="zhk"> contracts-v1.1 (D138, D139 п. 8, 70 §70.3.3, §70.3.6): строки по ЖК — текст побуквенно = zhkText(),
// у каждой строки — её очереди и текст «один ЖК»; `variant="line"` — одной строкой; `queues` — объединение с zhk/queue.
import { describe, expect, it } from 'vitest';
import { ZHK_ORDER, queuesOf } from '../layout/chrome-data';
import { partsHtml, partsText, queuesFor, zhkLine, zhkLines, zhkLinesHtml, zhkOneHtml, zhkText } from './disclaimer';

const flat = (d: ReturnType<typeof zhkLines>) =>
  'one' in d ? partsText(d.one) : d.groups.map((g) => g.head + g.items.map((i) => i.text).join('') + partsText(g.tail)).join('');
const all = ZHK_ORDER.flatMap((z) => queuesOf(z));

describe('Disclaimer zhk lines (D138)', () => {
  it('текст строк = zhkText() побуквенно: все очереди, по ЖК, пары ЖК', () => {
    const sets = [
      all,
      ...ZHK_ORDER.map((z) => queuesOf(z)),
      ...ZHK_ORDER.slice(1).map((z, i) => [...queuesOf(ZHK_ORDER[i]!), ...queuesOf(z)]),
    ];
    for (const qs of sets) expect(flat(zhkLines(qs)), qs.map((q) => q.id).join(' ')).toBe(partsText(zhkText(qs)));
  });
  it('один ЖК — одной строкой (А/В), без шаблона «один ЖК»', () => {
    const d = zhkLines(queuesOf('tz'));
    expect('one' in d).toBe(true);
    expect(zhkOneHtml(d)).toBe('');
  });
  it('строки и шаблон: у каждой строки data-queues и текст А/В её ЖК', () => {
    const d = zhkLines(all);
    const html = zhkLinesHtml(d);
    expect(html).toContain('class="disclaimer__g"');
    const items = 'groups' in d ? d.groups.flatMap((g) => g.items) : [];
    expect(items.length).toBeGreaterThan(1);
    for (const i of items) expect(html).toContain(`class="disclaimer__i" data-queues="${i.queues.join(' ')}"`);
    const one = zhkOneHtml(d);
    for (const i of items) expect(one).toContain(`<span data-queues="${i.queues.join(' ')}">${partsHtml(i.one)}</span>`);
  });
  it('номер документа — span.nowrap с обычным дефисом (D135)', () => {
    const built = all.filter((q) => q.saleState === 'built' && q.rve);
    expect(built.length).toBeGreaterThan(0);
    const html = partsHtml(zhkText([built[0]!]));
    expect(html).toContain(`<span class="nowrap">${built[0]!.rve!.number}</span>`);
    expect(html).not.toContain('‑');
  });
  it('variant line: «{застройщик} · проектная декларация — на наш.дом.рф ↗» одной строкой', () => {
    const q = all.find((x) => x.saleState === 'sale')!;
    const t = partsText(zhkLine([q])).replace(/[\u00a0\u202f]/g, ' ');
    expect(t).toContain(`${q.developerName.replace(/[\u00a0\u202f]/g, ' ')} · проектная декларация — на`);
    expect(t).toContain('наш.дом.рф');
    expect(t).not.toContain('Застройщик');
  });
  it('queues — объединение с zhk и queue, порядок каркаса', () => {
    const tz = queuesOf('tz').map((q) => q.id);
    const sg = queuesOf('sg').map((q) => q.id);
    expect(queuesFor({ queues: [...sg, ...tz] }).map((q) => q.id)).toEqual([...tz, ...sg]);
    expect(queuesFor({ zhk: 'sg', queues: tz }).map((q) => q.id)).toEqual([...tz, ...sg]);
    expect(queuesFor({}).map((q) => q.id)).toEqual(all.map((q) => q.id));
  });
});
