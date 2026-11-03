// Vitest с конфигом Vite из Astro (getViteConfig): алиасы `~/` → src/, astro:env, ?url — как в сборке (SPEC §6.3).
// Тесты лежат рядом с кодом (60 §60.2): src/**, scripts/**, корневые hosting.test.ts и т. п.; e2e/** — Playwright.
/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.{ts,mjs}', '*.test.ts'],
    exclude: ['**/node_modules/**', 'e2e/**', 'dist*/**', '.cache/**'],
    environment: 'node',
    reporters: process.env.VITEST_JSON ? ['default', ['json', { outputFile: process.env.VITEST_JSON }]] : ['default'],
  },
});
