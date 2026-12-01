// Dz строками — <Disclaimer kind="zhk" lines> core (D138; текст = zhkText() побуквенно — disclaimer.test core) и снятие
// строк на клиенте (dz-live: planDz) на всех наборах очередей сайта (70 §70.3.3, §70.3.6, гейт [legal-zhk]).
import { describe, expect, it } from 'vitest';
import { ZHK_ORDER, queuesOf } from '../layout/chrome-data';
import { getQueueLegal } from '../layout/chrome-data';
import {
  partsText,
  zhkLines,
  zhkLinesHtml,
  zhkOneHtml,
  zhkText,
  type Part,
  type ZhkGroup as DzGroup,
  type ZhkLines,
} from '../ui/disclaimer';
import { lead, planDz } from './dz-live';

const ALL = ZHK_ORDER.flatMap((z) => queuesOf(z).map((q) => q.id));
/** Все непустые подмножества (порядок ZHK_ORDER) */
const subsets = (xs: string[]) => Array.from({ length: 2 ** xs.length - 1 }, (_, m) => xs.filter((_, i) => (m + 1) & (1 << i)));
const dzOf = (ids: readonly string[]) => zhkLines(ids.map((id) => getQueueLegal(id)));
const dzText = (d: ZhkLines) =>
  'one' in d ? partsText(d.one) : d.groups.map((g) => g.head + g.items.map((i) => i.text).join('') + partsText(g.tail)).join('');
const dzHtml = zhkLinesHtml;
const dzOneHtml = zhkOneHtml;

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
  it('текст HTML строк = текст Dz', () => {
    for (const ids of [['tz-1', 'oy-1', 'sl-1', 'sg-1'], ['sg-1', 'sg-2'], ['sl-1']]) {
      const d = dzOf(ids);
      const plain = dzHtml(d)
        .replace(/<span class="vh">[^<]*<\/span>/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&');
      expect(plain).toBe(dzText(d));
    }
  });
});

/** Ссылка текста «один ЖК» (декларация строящегося) — её берёт группа, когда строка стала первой */
const linkOf = (ps: readonly Part[]) => ps.find((x): x is Exclude<Part, string> => typeof x !== 'string')?.href;

/** Текст Dz после снятия строк — как pruneDz по DOM: строки по плану, разделитель первой — прочь, ссылка — первой */
function pruned(groups: DzGroup[], live: Set<string>): { text: string; queues: string[]; href?: string } {
  const rows = groups.map((g) => g.items.map((i) => ({ q: i.queues, one: partsText(i.one), href: linkOf(i.one), text: i.text })));
  const plan = planDz(rows, live);
  if ('one' in plan) return { text: plan.one.one, queues: plan.one.q };
  const kept = new Set(plan.keep.flat());
  let text = '';
  let href: string | undefined;
  const queues: string[] = [];
  groups.forEach((g, k) => {
    const items = (rows[k] ?? []).filter((r) => kept.has(r));
    if (!items.length) return;
    href ??= items[0]?.href;
    text += g.head + items.map((r, j) => (j ? r.text : lead(r.text))).join('') + partsText(g.tail);
    for (const r of items) queues.push(...r.q);
  });
  return { text: text.trimStart(), queues, href };
}

describe('Dz после фильтра (dz-live: planDz)', () => {
  const ssr = dzOf(ALL);
  const groups = 'groups' in ssr ? ssr.groups : [];
  const zhks = [...new Set(ALL.map((id) => id.split('-')[0] ?? ''))];
  it(`текст = zhkText(data-queues) на ${2 ** zhks.length - 1} наборах ЖК выдачи (А/В при одном ЖК, Б/Г — иначе)`, () => {
    expect(groups.length).toBe(2);
    for (const set of subsets(zhks)) {
      // в выдаче — одна очередь каждого ЖК набора: строка ЖК остаётся целиком (data-queues ⊇ очереди цен)
      const live = new Set(set.map((z) => ALL.find((id) => id.startsWith(`${z}-`)) ?? ''));
      const r = pruned(groups, live);
      const qs = r.queues.map((id) => getQueueLegal(id));
      expect(r.text, set.join(' ')).toBe(partsText(zhkText(qs)));
      for (const q of live) expect(r.queues).toContain(q);
      // ссылка «наш.дом.рф» — декларация первого застройщика, как у zhkText
      const link = zhkText(qs).find((x) => typeof x !== 'string');
      if (r.href && link && typeof link !== 'string') expect(r.href).toBe(link.href);
    }
  });
  it('пустая выдача — все строки SSR', () => {
    expect(pruned(groups, new Set()).text).toBe(dzText(ssr));
  });
  it('live: <template> — по span[data-queues] на строку с текстом «один ЖК»; Dz одной строкой — без него', () => {
    const html = dzOneHtml(ssr);
    const items = groups.flatMap((g) => g.items);
    expect([...html.matchAll(/<span data-queues="([^"]+)">/g)].map((m) => m[1])).toEqual(items.map((i) => i.queues.join(' ')));
    expect(html).toContain('<a href="');
    expect(dzOneHtml(dzOf(['tz-1', 'tz-2']))).toBe('');
    // в абзаце Dz атрибутов вне §7.3 Е нет
    expect(dzHtml(ssr)).not.toMatch(/ data-(?!queues=)/);
  });
});
