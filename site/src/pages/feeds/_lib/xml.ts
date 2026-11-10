// XML фидов без зависимостей: сборка строкой с экранированием и строгий разбор для самопроверки (spec.ts, тесты).
// Подмножество XML 1.0, которое пишем сами: пролог, элементы, атрибуты в двойных кавычках, текст, 5 сущностей.

/** Узел: элемент с атрибутами и детьми (строки — текст) */
export interface XNode {
  name: string;
  attrs: Record<string, string>;
  children: (XNode | string)[];
}
export type XChild = XNode | string | number | null | undefined | false | XChild[];

const ENT: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ENT[c] ?? c);
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/;

/** Элемент: `x('price', {from: 'true'}, 123)`; null/undefined/false среди детей пропускаются, массивы — разворачиваются */
export function x(name: string, attrs: Record<string, string | number | undefined> | null, ...kids: XChild[]): XNode {
  const a: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== undefined) a[k] = String(v);
  const children: (XNode | string)[] = [];
  const add = (c: XChild): void => {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else children.push(typeof c === 'number' ? String(c) : c);
  };
  kids.forEach(add);
  return { name, attrs: a, children };
}

/** Сериализация с отступом в 1 пробел: элемент с одним текстом — в строку */
export function serialize(root: XNode): string {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  const walk = (n: XNode, depth: number) => {
    const pad = ' '.repeat(depth);
    const attrs = Object.entries(n.attrs)
      .map(([k, v]) => {
        if (CONTROL.test(v)) throw new Error(`xml: управляющий символ в атрибуте ${k} <${n.name}>`);
        return ` ${k}="${esc(v)}"`;
      })
      .join('');
    if (!n.children.length) out.push(`${pad}<${n.name}${attrs}/>`);
    else if (n.children.every((c) => typeof c === 'string')) {
      const text = (n.children as string[]).join('');
      if (CONTROL.test(text)) throw new Error(`xml: управляющий символ в <${n.name}>`);
      out.push(`${pad}<${n.name}${attrs}>${esc(text)}</${n.name}>`);
    } else {
      out.push(`${pad}<${n.name}${attrs}>`);
      for (const c of n.children) {
        if (typeof c === 'string') throw new Error(`xml: смешанное содержимое в <${n.name}>`);
        walk(c, depth + 1);
      }
      out.push(`${pad}</${n.name}>`);
    }
  };
  walk(root, 0);
  return `${out.join('\n')}\n`;
}

const DECODE: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = (s: string, at: number) =>
  s.replace(/&([a-z]+);|&/g, (_m, e: string | undefined) => {
    const v = e ? DECODE[e] : undefined;
    if (v === undefined) throw new Error(`xml: сырой «&» или неизвестная сущность около ${at}`);
    return v;
  });

/** Строгий разбор: пролог UTF-8, один корень, закрытые теги, уникальные атрибуты; пробельный текст между тегами — нет */
export function parse(xml: string): XNode {
  const prolog = /^<\?xml version="1\.0" encoding="UTF-8"\?>\s*/.exec(xml);
  if (!prolog) throw new Error('xml: нет пролога <?xml version="1.0" encoding="UTF-8"?>');
  let i = prolog[0].length;
  const stack: XNode[] = [];
  let root: XNode | undefined;
  const NAME = /[A-Za-z_][\w.:-]*/y;
  const name = () => {
    NAME.lastIndex = i;
    const m = NAME.exec(xml);
    if (!m) throw new Error(`xml: ожидалось имя около ${i}`);
    i = NAME.lastIndex;
    return m[0];
  };
  const ws = () => {
    while (/\s/.test(xml[i] ?? '')) i++;
  };
  while (i < xml.length) {
    if (xml[i] === '<') {
      if (xml[i + 1] === '/') {
        i += 2;
        const n = name();
        ws();
        if (xml[i] !== '>') throw new Error(`xml: незакрытый </${n}`);
        i++;
        const top = stack.pop();
        if (!top || top.name !== n) throw new Error(`xml: </${n}> не закрывает <${top?.name ?? '—'}>`);
        continue;
      }
      i++;
      const node: XNode = { name: name(), attrs: {}, children: [] };
      for (;;) {
        ws();
        if (xml.startsWith('/>', i) || xml[i] === '>') break;
        const k = name();
        if (xml[i] !== '=' || xml[i + 1] !== '"') throw new Error(`xml: атрибут ${k} без ="…" около ${i}`);
        const end = xml.indexOf('"', i + 2);
        if (end < 0) throw new Error(`xml: незакрытый атрибут ${k}`);
        if (k in node.attrs) throw new Error(`xml: повтор атрибута ${k}`);
        const raw = xml.slice(i + 2, end);
        // XML 1.0: в значении атрибута нет «<» и управляющих символов (xmllint такой файл отвергает)
        if (raw.includes('<')) throw new Error(`xml: «<» в атрибуте ${k} около ${i}`);
        if (CONTROL.test(raw)) throw new Error(`xml: управляющий символ в атрибуте ${k} около ${i}`);
        node.attrs[k] = unesc(raw, i);
        i = end + 1;
      }
      const parent = stack.at(-1);
      if (parent) parent.children.push(node);
      else if (root) throw new Error('xml: второй корень');
      else root = node;
      if (xml.startsWith('/>', i)) i += 2;
      else {
        i++;
        stack.push(node);
      }
      continue;
    }
    const next = xml.indexOf('<', i);
    const raw = xml.slice(i, next < 0 ? xml.length : next);
    if (raw.trim()) {
      const top = stack.at(-1);
      if (!top) throw new Error(`xml: текст вне корня около ${i}`);
      if (CONTROL.test(raw)) throw new Error(`xml: управляющий символ около ${i}`);
      top.children.push(unesc(raw, i));
    }
    i = next < 0 ? xml.length : next;
  }
  if (stack.length) throw new Error(`xml: не закрыт <${stack.at(-1)?.name}>`);
  if (!root) throw new Error('xml: пусто');
  return root;
}

/** Дети-элементы по имени */
export const kids = (n: XNode, name?: string) => n.children.filter((c): c is XNode => typeof c !== 'string' && (!name || c.name === name));
/** Текст элемента (только текстовые дети) */
export const text = (n: XNode | undefined) => (n ? n.children.filter((c): c is string => typeof c === 'string').join('') : undefined);
/** Первый ребёнок по имени */
export const child = (n: XNode, name: string) => kids(n, name)[0];
