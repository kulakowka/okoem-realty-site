// Vite-плагин: без обёртки __vitePreload у динамических import() (D46, 60 §60.8.1). При modulePreload: false обёртка
// подгружает только CSS асинхронных чанков, а острова и frame CSS не импортируют ([css-import]) — это ≈ 0,9 КБ br
// мёртвого кода в L1 и статическая связь frame → boot, из-за которой boot нельзя встроить (postbuild, шаг 0).
// Работает в renderChunk до минификации: регион «\0vite/preload-helper.js», импорт и экспорт хелпера, вызовы.
// Формы вызова Vite 8: `__vitePreload(() => import("x"), M)`, `(() => import("x").then((m) => …), M)`,
// `(async () => { const {a} = await import("x"); return {a} }, M)`; M — `__VITE_PRELOAD__`, `__vite__mapDeps([…])`,
// `[]` или `void 0`. Простой импорт → `import("x")`, прочее → `(фабрика)()` (то же, что делает хелпер без зависимостей).
const REGION = /^\/\/ (?:\\0|\0)vite\/preload-helper\.js\n[\s\S]*?(?=^\/\/ )/m;
const IMPORT = /^import \{ \w+ as __vitePreload \} from "[^"]+";\n/m;
const EXPORT = /^export \{ __vitePreload as \w+ \};?\n?/m;
const MAP_DEPS = /^const __vite__mapDeps\s*=.*\n/m;
const MARKER = /^(?:__VITE_PRELOAD__|__vite__mapDeps\(\[[\d,\s]*\]\)|\[\]|void 0)$/;
const SIMPLE = /^\(\)\s*=>\s*(import\((?:"[^"]+"|'[^']+'|`[^`]+`)\))$/;
const CALL = '__vitePreload(';

/** Конец строки-литерала или шаблона с позиции открывающей кавычки (шаблон — с вложенными ${…}) */
function skipString(code, i) {
  const q = code[i];
  for (let j = i + 1; j < code.length; j++) {
    const c = code[j];
    if (c === '\\') j++;
    else if (c === q) return j;
    else if (q === '`' && c === '$' && code[j + 1] === '{') j = skipBlock(code, j + 1);
  }
  return -1;
}
/** Позиция закрывающей скобки блока, открытого на i; -1 — не закрыт */
function skipBlock(code, i) {
  const close = { '(': ')', '[': ']', '{': '}' };
  const stack = [close[code[i]]];
  for (let j = i + 1; j < code.length; j++) {
    const c = code[j];
    if (c === '"' || c === "'" || c === '`') {
      j = skipString(code, j);
      if (j < 0) return -1;
    } else if (c in close) stack.push(close[c]);
    else if (c === stack.at(-1)) {
      stack.pop();
      if (!stack.length) return j;
    }
  }
  return -1;
}
/** Аргументы вызова верхнего уровня: [{text, end}] от открывающей скобки на i */
function callArgs(code, i) {
  const end = skipBlock(code, i);
  if (end < 0) return undefined;
  const args = [];
  let from = i + 1;
  for (let j = i + 1; j < end; j++) {
    const c = code[j];
    if (c === '"' || c === "'" || c === '`') j = skipString(code, j);
    else if (c === '(' || c === '[' || c === '{') j = skipBlock(code, j);
    else if (c === ',') {
      args.push(code.slice(from, j).trim());
      from = j + 1;
    }
  }
  args.push(code.slice(from, end).trim());
  return { args, end };
}

/** Чистая функция — её проверяет postbuild.test.ts; null — менять нечего или форма незнакома (boot-inline предупредит) */
export function stripPreloadHelper(code) {
  if (!code.includes('__vitePreload')) return null;
  let out = code.replace(REGION, '').replace(IMPORT, '').replace(EXPORT, '');
  for (let at = out.indexOf(CALL); at >= 0; at = out.indexOf(CALL, at)) {
    const call = callArgs(out, at + CALL.length - 1);
    const [factory = '', marker = ''] = call?.args ?? [];
    if (!call || call.args.length !== 2 || !MARKER.test(marker) || !/^(?:async\s*)?\(\)\s*=>/.test(factory)) return null;
    const simple = SIMPLE.exec(factory);
    const repl = simple ? simple[1] : `(${factory})()`;
    out = out.slice(0, at) + repl + out.slice(call.end + 1);
    at += repl.length;
  }
  if (!out.includes('__vite__mapDeps(')) out = out.replace(MAP_DEPS, '');
  return out.includes('__vitePreload') || out.includes('__vite__mapDeps') ? null : out;
}

export default function noPreloadHelper() {
  return {
    name: 'okoem:no-preload-helper',
    apply: 'build',
    renderChunk(code) {
      const out = stripPreloadHelper(code);
      return out === null ? null : { code: out, map: null };
    },
  };
}
