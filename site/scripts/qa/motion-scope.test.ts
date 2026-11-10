import { describe, expect, it } from 'vitest';
import { MAX_FRAMES, motionScope, videoAssets } from './motion-scope.mjs';

/** Страница: body с классом, main с hero и телом */
const page = (body: string, { show = true, hero = '<section class="hero"><h1>Окоём</h1></section>' } = {}) =>
  `<html><body class="${show ? 'page--show' : 'page--ui'}"><header class="site-header"><a>x</a></header><main id="main">${hero}${body}</main><footer class="ftr"><p>f</p></footer></body></html>`;
const scope = (html: string, t = 'T01') => motionScope('/', html, { t }).map((e) => e.replace(/^\[[\w-]+\] \/:? /, ''));

describe('[motion-scope]: где можно (40 §40.6.3)', () => {
  it('витрина: up*, frame с одним img, draw в up — чисто', () => {
    const html = page(
      '<section><header data-reveal="up"><h2>Проекты</h2><svg><rect data-reveal="draw"/></svg></header><ul><li data-reveal="up-1">1</li></ul>' +
        '<div class="zhk-card__frame" data-reveal="frame"><picture><img src="a.avif" alt=""></picture></div></section>',
    );
    expect(scope(html)).toEqual([]);
  });
  it('не витрина: reveal — ошибка; на T08, T11, T24 — только draw', () => {
    const html = page('<section><div data-reveal="up">1</div><svg><rect data-reveal="draw"/></svg></section>', { show: false });
    expect(scope(html, 'T13')).toEqual([
      '<div[data-reveal=up]>: reveal — только витрины (.page--show)',
      '<rect[data-reveal=draw]>: draw — только витрины (.page--show) и T08, T11, T24',
    ]);
    expect(scope(html, 'T08')).toEqual(['<div[data-reveal=up]>: reveal — только витрины (.page--show)']);
  });
  it('запрещено на и внутри: hero, h1, [data-price], form, table, dialog, [popover], шапка, футер; абзацы', () => {
    const html = page(
      '<section><h2 data-reveal="up">ok</h2><p data-reveal="up">абзац</p><b data-price="1" data-reveal="up">1</b>' +
        '<form><div data-reveal="up">f</div></form><table><tr><td data-reveal="up">t</td></tr></table>' +
        '<dialog id="lead"><div data-reveal="up">d</div></dialog><div popover><i data-reveal="up">p</i></div>' +
        '<div data-disclaimer="zhk" data-reveal="up">d</div><section data-ad="mortgage"><i data-reveal="up">a</i></section></section>',
      { hero: '<section class="hero"><h1>Окоём</h1><div data-reveal="up">в hero</div></section>' },
    ).replace('<a>x</a>', '<a data-reveal="up">x</a>');
    expect(scope(html)).toEqual([
      '<a[data-reveal=up]>: на или внутри шапка',
      '<div[data-reveal=up]>: в hero (первая section в main)',
      '<p[data-reveal=up]>: абзацы не раскрываются (40 §40.6.3)',
      '<b[data-reveal=up]>: на или внутри [data-price]',
      '<div[data-reveal=up]>: на или внутри form',
      '<td[data-reveal=up]>: на или внутри table',
      '<div[data-reveal=up]>: на или внутри dialog',
      '<i[data-reveal=up]>: на или внутри [popover]',
      '<div[data-reveal=up]>: на или внутри [data-disclaimer]',
      '<i[data-reveal=up]>: на или внутри [data-ad]',
    ]);
  });
  it('reveal вокруг LCP-кандидата (h1, [data-lcp]) — ошибка', () => {
    const html = page('<section data-reveal="up"><figure><img data-lcp src="a" alt=""></figure></section>', { hero: '' });
    expect(scope(html)).toEqual([
      '<section[data-reveal=up]>: в hero (первая section в main)',
      '<section[data-reveal=up]>: внутри LCP-кандидат <img> (40 §40.4 п. 3)',
    ]);
  });
  it('вложение — только draw в up*; frame — ровно один img и не больше 6', () => {
    const html = page(
      '<section><div data-reveal="up"><p><span data-reveal="up-1">x</span></p></div>' +
        '<div data-reveal="frame"><img src="a" alt=""><img src="b" alt=""></div><div data-reveal="frame"><svg></svg></div></section>',
    );
    expect(scope(html)).toEqual([
      '<span[data-reveal=up-1]>: вложен в <div[data-reveal=up]> — можно только draw в up*',
      '<div[data-reveal=frame]>: frame — ровно один img (их 2)',
      '<div[data-reveal=frame]>: frame — ровно один img (их 0)',
    ]);
    const many = Array.from({ length: MAX_FRAMES + 1 }, () => '<div data-reveal="frame"><img src="a" alt=""></div>').join('');
    expect(scope(page(`<section>${many}</section>`))).toEqual([`frame × ${MAX_FRAMES + 1} > ${MAX_FRAMES}`]);
  });
});

describe('[motion-scope]: видео V1 (40 §40.9.1) и [lcp]', () => {
  const ok =
    '<hero-video class="hero__media" data-load="idle"><picture><img data-lcp src="a" alt=""></picture>' +
    '<video class="hero__video" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video>' +
    '<template><source src="/video/v1.0a1b2c3d.av1-1080.mp4" type="video/mp4"></template>' +
    '<button type="button" class="hero__vbtn" aria-pressed="false" hidden>▶</button></hero-video>';
  it('разметка канона на T01 — чисто', () => {
    expect(scope(page('', { hero: `<section class="hero">${ok}<h1>x</h1></section>` }))).toEqual([]);
  });
  it('не T01, атрибуты, src/poster/autoplay, source вне template, кнопка без hidden и aria-pressed', () => {
    const bad = ok
      .replace('preload="none"', 'preload="auto" poster="/p.jpg" autoplay')
      .replace(' muted', '')
      .replace('<template><source src="/video/v1.0a1b2c3d.av1-1080.mp4" type="video/mp4"></template>', '<source src="/v.mp4">')
      .replace(' aria-pressed="false" hidden', '');
    expect(scope(page('', { hero: `<section class="hero">${bad}<h1>x</h1></section>` }), 'T03')).toEqual([
      '<video.hero__video>: <video> — только T01 (V1, 40 §40.9)',
      '<video.hero__video>: preload="auto" ≠ none',
      '<video.hero__video>: нет muted',
      '<video.hero__video>: poster запрещён (источники — в <template>)',
      '<video.hero__video>: autoplay запрещён (источники — в <template>)',
      '<source src="/v.mp4">: источник видео — только внутри <template>',
      '<button.hero__vbtn>: кнопка видео без hidden (показывает остров)',
      '<button.hero__vbtn>: кнопка видео без aria-pressed',
    ]);
    expect(scope(page('<section><video preload="none" muted playsinline aria-hidden="true"></video></section>'))).toEqual([
      '<video>: <video> вне <hero-video>',
    ]);
  });
  it('[lcp]: loading="lazy" у [data-lcp]', () => {
    expect(scope(page('<section><img data-lcp loading="lazy" src="a" alt=""></section>'))).toEqual([
      '<img>: loading="lazy" у LCP (30 §30.18)',
    ]);
  });
});

describe('[video-assets] (40 §40.12 п. 8)', () => {
  const rec = {
    av1: '/video/v1.aaaaaaaa.av1-1080.mp4',
    h264: '/video/v1.bbbbbbbb.h264-1080.mp4',
    bytes: { av1: 800_000, h264: 1_400_000 },
  };
  const size = (p: string) => (p.includes('av1') ? 800_000 : p.includes('h264') ? 1_400_000 : null);
  const qa = { seam: { av1: { ssim: 0.985, dE00: 1.6 }, h264: { ssim: 0.983, dE00: 1.8 } }, review: { facade: 'ok', loop: 'ok' } };
  it('запись, оба файла, шов и приёмка — чисто', () => {
    expect(videoAssets({ record: rec, files: [rec.av1, rec.h264], size, qa }).errors).toEqual([]);
  });
  it('без записи — файлы /video/ лишние; без файлов и записи — фолбэк', () => {
    expect(videoAssets({ record: null, files: ['/video/x.mp4'], size, qa: null }).errors).toEqual([
      '[video-assets] /video/x.mp4: файл видео без записи V1 в media-manifest',
    ]);
    expect(videoAssets({ record: null, files: [], size, qa: null })).toMatchObject({ errors: [] });
  });
  it('нет файла, сверх бюджета, bytes ≠, шов ниже порога у одного файла, нет приёмки', () => {
    const big = (p: string) => (p.includes('av1') ? 1_000_000 : null);
    const r = videoAssets({
      record: rec,
      files: [rec.av1],
      size: big,
      qa: { seam: { av1: { ssim: 0.97, dE00: 2.4 } }, review: { facade: 'ok', loop: 'redo' } },
    }).errors;
    expect(r).toEqual([
      '[video-assets] V1 av1: 0.95 МБ > 0.9 (40 §40.9.4)',
      '[video-assets] V1 av1: bytes в манифесте 800000 ≠ файл 1000000',
      '[video-assets] V1 av1: шов SSIM 0.97 < 0.98 (40 §40.9.6)',
      '[video-assets] V1 av1: шов ΔE00 2.4 > 2 (40 §40.9.6)',
      '[video-assets] V1 h264: /video/v1.bbbbbbbb.h264-1080.mp4 нет в сборке',
      '[video-assets] V1 h264: нет шва в media/qa/v1.json',
      '[video-assets] V1: приёмка арт-директора не записана (review.facade/loop = "ok", сейчас {"facade":"ok","loop":"redo"})',
    ]);
    expect(videoAssets({ record: { av1: rec.av1 }, files: [rec.av1], size, qa: null }).errors).toEqual([
      '[video-assets] V1: нет поля h264 (оба файла — D39)',
      '[video-assets] V1: нет media/qa/v1.json (шов и приёмка, 40 §40.9.6)',
    ]);
  });
});
