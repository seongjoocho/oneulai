#!/usr/bin/env node
// 오늘의AI (OneulAI) 수집기 — 인증 0 · 의존성 0 (Node 18+ / ESM)
//
//   node collector/collect.mjs                 # app/data/feed.json + prev_snapshot.json 갱신
//   node collector/collect.mjs --out=x.json    # 경로 바꾸기
//   node collector/collect.mjs --no-snapshot   # 스냅샷 파일 쓰지 않음 (미리보기)
//
// 소스 (전부 무료·공개 API, 실패한 소스는 직전 feed 값 유지)
//   1) https://openrouter.ai/api/v1/models           — 모델·가격·벤치마크 (핵심 단일 소스)
//   2) https://hacker-news.firebaseio.com/v0/…       — topstories 70건 중 AI 키워드 필터
//   3) https://huggingface.co/api/daily_papers       — Daily Papers upvote 상위 5건
//   4) https://lobste.rs/hottest.json                — AI 관련 상위 3건
//   5) app/data/prev_snapshot.json                   — 직전 가격 스냅샷과 비교해 가격 인하·신모델 감지 (추가 호출 0)
//
// v0.3 미디어 소스 (전부 무료·무키)
//   6) https://ai-gateway.vercel.sh/v1/models        — 그림·영상·음성 모델 가격·기능
//   7) https://artificialanalysis.ai/{image,video}/leaderboard/… — 그림·영상 Elo 순위 + 가격 표
//   8) https://datasets-server.huggingface.co/rows   — LMArena 리더보드(HF) 사람 투표 Elo
//   9) Anthropic · OpenAI · Google 지원국 공식 페이지 — 지원국 목록(30일 지나면 앱에서 자동 '공식 확인 필요')
//  10) app/data/assistants.json                      — 개인비서 AI 정적 큐레이션(공식 확인분만)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseModelList, normalizeModel, buildRankings, buildSnapshot, diffSnapshots, buildPick,
  hasAnyBenchmark, filterHnStories, selectHfPapers, filterLobsters, selectIssues, ISSUE_LIMITS,
  parseGatewayModels, normalizeGatewayImage, normalizeGatewayVideo, normalizeGatewaySpeech,
  parseAaLeaderboard, parseLmarenaRows, buildImageCategory, buildVideoCategory, buildVoiceCategory,
  AA_BOARDS, LMARENA_CONFIGS,
} from './parsers.mjs';
import { REGION_PROVIDERS, buildRegionEntry } from './regions.mjs';
import { AI_TIPS } from './tips.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const OUT_PATH = path.resolve(ROOT, String(args.out || 'app/data/feed.json'));
const SNAP_PATH = path.resolve(ROOT, String(args.snapshot || 'app/data/prev_snapshot.json'));
const WRITE_SNAPSHOT = !args['no-snapshot'];
const NOW_MS = args.now ? Date.parse(String(args.now)) : Date.now();
const NOW_ISO_KST = new Date(NOW_MS + 9 * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, '+09:00');
const DATE_KST = NOW_ISO_KST.slice(0, 10);

const UA = 'oneulai-collector/0.1 (https://github.com/seongjoocho/oneulai)';
const log = (...a) => console.log(`[${new Date(NOW_MS + 9 * 3600 * 1000).toISOString().slice(11, 19)} KST]`, ...a);

async function fetchWithTimeout(url, { timeoutMs = 15000, headers = {} } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: '*/*', ...headers } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}
async function fetchJson(url, { timeoutMs = 15000, retries = 1, headers } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetchWithTimeout(url, { timeoutMs, headers });
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (i < retries) await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw lastErr;
}
async function fetchText(url, { timeoutMs = 25000, retries = 1, headers } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetchWithTimeout(url, { timeoutMs, headers: { Accept: 'text/html,application/xhtml+xml', ...headers } });
      return await res.text();
    } catch (e) {
      lastErr = e;
      if (i < retries) await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw lastErr;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      try { out[i] = await fn(items[i], i); } catch { out[i] = null; }
    }
  });
  await Promise.all(workers);
  return out;
}

async function readJsonSafe(p) {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { return null; }
}

async function main() {
  const t0 = Date.now();
  const prevSnapshot = await readJsonSafe(SNAP_PATH);
  const prevFeed = await readJsonSafe(OUT_PATH);
  const prevIssues = Array.isArray(prevFeed?.issues) ? prevFeed.issues : [];
  log(`시작 — output ${path.relative(ROOT, OUT_PATH)} · prev snapshot ${prevSnapshot ? prevSnapshot.asOf : '없음(첫 수집)'}`);

  /* 1) OpenRouter models — 핵심 소스 (실패 시 중단) */
  const sources = [];
  const orStart = Date.now();
  let rawModels = null;
  try {
    const json = await fetchJson('https://openrouter.ai/api/v1/models', { timeoutMs: 25000, retries: 2 });
    rawModels = parseModelList(json);
    sources.push({ id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1/models', ok: true, ms: Date.now() - orStart, count: rawModels.length });
    log(`OpenRouter ✓ ${rawModels.length}개 모델 (${Date.now() - orStart}ms)`);
  } catch (e) {
    sources.push({ id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1/models', ok: false, ms: Date.now() - orStart, count: 0, error: String(e.message || e) });
    log(`OpenRouter ✗ ${e.message || e}`);
    throw new Error('핵심 소스(OpenRouter)를 받지 못해 수집을 중단합니다 — 직전 feed.json 유지');
  }

  const models = rawModels.map((r) => normalizeModel(r, { nowMs: NOW_MS }));
  const byId = new Map(models.map((m) => [m.id, m]));
  const rankings = buildRankings(models);
  const changes = diffSnapshots(models, prevSnapshot, { nowMs: NOW_MS });
  const pick = buildPick(models, rankings, changes, prevSnapshot ? { top: prevSnapshot.top } : null, { dateKst: DATE_KST });

  /* 1-b) 달러→원 환율 (표시용 직관 단가 — 실패해도 수집은 계속) */
  let fx = null;
  const fxStart = Date.now();
  try {
    const j = await fetchJson('https://api.frankfurter.app/latest?from=USD&to=KRW', { timeoutMs: 8000, retries: 1 });
    const krw = Number(j?.rates?.KRW);
    if (Number.isFinite(krw) && krw > 0) {
      fx = { usdKrw: Math.round(krw * 100) / 100, date: j.date || null, source: 'frankfurter.app (ECB reference rate)' };
      sources.push({ id: 'fx', name: 'USD/KRW 환율', url: 'https://api.frankfurter.app/latest?from=USD&to=KRW', ok: true, ms: Date.now() - fxStart, count: 1 });
      log(`환율 ✓ 1 USD = ${fx.usdKrw} KRW (기준 ${fx.date}) (${Date.now() - fxStart}ms)`);
    } else throw new Error('KRW 없음');
  } catch (e) {
    sources.push({ id: 'fx', name: 'USD/KRW 환율', url: 'https://api.frankfurter.app/latest?from=USD&to=KRW', ok: false, ms: Date.now() - fxStart, count: 0, error: String(e.message || e) });
    log(`환율 ✗ ${e.message || e} — 원화 환산 없이 달러만 표시`);
  }

  /* 2) Hacker News topstories → AI 필터 */
  let hn = [];
  const hnStart = Date.now();
  try {
    const ids = await fetchJson('https://hacker-news.firebaseio.com/v0/topstories.json', { timeoutMs: 12000, retries: 1 });
    const topIds = (Array.isArray(ids) ? ids : []).slice(0, 70);
    const items = await mapLimit(topIds, 6, (id) => fetchJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { timeoutMs: 9000, retries: 0 }));
    const ai = filterHnStories(items.filter(Boolean)).sort((a, b) => (b.score || 0) - (a.score || 0));
    hn = ai.slice(0, ISSUE_LIMITS.hn);
    sources.push({ id: 'hn', name: 'Hacker News', url: 'https://news.ycombinator.com/', ok: true, ms: Date.now() - hnStart, count: hn.length, scanned: topIds.length });
    log(`Hacker News ✓ top ${topIds.length}건 스캔 → AI ${ai.length}건 중 ${hn.length}건 사용 (${Date.now() - hnStart}ms)`);
  } catch (e) {
    sources.push({ id: 'hn', name: 'Hacker News', url: 'https://news.ycombinator.com/', ok: false, ms: Date.now() - hnStart, count: 0, error: String(e.message || e) });
    log(`Hacker News ✗ ${e.message || e} — 직전 피드 값 유지`);
  }

  /* 3) Hugging Face Daily Papers */
  let hf = [];
  const hfStart = Date.now();
  try {
    const papers = await fetchJson('https://huggingface.co/api/daily_papers?limit=20', { timeoutMs: 12000, retries: 1 });
    hf = selectHfPapers(Array.isArray(papers) ? papers : [], ISSUE_LIMITS.hf);
    sources.push({ id: 'hf', name: 'Hugging Face Daily Papers', url: 'https://huggingface.co/papers', ok: true, ms: Date.now() - hfStart, count: hf.length });
    log(`HF Daily Papers ✓ ${hf.length}건 (top upvote ${hf[0]?.points ?? 0}) (${Date.now() - hfStart}ms)`);
  } catch (e) {
    sources.push({ id: 'hf', name: 'Hugging Face Daily Papers', url: 'https://huggingface.co/papers', ok: false, ms: Date.now() - hfStart, count: 0, error: String(e.message || e) });
    log(`HF Daily Papers ✗ ${e.message || e} — 직전 피드 값 유지`);
  }

  /* 4) Lobsters hottest → AI 필터 */
  let lobsters = [];
  const lobStart = Date.now();
  try {
    const hot = await fetchJson('https://lobste.rs/hottest.json', { timeoutMs: 12000, retries: 1 });
    const ai = filterLobsters(Array.isArray(hot) ? hot : []).sort((a, b) => (b.score || 0) - (a.score || 0));
    lobsters = ai.slice(0, ISSUE_LIMITS.lobsters);
    sources.push({ id: 'lobsters', name: 'Lobsters', url: 'https://lobste.rs/', ok: true, ms: Date.now() - lobStart, count: lobsters.length, scanned: Array.isArray(hot) ? hot.length : 0 });
    log(`Lobsters ✓ ${lobsters.length}건 (${Date.now() - lobStart}ms)`);
  } catch (e) {
    sources.push({ id: 'lobsters', name: 'Lobsters', url: 'https://lobste.rs/', ok: false, ms: Date.now() - lobStart, count: 0, error: String(e.message || e) });
    log(`Lobsters ✗ ${e.message || e} — 직전 피드 값 유지`);
  }

  /* 6) Vercel AI Gateway — 그림·영상·음성 모델·가격 (무키 공개) */
  let gwImages = [];
  let gwVideos = [];
  let gwSpeech = [];
  const gwStart = Date.now();
  try {
    const j = await fetchJson('https://ai-gateway.vercel.sh/v1/models', { timeoutMs: 25000, retries: 1 });
    const all = parseGatewayModels(j);
    gwImages = all.filter((m) => m.type === 'image').map(normalizeGatewayImage);
    gwVideos = all.filter((m) => m.type === 'video').map(normalizeGatewayVideo);
    gwSpeech = all.filter((m) => m.type === 'speech').map(normalizeGatewaySpeech).filter(Boolean);
    sources.push({ id: 'vercel_gateway', name: 'Vercel AI Gateway', url: 'https://ai-gateway.vercel.sh/v1/models', ok: true, ms: Date.now() - gwStart, count: all.length, detail: `image ${gwImages.length} · video ${gwVideos.length} · speech ${gwSpeech.length}` });
    log(`Vercel AI Gateway ✓ ${all.length}개 (image ${gwImages.length} · video ${gwVideos.length} · speech ${gwSpeech.length}) (${Date.now() - gwStart}ms)`);
  } catch (e) {
    sources.push({ id: 'vercel_gateway', name: 'Vercel AI Gateway', url: 'https://ai-gateway.vercel.sh/v1/models', ok: false, ms: Date.now() - gwStart, count: 0, error: String(e.message || e) });
    log(`Vercel AI Gateway ✗ ${e.message || e} — 직전 피드 값 유지`);
  }

  /* 7) Artificial Analysis 리더보드 HTML 표 5종 (그림 2 · 영상 3) */
  async function safeBoard(key, pathName) {
    const t = Date.now();
    try {
      const html = await fetchText(`https://artificialanalysis.ai/${pathName}`, { timeoutMs: 30000, retries: 1 });
      const rows = parseAaLeaderboard(html);
      log(`Artificial Analysis · ${key} ✓ ${rows.length}행 (${Date.now() - t}ms)`);
      return { ok: true, rows, ms: Date.now() - t };
    } catch (e) {
      log(`Artificial Analysis · ${key} ✗ ${e.message || e} — 직전 피드 값 유지`);
      return { ok: false, rows: [], ms: Date.now() - t, error: String(e.message || e) };
    }
  }
  const aaImageMain = await safeBoard('image/text-to-image', 'image/leaderboard/text-to-image');
  const aaImageEdit = await safeBoard('image/editing', 'image/leaderboard/editing');
  const aaVideoMain = await safeBoard('video/text-to-video', 'video/leaderboard/text-to-video');
  const aaVideoI2v = await safeBoard('video/image-to-video', 'video/leaderboard/image-to-video');
  const aaVideoEdit = await safeBoard('video/video-editing', 'video/leaderboard/video-editing');
  sources.push({ id: 'aa_image', name: 'Artificial Analysis · 그림 리더보드', url: AA_BOARDS.image, ok: aaImageMain.ok, ms: aaImageMain.ms + aaImageEdit.ms, count: aaImageMain.rows.length + aaImageEdit.rows.length, error: aaImageMain.ok ? undefined : aaImageMain.error });
  sources.push({ id: 'aa_video', name: 'Artificial Analysis · 영상 리더보드', url: AA_BOARDS.video, ok: aaVideoMain.ok, ms: aaVideoMain.ms + aaVideoI2v.ms + aaVideoEdit.ms, count: aaVideoMain.rows.length + aaVideoI2v.rows.length + aaVideoEdit.rows.length, error: aaVideoMain.ok ? undefined : aaVideoMain.error });

  /* 8) LMArena 리더보드 데이터셋 (HF datasets-server) — config 5종 overall 상위 100행 */
  async function safeLm(config) {
    try {
      const url = `https://datasets-server.huggingface.co/rows?dataset=lmarena-ai%2Fleaderboard-dataset&config=${config}&split=latest&offset=0&length=100`;
      const j = await fetchJson(url, { timeoutMs: 20000, retries: 1 });
      const rows = parseLmarenaRows(j, { category: 'overall' });
      log(`LMArena HF · ${config} ✓ ${rows.length}행 (overall)`);
      return rows;
    } catch (e) {
      log(`LMArena HF · ${config} ✗ ${e.message || e} — 투표 순위 없이 표시`);
      return [];
    }
  }
  const lmStart = Date.now();
  const lmImage = await safeLm(LMARENA_CONFIGS.image);
  const lmImageEdit = await safeLm(LMARENA_CONFIGS.imageEdit);
  const lmVideo = await safeLm(LMARENA_CONFIGS.video);
  const lmVideoI2v = await safeLm(LMARENA_CONFIGS.videoI2v);
  const lmVideoEdit = await safeLm(LMARENA_CONFIGS.videoEdit);
  const lmCount = lmImage.length + lmImageEdit.length + lmVideo.length + lmVideoI2v.length + lmVideoEdit.length;
  sources.push({ id: 'lmarena_hf', name: 'LMArena 리더보드 (Hugging Face)', url: 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', ok: lmCount > 0, ms: Date.now() - lmStart, count: lmCount });

  /* 9) 지원국 공식 페이지 (Anthropic · OpenAI · Google) — 실패 시 기준값(regions.json) 유지 → 30일 뒤 자동 강등 */
  const regionsBaseline = await readJsonSafe(path.join(ROOT, 'app/data/regions.json'));
  const prevRegions = prevFeed && prevFeed.regions ? prevFeed.regions : null;
  const regions = {};
  const regStart = Date.now();
  let regOk = 0;
  for (const pid of Object.keys(REGION_PROVIDERS)) {
    try {
      const html = await fetchText(REGION_PROVIDERS[pid].sourceUrl, { timeoutMs: 20000, retries: 0 });
      regions[pid] = buildRegionEntry(pid, html, { verifiedAt: DATE_KST });
      regOk += 1;
      log(`지원국 · ${pid} ✓ ${regions[pid].count}개국 (한국 ${regions[pid].korea ? '포함' : '미포함'})`);
    } catch (e) {
      const fallback = prevRegions?.[pid] || regionsBaseline?.providers?.[pid] || null;
      if (fallback) regions[pid] = fallback;
      log(`지원국 · ${pid} ✗ ${e.message || e} — 직전 확인값 유지`);
    }
  }
  sources.push({ id: 'regions', name: '지원국 공식 페이지 (Anthropic · OpenAI · Google)', url: REGION_PROVIDERS.openai.sourceUrl, ok: regOk > 0, ms: Date.now() - regStart, count: regOk, detail: `${regOk}/${Object.keys(REGION_PROVIDERS).length} 재확인` });

  /* 10) 개인비서 AI — 정적 큐레이션 (sourceUrl · verifiedAt 이 모두 있는 행만) */
  const assistantsFile = await readJsonSafe(path.join(ROOT, 'app/data/assistants.json'));
  const assistants = Array.isArray(assistantsFile?.items)
    ? assistantsFile.items.filter((a) => a && a.id && a.name && a.sourceUrl && a.verifiedAt)
    : (Array.isArray(prevFeed?.assistants) ? prevFeed.assistants : []);
  sources.push({ id: 'assistants', name: '개인비서 AI (공식 페이지 큐레이션)', url: 'https://github.com/seongjoocho/oneulai/blob/main/app/data/assistants.json', ok: assistants.length > 0, ms: 0, count: assistants.length });
  log(`개인비서 AI ✓ ${assistants.length}개 (정적 큐레이션 · sourceUrl·verifiedAt 필수)`);

  /* 11) 미디어 카테고리 조립 — 소스 실패 시 해당 카테고리만 직전 feed 값 유지 */
  const prevCats = prevFeed && prevFeed.categories ? prevFeed.categories : null;
  let imageCat = null;
  if (aaImageMain.ok) {
    imageCat = buildImageCategory({
      aaRows: aaImageMain.rows, aaEditRows: aaImageEdit.rows,
      lmRows: lmImage, lmEditRows: lmImageEdit, gwImages,
    });
  } else if (prevCats && prevCats.image) imageCat = prevCats.image;
  let videoCat = null;
  if (aaVideoMain.ok) {
    videoCat = buildVideoCategory({
      aaRows: aaVideoMain.rows, aaI2vRows: aaVideoI2v.rows, aaEditRows: aaVideoEdit.rows,
      lmRows: lmVideo, lmI2vRows: lmVideoI2v, lmEditRows: lmVideoEdit, gwVideos,
    });
  } else if (prevCats && prevCats.video) videoCat = prevCats.video;
  let voiceCat = null;
  if (gwSpeech.length) voiceCat = buildVoiceCategory({ gwSpeech });
  else if (prevCats && prevCats.voice) voiceCat = prevCats.voice;
  const categories = { image: imageCat, video: videoCat, voice: voiceCat };
  log(`카테고리 조립 ✓ 그림 ${imageCat ? imageCat.models.length : 0}개(편집 ${imageCat ? imageCat.edit.length : 0}) · 영상 ${videoCat ? videoCat.models.length : 0}개(이미지→영상 ${videoCat ? videoCat.i2v.length : 0}) · 음성·더빙 ${voiceCat ? voiceCat.models.length : 0}개`);

  // 실패한 이슈 소스는 직전 feed 의 같은 src 이슈로 대체 (있으면)
  const fallbackFromPrev = (src) => prevIssues.filter((it) => it && it.src === src);
  if (!sources.find((s) => s.id === 'hn').ok) hn = fallbackFromPrev('hn').slice(0, ISSUE_LIMITS.hn);
  if (!sources.find((s) => s.id === 'hf').ok) hf = fallbackFromPrev('hf').slice(0, ISSUE_LIMITS.hf);
  if (!sources.find((s) => s.id === 'lobsters').ok) lobsters = fallbackFromPrev('lobsters').slice(0, ISSUE_LIMITS.lobsters);

  const issues = selectIssues({ hn, hf, lobsters }, { limit: 14 });

  /* 5) 카운트 · 메타 */
  const counts = {
    models: models.length,
    eligible: models.filter((m) => !m.alias && !m.batch && !m.tee).length,
    benchmarked: models.filter(hasAnyBenchmark).length,
    intScored: models.filter((m) => m.ii != null).length,
    free: rankings.free.length,
    issues: issues.length,
    issueKinds: {
      news: issues.filter((i) => i.kind === 'news').length,
      paper: issues.filter((i) => i.kind === 'paper').length,
    },
    newModels: changes.newModels.length,
    priceDrops: changes.priceDrops.length,
    image: imageCat ? imageCat.models.length : 0,
    imageEdit: imageCat ? imageCat.edit.length : 0,
    video: videoCat ? videoCat.models.length : 0,
    videoI2v: videoCat ? videoCat.i2v.length : 0,
    voice: voiceCat ? voiceCat.models.length : 0,
    assistants: assistants.length,
    rankings: {
      all: rankings.all.length, writing: rankings.writing.length, coding: rankings.coding.length,
      value: rankings.value.length, free: rankings.free.length,
    },
  };

  const feed = {
    meta: {
      app: 'oneulai',
      version: 'v0.3.0',
      generatedAt: NOW_ISO_KST,
      generatedAtMs: NOW_MS,
      dateKst: DATE_KST,
      counts,
      top: {
        overall: rankings.all[0] || null,
        writing: rankings.writing[0] || null,
        coding: rankings.coding[0] || null,
        value: rankings.value[0] || null,
        free: rankings.free[0] || null,
      },
      fx,
      changesBasis: changes.basis,
      prevAsOf: prevSnapshot?.asOf || null,
      attribution: {
        ko: '글 모델·가격: OpenRouter 공개 API · 지능·전략 지수: Artificial Analysis · 코딩 Elo: Design Arena · 그림·영상 순위: Artificial Analysis · LMArena(HF) · 그림·영상·음성 가격: Vercel AI Gateway · 비서: 공식 요금 페이지 · 이슈: Hacker News · Hugging Face Daily Papers · Lobsters',
        en: 'Text models & pricing: OpenRouter public API · Intelligence & strategy indices: Artificial Analysis · Coding Elo: Design Arena · Image & video ranks: Artificial Analysis · LMArena (HF) · Media pricing: Vercel AI Gateway · Assistants: official pricing pages · Issues: Hacker News · Hugging Face Daily Papers · Lobsters',
      },
      disclaimer: {
        ko: '참고용 정보예요. 최종 가격·조건은 각 공식 사이트에서 확인하세요.',
        en: 'For reference only. Check the official site for final pricing and terms.',
      },
      dataNote: {
        ko: '이슈 제목·요약은 원문 언어 그대로이며 원문 링크를 함께 제공해요.',
        en: 'Issue titles and summaries stay in their original language, with links to the source.',
      },
      sources,
    },
    pick,
    models,
    rankings,
    changes: {
      basis: changes.basis,
      newModels: changes.newModels,
      addedSincePrev: changes.addedSincePrev || [],
      priceDrops: changes.priceDrops,
    },
    issues,
    tips: AI_TIPS,
    categories,
    assistants,
    regions,
  };

  await mkdir(path.dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(feed) + '\n', 'utf8');
  log(`feed.json 저장 ✓ ${(JSON.stringify(feed).length / 1024).toFixed(1)}KB → ${path.relative(ROOT, OUT_PATH)}`);

  if (WRITE_SNAPSHOT) {
    const snap = buildSnapshot(models, { nowIso: NOW_ISO_KST, rankings });
    await mkdir(path.dirname(SNAP_PATH), { recursive: true });
    await writeFile(SNAP_PATH, JSON.stringify(snap) + '\n', 'utf8');
    log(`prev_snapshot.json 저장 ✓ ${models.length}개 가격 → ${path.relative(ROOT, SNAP_PATH)}`);
  }

  // 요약 출력 (실수집 보고용)
  const top = byId.get(rankings.all[0]);
  const codingTop = byId.get(rankings.coding[0]);
  const reasonTop = byId.get(rankings.writing[0]);
  const valueTop = byId.get(rankings.value[0]);
  const freeTop = byId.get(rankings.free[0]);
  log('──────── 수집 요약 ────────');
  log(`모델 ${counts.models}개 (중복·batch·tee·alias 제외 ${counts.eligible}) · 벤치마크 보유 ${counts.benchmarked} · 지능지수 보유 ${counts.intScored} · 무료 ${counts.free}`);
  log(`성능 1등: ${top?.n} (지능 ${top?.ii}) · 글쓰기 1등: ${reasonTop?.n} (다국어 ${reasonTop?.ml}) · 코딩 1등: ${codingTop?.n} (Elo ${codingTop?.ce})`);
  log(`가성비 1등: ${valueTop?.n} (${valueTop?.v}점/$ · 지능 ${valueTop?.ii}) · 무료 1등: ${freeTop?.n}`);
  log(`이슈 ${counts.issues}건 (뉴스 ${counts.issueKinds.news} · 논문 ${counts.issueKinds.paper}) · 신모델 ${counts.newModels}건(${changes.basis === 'created' ? '최근 7일' : '스냅샷 diff'}) · 가격 인하 ${counts.priceDrops}건`);
  const imgTop = imageCat ? imageCat.models.find((m) => m.id === imageCat.top.quality) : null;
  const vidTop = videoCat ? videoCat.models.find((m) => m.id === videoCat.top.quality) : null;
  const voiceTop = voiceCat ? voiceCat.models.find((m) => m.id === voiceCat.top.value) : null;
  log(`그림 1등: ${imgTop?.name} (Elo ${imgTop?.elo} · ${imgTop?.priceRaw}) · 영상 1등: ${vidTop?.name} (Elo ${vidTop?.elo} · ${vidTop?.priceRaw}) · 더빙 최저가: ${voiceTop?.name} (1,000자 $${voiceTop?.per1kUsd})`);
  log(`지원국 재확인 ${regOk}/3 · 개인비서 ${assistants.length}개`);
  log(`픽 신호: ${pick.signal} → ${pick.name} — ${pick.changed.ko}`);
  log(`총 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((e) => {
  console.error('[oneulai-collector] 실패:', e.message || e);
  process.exit(1);
});
