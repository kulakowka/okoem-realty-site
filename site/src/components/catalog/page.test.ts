// Модель выборщика: «одна правда» HeroUi и мета core ([price-sync], [count-sync]); T05t и /taunhausy/ (§4.1: правило
// T05t — ≥ 3 ТХ в продаже; в MVP 0 страниц, D94): пресет kind=townhouse, малый остаток «Сосновой гряды» — одна группа
// таунхаусов, счётчики — только ТХ.
import { describe, expect, it } from 'vitest';
import landings from '../../../seo/landings.json';
import { catalogPage, groupCount, heroFacts, landingLinks } from './page';
import { FORMS } from '~/lib/plural';
import { pageCtx, published } from '~/lib/published';
import { KV_FACET, url } from '~/lib/routes';
import type { ProjectId } from '~/types/catalog';

describe('T05t · /taunhausy/', () => {
  it('правило: ≥ 3 ТХ в продаже, иначе страницы нет (landings.json)', () => {
    const rows: { t: string; count: number; fail?: string[] }[] = [...landings.pages, ...landings.near].filter((r) => r.t === 'T05t');
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect((r.fail ?? []).includes('count')).toBe(r.count < 3);
  });
  it('ЖК с ТХ — малый остаток из одной группы таунхаусов', () => {
    const m = catalogPage('T05', { zhk: 'sg', facet: 'taunhausy' });
    expect(m.preset).toEqual({ kind: 'townhouse' });
    expect(m.path).toBe(url.townhouses({ slug: 'sosnovaya-gryada' }));
    expect(m.small?.map((g) => g.id)).toEqual(['taunhausy']);
    expect(m.small?.[0]?.lots.every((l) => l.kind === 'townhouse')).toBe(true);
    expect(m.inSale.flats).toBe(0);
    expect(m.inSale.townhouses).toBeGreaterThan(0);
  });
  it('все ЖК — выдача только ТХ, конфиг движка с пресетом', () => {
    const m = catalogPage('T16', { facet: 'taunhausy' });
    expect(m.small).toBeNull();
    expect(m.first.length).toBe(m.found);
    expect(m.first.every((l) => l.kind === 'townhouse')).toBe(true);
    expect(JSON.parse(m.config).p).toEqual({ kind: 'townhouse' });
  });
});

describe('HeroUi и выдача', () => {
  it('«N квартир в продаже · от X» = «Найдено N» и первая карточка SSR (price-asc) каждой страницы выборщика', () => {
    const pages = published().filter((p) => ['T04', 'T05', 'T05t', 'T15', 'T16'].includes(p.t));
    expect(pages.length).toBeGreaterThan(20);
    for (const p of pages) {
      const zhk = p.ctx.zhk as ProjectId | undefined;
      const m =
        p.t === 'T15'
          ? catalogPage('T15')
          : p.t === 'T16'
            ? catalogPage('T16', { facet: p.ctx.facet })
            : catalogPage(p.t === 'T04' ? 'T04' : 'T05', { zhk, facet: p.t === 'T05t' ? 'taunhausy' : p.ctx.facet });
      expect(m.path, p.path).toBe(p.path);
      const f = heroFacts(m);
      expect(f.count, p.path).toBe(pageCtx(p.path).stats?.count);
      if (m.small) continue; // малый остаток: все лоты с бронью, «Найдено» нет
      const thPreset = m.preset.kind === 'townhouse';
      expect(thPreset ? f.townhouses : f.flats, `${p.path}: «Найдено»`).toBe(m.found);
      // T15 без query — круг ЖК, а не самые дешёвые: «от X» = минимум выдачи
      expect(f.min, `${p.path}: «от X»`).toBe(m.inSale.min);
    }
  });
});

describe('малый остаток и форма', () => {
  it('счётчик группы — в единицах hero: свободные, бронь — отдельно (ревью r3 spec P2-2)', () => {
    const l = (n: number, r: number) => [...Array(n).fill({ status: 'free' }), ...Array(r).fill({ status: 'reserved' })];
    expect(groupCount(l(5, 2), FORMS.apartment)).toBe('5 квартир в продаже · 2 в брони');
    expect(groupCount(l(1, 0), FORMS.apartment)).toBe('1 квартира');
    expect(groupCount(l(0, 2), FORMS.townhouse)).toBe('2 таунхауса в брони');
    // сумма свободных в группах = «N в продаже» hero
    const m = catalogPage('T04', { zhk: 'sg' });
    const free = (m.small ?? []).flatMap((g) => g.lots).filter((x) => x.status === 'free').length;
    expect(free).toBe(m.inSale.flats + m.inSale.townhouses);
  });
  it('отделка, которая не сужает выдачу (у всех значений счётчик = выдаче), — группы нет', () => {
    for (const zhk of ['tz', 'oy', 'sl', 'sg', 'vl'] as ProjectId[]) {
      let m;
      try {
        m = catalogPage('T04', { zhk });
      } catch {
        continue; // presale — без выдачи
      }
      const all = m.options.finish.every((f) => m.counts.by.finish.get(f) === m.found);
      expect(m.options.finish.length > 0 && all, zhk).toBe(false);
    }
  });
});

describe('чипы «Подборки»', () => {
  it('порядок KV_FACET: студии → 1…4 → пентхаусы → признаки → сроки (ревью final spec P2-4)', () => {
    const rank = (f: string) => KV_FACET.indexOf((/^sdacha-\d{4}$/.test(f) ? 'sdacha-{yyyy}' : f) as (typeof KV_FACET)[number]);
    for (const l of [landingLinks('T16'), landingLinks('T05', 'tz'), landingLinks('T05', 'oy')]) {
      const r = l.map((x) => rank(x.facet));
      expect(r).toEqual([...r].sort((a, b) => a - b));
      expect(l[0]?.facet).toBe('studii');
    }
  });
});
