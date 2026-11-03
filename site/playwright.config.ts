// Playwright (60 §60.15.5, SPEC §6.7): Chromium 360/412/1440 на Chrome stable (как LH и qa/*), WebKit iPhone 15 Pro и 1440.
// Сервер — scripts/qa/h2.mjs (HTTP/2 + br + заголовки прода); BASE_URL — уже запущенный (verify, зона на своём порту).
// WebKit: `npx playwright install webkit` (шаг env). Фолбэки диалогов (`forceFallbacks`) — фикстура e2e/fixtures.ts,
// включена в проектах WebKit. Порт — PORT или порт worktree (qa/port.mjs): reuseExistingServer не подхватит сервер
// чужой зоны на 4400. Машина общая (12 зон): воркеров — E2E_WORKERS (4).
import { defineConfig, devices } from '@playwright/test';
import type { Options } from './e2e/fixtures.ts';
import { portOf } from './scripts/qa/port.mjs';

const PORT = portOf();
const BASE_URL = process.env.BASE_URL ?? `https://localhost:${PORT}`;
const chrome = { channel: 'chrome' as const };

export default defineConfig<Options>({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 4),
  forbidOnly: !!process.env.CI,
  // общая машина (load 20–70): один повтор, нестабильный тест — предупреждение отчёта (qa/e2e-report.mjs)
  retries: Number(process.env.E2E_RETRIES ?? 1),
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['json', { outputFile: 'dist-report/e2e.json' }]],
  use: {
    baseURL: BASE_URL,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `node scripts/qa/h2.mjs ${process.env.OUT_DIR ?? 'dist-audit'} ${PORT} --mode ${process.env.INDEXING_MODE ?? 'open'}`,
        url: `${BASE_URL}/`,
        ignoreHTTPSErrors: true,
        reuseExistingServer: true,
      },
  projects: [
    { name: 'chromium-360', use: { ...chrome, viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
    { name: 'chromium-412', use: { ...chrome, viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true } },
    { name: 'chromium-1440', use: { ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: 'webkit-iphone', use: { ...devices['iPhone 15 Pro'], forceFallbacks: true } },
    { name: 'webkit-1440', use: { browserName: 'webkit', viewport: { width: 1440, height: 900 }, forceFallbacks: true } },
  ],
});
