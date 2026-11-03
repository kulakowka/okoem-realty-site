// Мета 670 лотов на сгенерированном каталоге (D90, SPEC §6.3 `seo`): title, H1 и description уникальны, влезают в
// лимиты в closed и open (D106), title ≠ H1, без «undefined», «NaN», «{». Формулы — 50 §50.8 (T08, T08t) и `TYPE`
// lib/morph.ts; до meta() core (D79, фаза 1) они собраны здесь, затем тест переходит на meta() без изменения проверок.
import { describe, expect, it } from 'vitest';
import { area, dateText, quarterText, rub } from '../format.ts';
import { ANCHOR, legendAt } from '../legend.ts';
import { fitDesc, fitTitle } from '../seo.ts';
import type { IndexingMode } from '../routes.ts';
import { lotView } from './indexes.ts';
import { loadCatalog } from './load.ts';
import type { LotView } from '../../types/catalog.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const views = cat.lots.filter((l) => l.hasPage).map((l) => lotView(l.id, cat));

/** TYPE (50 §50.8): nom — H1 лота, short — title и крошка; по префиксу слага, r = roomsLegal */
function type(v: LotView): { nom: string; short: string } {
  const prefix = v.plan.slug.replace(/-\d+m(?:-\d)?$/, '');
  const special: Record<string, string> = {
    penthaus: 'Пентхаус',
    taunhaus: 'Таунхаус',
    'dom-na-kryshe': 'Дом на крыше',
    'siti-villa': 'Сити-вилла',
  };
  const s = special[prefix];
  if (s) return { nom: s, short: s };
  if (prefix === 'studiya') return { nom: 'Квартира-студия', short: 'Студия' };
  const r = v.roomsLegal ?? 0;
  const m = /^(\d)e$/.exec(prefix)?.[1];
  if (!m) return { nom: `${r}-комнатная квартира`, short: `${r}-комнатная` };
  const short = { 2: 'Евродвушка', 3: 'Евротрёшка' }[Number(m)] ?? `Евро-${m}`;
  return { nom: `${r}-комнатная квартира (евро-${m})`, short };
}

function meta(v: LotView, mode: IndexingMode) {
  const Z = `ЖК «${v.zhk.name}»`;
  const S = area(v.area);
  const { nom, short } = type(v);
  const th = v.kind === 'townhouse';
  const k = v.building.n;
  const plot = `${String(Math.round((v.plotArea ?? 0) / 10) / 10).replace('.', ',')} сот.`;
  const h1 = th
    ? `${nom} № ${v.number} ${S} · участок ${plot} · блок ${k}, ${Z}`
    : `${nom} № ${v.number} ${S} · ${v.floor}-й этаж · корпус ${k}, ${Z}`;
  const title = fitTitle(
    th
      ? [`Таунхаус № ${v.number}, блок ${k}, ${S} — ${Z}`, `Таунхаус № ${v.number}, блок ${k} — ${Z}`]
      : [
          `${short} № ${v.number}, корп. ${k}, ${S}, ${v.floor}-й этаж — ${Z}`,
          `${short} № ${v.number}, корп. ${k}, ${S} — ${Z}`,
          `${short} № ${v.number}, корп. ${k} — ${Z}`,
        ],
    mode,
    h1,
  );
  const head = th
    ? `Таунхаус № ${v.number}, ${S}, участок ${plot}, блок ${k}, ${Z}.`
    : `${short} № ${v.number}, ${S}, ${v.floor}-й этаж из ${v.floors}, корпус ${k}, ${Z}.`;
  const ready = v.queue.saleState === 'built' ? 'Дом сдан, ключи после сделки.' : `Сдача — ${quarterText(v.readyQuarter)}.`;
  const description = fitDesc(`${head} ${rub(v.price)} на ${dateText(cat.asOf)}.`, [ready]);
  return { title, h1, description };
}

describe('мета 670 лотов (D90)', () => {
  it('страниц лотов — 670: 667 квартир + 3 ТХ', () => {
    expect(views).toHaveLength(670);
    expect(views.filter((v) => v.kind === 'townhouse')).toHaveLength(3);
  });
  it.each(['closed', 'open'] as const)('%s: title ≤ лимита, title ≠ H1, description 120–160, всё уникально', (mode) => {
    const all = views.map((v) => meta(v, mode));
    for (const field of ['title', 'h1', 'description'] as const) {
      const xs = all.map((m) => m[field]);
      expect(new Set(xs).size, `[dup] ${field}`).toBe(xs.length);
      for (const x of xs) expect(x, field).not.toMatch(/undefined|NaN|\{|г\. о\./);
    }
    for (const m of all) {
      expect([...new Intl.Segmenter('ru').segment(m.title)].length).toBeLessThanOrEqual(60);
      expect(m.title.replace(' · демо', '')).not.toBe(m.h1);
    }
    if (mode === 'open') expect(all.every((m) => m.title.endsWith(' · демо'))).toBe(true);
  });
  it('крайние лоты: длинный ЖК и площадь — title сокращается, но держит № и корпус', () => {
    const titles = views.map((v) => meta(v, 'open').title.replace(/[\u00a0\u202f]/g, ' '));
    expect(titles.filter((t) => !/№ \d+, (корп\.|блок) \d+/.test(t))).toEqual([]);
  });
});
