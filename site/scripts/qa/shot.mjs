#!/usr/bin/env node
// Скриншот-матрица (SPEC §6.7; порт qa/shot.mjs «Сажени» 🔧): эталоны × ширины, полные страницы. usage:
//   node scripts/qa/shot.mjs <base> <outdir> [--widths 360,390,1024,1440] [--viewport] [--selector css] [--engine webkit]
//                            [T01 T08:free /url …]
//   · без аргументов — все эталоны templates.json; страница с 404 (pending) — пропуск;
//   · --viewport — только первый экран; --selector — снимок элемента (verify shots: B14 на T01 — ревью r1 mobile P2-11,
//     сегмент «Показ · Звонок · Ипотека» в Chromium); --engine webkit — WebKit, телефон как iPhone 15 Pro, файл -webkit;
//   · --forced — forced-colors: active + тёмная схема (ревью plans r1 design: стены и плашки планов, генплана, локации);
//   · страница целиком — без фиксированных слоев (бар, cookie, превью впечатались бы посреди страницы — ревью qa r2
//     P2-23) плюс отдельный кадр первого экрана как есть (<key>@<w>-1e.png);
//   · вывод: <outdir>/<key>@<w>.png (+ -1e.png) + <outdir>/shots.json (вход qa/sheet.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURES, isFixture } from '../../e2e/fixture-data.ts';
import { context, engineOf, launch } from './cli.mjs';
import { loadTemplates, selectTemplates } from './templates.mjs';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i < 0 ? def : argv.splice(i, 2)[1];
};
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 && !!argv.splice(i, 1);
};
const widths = opt('--widths', '360,390,1024,1440').split(',').map(Number);
const selector = opt('--selector');
const viewportOnly = flag('--viewport');
const forced = flag('--forced');
const engine = engineOf(opt('--engine'));
const [base, out = 'dist-report/shots', ...rest] = argv;
if (!base) {
  console.error('usage: node scripts/qa/shot.mjs <base> <outdir> [--widths …] [--viewport] [--selector css] [T01 /url …]');
  process.exit(2);
}
const all = loadTemplates();
const items = rest.length
  ? rest.flatMap((a) =>
      a.startsWith('/') ? [all.find((e) => e.url === a) ?? { key: a.replace(/\//g, '_') || '_', url: a }] : selectTemplates(all, [a]),
    )
  : all;
/** Высота окна: телефоны — 800/844, планшет и десктоп — 900 */
const heightOf = (w) => (w < 390 ? 800 : w < 768 ? 844 : 900);

mkdirSync(out, { recursive: true });
const browser = await launch(engine);
const shots = [];
try {
  for (const w of widths) {
    // < 768 — телефон (isMobile, touch; WebKit — UA и DPR iPhone 15 Pro), DPR 1 у Chromium (qa/cli.mjs context)
    const ctx = await context(browser, w, heightOf(w), {
      // стиль снимка (content-visibility ниже) инлайном — CSP страниц его режет (просьба catalog r2 design)
      bypassCSP: true,
      ...(forced ? { forcedColors: /** @type {const} */ ('active'), colorScheme: /** @type {const} */ ('dark') } : {}),
    });
    for (const it of items) {
      const page = await ctx.newPage();
      // fixture эталона (T29 — cmp-2, fav-2): localStorage до первой загрузки (e2e/fixture-data.ts); прочие — с пустым
      // хранилищем (контекст общий на ширину — фикстура не должна протечь в следующие эталоны)
      await page.addInitScript(
        (local) => {
          localStorage.clear();
          for (const [k, v] of Object.entries(local)) localStorage.setItem(k, JSON.stringify(v));
        },
        it.fixture && isFixture(it.fixture) ? FIXTURES[it.fixture].local : {},
      );
      const res = await page.goto(base + it.url, { waitUntil: 'load' });
      const status = res?.status() ?? 0;
      if (status >= 400 && it.url !== '/404.html') {
        shots.push({ key: it.key, url: it.url, w, status, file: null });
        console.log(`– ${w} ${it.key} ${it.url}  ${status} — пропуск`);
        await page.close();
        continue;
      }
      // прогон до низа: lazy-картинки, content-visibility, reveal
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 40));
        }
        scrollTo(0, 0);
      });
      await page.waitForTimeout(300);
      const stem = `${it.key.replace(/[:/]/g, '-')}@${w}${forced ? '-forced' : ''}${engine === 'webkit' ? '-webkit' : ''}`;
      const file = `${stem}.png`;
      let first = null;
      if (selector) {
        const el = page.locator(selector).first();
        if (!(await el.count())) {
          shots.push({ key: it.key, url: it.url, w, status: 'нет элемента', file: null });
          console.log(`– ${w} ${it.key} ${it.url}  нет ${selector} — пропуск`);
          await page.close();
          continue;
        }
        // блок без фиксированных и липких слоёв вне него (бар над формой B14 — ревью r1 mobile P2-1; шапка sticky
        // в WebKit ложилась на верх блока) и без отложенной отрисовки
        await page.evaluate((sel) => {
          const own = document.querySelector(sel);
          for (const x of document.querySelectorAll('body *'))
            if (/^(fixed|sticky)$/.test(getComputedStyle(x).position) && !own?.contains(x) && !x.contains(own))
              /** @type {HTMLElement} */ (x).style.setProperty('visibility', 'hidden', 'important');
        }, selector);
        await page.addStyleTag({ content: '*{content-visibility:visible!important}' });
        await el.screenshot({ path: join(out, file) });
      } else if (viewportOnly) await page.screenshot({ path: join(out, file) });
      else {
        // 1Э — как видит человек (шапка, бар, cookie); затем страница целиком без фиксированных слоёв
        first = `${stem}-1e.png`;
        await page.screenshot({ path: join(out, first) });
        await page.evaluate(() => {
          for (const el of document.querySelectorAll('body *'))
            if (getComputedStyle(el).position === 'fixed')
              /** @type {HTMLElement} */ (el).style.setProperty('visibility', 'hidden', 'important');
        });
        // блоки ниже сгиба с content-visibility: auto после scrollTo(0, 0) снова не рисуются — fullPage давал пустоты
        // на месте выдачи, подборок, B19 (контактный лист — вход ревью дизайна; просьба catalog r2 design)
        await page.addStyleTag({ content: '*{content-visibility:visible!important}' });
        await page.waitForTimeout(200);
        await page.screenshot({ path: join(out, file), fullPage: true });
      }
      shots.push({ key: it.key, url: it.url, w, status, file, first });
      console.log(`✓ ${w} ${it.key} ${it.url}  → ${file}`);
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
writeFileSync(join(out, 'shots.json'), JSON.stringify({ base, widths, shots }, null, 2));
console.log(`снимков: ${shots.filter((s) => s.file).length}, пропущено: ${shots.filter((s) => !s.file).length} → ${out}`);
