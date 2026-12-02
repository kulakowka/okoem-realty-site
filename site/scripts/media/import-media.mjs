#!/usr/bin/env node
// Импорт кадров в сайт (90 §90.15, SPEC §7.3 А5, D95; порт import-media «Сажени» 🔧). usage (из site/):
//   node scripts/media/import-media.mjs --import [id…] [--force]  media, локально: принятые кадры media/manifest.json →
//        мастера src/assets/media/** (LFS) + src/data/media-manifest.json + журнал media/import-log.json; виды —
//        композит с рамой; ступень шумоподавления — первая, при которой влезают все бюджеты мест кадра;
//        без --force мастер с той же меткой импорта (id, sha исходника, версия) не перекодируется
//   node scripts/media/import-media.mjs --crops                   prebuild, любая машина: кропы → .cache/media-crops/
//   node scripts/media/import-media.mjs --check                   гейт: tier A, плейсхолдеры, кредиты, alt, cover, sha256
//   node scripts/media/import-media.mjs --budget [--json f]       веса AVIF по местам 90 §90.15.3 (как кодирует Astro)
// Исходники — media/raw/ корня main (вне git): OKOEM_ROOT, иначе своя media/raw, иначе по git common dir.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';
import sharp from 'sharp';
import { parse } from 'yaml';
import {
  blend,
  boxOfRecord,
  budgetKey,
  budgetPlan,
  checkManifest,
  CROP_JPEG,
  CROP_LADDER,
  cropPlan,
  cropTwins,
  cropsOf,
  DENOISE,
  frameOf,
  IPTC_AVIF_BYTES,
  isSoft,
  isWhole,
  keyMask,
  longOf,
  MASTER_LADDER,
  masterId,
  masterSrc,
  MEASURE,
  recipeOf,
  recordsOf,
  SKIP_KINDS,
  sortManifest,
  suffixOf,
  xmpPacket,
} from './lib.ts';
import { applyRetouch, retouchKey } from './retouch.ts';

export const SITE = fileURLToPath(new URL('../../', import.meta.url));
const REPO = join(SITE, '..');
const FACT = join(REPO, 'media/manifest.json');
const SHOTLIST = join(REPO, 'docs/spec/media-shotlist.json');
const PROJECTS = join(SITE, 'src/data/projects.yaml');
export const OUT = join(SITE, 'src/data/media-manifest.json');
/**
 * Плиты видов галереи из паспорта (`sameAs`): вид → плита его стороны. Было — пары «тот же вид» (ревью r1 10.11 P2-6), с
 * ревью сайта r1 (02.12, desktop P2-23) — одна плита на сторону: прочие полосы стороны в T13 и ленте не стоят (у лота — все
 * полосы, вкладка «Вид»). Канон §7.3 А5 — 13 полей, поэтому не в манифесте, а рядом — для T13 и ленты complex, счётчика core
 */
export const SAME_AS = join(SITE, 'src/assets/media/same-as.json');
const IMPORT_LOG = join(REPO, 'media/import-log.json');
/** Кеш замеров --budget (ревью r1 perf P2-2): вне git, общий для прогонов зоны; ключ — budgetKey */
const BUDGET_CACHE = join(SITE, '.cache/media-budget.json');
/** Кодек замера: версия sharp (libvips) — часть ключа кеша */
const AVIF_CODEC = `sharp-${sharp.versions.sharp}-vips-${sharp.versions.vips}-aom-${sharp.versions.aom}-heif-${sharp.versions.heif}`;

/** Версия импорта в метке XMP: смена алгоритма → переимпорт без --force */
const IMPORT_V = 'v1';
const LONG = 2560;
/** Запас импорта к пределу (вес уже с IPTC): разброс энкодера между версиями sharp */
const MARGIN = 0.98;

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const hex = ({ r, g, b }) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
const kb = (n) => Math.round((n / 1024) * 10) / 10;
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function rawRoot() {
  if (process.env.OKOEM_ROOT) return process.env.OKOEM_ROOT;
  if (existsSync(join(REPO, 'media/raw'))) return REPO;
  const common = execFileSync('git', ['-C', SITE, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  return dirname(common.trim());
}

/** Запись tmp + rename: кеш кропов общий для worktree (60 §60.18) */
function atomic(abs, buf) {
  mkdirSync(dirname(abs), { recursive: true });
  const tmp = `${abs}.${process.pid}.tmp`;
  writeFileSync(tmp, buf);
  renameSync(tmp, abs);
}

/** Пул из n задач: машина общая на 12 зон */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  };
  await Promise.all(Array.from({ length: n }, worker));
  return out;
}

/** Слаги ЖК из projects.yaml (zhk → slug) */
const zhkSlugs = () => Object.fromEntries(parse(readFileSync(PROJECTS, 'utf8')).projects.map((p) => [p.id, p.slug]));

/** Канонический JSON манифеста: ключи по алфавиту, формат prettier репозитория — повтор даёт тот же sha256 */
export async function serialize(m) {
  const opts = (await prettier.resolveConfig(OUT)) ?? {};
  return prettier.format(JSON.stringify(sortManifest(m), null, 2), { ...opts, plugins: [], parser: 'json' });
}

/** Сторона вида по id (`tz-VIEW-water-low` → `water`) */
const sideOf = (id) => /-VIEW-([a-z]+)-[a-z]+$/.exec(id)?.[1] ?? null;

/** same-as.json из паспортов: {id: id плиты}, ключи по алфавиту; ошибки — плита не вид той же стороны того же ЖК или цепочка */
export async function sameAsOf(fact) {
  const by = new Map(fact.frames.map((f) => [f.id, f]));
  const pairs = fact.frames.filter((f) => f.sameAs && f.status === 'approved').sort(byId);
  const errors = [];
  for (const f of pairs) {
    const to = by.get(f.sameAs);
    const side = sideOf(f.id);
    if (
      !to ||
      to.status !== 'approved' ||
      to.kind !== 'view' ||
      f.kind !== 'view' ||
      to.zhk !== f.zhk ||
      to.sameAs ||
      !side ||
      sideOf(to.id) !== side
    )
      errors.push(`[same-as] ${f.id} → ${f.sameAs}: плита — принятый вид той же стороны того же ЖК без своей плиты`);
  }
  const opts = (await prettier.resolveConfig(SAME_AS)) ?? {};
  const json = await prettier.format(JSON.stringify(Object.fromEntries(pairs.map((f) => [f.id, f.sameAs]))), {
    ...opts,
    plugins: [],
    parser: 'json',
  });
  return { json, errors };
}

// ── кодирование ──

/** Метка импорта мастера: id, sha8 исходника, версия алгоритма, ступень шумоподавления */
const markOf = (id, rawSha, level = '') => `okoem-import ${id} ${rawSha.slice(0, 8)} ${IMPORT_V} ${level}`.trim();
async function markIn(abs) {
  if (!existsSync(abs)) return null;
  const { xmp } = await sharp(abs).metadata();
  return xmp ? (/<dc:source>([^<]+)<\/dc:source>/.exec(xmp.toString())?.[1] ?? null) : null;
}

/** Рецепт шумоподавления (lib DENOISE) поверх конвейера sharp; ступень размера (LONG) — без шумоподавления */
const denoise = (img, recipe) => {
  const d = DENOISE[recipe] ?? {};
  let out = img;
  if ('median' in d) out = out.median(d.median);
  if ('blur' in d) out = out.blur(d.blur);
  return out;
};

/** Ретушь исходника (retouch.ts): RGB float → заливка, небо → PNG без потерь для лестницы мастера */
async function retouched(buf, f) {
  const { data, info } = await sharp(buf).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const img = applyRetouch({ data: Float32Array.from(data), w: info.width, h: info.height, ch: info.channels }, f.importRetouch, f.id);
  const out = Buffer.from(Uint8ClampedArray.from(img.data, (v) => Math.round(v)));
  return sharp(out, { raw: { width: img.w, height: img.h, channels: img.ch } })
    .png({ compressionLevel: 1 })
    .toBuffer();
}

/** Композит вида (90 §90.9): холст — меньший из плиты и рамы (lanczos3), ключ стекла, растушёвка 1,5 px, despill */
async function composite(plateAbs, frameAbs, d) {
  const [pm, fm] = await Promise.all([sharp(plateAbs).metadata(), sharp(frameAbs).metadata()]);
  const [w, h] = (pm.width ?? 0) <= (fm.width ?? 0) ? [pm.width, pm.height] : [fm.width, fm.height];
  const fit = (abs) => sharp(abs).removeAlpha().toColourspace('srgb').resize(w, h, { fit: 'fill', kernel: 'lanczos3' });
  const [p, f] = await Promise.all([denoise(fit(plateAbs), d).raw().toBuffer(), fit(frameAbs).raw().toBuffer()]);
  // extractChannel: после blur sharp иначе отдаёт 3 канала
  const mask = await sharp(Buffer.from(keyMask(f, w, h, 3)), { raw: { width: w, height: h, channels: 1 } })
    .blur(1.5)
    .extractChannel(0)
    .raw()
    .toBuffer();
  if (mask.length !== w * h) throw new Error(`[composite] маска ${mask.length} ≠ ${w}×${h}`);
  return sharp(Buffer.from(blend(p, f, mask, w, h)), { raw: { width: w, height: h, channels: 3 } });
}

/** Экспорт мастера (90 §90.14): ≤ 2560 (ступень — меньше) lanczos3 без апскейла, sRGB, JPEG q85 4:4:4, без EXIF, XMP с IPTC */
const exportMaster = (img, mark, long = LONG) =>
  img
    .resize({ width: long, height: long, fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' })
    .toColourspace('srgb')
    .jpeg(CROP_JPEG)
    .withXmp(xmpPacket(mark))
    .toBuffer();

/** Кроп из JPEG мастера с рецептом — тот же путь, что у --crops */
const cutCrop = (master, b, mark, recipe = 'd0') =>
  denoise(sharp(master).extract({ left: b.x, top: b.y, width: b.w, height: b.h }), recipe)
    .jpeg(CROP_JPEG)
    .withXmp(xmpPacket(mark))
    .toBuffer();

/**
 * AVIF как у astro:assets (sharp, lanczos3, effort 4 — `MEASURE`) на контрольной ширине (не больше источника), КБ — с IPTC,
 * который iptc-dist.sh ставит в dist (90 §90.15.3: «бюджеты — после IPTC»)
 */
const avifKB = async (buf, width, q) =>
  kb(
    (
      await sharp(buf)
        .resize({ width, withoutEnlargement: true, kernel: MEASURE.kernel })
        .avif({ quality: q, effort: MEASURE.avif.effort })
        .toBuffer()
    ).length + IPTC_AVIF_BYTES,
  );

/** Кеш замеров: ключ → КБ; `hits` — сколько замеров взято из кеша (для отчёта) */
function budgetCache() {
  let data = {};
  try {
    if (existsSync(BUDGET_CACHE)) data = readJson(BUDGET_CACHE);
  } catch {
    data = {}; // битый кеш — пересчёт
  }
  const used = {};
  return {
    hits: 0,
    misses: 0,
    async get(key, measure) {
      if (key in data) {
        this.hits++;
        return (used[key] = data[key]);
      }
      this.misses++;
      return (used[key] = data[key] = await measure());
    },
    /** На диск; prune — только ключи этого прогона (полный прогон: кеш не растёт от старых мастеров и боксов) */
    save(prune = true) {
      const out = prune ? used : data;
      if (this.misses || Object.keys(out).length !== Object.keys(data).length) atomic(BUDGET_CACHE, `${JSON.stringify(out)}\n`);
    },
  };
}

/** Кадр с `use ∋ cover` (обложки T22/T23, D95 п. 3) — по шот-листу */
const coverIds = () =>
  new Set(
    readJson(SHOTLIST)
      .filter((s) => s.use.includes('cover'))
      .map((s) => s.id),
  );

/**
 * Кадры статей — места «кадр в статье T23a» (D142 п. 2): `:::frame {id} Подпись` в markdown `src/content/**` (синтаксис
 * content — `components/content/md.ts`); правило меряет только их, как обложку — только кадры `use ∋ cover`
 */
export function articleIds(root = join(SITE, 'src/content')) {
  const out = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) for (const m of readFileSync(p, 'utf8').matchAll(/^:::frame ([A-Za-z0-9-]+) /gm)) out.add(m[1]);
    }
  };
  if (existsSync(root)) walk(root);
  return out;
}

/**
 * Веса мест кадра по budgetPlan: [{key, place, width, q, kb, limit, whole, lab?, pending?}]; whole — замер мастера (кроп =
 * мастер), lab и pending — предупреждения; boxOf(suffix, W, H) — бокс кропа; recipes — рецепты кропов, only — один
 * суффикс; cache — кеш замеров (ключ — байты мастера, бокс, рецепт, ширина, q, кодек)
 */
async function weightsOf(master, f, { boxOf, cover = false, article = false, recipes = {}, only = undefined, cache = null }) {
  const { width: W, height: H } = await sharp(master).metadata();
  const masterSha = cache ? sha256(master) : '';
  const out = [];
  for (const p of budgetPlan(f.kind, new Set(cropsOf(f, W, H)), { cover, article, id: f.id })) {
    if (only !== undefined && p.suffix !== only) continue;
    const b = p.suffix ? boxOf(p.suffix, W, H) : null;
    const whole = !b || isWhole(W, H, b);
    const recipe = recipes[p.suffix] ?? 'd0';
    const measure = async () => avifKB(whole ? master : await cutCrop(master, b, 'measure', recipe), p.width, p.q);
    const kbOf = cache
      ? await cache.get(
          budgetKey({ master: masterSha, suffix: p.suffix, box: whole ? null : b, recipe, width: p.width, q: p.q, codec: AVIF_CODEC }),
          measure,
        )
      : await measure();
    const key = p.suffix ? `${f.id}~${p.suffix}` : f.id;
    const row = { key, place: p.place, width: p.width, q: p.q, kb: kbOf, limit: p.kb, whole };
    out.push(p.lab ? { ...row, lab: true } : p.pending ? { ...row, pending: p.pending } : row);
  }
  return out;
}
/** Влезает: обычные замеры с запасом; мягкие (lab, pending) в отбор не входят */
const fits = (ws) => ws.every((w) => isSoft(w) || w.kb <= w.limit * MARGIN);
const suffixesOver = (ws) => [...new Set(ws.filter((w) => !isSoft(w) && !w.whole && w.kb > w.limit * MARGIN).map((w) => suffixOf(w.key)))];

/** Рецепты кропов кадра из манифеста сайта (по имени файла) */
const recipesFrom = (site, id) =>
  Object.fromEntries(
    Object.keys(site)
      .filter((k) => k.startsWith(`${id}~`))
      .map((k) => [suffixOf(k), recipeOf(site[k].src)]),
  );

// ── --import ──

async function importFrame(f, ctx) {
  const raw = join(ctx.raw, f.file);
  if (!existsSync(raw)) throw new Error(`[import] ${f.id}: нет исходника ${raw}`);
  const rawFile = readFileSync(raw);
  const fileSha = sha256(rawFile);
  if (f.sha256 && f.sha256 !== fileSha) throw new Error(`[import] ${f.id}: sha256 исходника ≠ media/manifest.json — факт устарел`);
  // ретушь паспорта — до лестницы (media/raw не меняем): в метке импорта — хеш ретуши, её правка перекодирует мастер
  const rawBuf = f.importRetouch ? await retouched(rawFile, f) : rawFile;
  const rawSha = f.importRetouch ? sha256(`${fileSha}|${retouchKey(f.importRetouch)}`) : fileSha;
  const src = masterSrc(f.id, f.zhk, ctx.slugs);
  const abs = join(SITE, src);
  const prev = await markIn(abs);
  const view = f.kind === 'view';
  // мастер: ступень, при которой влезают места самого мастера (у вида — все: плита общая для его кропов)
  const masterFits = (ws) => fits(view ? ws : ws.filter((w) => w.whole));
  // бокс кропа — как у записи манифеста: cropFocus паспорта и правило объёмов (размеры — закодированного мастера)
  const opts = (extra = {}) => ({
    cover: ctx.covers.has(f.id),
    article: ctx.articles.has(f.id),
    boxOf: (s, W, H) => cropPlan(f, W, H, s).box,
    cache: ctx.cache,
    ...extra,
  });
  let buf;
  let level;
  let weights;
  // тот же исходник и версия на первой ступени: не перекодируем, пока места влезают; ступень выше — снова лестница
  // с d0 (правила менялись; кодирование детерминировано — та же ступень даёт те же байты)
  if (!ctx.force && prev === markOf(f.id, rawSha, 'd0')) {
    buf = readFileSync(abs);
    level = 'd0';
    weights = await weightsOf(buf, f, opts());
  }
  if (!buf || !masterFits(weights)) {
    const frameAbs = view ? join(ctx.raw, ctx.frames.get(frameOf(f.zhk))) : null;
    for (const r of MASTER_LADDER[view ? 'view' : 'photo']) {
      const img = frameAbs ? await composite(raw, frameAbs, r) : denoise(sharp(rawBuf).removeAlpha().toColourspace('srgb'), r);
      buf = await exportMaster(img, markOf(f.id, rawSha, r), longOf(r));
      level = r;
      weights = await weightsOf(buf, f, opts());
      if (masterFits(weights)) break;
    }
  }
  // кропы, не влезшие в своё место: свой рецепт, мастер не трогаем
  const recipes = {};
  for (const s of suffixesOver(weights)) {
    for (const r of CROP_LADDER) {
      recipes[s] = r;
      if (fits(await weightsOf(buf, f, opts({ recipes, only: s })))) break;
    }
  }
  if (Object.keys(recipes).length) weights = await weightsOf(buf, f, opts({ recipes }));
  if (!fits(weights)) ctx.warnings.push(`[budget] ${f.id}: сверх предела и на ${level} ${JSON.stringify(recipes)}`);
  if (!existsSync(abs) || !readFileSync(abs).equals(buf)) atomic(abs, buf);
  const img = sharp(buf);
  const [meta, stats] = await Promise.all([img.metadata(), img.stats()]);
  const m = { src, w: meta.width, h: meta.height, sha256: sha256(buf), dominant: hex(stats.dominant) };
  ctx.log.push({ id: f.id, src, w: m.w, h: m.h, kb: kb(buf.length), level, recipes, weights: weights.map(({ whole, ...w }) => w) });
  return recordsOf(f, m, recipes);
}

async function runImport(ids, force) {
  const fact = readJson(FACT);
  const frames = fact.frames.filter((f) => f.kind === 'frame' && f.status === 'approved').map((f) => [f.id, f.file]);
  const ctx = {
    raw: rawRoot(),
    slugs: zhkSlugs(),
    force,
    frames: new Map(frames),
    covers: coverIds(),
    articles: articleIds(),
    cache: budgetCache(),
    warnings: [],
    log: [],
  };
  const all = fact.frames.filter((f) => f.status === 'approved' && !SKIP_KINDS.has(f.kind)).sort(byId);
  const unknown = ids.filter((id) => !all.some((f) => f.id === id));
  if (unknown.length) throw new Error(`[import] не приняты или неизвестны: ${unknown.join(', ')}`);
  const todo = ids.length ? all.filter((f) => ids.includes(f.id)) : all;
  const site = ids.length && existsSync(OUT) ? readJson(OUT) : {};
  for (const k of Object.keys(site)) if (todo.some((f) => f.id === masterId(k))) delete site[k];
  for (const recs of await pool(todo, 3, (f) => importFrame(f, ctx))) for (const [k, r] of recs) site[k] = r;
  ctx.cache.save(!ids.length); // частичный импорт не обрезает кеш до своих кадров
  if (fact.video?.status === 'approved') ctx.warnings.push('[video] V1 принят — запись V1 пишет encode-video.mjs');
  writeFileSync(OUT, await serialize(site));
  const same = await sameAsOf(fact);
  if (same.errors.length) throw new Error(same.errors.join('\n'));
  writeFileSync(SAME_AS, same.json);
  // журнал (media/**): ступени и веса; частичный импорт меняет только свои строки
  const log = new Map((existsSync(IMPORT_LOG) ? readJson(IMPORT_LOG) : []).map((l) => [l.id, l]));
  for (const l of ctx.log) log.set(l.id, l);
  const rows = [...log.values()].filter((l) => all.some((f) => f.id === l.id)).sort(byId);
  writeFileSync(IMPORT_LOG, `${JSON.stringify(rows, null, 2)}\n`);
  const soft = ctx.log.filter((l) => l.level !== 'd0' || Object.keys(l.recipes).length).sort(byId);
  const what = (l) =>
    [l.level !== 'd0' ? l.level : '', ...Object.entries(l.recipes).map(([s, r]) => `~${s} ${r}`)].filter(Boolean).join(', ');
  console.log(
    `[import] мастеров ${todo.length}, записей ${Object.keys(site).length}; шумоподавление: ${soft.map((l) => `${l.id} (${what(l)})`).join('; ') || '—'}`,
  );
  for (const w of ctx.warnings) console.warn(`  ⚠ ${w}`);
  return ctx.warnings.some((w) => w.startsWith('[budget]')) ? 1 : 0;
}

// ── --crops, --check, --budget ──

/** Байты мастера с проверкой sha256 один раз на файл (LFS-указатель вместо файла — понятная ошибка) */
function masterBytes(site, id, cache) {
  if (cache.has(id)) return cache.get(id);
  const r = site[id];
  const abs = join(SITE, r.src);
  if (!existsSync(abs)) throw new Error(`[media] ${id}: нет мастера ${r.src} (git lfs pull или placeholders.mjs)`);
  const buf = readFileSync(abs);
  if (r.sha256 && sha256(buf) !== r.sha256) throw new Error(`[media] ${id}: sha256 ${r.src} ≠ манифесту (LFS-указатель? git lfs pull)`);
  cache.set(id, buf);
  return buf;
}

/** Кадр в виде записи факта — из манифеста сайта (кропы — по ключам `{id}~…`) + паспорт (объёмы, cropFocus, небо) */
const frameFrom = (site, id, passport = {}) => ({
  ...site[id],
  id,
  volumes: passport.volumes,
  cropFocus: passport.cropFocus,
  cropZoom: passport.cropZoom,
  ogRetouch: passport.ogRetouch,
  importRetouch: passport.importRetouch,
  crops: Object.keys(site)
    .filter((k) => k.startsWith(`${id}~`))
    .map(suffixOf),
});
/** Паспорта кадров `media/manifest.json`: объёмы, фокусы и масштаб кропов, заливка OG, небо (исходная область) по id */
const passportsOf = (fact) =>
  new Map(
    fact.frames.map((f) => [
      f.id,
      {
        volumes: f.volumes,
        cropFocus: f.cropFocus,
        cropZoom: f.cropZoom,
        ogRetouch: f.ogRetouch,
        importRetouch: f.importRetouch,
        sameAs: f.sameAs,
      },
    ]),
  );
/** Бокс кропа по записям манифеста сайта (сдвиг — из имени файла) */
const recordBox = (site, id) => (s) => boxOfRecord(site[id], s, site[`${id}~${s}`]);

export async function runCrops() {
  if (!existsSync(OUT)) return 0;
  const site = readJson(OUT);
  const cache = new Map();
  const todo = Object.entries(site).filter(
    ([k, r]) => k.includes('~') && r.src.startsWith('.cache/media-crops/') && !existsSync(join(SITE, r.src)),
  );
  await pool(todo, 4, async ([key, r]) => {
    const m = site[masterId(key)];
    const b = boxOfRecord(m, suffixOf(key), r);
    if (b.w !== r.w || b.h !== r.h || b.x + b.w > m.w || b.y + b.h > m.h)
      throw new Error(`[crops] ${key}: бокс ${b.x},${b.y} ${b.w}×${b.h} ≠ записи ${r.w}×${r.h} в мастере ${m.w}×${m.h} — переимпорт`);
    atomic(join(SITE, r.src), await cutCrop(masterBytes(site, masterId(key), cache), b, `okoem-crop ${key}`, recipeOf(r.src)));
  });
  if (todo.length) console.log(`[crops] кропов ${todo.length} → .cache/media-crops/`);
  const dir = join(SITE, '.cache/media-crops');
  const used = Object.values(site)
    .map((r) => r.src)
    .filter((src) => src.startsWith('.cache/media-crops/'));
  const twins = existsSync(dir) ? cropTwins(readdirSync(dir), used) : [];
  for (const f of twins) rmSync(join(dir, f), { force: true });
  if (twins.length) console.log(`[crops] двойников прежних имён удалено ${twins.length}: ${twins.join(', ')}`);
  return 0;
}

async function runCheck() {
  const site = readJson(OUT);
  const fact = readJson(FACT);
  // V1 «rejected» после ретрая с решённым фолбэком (90 §90.11 п. 7) — не ошибка tier A
  const rejectedVideo = new Set(fact.video?.status === 'rejected' && fact.video.fallback ? [fact.video.id] : []);
  const passports = passportsOf(fact);
  const volumes = Object.fromEntries([...passports].map(([id, p]) => [id, p.volumes]));
  const ogRetouch = Object.fromEntries([...passports].map(([id, p]) => [id, p.ogRetouch]));
  const errors = checkManifest({
    site,
    shots: readJson(SHOTLIST),
    spent: fact._meta.spent,
    ceiling: fact._meta.ceiling,
    rejectedVideo,
    volumes,
    ogRetouch,
  });
  if ((await serialize(site)) !== readFileSync(OUT, 'utf8')) errors.push('[order] media-manifest.json не в каноническом виде — --import');
  const same = await sameAsOf(fact);
  errors.push(...same.errors);
  if (!existsSync(SAME_AS) || readFileSync(SAME_AS, 'utf8') !== same.json) errors.push('[same-as] same-as.json ≠ паспортам — --import');
  const cache = new Map();
  for (const id of Object.keys(site).filter((k) => !k.includes('~'))) {
    try {
      masterBytes(site, id, cache);
    } catch (e) {
      errors.push(e.message);
    }
    for (const [k, want] of recordsOf(frameFrom(site, id, passports.get(id)), site[id], recipesFrom(site, id)))
      if (JSON.stringify(sortManifest({ k: want })) !== JSON.stringify(sortManifest({ k: site[k] })))
        errors.push(`[crop] ${k}: запись ≠ боксу и мастеру`);
  }
  for (const e of errors) console.error(`  ✗ ${e}`);
  console.log(`[check] записей ${Object.keys(site).length}, ошибок ${errors.length}`);
  return errors.length ? 1 : 0;
}

async function runBudget(jsonOut) {
  const t0 = performance.now();
  const site = readJson(OUT);
  const masters = new Map();
  const cache = budgetCache();
  const covers = coverIds();
  const articles = articleIds();
  const ids = Object.keys(site).filter((k) => !k.includes('~'));
  const weigh = (id) =>
    weightsOf(masterBytes(site, id, masters), frameFrom(site, id), {
      boxOf: recordBox(site, id),
      cover: covers.has(id),
      article: articles.has(id),
      recipes: recipesFrom(site, id),
      cache,
    });
  const rows = (await pool(ids, 3, weigh)).flat().map(({ whole, ...r }) => r);
  cache.save();
  const [gate, lab, pending] = [rows.filter((r) => !isSoft(r)), rows.filter((r) => r.lab), rows.filter((r) => r.pending)];
  const over = gate.filter((r) => r.kb > r.limit);
  const labOver = lab.filter((r) => r.kb > r.limit);
  const pendingOver = pending.filter((r) => r.kb > r.limit);
  for (const r of over) console.error(`  ✗ ${r.key} ${r.place} ${r.width}w q${r.q}: ${r.kb} КБ > ${r.limit}`);
  for (const r of labOver) console.warn(`  ⚠ ${r.key} ${r.place} ${r.width}w q${r.q}: ${r.kb} КБ > ${r.limit} (ширина LH 412 @1,75)`);
  for (const r of pendingOver)
    console.warn(`  ⚠ ${r.key} ${r.place} ${r.width}w q${r.q}: ${r.kb} КБ > ${r.limit} (предел ждёт ${r.pending})`);
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(
    `[budget] замеров ${gate.length} (с IPTC +${IPTC_AVIF_BYTES} Б), сверх предела ${over.length}; lab ${lab.length} (тяжелее ${labOver.length}); ждут ядро ${pending.length} (тяжелее ${pendingOver.length}); кеш ${cache.hits}/${cache.hits + cache.misses}, ${secs} с; ближе всего:`,
  );
  for (const r of [...gate].sort((a, b) => b.kb / b.limit - a.kb / a.limit).slice(0, 6))
    console.log(`  · ${r.key} ${r.place} ${r.width}w: ${r.kb} / ${r.limit} КБ`);
  // --json для гейта img (qa, verify.mjs): `lab` и `pending` — предупреждения, гейт читает оба поля сам (просьба qa 10.11)
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(rows, null, 2)}\n`);
  return over.length ? 1 : 0;
}

async function main(argv) {
  const has = (f) => argv.includes(f);
  const json = has('--json') ? argv[argv.indexOf('--json') + 1] : null;
  const ids = argv.filter((a) => !a.startsWith('--') && a !== json);
  if (has('--import')) return runImport(ids, has('--force'));
  if (has('--crops')) return runCrops();
  if (has('--check')) return runCheck();
  if (has('--budget')) return runBudget(json);
  console.error('usage: import-media.mjs --import [id…] [--force] | --crops | --check | --budget [--json f]');
  return 2;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
