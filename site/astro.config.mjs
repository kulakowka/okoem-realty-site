// Конфигурация Astro (60 §60.5, SPEC §3): статика, слэш, каталоги; CSP meta с хешами (postbuild), env-схема и проверки
// профилей (D7, D42, D84, D101). Витрины зон src/dev/<zone>.astro — только в `astro dev`, спайки — при SPIKE=1.
import { defineConfig, envField as f } from 'astro/config';
import { existsSync, readFileSync } from 'node:fs';
import { satteri } from '@astrojs/markdown-satteri';
import { headingTextNormalize } from './src/lib/heading-ids.mjs';
import postbuild, { CSS_TARGETS, OPT_CSS, OPT_DIR } from './scripts/postbuild.mjs';
import noPreloadHelper from './scripts/no-preload-helper.mjs';
import { cspSources, DOMAIN } from './hosting.config.mjs';

const E = process.env;
const ENV = E.PUBLIC_SITE_ENV ?? 'dev';
const MODE = E.INDEXING_MODE ?? 'closed';
const YM = E.PUBLIC_YM_ID ?? '';
const SITE = E.PUBLIC_SITE_URL ?? (['dev', 'audit'].includes(ENV) ? 'https://localhost' : undefined);
const LOCK = existsSync('./seo/epoch.lock') ? readFileSync('./seo/epoch.lock', 'utf8').trim() : '';
const no = (m) => {
  throw new Error(`[env] ${m}`);
};
if (!SITE) no('PUBLIC_SITE_URL');
if ((ENV === 'prod') !== (MODE === 'prod')) no('prod-режим только в prod');
if (YM && !(YM === 'test' ? ENV === 'audit' : /^\d+$/.test(YM) && ENV === 'prod')) no('PUBLIC_YM_ID'); // D42, D84
if (ENV === 'demo' && !E.PUBLIC_DEMO_AUTHOR_URL?.startsWith('https://')) no('PUBLIC_DEMO_AUTHOR_URL'); // D84
if (MODE === 'open' && ENV !== 'audit' && new URL(SITE).host !== DOMAIN) no('open — только основной домен'); // D101
if (MODE !== 'closed' && ENV !== 'audit' && LOCK && E.LEGEND_EPOCH !== LOCK) no('эпоха — из seo/epoch.lock'); // D7
if (E.PUBLIC_FORM_PROVIDER === 'endpoint' && !E.PUBLIC_FORM_ENDPOINT?.startsWith('https://')) no('endpoint без https');

const s = cspSources({ ym: /^\d+$/.test(YM), form: E.PUBLIC_FORM_ENDPOINT });
const d = (n, ...v) => [n, ...v.flat()].filter(Boolean).join(' ');
/** Маршруты витрин и спайков: только существующие файлы */
const inject = (name, on, rs) => ({
  name,
  hooks: {
    'astro:config:setup': ({ command, injectRoute }) => {
      if (!on(command)) return;
      for (const [pattern, entrypoint] of rs) if (existsSync(entrypoint)) injectRoute({ pattern, entrypoint });
    },
  },
});
/** `astro dev`: CSS по месту (critical/{hero,site-hero}.css) — к layout.css, как у сборки их кладёт postbuild (шаг 2b) */
const devOptCss = {
  name: 'okoem:opt-css',
  apply: 'serve',
  enforce: 'pre',
  transform(code, id) {
    if (!id.split('?')[0].endsWith('/src/styles/layout.css')) return;
    return `${code}\n${OPT_CSS.map((o) => readFileSync(new URL(o.file, OPT_DIR), 'utf8')).join('\n')}`;
  },
};
const en = (context, values, def) => f.enum({ access: 'public', context, values, default: def });
const str = (context) => f.string({ access: 'public', context, optional: true });
const ZONES = ['core', 'data', 'plans', 'catalog', 'lot', 'complex', 'buy', 'convert', 'content', 'media', 'qa-gates'];

export default defineConfig({
  site: SITE,
  output: 'static',
  trailingSlash: 'always',
  outDir: E.OUT_DIR ?? './dist',
  cacheDir: E.ASTRO_CACHE_DIR ?? './.cache/astro',
  build: { format: 'directory', inlineStylesheets: 'always', assets: '_astro', concurrency: 2 }, // concurrency — спайк d
  compressHTML: true,
  prefetch: false, // вместо prefetch Astro — Speculation Rules в Head
  devToolbar: { enabled: false },
  integrations: [
    inject(
      'okoem:dev',
      (c) => c === 'dev',
      ZONES.map((z) => [`/dev/${z}/`, `./src/dev/${z}.astro`]),
    ),
    inject(
      'okoem:spike',
      () => E.SPIKE === '1',
      ['t01', 't04', 't08'].map((t) => [`/_spike/${t}/`, `./src/dev/spike-${t}.astro`]),
    ),
    postbuild(),
  ],
  markdown: { syntaxHighlight: false, processor: satteri({ mdastPlugins: [headingTextNormalize] }) },
  image: { responsiveStyles: false },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        d("img-src 'self'", s.img),
        "font-src 'self'",
        "media-src 'self'",
        "manifest-src 'self'",
        d("connect-src 'self'", s.connect),
        d("form-action 'self'", s.formAction),
        d('frame-src', s.frame.length ? s.frame : "'none'"),
        "worker-src 'none'",
        "object-src 'none'",
        "base-uri 'self'",
      ],
      scriptDirective: { resources: ["'self'", ...s.script] },
    },
  },
  env: {
    schema: {
      PUBLIC_SITE_ENV: en('client', ['dev', 'audit', 'demo', 'prod'], 'dev'),
      INDEXING_MODE: en('server', ['closed', 'open', 'prod'], 'closed'),
      PUBLIC_FORM_PROVIDER: en('client', ['stub', 'endpoint', 'mailto'], 'stub'),
      PUBLIC_HERO_VIDEO: en('client', ['click'], 'click'),
      LEGEND_EPOCH: str('server'),
      ...Object.fromEntries(
        [
          'PUBLIC_SITE_URL',
          'PUBLIC_FORM_ENDPOINT',
          'PUBLIC_YM_ID',
          'PUBLIC_DEMO_AUTHOR_URL',
          'PUBLIC_YANDEX_VERIFICATION',
          'PUBLIC_GOOGLE_VERIFICATION',
        ].map((k) => [k, str('client')]),
      ),
    },
  },
  vite: {
    plugins: [noPreloadHelper(), devOptCss],
    cacheDir: E.VITE_CACHE_DIR ?? './.cache/vite',
    server: { fs: { allow: ['.', E.OKOEM_ROOT ?? '..'] } }, // медиа worktree — симлинк на main (60 §60.18)
    css: {
      transformer: 'lightningcss',
      lightningcss: { targets: CSS_TARGETS },
    },
    build: {
      cssMinify: 'lightningcss',
      // карты без ссылки в коде — только аудит: доли L2 по модулям ([frame], D107, budget.mjs); в demo/prod их нет
      sourcemap: ENV === 'audit' ? 'hidden' : false,
      modulePreload: false,
      assetsInlineLimit: (file) => (/\.(css|json|woff2|svg)$/.test(file) ? false : undefined),
    },
  },
});
