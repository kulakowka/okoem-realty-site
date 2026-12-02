// Хостинг (60 §60.11, D72, D92): единственный источник firebase.json (scripts/firebase-config.mjs), qa/h2.mjs и qa/smoke.mjs.
// Заголовки файлов — из FILES (lib/routes.ts), руками — только правило HTML. Редиректы — seo/lifecycle.json (MVP — пусто).
import { FILES } from './src/lib/routes.ts';
import lifecycle from './seo/lifecycle.json' with { type: 'json' };

export const PROJECT = 'antonkulakov';
export const SITE_ID = 'okoem-demo';
export const DOMAIN = 'okoem.demo.antonkulakov.com';
export const CC = {
  imm: 'public, max-age=31536000, immutable',
  day: 'public, max-age=86400',
  swr: 'public, max-age=86400, stale-while-revalidate=604800', // D139 п. 12: /plans/*.svg
  hour: 'public, max-age=3600',
};
const kv = (key, value) => ({ key, value });
const o = (u) => (u ? new URL(u).origin : '');

/** Добавки CSP: Метрика — только prod с цифровым ID (D42), origin формы — при endpoint */
export const cspSources = ({ ym = false, form = '' } = {}) => {
  const Y = ym ? ['https://mc.yandex.ru', 'https://mc.yandex.com'] : [];
  return {
    script: ym ? ['https://mc.yandex.ru', 'https://yastatic.net'] : [],
    img: Y,
    connect: [o(form), ...Y].filter(Boolean),
    formAction: [o(form)].filter(Boolean),
    frame: ym ? ['https://mc.yandex.ru'] : [],
  };
};

/** Конфиг Firebase Hosting; local — для h2.mjs: без HSTS (Chrome закрепил бы его на все порты localhost) */
export function hosting({ mode = 'closed', local = false, publicDir = 'dist' } = {}) {
  const sec = [
    ...(local ? [] : [kv('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')]),
    kv('Content-Security-Policy', "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests"),
    kv('X-Content-Type-Options', 'nosniff'),
    kv('Referrer-Policy', 'strict-origin-when-cross-origin'),
    kv('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'),
    kv('Cross-Origin-Opener-Policy', 'same-origin'),
    kv('X-Frame-Options', 'DENY'),
  ];
  const headers = [
    { source: '**', headers: sec },
    { regex: '^(?:.*/|.*\\.html)$', headers: [kv('Cache-Control', 'public, max-age=0, must-revalidate')] },
  ];
  for (const f of FILES) {
    if (f.modes && !f.modes.includes(mode)) continue;
    const h = [
      ...(f.cache ? [kv('Cache-Control', CC[f.cache])] : []),
      ...(f.type ? [kv('Content-Type', f.type)] : []),
      ...(f.ix === 'a' || (f.ix === 'o' && mode === 'closed') ? [kv('X-Robots-Tag', 'noindex')] : []),
    ];
    if (h.length) headers.push({ source: f.p, headers: h });
  }
  return {
    site: SITE_ID,
    public: publicDir,
    cleanUrls: false,
    trailingSlash: true,
    ignore: ['firebase.json', '**/.*'],
    headers,
    // /index.html и /{путь}/index.html — дубли канонических /{путь}/ при cleanUrls: false (ревью r1 seo № 7): 301 на
    // каталог; regex — RE2 Firebase, именованная группа в destination — `:p`
    redirects: [
      { source: '/index.html', destination: '/', type: 301 },
      { regex: '^/(?P<p>.+)/index\\.html$', destination: '/:p/', type: 301 },
      ...lifecycle.redirects.map((r) => ({ source: r.from, destination: r.to, type: 301 })),
    ],
  };
}
