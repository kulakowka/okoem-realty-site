// Подмена исхода тестов — статический запрет (ревью qa r3 P1-10). Репортёры видят механизм, а не исход: `ctx.task.fails =
// true` в воркере vitest и `info.status = 'passed'` в afterEach Playwright дают «passed». В *.test.* и e2e/** запрещены
// присвоения: task.fails / task.mode / task.result, result.state / result.errors, expectedStatus, status у TestInfo (в e2e —
// любое `.status =`), то же через Object.assign / Object.defineProperty(ies) / Reflect.set / Reflect.defineProperty.
// Псевдонимы `const t = ctx.task`, `const { result } = task` отслеживаются. Разбор — AST (oxc через @astrojs/compiler-rs),
// строки и комментарии не считаются; не разобралось — регэкспы по коду без комментариев.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { memberName, parseCode, walkAst } from '../lint-styles.mjs';
import { stripComments } from './contract.mjs';

/** Поля исхода: на чём бы ни стояли — подмена */
const ALWAYS = new Set(['fails', 'expectedStatus']);
/** Поля задачи vitest и результата */
const TASK = new Set(['mode', 'result']);
const RESULT = new Set(['state', 'errors']);
const NAMES = new Set([...ALWAYS, ...TASK, ...RESULT, 'status']);
/** Цель вызова Object.assign/defineProperty похожа на задачу, результат или TestInfo */
const TARGET = /\b(?:task|result|info|testInfo)\b|\.info\(\)/;

/**
 * Нарушения в одном файле
 * @param {string} file — путь от site/ (e2e/** — строже: любое `.status =`)
 * @param {string} code
 * @returns {string[]}
 */
export function tamperIssues(file, code) {
  const e2e = file.startsWith('e2e/');
  const ast = parseCode(code);
  if (!ast) return tamperRe(file, code, e2e);
  const out = [];
  const line = (/** @type {{ start: number }} */ n) => code.slice(0, Math.max(0, n.start - 4)).split('\n').length;
  /** псевдонимы: имя → 'task' | 'result' | 'info' */
  const alias = new Map();
  const kindOf = (/** @type {any} */ n) => {
    if (!n) return null;
    if (n.type === 'Identifier') return alias.get(n.name) ?? (/^(?:info|testInfo)$/.test(n.name) ? 'info' : null);
    if (n.type === 'MemberExpression') {
      const p = memberName(n);
      return p === 'task' ? 'task' : p === 'result' ? 'result' : null;
    }
    if (n.type === 'CallExpression' && n.callee?.type === 'MemberExpression' && memberName(n.callee) === 'info') return 'info';
    if (n.type === 'TSAsExpression' || n.type === 'TSNonNullExpression' || n.type === 'ParenthesizedExpression')
      return kindOf(n.expression);
    return null;
  };
  walkAst(ast, (n) => {
    if (n.type !== 'VariableDeclarator' || !n.init) return;
    if (n.id?.type === 'Identifier') {
      const k = kindOf(n.init);
      if (k) alias.set(n.id.name, k);
    } else if (n.id?.type === 'ObjectPattern')
      for (const p of n.id.properties ?? []) {
        const key = p.key?.name ?? p.key?.value;
        if ((key === 'task' || key === 'result') && p.value?.type === 'Identifier') alias.set(p.value.name, key);
      }
  });
  const bad = (/** @type {any} */ n, /** @type {string} */ what) =>
    out.push(`[tamper] ${file}:${line(n)}: ${what} — подмена исхода теста (ревью qa r3 P1-10)`);
  /** Запрещено ли поле prop у объекта obj */
  const forbidden = (/** @type {string} */ prop, /** @type {any} */ obj) => {
    if (ALWAYS.has(prop)) return true;
    const k = kindOf(obj);
    if (TASK.has(prop)) return k === 'task';
    if (RESULT.has(prop)) return k === 'result';
    if (prop === 'status') return e2e || k === 'info';
    return false;
  };
  walkAst(ast, (n) => {
    if (n.type === 'AssignmentExpression' && n.left?.type === 'MemberExpression') {
      const prop = memberName(n.left);
      if (prop && forbidden(prop, n.left.object)) bad(n, `присвоение .${prop}`);
    } else if (n.type === 'CallExpression' && n.callee?.type === 'MemberExpression') {
      const obj = n.callee.object?.type === 'Identifier' ? n.callee.object.name : '';
      const fn = memberName(n.callee);
      if (!(
        (obj === 'Object' && /^define(?:Property|Properties)$|^assign$/.test(fn ?? '')) ||
        (obj === 'Reflect' && /^(?:set|defineProperty)$/.test(fn ?? ''))
      ))
        return;
      const [target, ...rest] = n.arguments ?? [];
      if (!target || !TARGET.test(code.slice(target.start - 4, target.end - 4))) return;
      const keys = rest.flatMap((/** @type {any} */ a) =>
        a.type === 'Literal'
          ? [String(a.value)]
          : a.type === 'ObjectExpression'
            ? a.properties.map((/** @type {any} */ p) => p.key?.name ?? p.key?.value)
            : [],
      );
      const hit = keys.find((k) => NAMES.has(k));
      if (hit) bad(n, `${obj}.${fn}(…, ${hit})`);
    }
  });
  return out;
}

/** Запасной разбор регэкспами (AST не построился) */
function tamperRe(/** @type {string} */ file, /** @type {string} */ code, /** @type {boolean} */ e2e) {
  const src = stripComments(code);
  const re = new RegExp(
    [
      String.raw`\.\s*(?:fails|expectedStatus)\s*=(?!=)`,
      String.raw`\btask\s*\.\s*(?:mode|result)\b[\w.\s]*=(?!=)`,
      String.raw`\bresult\s*\.\s*(?:state|errors)\s*=(?!=)`,
      e2e ? String.raw`\.\s*status\s*=(?!=)` : String.raw`\b(?:info|testInfo|info\(\))\s*\.\s*status\s*=(?!=)`,
      String.raw`\[\s*['"\x60](?:fails|expectedStatus)['"\x60]\s*\]\s*=(?!=)`,
    ].join('|'),
    'g',
  );
  return [...src.matchAll(re)].map(
    (m) => `[tamper] ${file}:${src.slice(0, m.index).split('\n').length}: «${m[0].trim()}» — подмена исхода теста (ревью qa r3 P1-10)`,
  );
}

/**
 * Файлы тестов сайта: kind 'unit' — *.test.{ts,mjs,js} вне node_modules/dist/.cache, 'e2e' — e2e/**\/*.ts
 * @param {string} root — site/
 * @param {'unit' | 'e2e'} kind
 */
export function tamperScan(root, kind) {
  const list = (/** @type {string} */ dir) =>
    existsSync(join(root, dir))
      ? readdirSync(join(root, dir), { withFileTypes: true, recursive: true })
          .filter((e) => e.isFile() && !e.isSymbolicLink())
          .map((e) => relative(root, join(e.parentPath, e.name)).replace(/\\/g, '/'))
      : [];
  const top = readdirSync(root).filter((f) => /\.test\.(?:ts|mjs|js)$/.test(f));
  const files =
    kind === 'e2e'
      ? list('e2e').filter((f) => f.endsWith('.ts'))
      : [...list('src'), ...list('scripts'), ...top].filter((f) => /\.test\.(?:ts|mjs|js)$/.test(f) && !f.includes('/.generated/'));
  return files.flatMap((f) => tamperIssues(f, readFileSync(join(root, f), 'utf8')));
}
