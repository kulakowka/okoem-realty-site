import { describe, expect, it } from 'vitest';
import { msgHref } from './msg';

describe('msgHref (80 §80.9): код обращения в адресе мессенджера', () => {
  it('MAX — ?start, ВКонтакте — ?ref; прежние параметры сохраняются, старый код заменяется', () => {
    expect(msgHref('https://max.ru/okoem', 'max', 'K4F2Q7')).toBe('https://max.ru/okoem?start=K4F2Q7');
    expect(msgHref('https://vk.me/okoem?x=1', 'vk', 'K4F2Q7')).toBe('https://vk.me/okoem?x=1&ref=K4F2Q7');
    expect(msgHref('https://max.ru/okoem?start=OLD', 'max', 'NEW222')).toBe('https://max.ru/okoem?start=NEW222');
  });
  it('код ≤ 128 символов', () => {
    expect(new URL(msgHref('https://max.ru/b', 'max', 'A'.repeat(200))).searchParams.get('start')).toHaveLength(128);
  });
});
