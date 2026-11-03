// Состав навигации каркаса (20 §20.2.3–20.2.8, §6.3): #menu ⊆ футер, колонки мега-меню, только опубликованное.
import { describe, expect, it } from 'vitest';
import { isPublished } from '~/lib/published';
import { url } from '~/lib/routes';
import { columns, footerColumns, groups, menuHrefs, topLinks, zhkList } from './nav';

const footerHrefs = () => new Set(footerColumns().flatMap((c) => c.links.map((l) => l.href)));

describe('nav', () => {
  it('каждая ссылка #menu есть в футере (link-graph [menu-footer])', () => {
    const f = footerHrefs();
    const missing = menuHrefs().filter((h) => !f.has(h));
    expect(missing).toEqual([]);
  });
  it('футер: «Все проекты» (/zhk/), 5 ЖК со стадией, «Стройка» и «Акции»', () => {
    const f = footerHrefs();
    expect(f.has(url.zhkList())).toBe(isPublished(url.zhkList()));
    const proekty = footerColumns().find((c) => c.key === 'proekty');
    expect(proekty?.links.filter((l) => l.note)).toHaveLength(zhkList().length);
    for (const l of topLinks()) expect(f.has(l.href)).toBe(true);
  });
  it('ссылки — только опубликованные, без повторов в футере', () => {
    const all = footerColumns().flatMap((c) => c.links.map((l) => l.href));
    for (const h of all) expect(isPublished(h.split('#')[0] ?? h), h).toBe(true);
    expect(new Set(all).size).toBe(all.length);
  });
  it('колонки мега-меню: у каждой ссылки групп с раскрытием есть подпись, порядок ссылок сохранён', () => {
    for (const g of groups().filter((g) => g.key !== 'proekty')) {
      const [first, ...rest] = g.links;
      expect(first?.sec, `${g.key}: обзорная ссылка — без подписи`).toBeUndefined();
      expect(
        rest.every((l) => l.sec),
        g.key,
      ).toBe(true);
      const cols = columns(rest);
      expect(cols.flatMap((c) => c.links)).toHaveLength(rest.length);
      expect(cols.length).toBeLessThanOrEqual(3);
    }
    const about = groups().find((g) => g.key === 'o-kompanii');
    expect(columns(about?.links.slice(1) ?? []).map((c) => c.sec)).toEqual(['Компания', 'Новости и журнал', 'Помощь']);
  });
  it('columns(): группировка по подписи, неизвестные — после известных', () => {
    const l = (href: string, sec?: string) => ({ href, label: href, sec });
    expect(columns([l('a', 'x'), l('b', 'y'), l('c', 'x'), l('d')]).map((c) => [c.sec, c.links.map((x) => x.href)])).toEqual([
      ['x', ['a', 'c']],
      ['y', ['b']],
      ['', ['d']],
    ]);
  });
});
