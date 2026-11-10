import { describe, expect, it } from 'vitest';
import { FORM_IDS } from '~/types/contracts';
import { company } from '~/data/company';
import { FORMS, fieldsOf, formJson, okTexts, requiredOf, textsFor, variantClasses, variantsOf } from './forms.config';
import { MSG, summaryText } from './texts';
import { SEND_MSG } from './texts-send';
import { tp } from '~/lib/typograf';
import { zhkById as zhkView } from '../layout/chrome-data';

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
  it('успех: заголовок «Заявка принята» как H1 T29, демо-оговорка 70 — абзацем; без кода (D86 п. 4)', () => {
    const v = okTexts('viewing', { demo: true });
    expect(v.title).toBe('Заявка принята');
    expect(v.text).toBe('Это демо: заявка никуда не ушла. В настоящем проекте здесь был бы номер заявки и время звонка.');
    expect(v.choice).toBe('Вы выбрали: {choice}.');
    expect(okTexts('callback', { demo: true }).choice).toBeUndefined();
    const b = okTexts('lot', { demo: true, intent: 'book' });
    expect(b.text).toMatch(/^Это демо: бронь не оформляется\. Бронь начинает действовать/);
    expect(JSON.stringify(okTexts('callback', { demo: true }))).not.toMatch(/\{code\}/);
    expect(okTexts('callback', { demo: false }).title).toMatch(/\{code\}/);
  });
  it('успех показа в проде (70 §70.14.6, 80 §80.5): день, слот, место; без дня — «…и предложит время»', () => {
    const v = okTexts('viewing', { demo: false });
    expect(`${v.title} ${v.text}`).toBe('Готово, вы записаны: {choice}. Менеджер позвонит подтвердить время — {when}');
    expect(`${v.none?.title} ${v.none?.text}`).toBe('Готово, вы записаны. Менеджер позвонит и предложит время — {when}');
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
  it('тексты острова — уже после tp() (в клиент типограф не идёт)', () => {
    for (const v of [...Object.values(MSG), ...Object.values(SEND_MSG)]) expect(tp(v)).toBe(v);
  });
  it('lot notify — только телефон (D86 п. 2): имени и допов нет', () => {
    expect(fieldsOf('lot', 'notify')).toEqual(['phone']);
    expect(requiredOf('lot', 'notify')).toEqual(['phone']);
    expect(fieldsOf('lot', 'book')).toContain('name');
  });
  it('варианты по data-ctx: зал, VIP, prices, трансфер — классы формы и признаки data-json', () => {
    expect(variantsOf('viewing')).toEqual(['showroom', 'vip']);
    expect(variantsOf('callback')).toEqual(['prices']);
    expect(variantsOf('partner')).toEqual([]);
    expect(variantClasses('viewing', { zhk: 'vl', format: 'showroom' })).toEqual(['lead--showroom', 'lead--vip', 'lead--far']);
    expect(variantClasses('viewing', { lotPrice: company.sales.vipThreshold })).toEqual(['lead--vip']);
    expect(variantClasses('viewing', { zhk: 'tz' })).toEqual([]);
    expect(variantClasses('callback', { topic: 'prices' })).toEqual(['lead--prices']);
    const j = formJson('viewing')!;
    expect(j.vip?.[0]).toBe(company.sales.vipThreshold);
    expect(j.vip?.slice(1).sort()).toEqual(['sl', 'vl']);
    expect(j.sr).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(formJson('callback')?.z?.['']).toBe(company.brand);
    // mailto (прод): почта продаж — в data-json формы, не первая mailto-ссылка страницы (ревью r3 spec P2-6)
    expect(formJson('callback', { mailto: true })?.mail).toBe(company.email.sales);
    expect(formJson('callback')?.mail).toBeUndefined();
    expect(formJson('viewing', { heading: false })?.h).toBe('Запись на показ');
    expect(formJson('partner')).toBeUndefined();
  });
  it('waitlist после старта продаж — текст 70 §70.6.4 и [Перезвоните мне]; успех — «Продажи уже открыты…»', () => {
    const t = textsFor('waitlist', { zhk: 'vl' });
    expect(t.after?.button).toBe('Перезвоните мне');
    expect(t.after?.heading).toMatch(/^Продажи 1-й очереди открыты/);
    expect(okTexts('waitlist', { demo: false, zhk: zhkView('vl') }).after).toMatch(/^Продажи уже открыты — менеджер позвонит/);
  });
});
