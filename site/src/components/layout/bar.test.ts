import { describe, expect, it } from 'vitest';
import { BAR_PROFILES } from '~/types/contracts';
import { SMALL_REMAINDER, barForms, barModel, barTargets, hasInlineForm, pageLeadForms } from './bar';

const phone = '+7 (495) 000-00-00';
const zhk = (free: number, saleState: 'sale' | 'built' | 'presale' = 'sale') => ({
  slug: 'tihiy-zaton',
  saleState,
  counts: { free, freeTownhouses: 0 } as never,
});
/** Цели, которые профиль может требовать от страницы (20 §20.2.7): прочие якоря бара — ошибка */
const PAGE_ANCHORS: Record<string, string[]> = { buy: ['#raschet'], kontakty: ['#marshrut'] };

describe('barModel (20 §20.2.7, §1.2 А)', () => {
  it('каждый профиль: Звонок → Написать по порядку, подпись слота ≤ 8 знаков, якоря — только свои', () => {
    for (const profile of BAR_PROFILES) {
      const m = barModel({ profile, phone, zhk: zhk(100) });
      const labels = m.slots.map((s) => s.label);
      const ci = labels.indexOf('Звонок');
      const wi = labels.indexOf('Написать');
      expect(ci, profile).toBeGreaterThanOrEqual(0);
      if (wi >= 0) expect(wi, profile).toBe(ci + 1);
      // «Избранное» (9) — исключение 30 §30.8 (D134 п. 13)
      for (const l of labels) expect([...l].length, `${profile}: ${l}`).toBeLessThanOrEqual(l === 'Избранное' ? 9 : 8);
      expect(m.primary.full.startsWith(m.primary.short), profile).toBe(true); // 2.5.3
      expect(
        barTargets(m).anchors.filter((a) => a !== '#zayavka'),
        profile,
      ).toEqual(PAGE_ANCHORS[profile] ?? []);
    }
  });
  it('catalog: «Фильтры» → #filters; малый остаток ЖК и /izbrannoe/ — «Записаться» (20 §20.8.5)', () => {
    expect(barModel({ profile: 'catalog', t: 'T04', phone, zhk: zhk(SMALL_REMAINDER + 1) }).primary.command).toBe('filters');
    expect(barModel({ profile: 'catalog', t: 'T15', phone }).primary.command).toBe('filters');
    for (const m of [
      barModel({ profile: 'catalog', t: 'T04', phone, zhk: zhk(SMALL_REMAINDER) }),
      barModel({ profile: 'catalog', t: 'T05', phone, zhk: zhk(6, 'built') }),
      barModel({ profile: 'catalog', t: 'T29', phone }),
    ]) {
      expect(m.primary).toMatchObject({ short: 'Записаться', full: 'Записаться на показ', form: 'viewing' });
      expect(barTargets(m).dialogs).not.toContain('filters');
    }
  });
  it('lot: бронь — «Сообщить, если освободится» (notify), проданный — профиль zhk', () => {
    expect(barModel({ profile: 'lot', phone, lotStatus: 'free' }).primary).toMatchObject({ form: 'viewing', tail: true });
    expect(barModel({ profile: 'lot', phone, lotStatus: 'reserved' }).primary).toMatchObject({
      short: 'Сообщить',
      full: 'Сообщить, если освободится',
      form: 'lot',
      intent: 'notify',
    });
    const sold = barModel({ profile: 'lot', phone, lotStatus: 'sold', zhk: zhk(100) });
    expect(sold.profile).toBe('zhk');
    expect(sold.slots.map((s) => s.label)).toEqual(['Квартиры', 'Звонок', 'Написать']);
  });
  it('home: с <Quiz> — #quiz, без — /kvartiry/#podbor', () => {
    expect(barModel({ profile: 'home', phone, quiz: true }).primary.command).toBe('quiz');
    expect(barModel({ profile: 'home', phone }).primary.href).toBe('/kvartiry/#podbor');
  });
  it('«Записаться» по 80 §80.1: без формы viewing — ссылка на /zapis-na-prosmotr/, на ней — #zayavka', () => {
    expect(barModel({ profile: 'zhk', phone, viewing: 'link' }).primary).toMatchObject({ href: '/zapis-na-prosmotr/' });
    expect(barModel({ profile: 'default', phone, viewing: 'anchor' }).primary).toMatchObject({ href: '#zayavka' });
    expect(barModel({ profile: 'default', phone, viewing: 'dialog' }).primary.form).toBe('viewing');
  });
  it('presale: «Планы» → T06 ВЛ, после старта — callback', () => {
    const m = barModel({ profile: 'presale', phone, zhk: { ...zhk(0, 'presale'), slug: 'vysokiy-lug' } });
    expect(m.slots[0]).toMatchObject({ label: 'Планы', href: '/zhk/vysokiy-lug/planirovki/' });
    expect(m.after?.form).toBe('callback');
  });
});

describe('pageLeadForms (80 §80.1, ревью r2): форма Primary бара есть на странице', () => {
  it('бар mortgage, tradein, remote, waitlist, lot — шаблон добавляется, если нет inline-формы того же типа', () => {
    const buy = barModel({ profile: 'buy', phone, way: 'ipoteka' });
    expect(barForms(buy)).toEqual(['mortgage']);
    expect(pageLeadForms([], buy, '<p>…</p>')).toEqual(['mortgage']);
    expect(pageLeadForms(['viewing'], buy, '<lead-form id="zayavka" class="lead lead--mortgage">')).toEqual(['viewing']);
    const trade = barModel({ profile: 'zhk', phone, t: 'T18', way: 'trade-in' });
    expect(pageLeadForms([], trade, '')).toEqual(['tradein']);
    const presale = barModel({ profile: 'presale', phone, zhk: zhk(0, 'presale') });
    expect(pageLeadForms([], presale, '')).toEqual(['waitlist']); // callback — в DOM всегда
    const reserved = barModel({ profile: 'lot', phone, lotStatus: 'reserved' });
    expect(pageLeadForms(['viewing', 'lot'], reserved, '')).toEqual(['viewing', 'lot']);
    // ◇ показа без формы на странице (заглушка главной) — шаблон; inline есть — нет
    expect(pageLeadForms([], presale, '', ['viewing'])).toEqual(['waitlist', 'viewing']);
    expect(pageLeadForms([], presale, '<lead-form class="lead lead--viewing">', ['viewing'])).toEqual(['waitlist']);
  });
  it('inline-форма — по классу lead--{form}, не по подстроке', () => {
    expect(hasInlineForm('<lead-form class="lead lead--viewing">', 'viewing')).toBe(true);
    expect(hasInlineForm('<lead-form class="lead lead--viewing-x">', 'viewing')).toBe(false);
    expect(hasInlineForm('<div class="lead--viewing">', 'viewing')).toBe(false);
  });
});
