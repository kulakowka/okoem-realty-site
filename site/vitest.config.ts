// Vitest с конфигом Vite из Astro (getViteConfig): алиасы `~/` → src/, astro:env, ?url — как в сборке (SPEC §6.3).
// Тесты лежат рядом с кодом (60 §60.2): src/**, scripts/**, корневые hosting.test.ts и т. п.; e2e/** — Playwright.
/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// verify (гейт unit): JSON vitest и список инверсий `.fails` своим репортёром (ревью qa r2 P1-11)
const reporters: (string | [string, { outputFile: string }])[] = ['default'];
if (process.env.VITEST_JSON) reporters.push(['json', { outputFile: process.env.VITEST_JSON }]);
if (process.env.VITEST_FAILS) reporters.push(['./scripts/qa/vitest-fails.mjs', { outputFile: process.env.VITEST_FAILS }]);

export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.{ts,mjs}', '*.test.ts'],
    exclude: ['**/node_modules/**', 'e2e/**', 'dist*/**', '.cache/**'],
    environment: 'node',
    // общая машина (12 зон, load ≈ 25–30): brotli q11, сборка планов и тесты гейтов в Chrome не укладываются в 5 с
    testTimeout: 30_000,
    // хуки чистят сотни временных сайтов (feeds-assert afterAll: rmSync мини-сборок) — при load 80+ дольше 30 с (accept qa 10.11)
    hookTimeout: 90_000,
    reporters,
    // кеш трансформов на диске хранит раскрытый import.meta.glob, а новый файл под glob его не сбрасывает: сверки «по
    // составу файлов» (skipIf по glob) залипали выключенными после слияния зон; кеш к тому же общий (node_modules —
    // симлинк main у 12 worktree). Цена — трансформ с нуля (ревью media r2 perf P2-1)
    fsModuleCache: false,
  },
});
