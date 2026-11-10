// Инварианты страничного CSS зоны, которые не видит сборка (ревью design и perf r1): кегль цифр /o-kompanii/ не шире
// колонки, скрытый кадр плитки рубрики T21 (lazy + display: none — не грузится), таблицы текстов без области прокрутки.
// Замеры раскладки — Playwright (docs/zones/content.md, «Ревью r1»); здесь — константы, на которых они держатся.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = (f: string) => readFileSync(new URL(`../../styles/content/${f}`, import.meta.url), 'utf8');
/** Ширина «100 000» антиквой SS4 (lining, tnum), em — замер Chrome на 1024/1112/1280: 203/227/266 px при кегле 68/74/84 */
const EM_100000 = 3.0;

describe('страничный CSS content', () => {
  it('/o-kompanii/: цифры фактов — --fs-stat не шире колонки на всех ширинах (≤ k·cqi, k·3,0 em < 100 %)', () => {
    const c = css('critical/company.css');
    const m = /\.about-facts__num \{[^}]*font: 400 min\(var\(--fs-stat\), (\d+)cqi\)/.exec(c);
    expect(m, 'кегль цифр — min(var(--fs-stat), Ncqi)').toBeTruthy();
    expect((Number(m?.[1]) / 100) * EM_100000).toBeLessThan(0.95);
    // без переопределения кегля по ширинам (прошлый --fs-h3s < 64em, 38cqi ≥ 64em)
    expect(c.match(/^\s*\.about-facts__num \{/gm)).toHaveLength(1);
  });
  it('T21: кадр плитки рубрики скрыт вне режима рубрики — скрытый lazy-кадр Chrome не грузит (90 §90.15.3)', () => {
    const c = css('critical/feed.css');
    const top = c.slice(0, c.indexOf('@media'));
    expect(top).toMatch(/\.news-card__kind \{\s*display: none;\s*\}/);
  });
  it('таблицы текстов (T23a, T28d) — без области прокрутки: нет overflow и min-inline-size (лишняя остановка Tab)', () => {
    const c = css('critical/prose-table.css');
    const t = c.slice(c.indexOf('.prose__table {'));
    expect(t).not.toMatch(/overflow-x|min-inline-size: \d/);
  });
  it('таблица-карточка на 320 — два столбца полей: столбец не шире половины карточки 288 px (2 × 8.5rem + зазор)', () => {
    const c = css('critical/prose-table.css');
    const m = /\.prose__table tr \{[^}]*minmax\(min\(([\d.]+)rem, 100%\), 1fr\)/.exec(c);
    expect(m, 'minmax(min(Nrem, 100%), 1fr)').toBeTruthy();
    expect(2 * Number(m?.[1]) * 16 + 16).toBeLessThanOrEqual(288);
  });
  it('таблицы текстов — не в site.css (склейка зон у предела 12 КБ br, ревью perf r3 P1-1)', () => {
    expect(css('index.css')).not.toMatch(/\.prose__(?:table|fig|cap|lbl|num)\b/);
  });
});
