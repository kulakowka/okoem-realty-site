import { describe, expect, it } from 'vitest';
import { lotView, lotsOf } from '../../lib/catalog/indexes.ts';
import { published } from '../../lib/published.ts';
import { OTHERS_MAX, SIMILAR_N, lotPage, sotki, specsOf } from './lot-page.ts';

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
    // у блока ТХ — свой файл генплана (D141 п. 4: genplanFile data, файл plans)
    expect(lotPage('sg-t2-1', { ...deps, hasGenplan: (f) => f === '/plans/genplan-sg-t2.svg' }).genplan).toBe('/plans/genplan-sg-t2.svg');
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

  it('другие этажи — sameLayoutOtherFloors data: та же планировка, ≤ 8, этаж ≠ свой, по этажу (ревью lot r2 spec P2-1)', () => {
    const m = lotPage('tz-k4-118', deps);
    const v = m.lot;
    expect(m.others.length).toBeGreaterThan(0);
    expect(m.others.length).toBeLessThanOrEqual(OTHERS_MAX);
    expect(m.others.every((u) => u.plan.floorPlanId === v.plan.floorPlanId && u.id !== v.id && u.hasPage && u.floor !== v.floor)).toBe(
      true,
    );
    expect(m.others.map((u) => u.floor)).toEqual([...m.others.map((u) => u.floor)].sort((a, b) => a - b));
  });

  it('планировка одного этажа (1-й, ТХ): другие секции и корпуса — таблица не пуста ([must-link] link-graph)', () => {
    for (const id of ['oy-k3-2', 'sg-k10-4', 'sg-t2-1']) {
      const m = lotPage(id, deps);
      expect(m.others.length, id).toBeGreaterThan(0);
      expect(m.others.length).toBeLessThanOrEqual(OTHERS_MAX);
      expect(m.others.every((u) => u.plan.floorPlanId === m.lot.plan.floorPlanId && u.id !== id)).toBe(true);
    }
    expect(lotPage('oy-k3-2', deps).othersWhere).toBe('both');
    expect(lotPage('sg-k10-4', deps).othersWhere).toBe('houses');
    expect(lotPage('tz-k4-118', deps).othersWhere).toBe('floors');
  });

  it('B20 — similar() data (D137 п. 3): 4 в продаже, без самого лота, сначала свой ЖК ± 15 % площади и ± 20 % цены', () => {
    const m = lotPage('tz-k4-118', deps);
    expect(m.similar).toHaveLength(SIMILAR_N);
    expect(m.similar.every((u) => u.inSale && u.id !== m.lot.id)).toBe(true);
    expect(m.similar[0]?.zhk.id).toBe('tz');
    expect(Math.abs((m.similar[0]?.area ?? 0) / m.lot.area - 1)).toBeLessThanOrEqual(0.15);
    // тот же вид (D137 п. 3): у 5-комн. СЛ — без ТХ, у ТХ — только ТХ
    // меньше n — сколько нашлось, 0 — блока нет (D137 п. 3; у sg-t2-1, sg-t6-4, sl-k2-17 — 0)
    expect(lotPage('sg-t2-1', deps).similar).toHaveLength(0);
    for (const id of ['sl-k1-5', 'sl-k2-16', 'sg-t3-1']) {
      const x = lotPage(id, deps);
      expect(x.similar.length, id).toBeGreaterThan(0);
      expect(
        x.similar.every((u) => u.kind === x.lot.kind),
        id,
      ).toBe(true);
    }
  });

  it('B20 — одна своя планировка первой, дальше другие, своя — добором (ревью r1 desktop P2-20: 4 клона таблицы)', () => {
    for (const id of ['tz-k4-118', 'tz-k1-7', 'tz-k4-22', 'tz-k1-46', 'sl-k1-5']) {
      const m = lotPage(id, deps);
      const own = m.similar.map((u) => u.plan.floorPlanId === m.lot.plan.floorPlanId);
      // после первой карточки своя планировка — только хвостом (добор), чужие — подряд
      const rest = own.slice(1);
      expect(rest.indexOf(true) === -1 || !rest.slice(rest.indexOf(true)).includes(false), id).toBe(true);
    }
    // у лота с другими кандидатами — не больше одной своей
    const m = lotPage('tz-k4-118', deps);
    expect(m.similar.filter((u) => u.plan.floorPlanId === m.lot.plan.floorPlanId).length).toBeLessThanOrEqual(1);
    expect(m.similar.length).toBe(4);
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
