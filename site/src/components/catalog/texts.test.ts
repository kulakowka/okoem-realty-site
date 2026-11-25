// Текст B19 (20 §20.8.1 блок 8, D94 п. 5): у вложенных выборок нет абзацев родителя (место ЖК, строки ЖК подборки) —
// иначе подборки похожи друг на друга и на родителя (гейт uniqueness, ревью r1 spec P1-2); своё — типы и площади комнат.
import { describe, expect, it } from 'vitest';
import { catalogPage } from './page';
import { portfolioText, zhkText } from './texts';
import { PROMOS, ZHK_ROUND } from './page';
import { select } from '~/lib/catalog/filter';
import { zhkById } from '../layout/chrome-data';

const free = (m: ReturnType<typeof catalogPage>) => select(m.scope, m.state, PROMOS);

describe('B19', () => {
  it('T04 — место ЖК и сводка; T05 — без места, корпусов и отделки ЖК, с площадями комнат', () => {
    const z = zhkById('tz')!;
    const t04 = zhkText(z, free(catalogPage('T04', { zhk: 'tz' })), undefined, true);
    expect(t04.paragraphs[0]).toContain(z.seo.place.text);
    const m = catalogPage('T05', { zhk: 'tz', facet: '2-komnatnye' });
    const t05 = zhkText(z, free(m), '2-комнатные квартиры', true).paragraphs.join(' ');
    expect(t05).not.toContain(z.seo.place.text);
    expect(t05).not.toMatch(/Отделка —|корпус/);
    expect(t05).toMatch(/жилая площадь — /);
  });
  it('T16 — без строк ЖК (они в таблице «Сравнение ЖК»); подборка по признаку — разбивка по типам', () => {
    const rooms = portfolioText(free(catalogPage('T16', { facet: '1-komnatnye' })), ZHK_ROUND, '1-комнатные квартиры');
    expect(rooms.paragraphs.some((p) => p.startsWith('«'))).toBe(false);
    expect(rooms.paragraphs.join(' ')).not.toContain('По типам');
    const terrace = portfolioText(free(catalogPage('T16', { facet: 's-terrasoy' })), ZHK_ROUND, 'Квартиры с террасой', {
      types: true,
      spacious: true,
    });
    expect(terrace.paragraphs.join(' ')).toMatch(/По типам — .*(однокомнатн|двухкомнатн|трёхкомнатн)/);
    expect(terrace.paragraphs.join(' ')).toContain('по площади, от большей');
  });
  it('T15 — строки ЖК остаются (блока сравнения у T15 нет)', () => {
    const t15 = portfolioText(free(catalogPage('T15')), ZHK_ROUND, undefined);
    expect(t15.paragraphs.filter((p) => p.startsWith('«')).length).toBeGreaterThan(1);
  });
});

describe('B19: планировки списком', () => {
  it('не больше пяти частых и «ещё N — в фильтре выше» (ревью r3 design P2-13); малый остаток — «в списке выше»', () => {
    const z = zhkById('tz')!;
    const t04 = zhkText(z, free(catalogPage('T04', { zhk: 'tz' })), undefined, true);
    expect(t04.plans?.items.length).toBeLessThanOrEqual(5);
    expect(t04.plans?.more).toMatch(/^ещё \d+ планиров\S+ — в фильтре выше$/);
    expect(t04.paragraphs[t04.plans?.after ?? -1]).toMatch(/чаще всего:$/);
    const sg = zhkById('sg')!;
    const small = zhkText(sg, free(catalogPage('T04', { zhk: 'sg' })), undefined, false);
    expect(small.plans?.items.length).toBeGreaterThan(0);
    const words = [...small.paragraphs, ...(small.plans?.items ?? []), small.plans?.more ?? ''].join(' ').split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(150); // 20 §20.8.1 блок 8: T04 ≥ 150 (было 125, ревью r3 spec P2-6)
  });
});
