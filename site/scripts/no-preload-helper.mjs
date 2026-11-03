// Vite-плагин: без обёртки __vitePreload у динамических import() (D46, 60 §60.8.1). При modulePreload: false обёртка
// подгружает только CSS асинхронных чанков, а острова и frame CSS не импортируют ([css-import]) — это ≈ 0,9 КБ br
// мёртвого кода в L1 и статическая связь frame → boot, из-за которой boot нельзя встроить (postbuild, шаг 0).
// Работает в renderChunk до минификации: регион «\0vite/preload-helper.js», импорт и экспорт хелпера, вызовы.
const REGION = /^\/\/ (?:\\0|\0)vite\/preload-helper\.js\n[\s\S]*?(?=^\/\/ )/m;
const CALL = /__vitePreload\(\(\) => (import\((?:"[^"]+"|`[^`]+`)\)), __VITE_PRELOAD__\)/g;
const IMPORT = /^import \{ \w+ as __vitePreload \} from "[^"]+";\n/m;
const EXPORT = /^export \{ __vitePreload as \w+ \};?\n?/m;

/** Чистая функция — её проверяет postbuild.test.ts */
export function stripPreloadHelper(code) {
  if (!code.includes('__vitePreload')) return null;
  const out = code.replace(REGION, '').replace(IMPORT, '').replace(EXPORT, '').replace(CALL, '$1');
  return out.includes('__vitePreload') ? null : out; // форма вывода изменилась — оставляем как есть, boot-inline предупредит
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
