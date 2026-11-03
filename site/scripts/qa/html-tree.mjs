// Лёгкий разбор HTML сборки в дерево (для budget.mjs и гейтов по dist). Не парсер по спецификации: вход — вывод Astro
// (теги закрыты, атрибуты в кавычках). Учитывает пустые и сырые элементы, `/>` (SVG), комментарии и содержимое <template>.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const ATTR = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * @typedef {{ tag: string, attrs: Record<string, string>, children: Node[], parent: Node | null, text: string, inTemplate: boolean }} Node
 * text — сырой текст script/style/textarea/title; inTemplate — узел внутри содержимого <template>
 */

/**
 * HTML → корень `#root`
 * @param {string} html
 * @returns {Node}
 */
export function parseHtml(html) {
  /** @type {Node} */
  const root = { tag: '#root', attrs: {}, children: [], parent: null, text: '', inTemplate: false };
  let cur = root;
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      i = html.indexOf('>', lt) + 1 || html.length;
      continue;
    }
    if (html[lt + 1] === '/') {
      const gt = html.indexOf('>', lt);
      const name = html
        .slice(lt + 2, gt)
        .trim()
        .toLowerCase();
      for (let n = cur; n && n !== root; n = n.parent)
        if (n.tag === name) {
          cur = n.parent;
          break;
        }
      i = gt + 1;
      continue;
    }
    const m = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(lt, lt + 64));
    if (!m) {
      i = lt + 1;
      continue;
    }
    const gt = tagEnd(html, lt);
    const head = html.slice(lt + m[0].length, gt);
    const tag = m[1].toLowerCase();
    const self = head.trimEnd().endsWith('/');
    const node = {
      tag,
      attrs: attrs(self ? head.trimEnd().slice(0, -1) : head),
      children: [],
      parent: cur,
      text: '',
      inTemplate: cur.inTemplate || cur.tag === 'template',
    };
    cur.children.push(node);
    i = gt + 1;
    if (RAW.has(tag)) {
      const close = html.toLowerCase().indexOf(`</${tag}`, i);
      const end = close < 0 ? html.length : close;
      node.text = html.slice(i, end);
      i = close < 0 ? html.length : html.indexOf('>', close) + 1;
    } else if (!VOID.has(tag) && !self) cur = node;
  }
  return root;
}

/**
 * Конец открывающего тега с учётом `>` внутри кавычек
 * @param {string} html
 * @param {number} from
 */
function tagEnd(html, from) {
  let q = '';
  for (let j = from + 1; j < html.length; j++) {
    const c = html[j];
    if (q) {
      if (c === q) q = '';
    } else if (c === '"' || c === "'") q = c;
    else if (c === '>') return j;
  }
  return html.length - 1;
}

/** @param {string} src */
function attrs(src) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of src.matchAll(ATTR)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return out;
}

/**
 * Обход в глубину; fn(node, depth) — depth элемента от <html> = 1
 * @param {Node} node
 * @param {(n: Node, depth: number) => unknown} fn
 */
export function walk(node, fn, depth = 0) {
  for (const c of node.children) {
    fn(c, depth + 1);
    walk(c, fn, depth + 1);
  }
}

/**
 * Все элементы, удовлетворяющие предикату (без корня)
 * @param {Node} node
 * @param {(n: Node) => boolean} pred
 * @returns {Node[]}
 */
export function findAll(node, pred) {
  /** @type {Node[]} */
  const out = [];
  walk(node, (n) => pred(n) && out.push(n));
  return out;
}

export const hasClass = (/** @type {Node} */ n, /** @type {string} */ c) => (n.attrs.class ?? '').split(/\s+/).includes(c);

/**
 * Число элементов в DOM документа: содержимое <template> не входит (DocumentFragment), сам <template> — входит
 * @param {Node} node
 */
export function domCount(node) {
  let n = 0;
  walk(node, (x) => !x.inTemplate && n++);
  return n;
}

/**
 * Максимальная глубина элементов вне <template>
 * @param {Node} node
 */
export function domDepth(node) {
  let d = 0;
  walk(node, (x, depth) => !x.inTemplate && (d = Math.max(d, depth)));
  return d;
}

/**
 * Ближайший предок (или сам узел), удовлетворяющий предикату
 * @param {Node | null} n
 * @param {(n: Node) => boolean} pred
 * @returns {Node | null}
 */
export function closest(n, pred) {
  for (let p = n; p; p = p.parent) if (pred(p)) return p;
  return null;
}
