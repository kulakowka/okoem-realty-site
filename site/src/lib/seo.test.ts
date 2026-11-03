import { describe, expect, it } from 'vitest';
import { canonical, fitDesc, fitTitle, graphemes, ogFile, robotsMeta, titleBudget } from './seo.ts';

/** Типограф ставит U+00A0 после коротких слов — сравниваем по обычным пробелам */
const sp = (s: string) => s.replace(/\u00A0/g, ' ');

describe('seo: title (50 §50.8 п. 1, D33)', () => {
  it('первый влезший вариант; в open — база ≤ 53 + « · демо»', () => {
    const long = 'Новостройки бизнес- и премиум-класса в Подмосковье от застройщика | Окоём';
    expect(sp(fitTitle([long, 'Новостройки в Подмосковье | Окоём'], 'closed'))).toBe('Новостройки в Подмосковье | Окоём');
    expect(sp(fitTitle(['Новостройки в Подмосковье | Окоём'], 'open'))).toBe('Новостройки в Подмосковье | Окоём · демо');
    expect(titleBudget('open')).toBe(53);
  });
  it('вариант, равный H1 без « | Окоём», пропускается ([h1-title])', () => {
    expect(
      sp(fitTitle(['Квартиры в ЖК «Тихий затон» | Окоём', 'Купить квартиру в ЖК «Тихий затон»'], 'prod', 'Квартиры в ЖК «Тихий затон»')),
    ).toBe('Купить квартиру в ЖК «Тихий затон»');
  });
  it('ни один не влез — ошибка сборки', () => {
    expect(() => fitTitle(['x'.repeat(61)], 'closed')).toThrow(/\[len\]/);
  });
});

describe('seo: description (50 §50.8 п. 4)', () => {
  const req = 'Пять жилых комплексов у леса и воды в Подмосковье: квартиры и таунхаусы бизнес- и премиум-класса.';
  it('«Демо-проект.» + обязательное + необязательное, 120–160', () => {
    const d = fitDesc(req, ['Планировки и ход строительства.']);
    expect(sp(d).startsWith('Демо-проект. Пять')).toBe(true);
    expect(graphemes(d)).toBeGreaterThanOrEqual(120);
    expect(graphemes(d)).toBeLessThanOrEqual(160);
  });
  it('короче 120 — филлеры; без демо — без префикса', () => {
    expect(
      sp(fitDesc('Квартиры в ЖК «Тихий затон» у Пестовского водохранилища, 26 км по Дмитровскому шоссе.', [], { demo: false })),
    ).toContain('Планировки, цены и бесплатная бронь.');
  });
  it('префикс во входе запрещён; длиннее 160 — ошибка', () => {
    expect(() => fitDesc(`Демо-проект. ${req}`)).toThrow(/desc-all/);
    expect(() => fitDesc('слово '.repeat(40))).toThrow(/desc-all/);
  });
});

describe('seo: режимы (50 §50.6) и canonical', () => {
  it('bot-meta и robots по матрице', () => {
    expect(robotsMeta('i', 'closed')).toEqual({ bots: 'noindex, nofollow' });
    expect(robotsMeta('n', 'closed')).toEqual({ bots: 'noindex, nofollow' });
    expect(robotsMeta('i', 'open')).toEqual({ robots: 'max-image-preview:large' });
    expect(robotsMeta('c', 'open')).toEqual({});
    expect(robotsMeta('n', 'prod')).toEqual({ bots: 'noindex, follow' });
  });
  it('canonical: https, слэш, без query и hash', () => {
    expect(canonical('https://okoem.demo.antonkulakov.com', '/kvartiry?zhk=tz#x')).toBe('https://okoem.demo.antonkulakov.com/kvartiry/');
    expect(canonical('https://localhost', '/404.html')).toBe('https://localhost/404.html');
  });
  it('OG по D62', () => {
    expect(ogFile('T08', 'tihiy-zaton')).toBe('zhk-tihiy-zaton');
    expect(ogFile('T16')).toBe('razdel-kvartiry');
    expect(ogFile('T18')).toBe('razdel-kak-kupit');
    expect(ogFile('T23a')).toBe('razdel-novosti');
    expect(ogFile('T27')).toBe('razdel-o-kompanii');
    expect(ogFile('T01')).toBe('default');
    expect(ogFile('T28d')).toBe('default');
  });
});

describe('seo: meta() — контракт D120 (заглушка до 50 §50.8)', () => {
  it('форма PageMeta проходит fitTitle и fitDesc во всех режимах', async () => {
    const { meta, h1Text } = await import('./seo.ts');
    for (const ctx of [
      { label: 'Как купить' },
      { zhk: { name: 'Тихий затон', developerName: 'ООО «СЗ „Окоём Затон“»' }, label: 'Планировки' },
    ]) {
      const m = meta('T06', ctx);
      expect(m.title.length).toBeGreaterThan(0);
      for (const mode of ['closed', 'open', 'prod'] as const) expect(() => fitTitle(m.title, mode, h1Text(m.h1))).not.toThrow();
      expect(graphemes(fitDesc(m.description, m.descOptional))).toBeGreaterThanOrEqual(120);
    }
  });
});
