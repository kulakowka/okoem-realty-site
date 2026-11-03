import { describe, expect, it } from 'vitest';
import { LIMITS, PAGE, parseTime, verdict } from './spike-d.mjs';

describe('spike-d: замер сборки 1 958 лотов (60 §60.19)', () => {
  it('время и пик памяти из /usr/bin/time -l (macOS)', () => {
    const out = '      183.42 real       402.10 user        51.20 sys\n 3221225472  maximum resident set size\n 0  page reclaims';
    expect(parseTime(out)).toEqual({ s: 183.42, rssGb: 3 });
    expect(parseTime('нет замера')).toEqual({ s: null, rssGb: null });
  });
  it('пороги: холодная ≤ 6 мин, с кешем ≤ 90 с, RSS ≤ 4 ГБ', () => {
    expect(LIMITS).toEqual({ coldS: 360, warmS: 90, rssGb: 4 });
    expect(verdict([{ c: 2, cold: 300, warm: 80, rssGb: 2.5 }])).toEqual([]);
    expect(verdict([{ c: 4, cold: 400, warm: 95, rssGb: 4.4 }])).toEqual([
      '[spike-d] concurrency 4: холодная 400 с > 360',
      '[spike-d] concurrency 4: с кешем 95 с > 90',
      '[spike-d] concurrency 4: RSS 4.40 ГБ > 4',
    ]);
  });
  it('страница стенда: все лоты каталога (или первые N), план лота инлайн, кадр «Вид» по паспорту', () => {
    const p = PAGE(1958);
    expect(p).toContain('.slice(0, 1958)');
    expect(p).toContain('<PlanSvg layout={v.plan.layoutId} mode="inline"');
    expect(p).toContain('<Img id={viewId} sizes={IMG.view} />');
    expect(p).not.toMatch(/style=|<style/);
  });
});
