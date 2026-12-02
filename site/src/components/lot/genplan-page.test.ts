import { describe, expect, it } from 'vitest';
import { buildingsOf, zhkView } from '../../lib/catalog/indexes.ts';
import { published } from '../../lib/published.ts';
import { readFileSync } from 'node:fs';
import { genplanPage, shortName, soldLine } from './genplan-page.ts';
import { wordCount } from './plans.ts';

const pages = published().filter((p) => p.t === 'T10');
const ids = pages.map((p) => String(p.ctx.zhk));

describe('genplanPage (T10, 20 §20.12)', () => {
  it('5 страниц — все ЖК не concept; режим: шахматка tz, oy · этажи sg, sl · presale vl', () => {
    expect(ids.sort()).toEqual(['oy', 'sg', 'sl', 'tz', 'vl']);
    expect(Object.fromEntries(ids.map((z) => [z, genplanPage(z as 'tz').mode]))).toEqual({
      oy: 'chess',
      sg: 'floors',
      sl: 'floors',
      tz: 'chess',
      vl: 'presale',
    });
  });

  it('строка = корпус генплана: ссылка — шахматка или #k{n} (бронь — только шахматка); продан и блок ТХ — без ссылки', () => {
    for (const z of ids) {
      const m = genplanPage(z as 'tz');
      const bs = buildingsOf(m.zhk.id);
      expect(m.rows.map((r) => r.id)).toEqual(bs.map((b) => b.id));
      for (const r of m.rows) {
        const b = bs.find((x) => x.id === r.id);
        if (r.kind === 'townhouseBlock' || r.state === 'sold') expect(r.href).toBeNull();
        else if (r.state === 'reserved') expect(r.href).toBe(b?.chess);
        else expect(r.href).toBe(m.mode === 'chess' ? b?.chess : `#k${r.n}`);
        // свободных нет, но есть бронь — не «продан» (как схема plans)
        if (b && b.queue.saleState !== 'presale' && !b.counts.free) expect(r.state).toBe(b.counts.reserved ? 'reserved' : 'sold');
        expect(r.text.startsWith(r.short)).toBe(true);
        if (r.state === 'presale') expect(r.text).not.toMatch(/свобод|продан|₽/);
      }
    }
  });

  it('раскрытия: sg, sl — этажи `k{n}-e{m}` со свободными; vl — планировки дома; tz, oy — нет', () => {
    const sg = genplanPage('sg');
    const free = sg.panels.flatMap((p) => p.floors.flatMap((f) => f.lots)).length;
    const houses = buildingsOf('sg').filter((b) => b.kind === 'house');
    expect(free).toBe(houses.reduce((s, b) => s + b.counts.free, 0));
    expect(sg.panels.map((p) => p.id)).toEqual(houses.filter((b) => b.counts.free > 0).map((b) => `k${b.n}`));
    for (const p of sg.panels) for (const f of p.floors) expect(f.id).toMatch(new RegExp(`^${p.id}-e\\d+$`));
    const vl = genplanPage('vl');
    expect(vl.panels.length).toBe(3);
    expect(vl.panels.every((p) => p.plans.length > 0 && p.plans.every((x) => x.state === 'presale'))).toBe(true);
    expect(vl.concept).toBe(true);
    // ТХ ВЛ до старта продаж: страниц лотов нет — блок ведёт на планировки ТХ (T07), без цены
    const vlTh = vl.rows.filter((r) => r.kind === 'townhouseBlock');
    expect(vlTh.length).toBeGreaterThan(0);
    for (const r of vlTh) {
      expect(r.units.length).toBeGreaterThan(0);
      for (const u of r.units) (expect(u.href).toMatch(/^\/zhk\/vysokiy-lug\/planirovki\/taunhaus-\d+m\/$/), expect(u.price).toBeNull());
    }
    expect(genplanPage('tz').panels).toEqual([]);
  });
  it('текст ВЛ: срок старта — только парой до / после (D83, ревью lot r2 spec P1-1)', () => {
    const parts = genplanPage('vl').text.flat();
    const ONCE = /стартуют|ещё не открыт|начнём бронировать/;
    expect(parts.filter((p): p is string => typeof p === 'string').join(' ')).not.toMatch(ONCE);
    const dated = parts.filter((p) => typeof p !== 'string' && 'date' in p) as { before: string; after: string }[];
    expect(dated).toHaveLength(1);
    expect(dated[0]!.before).toMatch(/стартуют/);
    expect(dated[0]!.after).toMatch(/открыты/);
  });

  it('сводка и счётчик — «одна правда» с ZhkView; ТХ сг — строками на лоты', () => {
    for (const z of ids) expect(genplanPage(z as 'tz').free).toBe(zhkView(z as 'tz').counts.free);
    const th = genplanPage('sg').rows.filter((r) => r.kind === 'townhouseBlock');
    const units = th.flatMap((r) => r.units.map((u) => ({ ...u, short: r.short })));
    expect(units.length).toBe(buildingsOf('sg').reduce((s, b) => s + (b.kind === 'house' ? 0 : b.counts.free + b.counts.reserved), 0));
    for (const u of units) {
      expect(u.href).toMatch(/^\/zhk\/sosnovaya-gryada\/taunhaus\/t\d+-\d+\/$/);
      // «·» не начинает строку: U+00A0 перед разделителем ([sep-lead])
      expect(u.text).toMatch(new RegExp(`^${u.short}-\\d+\u00A0· \\d+(,\\d)?\\s{1}м²\u00A0· \\d+(,\\d)?\\sсот\\.(\u00A0· бронь)?$`, 'u'));
      expect(u.price).toMatch(/млн/);
    }
    expect(genplanPage('sg').summary).toMatch(/^14\sдомов · 6\sблоков таунхаусов$/u);
  });

  it('текст из данных ≥ 120 слов (D94 п. 5); у presale — без цен', () => {
    for (const z of ids) {
      const m = genplanPage(z as 'tz');
      expect(wordCount(m.text)).toBeGreaterThanOrEqual(120);
      if (m.mode === 'presale') expect(m.text.flat().some((x) => typeof x !== 'string' && 'price' in x)).toBe(false);
    }
  });

  it('проданные — одной строкой, подряд идущие номера диапазоном (ревью lot r1 P2-32)', () => {
    const r = (short: string, state: 'sold' | 'sale' = 'sold') => ({ short, state });
    expect(soldLine([r('Д1'), r('Д2', 'sale'), r('Д3'), r('Д4'), r('Д5'), r('Д6'), r('Д12'), r('Т1'), r('Т4'), r('Т5')])).toBe(
      'Проданы: Д1, Д3–Д6, Д12, Т1, Т4, Т5',
    );
    expect(soldLine([r('К5')])).toBe('Продан: К5');
    expect(soldLine([r('К1', 'sale')])).toBeNull();
    for (const z of ids) {
      const m = genplanPage(z as 'tz');
      const sold = m.rows.filter((x) => x.state === 'sold');
      expect(soldLine(m.rows) === null, z).toBe(sold.length === 0);
    }
  });

  it('одна свободная — цена без «от»; потолки 3,15 — не «3,1» (SPEC §2.2 Б)', () => {
    for (const z of ids)
      for (const r of genplanPage(z as 'tz').rows.filter((x) => x.from))
        expect(r.from?.startsWith('от'), `${z} ${r.short}`).toBe(!/· 1\u00A0свобод/u.test(r.text));
    // «,0» не пишем (ревью r1 functional P2-5: «от 10,0 млн ₽», «от 97,0 млн ₽» на ОЯ и СЛ)
    for (const z of ['tz', 'oy', 'sg', 'sl', 'vl'])
      for (const r of genplanPage(z as 'tz').rows) expect(r.from ?? '', `${z} ${r.short}`).not.toMatch(/,0\s/u);
    const text = genplanPage('sg')
      .text.flat()
      .filter((x) => typeof x === 'string')
      .join(' ');
    expect(text).toMatch(/потолки — от 3 до 3,15\sм/u);
  });

  it('наведение на корпус схемы подсвечивает строку — правило critical/genplan.css есть на каждый href строки', () => {
    const css = readFileSync(new URL('../../styles/lot/critical/genplan.css', import.meta.url), 'utf8');
    for (const z of ids)
      for (const r of genplanPage(z as 'tz').rows.filter((x) => x.href)) {
        const h = r.href as string;
        const key = h.startsWith('#') ? `[href='${h}']` : `[href$='/${h.split('/').filter(Boolean).pop()}/']`;
        expect(css, `${z} ${h}`).toContain(`.lot-gp__map a${key}:hover) .lot-gp__a${key}`);
      }
  });

  it('shortName — как подписи генплана plans', () => {
    expect(shortName('Корпус 4', 4)).toBe('К4');
    expect(shortName('Дом 3', 3)).toBe('Д3');
    expect(shortName('Блок Т2', 2)).toBe('Т2');
  });
});
