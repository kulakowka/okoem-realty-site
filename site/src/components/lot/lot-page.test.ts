import { describe, expect, it } from 'vitest';
import { lotView, lotsOf } from '../../lib/catalog/indexes.ts';
import { published } from '../../lib/published.ts';
import { OTHERS_MAX, SIMILAR_N, lotPage, otherFloors, similarLots, sotki, specsOf } from './lot-page.ts';

const deps = { hasFrame: (id: string) => id.startsWith('tz-VIEW-') };
const pages = published().filter((p) => p.t === 'T08' || p.t === 'T08t');

describe('lotPage (T08, T08t, 20 §20.10)', () => {
  // 670 моделей — ≈ 5 с в одиночку, под нагрузкой общей машины (12 зон) — до 30 с: свой запас
  it('670 страниц лотов (D6): у каждой модель собирается, URL = страница published()', () => {
    expect(pages).toHaveLength(670);
    for (const p of pages) {
      const m = lotPage(String(p.ctx.lot), deps);
      expect(m.lot.url).toBe(p.path);
      expect(m.th).toBe(p.t === 'T08t');
    }
  }, 120_000);

  it('проданный лот — ошибка: страницы только free и reserved', () => {
    const sold = lotsOf({ scope: 'all' }).find((u) => u.status === 'sold');
    expect(sold).toBeDefined();
    expect(() => lotPage(String(sold?.id), deps)).toThrow(/sold/);
  });

  it('вкладки: План · Этаж · Генплан, «Вид» — только при кадре; ТХ — «Участок» (D65)', () => {
    const a = lotPage('tz-k4-118', deps);
    expect(a.tabs.map((t) => t.id)).toEqual(['plan', 'floor', 'genplan', 'view']);
    expect(a.viewFrame).toBe(`tz-VIEW-${a.lot.view.side}-${a.lot.view.band}`);
    const b = lotPage('sl-k2-19', deps);
    expect(b.tabs.map((t) => t.id)).toEqual(['plan', 'floor', 'genplan']);
    expect(b.viewFrame).toBeNull();
    const th = lotPage('sg-t2-1', deps);
    expect(th.tabs.map((t) => t.label)).toEqual(['План', 'Участок', 'Генплан']);
    expect(th.levels).toEqual([1, 2, 3]);
  });

  it('генплан корпуса — только если plans отдаёт файл', () => {
    expect(lotPage('tz-k4-118', deps).genplan).toBeNull();
    const m = lotPage('tz-k4-118', { ...deps, hasGenplan: (f) => f === '/plans/genplan-tz-k4.svg' });
    expect(m.genplan).toBe('/plans/genplan-tz-k4.svg');
    expect(lotPage('sg-t2-1', { ...deps, hasGenplan: () => true }).genplan).toBeNull(); // у блока ТХ файла нет
  });

  it('экспликация лота: видимые строки (комнаты + засчитанное наружное) = площадь лота точно (D90 п. 2)', () => {
    const cents = (n: number) => Math.round(n * 100);
    for (const id of ['tz-k4-118', 'sl-k2-19', 'sg-t2-1']) {
      const m = lotPage(id, deps);
      expect(m.expl).not.toBeNull();
      const rooms = m.expl?.levels.flatMap((l) => l.rows).reduce((s, r) => s + cents(r.area), 0) ?? 0;
      const out = m.expl?.outdoor.reduce((s, o) => s + cents(o.part), 0) ?? 0;
      expect(rooms + out).toBe(cents(m.lot.area));
      expect(m.expl?.total).toBe(m.lot.area);
    }
    expect(lotPage('sg-t2-1', deps).expl?.levels.map((l) => l.level)).toEqual([1, 2, 3]);
  });

  it('характеристики: евро, наружное с коэффициентом, сроки строящейся и сданной очереди', () => {
    const a = lotPage('tz-k4-118', deps).specs;
    const v = (k: string) => a.find((s) => s.k === k)?.v;
    expect(v('Комнат по ДДУ')).toBe('2 · евро-3, кухня-гостиная');
    expect(v('Лоджия')).toMatch(/^5,2\sм², в общей площади 2,6\sм² \(коэфф\. 0,5\)$/);
    expect(v('Ввод и ключи')).toMatch(/^Ввод — [IV]+\sкв\.\s20\d\d, ключи по ДДУ — [IV]+\sкв\.\s20\d\d$/);
    expect(v('Договор')).toMatch(/^ДДУ/);
    expect(a.filter((s) => s.view)).toHaveLength(1);
    const b = lotPage('sl-k2-19', deps).specs;
    expect(b.find((s) => s.k === 'Ввод и ключи')?.v).toMatch(/^Сдан \d+\s[а-я]+\s20\d\d, ключи сразу, ДКП$/);
    expect(b.find((s) => s.k === 'Комнат по договору')?.v).toBe('5');
    const th = lotPage('sg-t2-1', deps);
    expect(th.specs.find((s) => s.k === 'Участок')?.v).toBe(`${th.plot} сот.`);
    expect(th.specs.find((s) => s.k === 'Блок')?.v).toMatch(/^Блок Т2 · 3\sуровня$/);
  });

  it('студия — «Формат: Студия», без строки комнат', () => {
    const u = lotsOf().find((x) => x.studio);
    expect(u).toBeDefined();
    const s = specsOf(lotView(String(u?.id)), { contract: 'ddu', developer: 'СЗ', builtDate: null });
    expect(s.find((r) => r.k === 'Формат')?.v).toBe('Студия');
    expect(s.some((r) => r.k.startsWith('Комнат'))).toBe(false);
  });

  it('другие этажи: та же планировка, ≤ 8, без самого лота, по корпусу и этажу', () => {
    const v = lotView('tz-k4-118');
    const o = otherFloors(v);
    expect(o.length).toBeGreaterThan(0);
    expect(o.length).toBeLessThanOrEqual(OTHERS_MAX);
    expect(o.every((u) => u.plan.floorPlanId === v.plan.floorPlanId && u.id !== v.id && u.hasPage)).toBe(true);
    expect(o.some((u) => u.building.id === v.building.id)).toBe(true);
    const key = (u: (typeof o)[number]) => u.building.n * 1000 + u.floor;
    expect(o.map(key)).toEqual([...o.map(key)].sort((a, b) => a - b));
  });

  it('B20: в продаже, тот же вид лота, сначала свой ЖК ± 15 % площади и ± 20 % цены', () => {
    const v = lotView('tz-k4-118');
    const s = similarLots(v);
    expect(s).toHaveLength(SIMILAR_N);
    expect(s.every((u) => u.inSale && u.kind === v.kind && u.id !== v.id)).toBe(true);
    expect(s[0]?.zhk.id).toBe('tz');
    expect(Math.abs((s[0]?.area ?? 0) / v.area - 1)).toBeLessThanOrEqual(0.15);
    const th = similarLots(lotView('sg-t2-1'));
    expect(th.length).toBeGreaterThan(0);
    expect(th.every((u) => u.kind === 'townhouse')).toBe(true);
    // сданный ЖК: добор только из сданных ЖК ([built], 70 §70.3.6)
    const sl = similarLots(lotView('sl-k2-19'));
    expect(sl.every((u) => u.zhk.id === 'sl' || u.zhk.id === 'sg')).toBe(true);
  });

  it('контекст формы и расчёт: цена и очередь лота; built — только ипотека', () => {
    const m = lotPage('tz-k4-22', deps);
    expect(m.status).toBe('reserved');
    expect(m.lead).toEqual({ zhk: 'tz', korpus: '4', lotId: 'tz-k4-22', lotPrice: m.lot.price, lotStatus: 'reserved' });
    expect(m.raschet).toEqual({ price: m.lot.price, queue: m.lot.queue.id, built: false });
    expect(lotPage('sl-k2-19', deps).raschet.built).toBe(true);
  });

  it('документы очереди: строится — декларация, РНС, ДДУ; сдан — разрешение на ввод и ДКП', () => {
    expect(lotPage('tz-k4-118', deps).docs.map((d) => d.type)).toEqual(['declaration', 'rns', 'ddu-sample']);
    expect(lotPage('sl-k2-19', deps).docs.map((d) => d.type)).toEqual(['rve', 'dkp-sample']);
  });

  it('паркинг и кладовые — агрегат очереди лота; отделка-опция дороже цены', () => {
    const m = lotPage('tz-k4-118', deps);
    expect(m.addons?.parking?.free).toBeGreaterThan(0);
    expect(m.upgrade?.text).toBe('С чистовой отделкой');
    expect(m.upgrade?.total).toBeGreaterThan(m.lot.price);
    expect(sotki(308)).toBe('3,1');
    expect(sotki(1250)).toBe('12,5');
  });

  it('даты предохранителя: конец акции лота и акций ЖК — в ends (D83)', () => {
    const v = lotsOf()
      .map((u) => lotView(u))
      .find((u) => u.promo && u.hasPage);
    expect(v).toBeDefined();
    const m = lotPage(String(v?.id), deps);
    expect(m.ends).toContain(v?.promo?.end);
    expect(m.ends).toEqual([...new Set(m.ends)].sort());
  });

  it('роза плана: угол — по азимуту корпуса, повороту и стороне', () => {
    for (const id of ['tz-k4-118', 'sg-t2-1']) {
      const n = lotPage(id, deps).north;
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(360);
    }
  });
});
