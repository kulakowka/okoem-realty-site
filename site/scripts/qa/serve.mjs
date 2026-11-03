// Сервер сборки для гейтов и их тестов: qa/h2.mjs в дочернем процессе (HTTP/2 + br + заголовки прода, 60 §60.16 п. 1).
// Порт 0 — свободный от ОС: тесты на фикстурах и `--dist` гейтов не сталкиваются с портами зон (4400–4412, dev 4300–4312).
//   const s = await serveDist('/abs/dist', { mode: 'open' }); … s.base …; await s.stop();
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const H2 = fileURLToPath(new URL('h2.mjs', import.meta.url));

/**
 * Поднять h2.mjs над каталогом сборки
 * @param {string} dist — абсолютный путь (в нём index.html и 404.html)
 * @param {{ mode?: 'open' | 'closed' | 'prod', port?: number, timeoutMs?: number }} [o]
 * @returns {Promise<{ base: string, port: number, stop: () => Promise<void> }>}
 */
export function serveDist(dist, { mode = 'open', port = 0, timeoutMs = 20_000 } = {}) {
  const child = spawn(process.execPath, [H2, dist, String(port), '--mode', mode], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  child.stderr.on('data', (d) => (err += d));
  const stop = () =>
    new Promise((done) => {
      if (child.exitCode !== null || child.signalCode !== null) return done();
      child.once('exit', () => done());
      child.kill();
    });
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => (stop(), fail(new Error(`serve: h2.mjs не поднялся за ${timeoutMs} мс`))), timeoutMs);
    child.stdout.on('data', (d) => {
      const m = /h2: https:\/\/localhost:(\d+)\//.exec(String(d));
      if (!m) return;
      clearTimeout(timer);
      ok({ base: `https://localhost:${m[1]}`, port: Number(m[1]), stop });
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      fail(new Error(`serve: h2.mjs вышел с кодом ${code}: ${err.trim().split('\n').pop() ?? ''}`));
    });
  });
}
