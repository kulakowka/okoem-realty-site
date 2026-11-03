import { describe, expect, it } from 'vitest';
import { FORM_IDS } from '~/types/contracts';
import { company } from '~/data/company';
import { FORMS, okTexts, textsFor } from './forms.config';
import { MSG, summaryText } from './texts';

/** Неразрывные пробелы (plural, типограф) — как обычные */
const sp = (s?: string) => s?.replace(/\u00A0/g, ' ');

describe('forms.config (80 §80.4, 70 §70.14.6)', () => {
  it('12 конфигураций: тексты есть, словарь кнопок без запрещённых слов', () => {
    expect(Object.keys(FORMS)).toEqual([...FORM_IDS]);
    for (const f of FORM_IDS) {
      const t = textsFor(f);
      for (const s of [t.heading, t.button, t.note]) expect(s.length).toBeGreaterThan(3);
      expect(t.button).not.toMatch(/Оставить заявку|^Отправить$|Подробнее|Забронировать|лист ожидания|на просмотр/);
      expect(t.goal).toMatch(/^lead_/);
    }
  });
  it('согласие на рекламу обязательно только в subscribe и waitlist (D86)', () => {
    expect(FORM_IDS.filter((f) => FORMS[f].adRequired)).toEqual(['waitlist', 'subscribe']);
  });
  it('варианты: prices, showroom, VIP, бронь, способ покупки', () => {
    expect(textsFor('callback', { topic: 'prices', zhk: 'tz' }).heading).toBe('Пришлём планировки и цены «Тихий затон»');
    expect(sp(textsFor('callback').note)).toBe('Менеджер позвонит в рабочее время: ежедневно 10:00–21:00 по Москве');
    const sr = textsFor('viewing', { zhk: 'vl' });
    expect(sr.heading).toBe('Запись в демонстрационный зал');
    expect(sr.showroom?.before).toMatch(/^Покажем макет, материалы и вид с участка/);
    expect(textsFor('viewing', { lotPrice: company.sales.vipThreshold }).heading).toBe('Приватный показ с персональным менеджером');
    expect(textsFor('lot', {}, { intent: 'book', num: 118 }).heading).toBe('Запросить бронь квартиры № 118');
    expect(sp(textsFor('lot', {}, { intent: 'book' }).note)).toBe('Бесплатно · 72 часа после звонка менеджера');
    expect(textsFor('mortgage', { purchase: 'unknown' }).button).toBe('Подобрать способ покупки');
    expect(sp(textsFor('partner').note)).toBe('Фиксация — 30 дней, после показа — 90');
    expect(textsFor('subscribe').button).toBe('Подписаться на новости «Окоёма»');
  });
  it('успех: демо без кода (D86 п. 4), бронь — «не оформляется»', () => {
    expect(okTexts('viewing', { demo: true }).title).toBe('Это демо: заявка никуда не ушла.');
    expect(okTexts('lot', { demo: true, intent: 'book' }).title).toBe('Это демо: бронь не оформляется.');
    expect(JSON.stringify(okTexts('callback', { demo: true }))).not.toMatch(/\{code\}/);
    expect(okTexts('callback', { demo: false }).title).toMatch(/\{code\}/);
  });
  it('сводка ошибок: поле · поля · полей', () => {
    expect([1, 2, 5, 11, 21, 22].map((n) => summaryText(n, MSG.summary))).toEqual([
      'Проверьте 1 поле:',
      'Проверьте 2 поля:',
      'Проверьте 5 полей:',
      'Проверьте 11 полей:',
      'Проверьте 21 поле:',
      'Проверьте 22 поля:',
    ]);
  });
});
