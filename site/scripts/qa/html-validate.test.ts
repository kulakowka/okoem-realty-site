import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HtmlValidate, StaticConfigLoader } from 'html-validate';
import { ISLANDS } from '../../src/types/contracts.ts';

const site = new URL('../../', import.meta.url);
const elements = JSON.parse(readFileSync(new URL('htmlvalidate-elements.json', site), 'utf8'));
const config = JSON.parse(readFileSync(new URL('.htmlvalidate.json', site), 'utf8'));

describe('html-validate (SPEC §6.3)', () => {
  it('описаны все 14 островов §7.3 Ж', () => {
    expect(Object.keys(ISLANDS).filter((t) => !elements[t])).toEqual([]);
  });

  const hv = new HtmlValidate(new StaticConfigLoader({ ...config, elements: ['html5', elements] }));
  const doc = (body: string) =>
    `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Т</title></head><body><main>${body}</main></body></html>`;
  it('Invoker Commands, closedby, popover и острова — валидны', async () => {
    const r = await hv.validateString(
      doc(
        '<button type="button" commandfor="lead" command="show-modal">Записаться</button>' +
          '<dialog id="lead" closedby="closerequest" aria-label="Заявка"><p>x</p></dialog>' +
          '<section id="cell-preview" popover="manual" aria-label="Квартира"><p>x</p></section>' +
          '<lot-filter data-load="idle"><p>фильтр</p></lot-filter>',
      ),
    );
    expect(r.results.flatMap((x) => x.messages.map((m) => `${m.ruleId}: ${m.message}`))).toEqual([]);
  });
  it('inline style — ошибка', async () => {
    const r = await hv.validateString(doc('<p style="color:red">x</p>'));
    expect(r.results.flatMap((x) => x.messages.map((m) => m.ruleId))).toContain('no-inline-style');
  });
});
