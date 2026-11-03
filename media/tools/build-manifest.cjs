// Сводный media/manifest.json (90 §90.12, §90.14, §90.15.6) из manifest-*.json групп, шот-листа и qa/ad-final.json.
// node build-manifest.cjs <balance_end>   (0 кр., без сети; w/h и sha256 — по факту файлов в media/raw/)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require(path.join(__dirname, 'node_modules/sharp'));

const ZONE = path.resolve(__dirname, '..');            // .wt/media/media
const ROOT = path.resolve(__dirname, '../../../..');   // realty-site
const SHOTLIST = path.join(ROOT, 'docs/spec/media-shotlist.json');
const BALANCE_START = 441.11;
const balanceEnd = Number(process.argv[2]);
if (!Number.isFinite(balanceEnd)) { console.error('usage: build-manifest.cjs <balance_end>'); process.exit(1); }

const r2 = (x) => Math.round(x * 100) / 100;
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const shot = read(SHOTLIST);
const byId = Object.fromEntries(shot.map((s) => [s.id, s]));
const ad = read(path.join(ZONE, 'qa/ad-final.json')).frames;

const groups = ['setup', 'vl', 'tz', 'oy', 'sl', 'sg', 'G'];
const src = {};
for (const g of groups) src[g] = read(path.join(ZONE, `manifest-${g}.json`));

// jobs — все задания всех групп, как записаны группами (+ group, tier)
const jobs = [];
for (const g of groups) for (const j of src[g].jobs || []) {
  jobs.push({ job_id: j.job_id ?? null, model: j.model, credits: Number(j.credits) || 0, at: j.at ?? null, result: j.result ?? null,
    id: j.id, tier: byId[j.id]?.tier ?? null, group: g, ...j,
    credits: Number(j.credits) || 0, tier: byId[j.id]?.tier ?? j.tier ?? null, group: g });
}
const jobsById = {};
for (const j of jobs) (jobsById[j.id] ||= []).push(j);

// frames групп
const zf = {};
for (const g of groups) {
  let fr = src[g].frames || [];
  if (!Array.isArray(fr)) fr = Object.entries(fr).map(([id, v]) => ({ id, ...v }));
  for (const f of fr) zf[f.id] = { ...f, group: g };
}

const FALLBACK = {
  'INT2': '«Отделка» — только INT1 с подписью варианта (§90.15.6)',
  'VIEW': 'вкладки «Вид» для этой стороны и полосы нет (D65), в T13 и ленте плиты нет (§90.15.6)',
  'BUILD': 'секция месяца — только полосы % (§90.15.6)',
  'V1': 'hero без видео (§90.15.6, §90.11 п. 7); решение Антона: тариф Plus / kling3_0 std / A/B minimax_h3 / без видео',
};
const fallbackFor = (id) => id === 'V1' ? FALLBACK.V1 : /-INT2$/.test(id) ? FALLBACK.INT2 : /-VIEW-/.test(id) ? FALLBACK.VIEW : /-BUILD-/.test(id) ? FALLBACK.BUILD : null;

const MISSING_STATE = {
  'tz-VIEW-forest-mid': ['rejected', '3 попытки (first + 2 ретрая) — дубли high: правка NB Pro не опускает камеру; ретраи 2/2 исчерпаны'],
  'tz-VIEW-yard-mid': ['cut', 'first — почти дубль high; ретрай урезан по §90.12 п. 3 (факт ≥ 270)'],
  'tz-VIEW-street-mid': ['cut', 'first дал нижнюю полосу (принят как street-low); ретрай урезан по §90.12 п. 2'],
  'oy-VIEW-yard-mid': ['cut', 'first — дубль high (overlay 2,67 px); ретрай урезан по §90.12 п. 3 (факт ≥ 270)'],
  'oy-VIEW-street-mid': ['cut', 'first — дубль high, retry 1 — другая улица и высота; ретрай 2 урезан по §90.12 п. 2'],
  'tz-BUILD-1': ['cut', 'не генерировался: урезан по §90.12 п. 4 (факт ≥ 270)'],
  'tz-INT2': ['not_generated', 'tier C: факт к началу C ≥ 230 — C не делали (§90.12)'],
  'oy-INT2': ['not_generated', 'tier C: факт к началу C ≥ 230 — C не делали (§90.12)'],
  'sl-INT2': ['not_generated', 'tier C: факт к началу C ≥ 230 — C не делали (§90.12)'],
  'V1': ['blocked', 'kling3_0 pro: «Requires plus plan or higher» на тарифе starter; задание не создано, 0 кр.'],
};

const PASSPORT_KINDS = new Set(['ext', 'aer', 'build', 'yard', 'th']);

(async () => {
  const frames = [];
  const missing = [];
  for (const s of shot) {
    const base = { id: s.id, zhk: s.zhk, kind: s.kind, tier: s.tier };
    if (s.id === 'V1') continue;
    if (s.kind === 'scene') {
      const sc = src.setup.scene;
      frames.push({ ...base, status: 'done', file: null, w: null, h: null, job_id: null,
        scene: { jutsu_project_id: sc.jutsu_project_id, url: sc.url, script: sc.script, cameras: sc.cameras, renders_dir: sc.renders_dir, result: sc.result },
        qa: { verdict: 'n/a', notes: 'не публикуется; рендер CAM_AER — REF_SCENE для vl-AER (manifest-setup.json, manifest-vl.json)' },
        alt: s.alt, caption: s.caption, focus: s.focus, horizonY: s.horizonY, crops: s.crops });
      continue;
    }
    const f = zf[s.id];
    if (!f || !f.file) {
      const [state, why] = MISSING_STATE[s.id] || ['missing', 'кадра нет'];
      const js = (jobsById[s.id] || []).filter((j) => j.job_id);
      missing.push({ ...base, state, reason: why, jobs: js.map((j) => j.job_id), fallback: fallbackFor(s.id) });
      if (state === 'rejected' || (state === 'cut' && js.length)) {
        const last = js[js.length - 1];
        frames.push({ ...base, status: 'rejected', file: last.file, w: null, h: null, job_id: last.job_id,
          qa: { verdict: 'rejected', notes: why, attempts: js.map((j) => ({ job_id: j.job_id, file: j.file, reason: j.reason || j.note || null })) },
          alt: s.alt, caption: s.caption, focus: s.focus, horizonY: s.horizonY, crops: s.crops });
      }
      continue;
    }
    const p = path.join(ROOT, f.file);
    const buf = fs.readFileSync(p);
    const meta = await sharp(buf).metadata();
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    const zq = typeof f.qa === 'object' && f.qa ? f.qa : { notes: f.qa ?? null };
    const zv = zq.verdict || f.status || 'approved';
    const zoneVerdict = zv === 'accepted' ? 'approved' : zv;
    const adv = ad[s.id];
    const verdict = adv ? adv[0] : zoneVerdict;
    const job = (jobsById[s.id] || []).find((j) => j.job_id && j.job_id === f.job_id);
    const factFocus = Array.isArray(f.focus) ? f.focus : null;
    const factH = typeof f.horizonY === 'number' ? f.horizonY : null;
    const retouch = [...(f.retouch || [])];
    if (s.id === 'sl-VIEW-yard-low') retouch.push({ step: retouch.length + 1, tool: 'tools/seam-stretch.cjs 1200 1300 1345', credits: 0,
      what: 'финальная приёмка АД: зеркальный шов view-fall (y 1306, 17 строк над ключом рамы) — полоса 1200–1300 растянута в 1200–1345 (lanczos3), строки ниже — под подоконником', file: 'media/raw/work/sl-VIEW-yard-low.seam.png', prev: 'media/raw/work/sl-VIEW-yard-low.preseam.png' });
    frames.push({
      ...base,
      status: verdict === 'rejected' ? 'rejected' : 'approved',
      file: f.file, orig: f.orig ?? null, w: meta.width, h: meta.height, sha256: sha,
      job_id: f.job_id ?? null, media_id: f.media_id ?? null, model: job?.model ?? (s.kind === 'board' ? 'local:sharp' : s.model),
      retries: f.retries ?? null,
      qa: {
        verdict,
        passport_check: PASSPORT_KINDS.has(s.kind) && verdict !== 'rejected' ? 'ok' : null,
        zone_verdict: zoneVerdict,
        checks: zq.checks ?? null,
        notes: zq.notes ?? null,
        remarks: zq.remarks ?? null,
        ad_final: adv ? { verdict: adv[0], note: adv[1], date: '2026-11-03' } : { verdict: zoneVerdict, note: 'без переделки — вердикт qa/tier-a.md', date: '2026-11-03' },
      },
      alt: s.alt, caption: s.caption,
      focus: factFocus ?? s.focus, horizonY: factH ?? s.horizonY,
      focus_plan: s.focus, horizonY_plan: s.horizonY, focus_source: factFocus || factH !== null ? 'fact' : 'plan',
      crops: s.crops, use: s.use,
      retouch,
      source: `manifest-${f.group}.json`,
    });
  }

  const v = zf.V1 || {};
  const vJobs = jobsById.V1 || [];
  const video = { id: 'V1', status: 'blocked', file: null, job_id: null, model: 'kling3_0', poster: 'vl-EXT',
    input: v.input ?? null, attempts: vJobs.map((j) => ({ at: j.at, status: j.status, params: j.params, reason: j.reason })),
    qa: v.qa ?? null, fallback: FALLBACK.V1, caption: byId.V1.caption, alt: byId.V1.alt };
  missing.push({ id: 'V1', zhk: 'vl', kind: 'video', tier: 'A', state: 'blocked', reason: MISSING_STATE.V1[1], jobs: [], fallback: FALLBACK.V1 });

  // сводки
  const sum = (arr) => r2(arr.reduce((a, j) => a + j.credits, 0));
  const by = (key) => { const o = {}; for (const j of jobs) { const k = j[key] ?? 'n/a'; o[k] = r2((o[k] || 0) + j.credits); } return o; };
  const jobsCredits = sum(jobs);
  const spent = r2(BALANCE_START - balanceEnd);
  const approved = frames.filter((f) => f.status === 'approved');
  const count = (pred) => approved.filter(pred).length;
  const tierA = shot.filter((s) => s.tier === 'A').map((s) => s.id);
  const notAcceptedA = tierA.filter((id) => !frames.find((f) => f.id === id && (f.status === 'approved' || f.status === 'done')));

  const manifest = {
    _meta: {
      zone: 'media', date: '2026-11-03', built_by: 'финальная приёмка АД (tools/build-manifest.cjs)',
      balance_start: BALANCE_START, balance_end: balanceEnd, spent, ceiling: 290, floor_balance: 151.11,
      left_to_ceiling: r2(290 - spent),
      folder_id: src.setup.higgsfield.folder_id, project_id: src.setup.higgsfield.project_id,
      workspace_id: src.setup.higgsfield.workspace_id, plan: src.setup.higgsfield.plan, use_unlim: false,
      jobs_credits: jobsCredits, unattributed_credits: r2(spent - jobsCredits),
      unattributed_note: '1,75 кр. списаны до старта зоны, не этой зоной (manifest-setup.json balances.before_session_note); в факте от базы 441,11 учтены',
      spent_by_tier: by('tier'), spent_by_model: by('model'), spent_by_group: by('group'),
      counts: {
        shotlist: shot.length, frames_approved: approved.length,
        frames_approved_publishable: count((f) => !['board', 'frame'].includes(f.kind)),
        boards: count((f) => f.kind === 'board'), frames_composite: count((f) => f.kind === 'frame'),
        by_tier: { A: count((f) => f.tier === 'A'), B: count((f) => f.tier === 'B'), C: count((f) => f.tier === 'C') },
        rejected_positions: frames.filter((f) => f.status === 'rejected').length, missing: missing.length,
        tier_A_not_accepted: notAcceptedA,
      },
      focus_rule: 'focus/horizonY — факт группы (90 §90.17 п. 2: «фактические»), если замерен; иначе — шот-лист. План — focus_plan/horizonY_plan. alt, caption, crops, use — из шот-листа',
      sources: groups.map((g) => `media/manifest-${g}.json`).concat(['docs/spec/media-shotlist.json', 'media/qa/tier-a.md', 'media/qa/ad-final.json']),
      raw_dir: 'media/raw/ (вне git)',
      scene: { id: 'vl-SCENE', jutsu_project_id: src.setup.scene.jutsu_project_id, credits: 0 },
    },
    jobs,
    frames,
    video,
    missing,
  };
  fs.writeFileSync(path.join(ZONE, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  console.log('manifest.json', { frames: frames.length, approved: approved.length, missing: missing.length, jobs: jobs.length, jobsCredits, spent, notAcceptedA });
})();
