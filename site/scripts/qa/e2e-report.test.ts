import { describe, expect, it } from 'vitest';
import { firstLine, summarizeE2E } from './e2e-report.mjs';

const t = (projectName: string, status: string, extra: Record<string, unknown> = {}) => ({
  projectName,
  status,
  results: [{ status: status === 'unexpected' ? 'failed' : 'passed', ...extra }],
});

const report = {
  stats: { expected: 3, unexpected: 1, skipped: 2, flaky: 1 },
  suites: [
    {
      title: 'dialogs.spec.ts',
      file: 'dialogs.spec.ts',
      specs: [],
      suites: [
        {
          title: 'заявка (#lead)',
          file: 'dialogs.spec.ts',
          specs: [
            {
              title: 'Esc и фокус',
              file: 'dialogs.spec.ts',
              tests: [
                t('chromium-1440', 'unexpected', {
                  error: { message: '\u001b[31mError: expect(received).toBe(expected)\u001b[39m\n\nExpected: true\nReceived: false' },
                }),
                t('webkit-1440', 'flaky'),
                t('chromium-412', 'expected'),
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'layers.spec.ts',
      file: 'layers.spec.ts',
      specs: [
        {
          title: 'один слой',
          file: 'layers.spec.ts',
          tests: [
            {
              projectName: 'chromium-360',
              status: 'expected',
              annotations: [{ type: 'warning', description: 'T04:tz pending: y=900: div.bar + section.cookie' }],
              results: [{ status: 'passed' }],
            },
            {
              projectName: 'chromium-412',
              status: 'skipped',
              results: [{ status: 'skipped', annotations: [{ type: 'skip', description: 'шаблон не сдан' }] }],
            },
          ],
        },
      ],
    },
  ],
};

describe('qa/e2e-report: JSON Playwright → ошибки и предупреждения verify', () => {
  it('ключ ошибки — файл › describe › тест [проект], без текста ошибки (храповик known.json)', () => {
    const r = summarizeE2E(report);
    expect(r.errors).toEqual(['[e2e] dialogs.spec.ts › заявка (#lead) › Esc и фокус [chromium-1440]']);
  });
  it('причина, нестабильный и pending — предупреждения; skip молчит', () => {
    const r = summarizeE2E(report);
    expect(r.warnings).toEqual([
      '[e2e:why] dialogs.spec.ts › заявка (#lead) › Esc и фокус [chromium-1440]: Expected: true',
      '[e2e] нестабилен: dialogs.spec.ts › заявка (#lead) › Esc и фокус [webkit-1440]',
      '[e2e] T04:tz pending: y=900: div.bar + section.cookie',
    ]);
    expect(r.stats).toEqual({ passed: 3, failed: 1, skipped: 2, flaky: 1 });
  });
  it('firstLine: без ANSI, без «Error: expect(» и «Call log:», ≤ 200 знаков', () => {
    expect(firstLine('\u001b[2mError: expect(x).toBe(y)\u001b[22m\nCall log:\n  Timeout 7000ms')).toBe('Timeout 7000ms');
    expect(firstLine(`Error: ${'я'.repeat(300)}`)).toHaveLength(200);
    expect(firstLine(undefined)).toBe('');
  });
});
