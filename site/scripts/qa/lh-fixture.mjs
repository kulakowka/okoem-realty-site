// Хранилище эталона до замера LH (60 §60.15.3 `fixture`, e2e/fixture-data.ts): Lighthouse сам чистит хранилище
// origin перед прогоном, поэтому qa/lh.mjs зовёт LH с `disableStorageReset`, а холодный старт готовит здесь по CDP —
// кеш браузера и данные origin стёрты, затем localStorage фикстуры. Вкладка-заготовка закрывается до замера.

/** Отправка команд CDP по WebSocket (Node 24: глобальный WebSocket) */
async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', fail, { once: true });
  });
  let seq = 0;
  const wait = new Map();
  const events = [];
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(String(m.data));
    if (msg.id && wait.has(msg.id)) {
      const { ok, fail } = wait.get(msg.id);
      wait.delete(msg.id);
      if (msg.error) fail(new Error(`CDP ${msg.error.message}`));
      else ok(msg.result);
    } else if (msg.method) events.push(msg.method);
  });
  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      const id = ++seq;
      wait.set(id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
  return { send, events, close: () => ws.close() };
}

/**
 * Холодный старт с localStorage фикстуры на origin `base`.
 * @param {number} port порт отладки Chrome (chrome-launcher)
 * @param {string} base origin стенда (https://localhost:4400)
 * @param {Record<string, unknown>} local ключ → значение (JSON)
 */
export async function seedStorage(port, base, local) {
  const origin = new URL(base).origin;
  const http = `http://127.0.0.1:${port}`;
  const target = await (await fetch(`${http}/json/new?about:blank`, { method: 'PUT' })).json();
  const c = await cdp(target.webSocketDebuggerUrl);
  try {
    await c.send('Network.enable');
    await c.send('Network.clearBrowserCache');
    await c.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
    await c.send('Page.enable');
    // любая страница origin (robots.txt — без JS и без записи в хранилище)
    await c.send('Page.navigate', { url: `${origin}/robots.txt` });
    for (let i = 0; i < 100 && !c.events.includes('Page.loadEventFired'); i++) await new Promise((r) => setTimeout(r, 50));
    const set = Object.entries(local).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))})`);
    const r = await c.send('Runtime.evaluate', { expression: `${set.join(';')}; localStorage.length`, returnByValue: true });
    if (!(r.result?.value >= Object.keys(local).length)) throw new Error(`lh-fixture: localStorage не записан на ${origin}`);
  } finally {
    c.close();
    await fetch(`${http}/json/close/${target.id}`).catch(() => {});
  }
}
