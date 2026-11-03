// Тестовая сборка для гейтов qa: временный каталог с HTML-страницами (index.html и 404.html обязательны для h2.mjs)
// и сервер h2.mjs на свободном порту. Только для тестов (*.test.ts): нарочно сломанные примеры каждого гейта.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { serveDist } from './serve.mjs';

/** Минимальная страница: lang, viewport, без внешних ресурсов */
export const page = (body: string, head = '') =>
  `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>t</title>${head}</head><body>${body}</body></html>`;

/**
 * Каталог сборки из карты «путь → содержимое» (`/zhk/a/` → zhk/a/index.html) + h2.mjs
 * @returns base (https://localhost:port), dir, stop()
 */
export async function fixtureDist(files: Record<string, string | Buffer>) {
  const dir = mkdtempSync(join(tmpdir(), 'okoem-qa-'));
  const all = { '/': page('<main id="main"><h1>Главная</h1></main>'), '/404.html': page('<h1>404</h1>'), ...files };
  for (const [url, body] of Object.entries(all)) {
    const file = join(dir, url.endsWith('/') ? `${url}index.html` : url);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  const s = await serveDist(dir, { mode: 'open' });
  return {
    base: s.base,
    dir,
    async stop() {
      await s.stop();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
