import { describe, expect, it } from 'vitest';
import { domCount, domDepth, findAll, parseHtml } from './html-tree.mjs';

describe('parseHtml', () => {
  const html =
    '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>a < b</title><style>p>b{}</style>' +
    '<script>if (a < b && c > d) x("</div>")</script></head><body><!-- <p>нет</p> -->' +
    '<p class="lead" data-x=1 hidden>Текст <b>жирный</b><br></p>' +
    '<svg class="icon"><use href="#i-x"/></svg>' +
    '<template id="tpl"><div><span>1</span><span>2</span></div></template>' +
    '<a title="a > b" href="/">ссылка</a></body></html>';
  const root = parseHtml(html);

  it('атрибуты в кавычках, без кавычек и булевы; `>` в кавычках', () => {
    const p = findAll(root, (n) => n.tag === 'p')[0];
    expect(p.attrs).toEqual({ class: 'lead', 'data-x': '1', hidden: '' });
    expect(findAll(root, (n) => n.tag === 'a')[0].attrs.title).toBe('a > b');
  });
  it('сырой текст script/style/title не разбирается; комментарий пропускается', () => {
    expect(findAll(root, (n) => n.tag === 'script')[0].text).toContain('"</div>"');
    expect(findAll(root, (n) => n.tag === 'style')[0].text).toBe('p>b{}');
    expect(findAll(root, (n) => n.tag === 'div' && !n.inTemplate)).toHaveLength(0);
    expect(findAll(root, (n) => n.tag === 'p')).toHaveLength(1);
  });
  it('`/>` в SVG закрывает элемент; пустые элементы без детей', () => {
    const svg = findAll(root, (n) => n.tag === 'svg')[0];
    expect(svg.children.map((c) => c.tag)).toEqual(['use']);
    expect(findAll(root, (n) => n.tag === 'br')[0].children).toEqual([]);
  });
  it('DOM: содержимое <template> не считается, сам <template> — да', () => {
    // html head meta title style script body p b br svg use template a
    expect(domCount(root)).toBe(14);
    expect(findAll(root, (n) => n.inTemplate).map((n) => n.tag)).toEqual(['div', 'span', 'span']);
    expect(domDepth(root)).toBe(4); // html > body > p > b
  });
});
