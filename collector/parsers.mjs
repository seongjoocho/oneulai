// 오늘의AI (OneulAI) collector — 순수 파서·정규화·랭킹·diff 함수 모음
// 의존성 0 (Node 18+ ESM). 실제 API 응답 모양만 다룬다 — 샘플/더미 데이터 없음.
//
// 데이터 출처
//  · OpenRouter models API  https://openrouter.ai/api/v1/models
//      pricing.prompt/completion (1토큰당 달러 문자열) · context_length · created
//      benchmarks.artificial_analysis.* (Artificial Analysis 지수)
//      benchmarks.design_arena[] (Design Arena Elo · rank · win_rate)
//  · Hacker News Firebase API topstories/item
//  · Hugging Face Daily Papers API https://huggingface.co/api/daily_papers
//  · Lobsters https://lobste.rs/hottest.json

import { pickDailyTip } from './tips.mjs';

export const PRICE_UNIT = 1e6;          // 1토큰당 달러 → 1M 토큰당 달러
export const NEW_MODEL_DAYS = 7;        // 신모델 표시 기간
export const VALUE_MIN_INT = 30;        // 가성비 후보 최소 지능 지수
export const PRICE_DROP_MIN_PCT = 1;    // 1% 이상 인하만 기록 (반올림 노이즈 제거)
export const ISSUE_LIMITS = { hn: 6, hf: 5, lobsters: 3 };

export function round(n, digits = 4) {
  if (!Number.isFinite(n)) return 0;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** 1토큰당 달러(문자열/숫자) → 1M 토큰당 달러 */
export function toPerM(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  if (!Number.isFinite(n) || n < 0) return 0;
  return n * PRICE_UNIT;
}

export function isAliasModel(id) {
  return typeof id === 'string' && id.startsWith('~');
}

export function isBatchOrTee(id, name = '') {
  const i = String(id || '');
  const n = String(name || '');
  return /\(batch\)/i.test(n) || /\(tee\)/i.test(n) || /:batch$/i.test(i) || /:tee$/i.test(i);
}

/** 엄격 무료: 입력·출력 모두 0 이고, 요청당(request)·이미지·검색 등 추가 과금도 0 */
export function isFreePricing(pricing = {}) {
  if (!pricing || typeof pricing !== 'object') return false;
  const prompt = Number(pricing.prompt);
  const completion = Number(pricing.completion);
  if (prompt !== 0 || completion !== 0) return false;
  for (const [k, v] of Object.entries(pricing)) {
    if (k === 'prompt' || k === 'completion' || k === 'overrides') continue;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return false;   // request·image·web_search 등 과금 있으면 무료 아님
  }
  return true;
}

/** "Anthropic: Claude Opus 5.6 (batch)" → provider "Anthropic" */
export function providerOf(name = '', id = '') {
  const n = String(name || '');
  const i = n.indexOf(':');
  if (i > 0) return n.slice(0, i).trim();
  const slug = String(id || '').replace(/^~/, '').split('/')[0] || 'Other';
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

/** "Anthropic: Claude Opus 5.6" → "Claude Opus 5.6" */
export function shortName(name = '') {
  const n = String(name || '').trim();
  const i = n.indexOf(':');
  return (i > 0 ? n.slice(i + 1) : n).replace(/\s+/g, ' ').trim();
}

function intOrNull(v) {
  if (v === null || v === undefined || v === '') return null;   // Number(null) === 0 함정 방지
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

const DA_KEEP = ['codecategories', 'website', 'gamedev'];

export function createdDateKst(sec) {
  const ms = Number(sec) * 1000;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  // KST(+9) 기준 YYYY-MM-DD
  const d = new Date(ms + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export function normalizeModel(raw, { nowMs = Date.now() } = {}) {
  const pricing = raw.pricing || {};
  const pinRaw = toPerM(pricing.prompt);
  const poutRaw = toPerM(pricing.completion);
  const pin = round(pinRaw, 6);
  const pout = round(poutRaw, 6);
  const pavg = round((pin + pout) / 2, 6);
  const free = isFreePricing(pricing);
  const b = raw.benchmarks || {};
  const aa = b.artificial_analysis || {};
  const da = {};
  for (const e of Array.isArray(b.design_arena) ? b.design_arena : []) {
    if (!e || e.arena !== 'models' || !DA_KEEP.includes(e.category)) continue;
    if (!Number.isFinite(Number(e.elo))) continue;
    da[e.category] = [Math.round(Number(e.elo)), intOrNull(e.rank), intOrNull(e.win_rate)];
  }
  const dac = Array.isArray(b.design_arena) ? b.design_arena.length : 0;   // Design Arena 범주 수(상세 3종 외 포함)
  const ii = intOrNull(aa.intelligence_index);
  const id = String(raw.id || '');
  const nameFull = String(raw.name || id);
  const created = Number(raw.created) || 0;
  const createdMs = created * 1000;
  const isNew = createdMs > 0 && nowMs - createdMs <= NEW_MODEL_DAYS * 86400 * 1000 && nowMs >= createdMs;
  const v = (!free && ii != null && ii >= VALUE_MIN_INT && pavg > 0) ? round(ii / pavg, 2) : null;
  const arch = raw.architecture || {};
  return {
    id,
    slug: id.replace(/^~/, ''),
    n: shortName(nameFull),
    full: nameFull,
    p: providerOf(nameFull, id),                                // provider
    ctx: Number(raw.context_length) || 0,
    pin,
    pout,
    pavg,
    free,
    batch: /\(batch\)/i.test(nameFull) || /:batch$/i.test(id),
    tee: /\(tee\)/i.test(nameFull) || /:tee$/i.test(id),
    alias: isAliasModel(id),
    open: !!raw.is_open_weight,
    mod: String(arch.modality || ''),
    inMod: Array.isArray(arch.input_modalities) ? arch.input_modalities : [],
    outMod: Array.isArray(arch.output_modalities) ? arch.output_modalities : [],
    created,
    createdDate: createdDateKst(created),
    new: isNew,
    // Artificial Analysis 지수 (없으면 null)
    ii,                                                          // intelligence_index
    so: intOrNull(aa.strategy_and_ops_index),                    // 추론(전략·운영)
    ca: intOrNull(aa.coding_agent_index),                        // 코딩 에이전트
    ml: intOrNull(aa.multilingual_index),
    cy: intOrNull(aa.cyber_index),
    fin: intOrNull(aa.finance_and_accounting_index),
    law: intOrNull(aa.legal_index),
    med: intOrNull(aa.healthcare_and_medical_index),
    eng: intOrNull(aa.engineering_index),
    eco: intOrNull(aa.economics_index),
    op: intOrNull(aa.openness_index),
    // Design Arena (모델 아레나) — [elo, rank, win_rate]
    ce: da.codecategories ? da.codecategories[0] : null,         // 코딩 Elo
    da,
    dac,
    v,                                                           // 가성비 점수 = 지능 지수 ÷ 평균 $/1M (자체 계산)
    d: String(raw.description || '').replace(/\s+/g, ' ').trim().slice(0, 240),
    url: `https://openrouter.ai/${id.replace(/^~/, '')}`,
  };
}

export function parseModelList(json) {
  if (!json || !Array.isArray(json.data)) throw new Error('OpenRouter 응답 형식 오류: data 배열 없음');
  return json.data;
}

export function hasAnyBenchmark(m) {
  if ((m.dac || 0) > 0 || m.ce != null || Object.keys(m.da || {}).length > 0) return true;
  return ['ii', 'so', 'ca', 'ml', 'cy', 'fin', 'law', 'med', 'eng', 'eco', 'op'].some((k) => m[k] != null);
}

export function isEligible(m) {
  return !m.alias && !m.batch && !m.tee;
}

const byName = (a, b) => a.n.localeCompare(b.n);

/** 칩 5종 랭킹 — 배열 안에는 모델 id 만 (앱이 models 맵으로 찾는다) */
export function buildRankings(models) {
  const elig = models.filter(isEligible);

  // 전체: 지능 지수 있는 모델 먼저(내림차순) → 점수 없는 모델은 컨텍스트 큰 순
  const all = [...elig].sort((a, b) => {
    const sa = a.ii == null ? 1 : 0;
    const sb = b.ii == null ? 1 : 0;
    if (sa !== sb) return sa - sb;
    if (a.ii != null && b.ii !== a.ii) return b.ii - a.ii;
    if (a.ctx !== b.ctx) return b.ctx - a.ctx;
    return byName(a, b);
  }).map((m) => m.id);

  // 코딩: Design Arena codecategories Elo
  const coding = elig.filter((m) => m.ce != null)
    .sort((a, b) => (b.ce - a.ce) || ((b.da?.codecategories?.[2] ?? 0) - (a.da?.codecategories?.[2] ?? 0)) || byName(a, b))
    .map((m) => m.id);

  // 글쓰기: Artificial Analysis 다국어 지수 (글쓰기·언어 과제 지수 — 출처 표기)
  const writing = elig.filter((m) => m.ml != null)
    .sort((a, b) => (b.ml - a.ml) || ((b.ii ?? -1) - (a.ii ?? -1)) || byName(a, b))
    .map((m) => m.id);

  // 가성비: 지능 30+ · 지능 지수 ÷ 평균 $/1M (자체 계산)
  const value = elig.filter((m) => m.v != null)
    .sort((a, b) => (b.v - a.v) || (b.ii - a.ii) || byName(a, b))
    .map((m) => m.id);

  // 무료: 무료 모델(별칭 :free 포함, batch·tee 제외) — 지능 지수 → 컨텍스트 → 이름
  const free = models.filter((m) => m.free && !m.batch && !m.tee)
    .sort((a, b) => {
      const sa = a.ii == null ? 1 : 0;
      const sb = b.ii == null ? 1 : 0;
      if (sa !== sb) return sa - sb;
      if (a.ii != null && b.ii !== a.ii) return b.ii - a.ii;
      if (a.ctx !== b.ctx) return b.ctx - a.ctx;
      return byName(a, b);
    })
    .map((m) => m.id);

  return { all, writing, coding, value, free };
}

/** 다음 수집에서 비교할 스냅샷 */
export function buildSnapshot(models, { nowIso = new Date().toISOString(), rankings = null } = {}) {
  const prices = {};
  for (const m of models) prices[m.id] = [m.pin, m.pout];
  const snap = { asOf: nowIso, count: models.length, prices };
  if (rankings) {
    snap.top = {
      overall: rankings.all[0] || null,
      writing: rankings.writing[0] || null,
      coding: rankings.coding[0] || null,
      value: rankings.value[0] || null,
      free: rankings.free[0] || null,
    };
  }
  return snap;
}

function pctChange(cur, prev) {
  if (!(prev > 0)) return null;
  return ((cur - prev) / prev) * 100;
}

/**
 * 이전 스냅샷과 비교해 신모델 · 가격 인하를 만든다 (추가 API 호출 0).
 * prev == null 이면(첫 수집): 신모델은 created 7일 이내, 가격 인하는 없음.
 */
export function diffSnapshots(models, prev, { nowMs = Date.now() } = {}) {
  const elig = models.filter(isEligible);
  const prevPrices = prev && prev.prices ? prev.prices : null;
  const newModels = [];
  const addedSincePrev = [];
  const priceDrops = [];

  for (const m of elig) {
    const before = prevPrices ? prevPrices[m.id] : undefined;
    const added = !!prevPrices && !before;                 // 직전 스냅샷에 없던 모델
    if (added) addedSincePrev.push(m.id);
    // 새 모델 목록 = 최근 7일 내 출시(created) ∪ 직전 스냅샷 이후 추가분
    if (m.new || added) newModels.push(m.id);
    if (!prevPrices || !before) continue;                 // 가격 비교는 직전 스냅샷에 있던 모델만
    const [bIn, bOut] = Array.isArray(before) ? before : [before, before];
    const cIn = pctChange(m.pin, bIn);
    const cOut = pctChange(m.pout, bOut);
    const cands = [];
    if (cIn != null && cIn <= -PRICE_DROP_MIN_PCT) cands.push({ field: 'in', pct: cIn });
    if (cOut != null && cOut <= -PRICE_DROP_MIN_PCT) cands.push({ field: 'out', pct: cOut });
    if (cands.length) {
      const worst = cands.reduce((a, b) => (b.pct < a.pct ? b : a));
      priceDrops.push({
        id: m.id,
        from: [bIn, bOut],
        to: [m.pin, m.pout],
        pctIn: cIn == null ? null : round(cIn, 1),
        pctOut: cOut == null ? null : round(cOut, 1),
        pct: round(worst.pct, 1),
        field: worst.field,
      });
    }
  }
  newModels.sort((a, b) => {
    const ma = models.find((x) => x.id === a);
    const mb = models.find((x) => x.id === b);
    return (mb?.created || 0) - (ma?.created || 0);
  });
  priceDrops.sort((a, b) => a.pct - b.pct);
  return { basis: prevPrices ? 'snapshot' : 'created', newModels, addedSincePrev, priceDrops };
}

/* ───────────── 프롬프트 (생활형 AI 꿀팁 — 핵심 UI 한/영 필드 분리) ───────────── */

export function formatUsd(n) {
  if (n === 0) return '0';
  if (n >= 10) return String(round(n, 2));
  if (n >= 0.1) return String(round(n, 2));
  return String(round(n, 3));
}

export function formatCtx(ctx) {
  if (!ctx) return '—';
  if (ctx >= 1e6) return `${round(ctx / 1e6, ctx % 1e6 === 0 ? 0 : 1)}M`;
  if (ctx >= 1e3) return `${Math.round(ctx / 1e3)}K`;
  return String(ctx);
}

/**
 * 「오늘의 AI 픽 1장」 — 오늘 바뀐 것 1줄 + 지금 쓸 모델 1개 + 실전 프롬프트.
 * 모든 문장은 실제 수집 수치에서만 만든다.
 */
export function buildPick(models, rankings, changes, prev = null, { dateKst = '2026-12-27' } = {}) {
  const byId = new Map(models.map((m) => [m.id, m]));
  const top = byId.get(rankings.all[0]);
  if (!top) throw new Error('랭킹이 비어 있어 픽을 만들 수 없어요');
  const freeTop = byId.get(rankings.free[0]) || null;
  const daily = pickDailyTip(dateKst);
  let signal = 'top';
  let model = top;
  let changed;
  let reason;

  // 첫 수집(basis=created)은 생성 7일 이내 여부, 이후(basis=snapshot)는 직전 스냅샷 이후 새로 추가됐는지로 판단
  const isNewTop = changes.basis === 'snapshot'
    ? (changes.newModels || []).includes(top.id)
    : !!top.new;
  const biggestDrop = (changes.priceDrops || [])[0] || null;
  const freeChanged = !!(prev && prev.top && prev.top.free && freeTop && prev.top.free !== freeTop.id);

  if (isNewTop) {
    signal = 'new-top';
    model = top;
    changed = {
      ko: `이번 주 새로 나온 ${top.n}, 종합 성능 1위에 올랐어요`,
      en: `New this week: ${top.n} just took the #1 overall spot`,
    };
  } else if (biggestDrop) {
    const dm = byId.get(biggestDrop.id);
    signal = 'price-drop';
    model = dm || top;
    const absPct = Math.abs(biggestDrop.pct);
    changed = {
      ko: `${dm.n} 가격이 ${absPct}% 내렸어요 — 지금이 쓸 때예요`,
      en: `${dm.n} just dropped ${absPct}% in price — a good time to switch`,
    };
  } else if (freeChanged) {
    signal = 'free-change';
    model = freeTop;
    changed = {
      ko: `무료 1등이 바뀌었어요 — 이제 ${freeTop.n}`,
      en: `The top free model changed — ${freeTop.n} now leads`,
    };
  } else if (prev) {
    signal = 'same';
    model = top;
    changed = {
      ko: `어제와 같은 1위예요 — 오늘도 ${top.n}`,
      en: `Same leader as yesterday — ${top.n} again today`,
    };
  } else {
    signal = 'top';
    model = top;
    changed = {
      ko: `오늘의 성능 1등은 ${top.n} — 지능 지수 ${top.ii ?? '—'}점`,
      en: `Today's #1 on the intelligence index: ${top.n} (${top.ii ?? '—'})`,
    };
  }

  const m = model;
  if (signal === 'price-drop') {
    reason = {
      ko: `가격이 ${Math.abs(biggestDrop.pct)}% 내렸어요 · 입력 $${formatUsd(m.pin)} / 출력 $${formatUsd(m.pout)} per 1M · 컨텍스트 ${formatCtx(m.ctx)}`,
      en: `Price cut by ${Math.abs(biggestDrop.pct)}% · $${formatUsd(m.pin)} in / $${formatUsd(m.pout)} out per 1M · ${formatCtx(m.ctx)} context`,
    };
  } else if (m.free) {
    reason = {
      ko: `무료(입력·출력 $0) · 컨텍스트 ${formatCtx(m.ctx)}${m.ii != null ? ` · 지능 지수 ${m.ii}` : ''}`,
      en: `Free ($0 in / $0 out) · ${formatCtx(m.ctx)} context${m.ii != null ? ` · intelligence ${m.ii}` : ''}`,
    };
  } else if (m.ii != null) {
    reason = {
      ko: `지능 지수 ${m.ii}점${top.id === m.id ? '(전체 1위)' : ''} · 입력 $${formatUsd(m.pin)} / 출력 $${formatUsd(m.pout)} per 1M · 컨텍스트 ${formatCtx(m.ctx)}`,
      en: `Intelligence index ${m.ii}${top.id === m.id ? ' (#1 overall)' : ''} · $${formatUsd(m.pin)} in / $${formatUsd(m.pout)} out per 1M · ${formatCtx(m.ctx)} context`,
    };
  } else {
    reason = {
      ko: `입력 $${formatUsd(m.pin)} / 출력 $${formatUsd(m.pout)} per 1M · 컨텍스트 ${formatCtx(m.ctx)}`,
      en: `$${formatUsd(m.pin)} in / $${formatUsd(m.pout)} out per 1M · ${formatCtx(m.ctx)} context`,
    };
  }

  return {
    signal,
    modelId: m.id,
    name: m.n,
    provider: m.p,
    url: m.url,
    changed,
    reason,
    prompt: daily.tip.prompt,
    promptLabel: {
      ko: `바로 쓰는 프롬프트 · ${daily.tip.title.ko}`,
      en: `Prompt to copy · ${daily.tip.title.en}`,
    },
    tipId: daily.tip.id,
  };
}

/* ───────────── 이슈 (HN · HF Daily Papers · Lobsters) ───────────── */

// AI 관련 기사 판별 — 제목·URL·태그에만 적용 (요약문은 오탐이 많아 제외)
export const AI_TEXT_RE = /(^|[^a-z])(ai|a\.i\.|agi|llm|llms|gpt[\w.-]*|chatgpt|claude|gemini|llama|mistral|deepseek|qwen|kimi|grok|openai|anthropic|deepmind|hugging\s?face|transformer|transformers|neural\s?net\w*|machine\s?learning|deep\s?learning|diffusion|fine-?tun\w*|embeddings?|agentic|ai\s+agents?|copilot|vibe\s+coding|tokenizer|text-to-(image|video|speech)|multimodal|reasoning\s+models?|open[- ]weights?|world\s?models?)([^a-z]|$)/i;
export const AI_HOST_RE = /(openai\.com|anthropic\.com|deepmind\.google|huggingface\.co|openrouter\.ai|artificialanalysis\.ai|epoch\.ai|metr\.org|x\.ai|mistral\.ai|cohere\.com|ai\.meta\.com)/i;

export function isAiRelated(text) {
  return AI_TEXT_RE.test(String(text || ''));
}

export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function cleanText(s = '') {
  return String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAiHnStory(item) {
  if (!item || item.type !== 'story' || !item.title) return false;
  const url = item.url || '';
  return isAiRelated(item.title) || AI_HOST_RE.test(hostOf(url));
}

export function filterHnStories(items) {
  return (items || []).filter(isAiHnStory);
}

export function normalizeHn(item) {
  const id = `hn-${item.id}`;
  return {
    id,
    src: 'hn',
    kind: 'news',
    title: cleanText(item.title),
    url: item.url || `https://news.ycombinator.com/item?id=${item.id}`,
    discuss: `https://news.ycombinator.com/item?id=${item.id}`,
    domain: hostOf(item.url || ''),
    points: Number(item.score) || 0,
    comments: Number(item.descendants) || 0,
    ts: item.time ? Number(item.time) * 1000 : null,
    by: item.by || '',
    tags: [],
    summary: '',
  };
}

export function filterLobsters(items) {
  return (items || []).filter((x) => {
    if (!x || !x.title) return false;
    const blob = [x.title, (x.tags || []).join(' '), x.url || ''].join(' ');
    return isAiRelated(blob) || (x.tags || []).some((t) => t === 'ai' || t === 'ml' || t === 'llm' || t === 'datascience') || AI_HOST_RE.test(hostOf(x.url || ''));
  });
}

export function normalizeLobsters(x) {
  const url = x.url || x.short_id_url || `https://lobste.rs/s/${x.short_id}`;
  return {
    id: `lob-${x.short_id}`,
    src: 'lobsters',
    kind: 'news',
    title: cleanText(x.title),
    url,
    discuss: x.comments_url || `https://lobste.rs/s/${x.short_id}`,
    domain: hostOf(url),
    points: Number(x.score) || 0,
    comments: Number(x.comment_count) || 0,
    ts: Date.parse(x.created_at) || null,
    by: x.submitter_user || '',
    tags: Array.isArray(x.tags) ? x.tags.slice(0, 4) : [],
    summary: '',
  };
}

export function normalizeHf(item) {
  const paper = item.paper || {};
  const pid = paper.id || item.id || '';
  const title = cleanText(item.title || paper.title);
  const rawSummary = cleanText(paper.summary || item.summary || '');
  const up = paper.upvotes != null ? Number(paper.upvotes) : (item.upvotes != null ? Number(item.upvotes) : 0);
  const firstAuthor = Array.isArray(paper.authors) && paper.authors[0] ? paper.authors[0].name : '';
  return {
    id: `hf-${pid}`,
    src: 'hf',
    kind: 'paper',
    title,
    url: pid ? `https://huggingface.co/papers/${pid}` : (item.url || 'https://huggingface.co/papers'),
    discuss: pid ? `https://huggingface.co/papers/${pid}` : 'https://huggingface.co/papers',
    domain: 'huggingface.co',
    points: Number.isFinite(up) ? up : 0,
    comments: Number(item.numComments) || 0,
    ts: Date.parse(item.publishedAt || paper.publishedAt || '') || null,
    by: firstAuthor || '',
    tags: [],
    summary: rawSummary.slice(0, 240),
    paperId: pid,
  };
}

export function selectHfPapers(items, limit = ISSUE_LIMITS.hf) {
  return (items || [])
    .filter((it) => it && (it.title || (it.paper && it.paper.title)))
    .map(normalizeHf)
    .sort((a, b) => (b.points - a.points) || (b.ts || 0) - (a.ts || 0))   // HF Daily Papers upvote 순
    .slice(0, limit);
}

/**
 * 세 소스를 골고루 번갈아 섞는다 (HN → HF → Lobsters → HN …).
 * 각 소스 안에서는 점수·추천 순. 같은 제목 중복 제거.
 */
export function selectIssues({ hn = [], hf = [], lobsters = [] }, { limit = 14 } = {}) {
  const seed = { hn: [], hf: [], lobsters: [] };
  const seen = new Set();
  for (const it of hn) {
    const n = normalizeHn(it);
    const key = n.title.toLowerCase().slice(0, 60);
    if (!key || seen.has(key)) continue;
    seen.add(key); seed.hn.push(n);
  }
  for (const it of hf) {
    const n = typeof it.id === 'string' && it.id.startsWith('hf-') ? it : normalizeHf(it);
    const key = n.title.toLowerCase().slice(0, 60);
    if (!key || seen.has(key)) continue;
    seen.add(key); seed.hf.push(n);
  }
  for (const it of lobsters) {
    const n = normalizeLobsters(it);
    const key = n.title.toLowerCase().slice(0, 60);
    if (!key || seen.has(key)) continue;
    seen.add(key); seed.lobsters.push(n);
  }
  seed.hn.sort((a, b) => (b.points - a.points) || (b.comments - a.comments));
  seed.hf.sort((a, b) => (b.points - a.points) || ((b.ts || 0) - (a.ts || 0)));
  seed.lobsters.sort((a, b) => (b.points - a.points) || (b.comments - a.comments));
  const order = ['hn', 'hf', 'lobsters'];
  const out = [];
  let i = 0;
  while (out.length < limit) {
    let added = false;
    for (const key of order) {
      const arr = seed[key];
      if (i < arr.length && out.length < limit) { out.push(arr[i]); added = true; }
    }
    if (!added) break;
    i += 1;
  }
  return out;
}

/* ═════════════════════════════════════════════════════════════════
   v0.3 — 그림(image) · 영상(video) · 음성·더빙(voice) 실측 파서
   출처 (전부 무료·무키 공개 응답)
    · Vercel AI Gateway  GET https://ai-gateway.vercel.sh/v1/models
        type image  → pricing.image (장당 USD) · image_dimension_quality_pricing (해상도·품질별)
        type video  → pricing.video_duration_pricing (해상도·오디오·모드별 초당 USD) · video_token_pricing · video_capabilities
        type speech → pricing.speech_input_character_cost (자당 USD) — 자당 가격이 있는 TTS 만
    · Artificial Analysis 리더보드 HTML 표
        /image/leaderboard/text-to-image · /image/leaderboard/editing
        /video/leaderboard/text-to-video · /video/leaderboard/image-to-video · /video/leaderboard/video-editing
        컬럼: rank · model · Elo(±CI) · samples · released · Pricing ($/1k imgs 또는 $/min)
    · LMArena 리더보드 데이터셋 (HF datasets-server)
        config text_to_image · image_edit · text_to_video · image_to_video · video_edit — category=overall
   ═════════════════════════════════════════════════════════════════ */

export const MEDIA_UNITS = { videoSeconds: 5, charsPerMinute: 300, charsUnit: 1000 };

export const AA_BOARDS = {
  image: 'https://artificialanalysis.ai/image/leaderboard/text-to-image',
  imageEdit: 'https://artificialanalysis.ai/image/leaderboard/editing',
  video: 'https://artificialanalysis.ai/video/leaderboard/text-to-video',
  videoI2v: 'https://artificialanalysis.ai/video/leaderboard/image-to-video',
  videoEdit: 'https://artificialanalysis.ai/video/leaderboard/video-editing',
};

export const LMARENA_CONFIGS = {
  image: 'text_to_image',
  imageEdit: 'image_edit',
  video: 'text_to_video',
  videoI2v: 'image_to_video',
  videoEdit: 'video_edit',
};

export function mediaSlug(s = '') {
  return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || 'model';
}

/** 이름 매칭 키 — 소문자 · 괄호 내용 제거 · 영숫자만 ("Muse Video 2 (720p)" ↔ "Muse Video 2") */
export function mediaNameKey(s = '') {
  return String(s).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, '');
}

/** AA 이름 ↔ Gateway 모델 ID (키가 안 맞는 소수만 손으로 보정 — 추측 아님, 같은 모델 확인분만) */
export const MEDIA_GW_ALIASES = {
  museimage2: 'meta/muse-image-2.0',
  museimage: 'meta/muse-image-1.0',
  h3image: 'minimax/minimax-h3-image',
  h3imagehighspeed: 'minimax/minimax-h3-image-highspeed',
  recraftv2: 'recraft/recraft-v2',
  recraftv3: 'recraft/recraft-v3',
  recraftv4: 'recraft/recraft-v4',
  recraftv4pro: 'recraft/recraft-v4-pro',
  recraftv41: 'recraft/recraft-v4.1',
  recraftv41pro: 'recraft/recraft-v4.1-pro',
  seedream40: 'bytedance/seedream-4.0',
  musevideo2720p: 'meta/muse-video-2.0',
  dreaminaseedance26: 'bytedance/seedance-2.6',
  dreaminaseedance25: 'bytedance/seedance-2.5',
  dreaminaseedance26flash: 'bytedance/seedance-2.6-flash',
  dreaminaseedance25flash720p: 'bytedance/seedance-2.5-flash',
  dreaminaseedance20: 'bytedance/seedance-2.0',
  wan30: 'alibaba/wan-v3.0-video',
  wan30prime: 'alibaba/wan-v3.0-video-prime',
  veo31fast: 'google/veo-3.1-fast-generate-001',
  veo31lite: 'google/veo-3.1-lite-generate-001',
  kling40flash: 'klingai/kling-4.0-flash',
  grokimaginevideo: 'spacexai/grok-imagine-video',
  flux31quality: 'bfl/flux-3.1-video',
  flux31fast: 'bfl/flux-3.1-video',
};

/** AA 이름 ↔ LMArena 이름 (키가 안 맞는 소수만) */
export const LM_ALIASES = {
  nanobanana3: 'gemininanobanana3',
  nanobanana21: 'gemininanobanana21',
};

const GATEWAY_MAKER = {
  openai: 'OpenAI', google: 'Google', anthropic: 'Anthropic', bfl: 'Black Forest Labs', bytedance: 'ByteDance Seed',
  klingai: 'KlingAI', meta: 'Meta', microsoft: 'Microsoft AI', recraft: 'Recraft', minimax: 'MiniMax', alibaba: 'Alibaba',
  spacexai: 'SpaceXAI', xai: 'xAI', elevenlabs: 'ElevenLabs', deepgram: 'Deepgram', assemblyai: 'AssemblyAI',
  'fish-audio': 'Fish Audio', inworld: 'Inworld', mistral: 'Mistral', topaz: 'Topaz', heygen: 'HeyGen', blackforestlabs: 'Black Forest Labs',
};
export function gatewayMaker(raw) {
  const owner = String(raw?.owned_by || String(raw?.id || '').split('/')[0] || '').toLowerCase();
  return GATEWAY_MAKER[owner] || (owner ? owner.charAt(0).toUpperCase() + owner.slice(1) : 'Other');
}

/** 제공사 → 공식 지원국 확인 3곳 매핑 (Anthropic · OpenAI · Google 만) */
export function regionIdOfMaker(maker = '') {
  const m = String(maker).toLowerCase();
  if (m.includes('openai')) return 'openai';
  if (m.includes('google')) return 'google';
  if (m.includes('anthropic')) return 'anthropic';
  return null;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function unixToYearMonth(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n * 1000 + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 7);
}

/* ───────────── Vercel AI Gateway ───────────── */

export function parseGatewayModels(json) {
  if (!json || !Array.isArray(json.data)) throw new Error('Vercel AI Gateway 응답 형식 오류: data 배열 없음');
  return json.data.filter((m) => m && typeof m === 'object' && m.id && m.type);
}

export function normalizeGatewayImage(raw) {
  const p = raw.pricing || {};
  const tiers = (Array.isArray(p.image_dimension_quality_pricing) ? p.image_dimension_quality_pricing : [])
    .map((t) => ({ size: String(t?.size || ''), quality: t?.quality ? String(t.quality) : null, usd: numOrNull(t?.cost) }))
    .filter((t) => t.usd != null);
  const base = numOrNull(p.image);
  const priceUsd = base != null ? base : (tiers.length ? Math.min(...tiers.map((t) => t.usd)) : null);
  const maker = gatewayMaker(raw);
  return {
    id: String(raw.id), name: String(raw.name || raw.id), maker, regionId: regionIdOfMaker(maker),
    priceUsd, tiers,
    free: priceUsd === 0,
    inMod: Array.isArray(raw.modalities?.input) ? raw.modalities.input : [],
    released: unixToYearMonth(raw.released || raw.created),
    desc: cleanText(raw.description || '').slice(0, 240),
  };
}

export function normalizeGatewayVideo(raw) {
  const p = raw.pricing || {};
  const caps = raw.video_capabilities || {};
  const tiers = (Array.isArray(p.video_duration_pricing) ? p.video_duration_pricing : [])
    .map((t) => ({
      resolution: t?.resolution ? String(t.resolution) : null,
      audio: typeof t?.audio === 'boolean' ? t.audio : null,
      mode: t?.mode ? String(t.mode) : null,
      usdPerSecond: numOrNull(t?.cost_per_second),
    }))
    .filter((t) => t.usdPerSecond != null);
  const tokenTiers = (Array.isArray(p.video_token_pricing?.tiers) ? p.video_token_pricing.tiers : [])
    .map((t) => ({ resolution: t?.resolution ? String(t.resolution) : null, usdPerMillionTokens: numOrNull(t?.no_video_input?.cost_per_million_tokens) }))
    .filter((t) => t.usdPerMillionTokens != null);
  const priced = tiers.filter((t) => t.usdPerSecond != null);
  const minTier = priced.length ? priced.reduce((a, b) => (b.usdPerSecond < a.usdPerSecond ? b : a)) : null;
  const maker = gatewayMaker(raw);
  const durs = Array.isArray(caps.supported_durations_seconds) ? caps.supported_durations_seconds.map(Number).filter(Number.isFinite) : [];
  return {
    id: String(raw.id), name: String(raw.name || raw.id), maker, regionId: regionIdOfMaker(maker),
    tiers, tokenTiers,
    pricePer5sUsd: minTier ? round(minTier.usdPerSecond * MEDIA_UNITS.videoSeconds, 5) : null,
    priceBasis: minTier ? minTier.resolution : null,
    free: minTier ? minTier.usdPerSecond === 0 : false,
    resolutions: Array.isArray(caps.supported_resolutions) ? caps.supported_resolutions : [],
    durations: durs.length ? [Math.min(...durs), Math.max(...durs)] : null,
    aspectRatios: Array.isArray(caps.supported_aspect_ratios) ? caps.supported_aspect_ratios.slice(0, 8) : [],
    audio: caps.generate_audio === true,
    operations: Array.isArray(caps.supported_operations) ? caps.supported_operations : [],
    released: unixToYearMonth(raw.released || raw.created),
    desc: cleanText(raw.description || '').slice(0, 240),
  };
}

export function normalizeGatewaySpeech(raw) {
  const p = raw.pricing || {};
  const perChar = numOrNull(p.speech_input_character_cost);
  if (perChar == null) return null;            // 자당 가격이 있는 더빙(TTS)만 — 음악·효과음(초당) 제외
  const maker = gatewayMaker(raw);
  const input = numOrNull(p.input);
  return {
    id: `vo-${String(raw.id).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
    gatewayId: String(raw.id), name: String(raw.name || raw.id), maker, regionId: regionIdOfMaker(maker),
    perCharUsd: perChar,
    per1kUsd: round(perChar * MEDIA_UNITS.charsUnit, 6),
    perMinUsd: round(perChar * MEDIA_UNITS.charsPerMinute, 6),
    free: perChar === 0 && (input == null || input === 0),
    released: unixToYearMonth(raw.released || raw.created),
    desc: cleanText(raw.description || '').slice(0, 240),
  };
}

/* ───────────── Artificial Analysis 리더보드 HTML 표 ───────────── */

/**
 * AA 표 한 장 파싱 — <tbody> 의 <tr> 마다
 *   [0] rank(문자열, "2-4" 같은 동률 표기 가능) · [1] creator rank · [2] model · [3] elo ±ci · [4] samples · [5] released · [6] price
 * 반환: { rank, rankLabel, name, maker, elo, eloCi, samples, released, priceRaw, priceUnit:'image'|'min'|null, priceUsd }
 */
export function parseAaLeaderboard(html) {
  const h = String(html || '');
  const i = h.search(/<tbody\b/i);
  const j = i >= 0 ? h.toLowerCase().indexOf('</tbody>', i) : -1;
  if (i < 0 || j < 0) throw new Error('AA 리더보드 표(tbody)를 찾지 못했어요');
  const body = h.slice(i, j);
  const rows = [];
  for (const tr of body.split(/<tr\b/i).slice(1)) {
    const nm = /<span class="font-medium[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(tr);
    if (!nm) continue;
    const name = cleanText(nm[1]);
    if (!name) continue;
    const eloM = /<span class="w-10 text-right">(\d+)<\/span>/i.exec(tr);
    const ciM = /±\s*(\d+)/.exec(tr);
    const orgM = /<img[^>]+alt="([^"]+?)\s+logo"/i.exec(tr);
    const tds = Array.from(tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)).map((m) => cleanText(m[1]));
    const rankLabel = tds[0] || '';
    const rank = parseInt(rankLabel, 10);
    const samples = numOrNull(String(tds[4] || '').replace(/[^\d]/g, ''));
    const released = tds[5] || null;
    const priceRaw = tds[6] || '';
    let priceUnit = null;
    let priceUsd = null;
    const imgM = /^\$([\d.,]+)\s*\/\s*1k\s+imgs?/i.exec(priceRaw);
    const minM = /^\$([\d.,]+)\s*\/\s*min/i.exec(priceRaw);
    if (imgM) { priceUnit = 'image'; priceUsd = numOrNull(imgM[1]) != null ? round(numOrNull(imgM[1]) / 1000, 6) : null; }
    else if (minM) { priceUnit = 'min'; priceUsd = numOrNull(minM[1]); }
    const elo = eloM ? Number(eloM[1]) : null;
    const ci = ciM ? Number(ciM[1]) : null;
    rows.push({
      rank: Number.isFinite(rank) ? rank : rows.length + 1,
      rankLabel: rankLabel || String(rows.length + 1),
      name,
      maker: orgM ? cleanText(orgM[1]) : '',
      elo,
      eloCi: elo != null && ci != null ? [elo - ci, elo + ci] : null,
      samples,
      released,
      priceRaw,
      priceUnit,
      priceUsd,
      noApi: !priceUsd && /no api/i.test(priceRaw),
    });
  }
  return rows;
}

/* ───────────── LMArena 리더보드 데이터셋 (HF datasets-server) ───────────── */

export function parseLmarenaRows(json, { category = 'overall' } = {}) {
  if (!json || !Array.isArray(json.rows)) throw new Error('LMArena rows 응답 형식 오류: rows 배열 없음');
  const out = [];
  for (const item of json.rows) {
    const r = item && item.row;
    if (!r || !r.model_name) continue;
    if ((r.category || 'overall') !== category) continue;
    out.push({
      rank: Number(r.rank) || out.length + 1,
      model: String(r.model_name),
      org: String(r.organization || ''),
      rating: Math.round(Number(r.rating) || 0),
      votes: Number(r.vote_count) || 0,
      publishDate: r.leaderboard_publish_date ? String(r.leaderboard_publish_date) : null,
    });
  }
  return out;
}

/* ───────────── 카테고리 조립 (AA 순위 + LMArena 투표 + Gateway 가격/기능) ───────────── */

function gatewayIndex(gwList) {
  const byId = new Map();
  const byKey = new Map();
  for (const g of gwList) {
    byId.set(g.id, g);
    byKey.set(mediaNameKey(g.name), g);
    byKey.set(mediaNameKey(String(g.id).split('/').pop()), g);
  }
  return { byId, byKey };
}

function pickGateway(gwIdx, key) {
  const aliasId = MEDIA_GW_ALIASES[key];
  if (aliasId && gwIdx.byId.has(aliasId)) return gwIdx.byId.get(aliasId);
  return gwIdx.byKey.get(key) || null;
}

function videoBasisFromGateway(perMinUsd, gw) {
  if (!gw || !(perMinUsd > 0) || !Array.isArray(gw.tiers) || !gw.tiers.length) return null;
  const hit = gw.tiers
    .filter((t) => t.resolution && t.audio !== true)
    .find((t) => Math.abs(t.usdPerSecond * 60 - perMinUsd) / perMinUsd < 0.02)
    || gw.tiers.find((t) => t.resolution && Math.abs(t.usdPerSecond * 60 - perMinUsd) / perMinUsd < 0.02);
  return hit ? hit.resolution : null;
}

function buildAaMedia({ rows, boardUrl, idPrefix, lmByKey, gwIdx, kind }) {
  const models = [];
  const seen = new Set();
  for (const r of rows) {
    const key = mediaNameKey(r.name);
    const id = `${idPrefix}-${mediaSlug(r.name)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const gw = pickGateway(gwIdx, key);
    const lm = lmByKey.get(key) || (LM_ALIASES[key] ? lmByKey.get(LM_ALIASES[key]) : null) || null;
    const maker = r.maker || (gw ? gw.maker : '');
    let priceUsd = r.priceUsd;
    let priceBasis = null;
    let priceUnit = r.priceUnit;
    if (kind === 'image') {
      // AA: $/1k imgs → 장당 USD
    } else {
      // AA: $/min → 5초 USD + 기준 해상도
      const nameBasis = /\((\d{3,4}p)\)/i.exec(r.name);
      priceBasis = nameBasis ? nameBasis[1].toLowerCase() : videoBasisFromGateway(r.priceUsd, gw || null);
    }
    const model = {
      id,
      name: r.name,
      maker,
      elo: r.elo,
      eloCi: r.eloCi,
      rank: r.rank,
      rankLabel: r.rankLabel,
      samples: r.samples,
      released: r.released,
      priceUsd,                                 // image: 장당 · video: 분당
      priceUnit,                                // 'image' | 'min' | null
      priceRaw: r.priceRaw,
      priceBasis,                               // video: 해상도(확인된 경우) 또는 null(해상도 미표기)
      noApi: r.noApi,
      free: !!priceUsd && priceUsd === 0,
      lmarena: lm ? { rank: lm.rank, rating: lm.rating, votes: lm.votes, publishDate: lm.publishDate } : null,
      gatewayId: gw ? gw.id : null,
      gateway: gw || null,
      regionId: regionIdOfMaker(maker),
      url: boardUrl,
    };
    if (kind === 'video') {
      model.pricePer5sUsd = priceUsd != null ? round((priceUsd / 60) * MEDIA_UNITS.videoSeconds, 5) : null;
    }
    models.push(model);
  }
  return models;
}

function minBy(arr, fn, tie = null) {
  let best = null;
  let bv = Infinity;
  let bt = -Infinity;
  for (const x of arr) {
    const v = fn(x);
    if (v == null || !Number.isFinite(v)) continue;
    const t = tie ? (tie(x) ?? -Infinity) : 0;
    if (v < bv || (v === bv && t > bt)) { bv = v; best = x; bt = t; }
  }
  return best;
}

export function buildImageCategory({ aaRows = [], aaEditRows = [], lmRows = [], lmEditRows = [], gwImages = [] } = {}) {
  const gwIdx = gatewayIndex(gwImages);
  const lmByKey = new Map(lmRows.map((r) => [mediaNameKey(r.model), r]));
  const lmEditByKey = new Map(lmEditRows.map((r) => [mediaNameKey(r.model), r]));
  const models = buildAaMedia({ rows: aaRows, boardUrl: AA_BOARDS.image, idPrefix: 'img', lmByKey, gwIdx, kind: 'image' });
  const edit = buildAaMedia({ rows: aaEditRows, boardUrl: AA_BOARDS.imageEdit, idPrefix: 'ed', lmByKey: lmEditByKey, gwIdx, kind: 'image' });
  const priced = models.filter((m) => m.priceUsd != null && m.priceUsd > 0 && m.elo != null);
  const quality = models.find((m) => m.elo != null) || models[0] || null;
  const value = minBy(priced, (m) => m.priceUsd, (m) => m.elo);
  const editPriced = edit.filter((m) => m.priceUsd != null && m.priceUsd > 0 && m.elo != null);
  // AA 순위에 없고 Gateway 에만 있는 그림 모델(가격 있는 것) — 순위 밖 'Gateway 추가 모델'
  const usedGw = new Set(models.map((m) => m.gatewayId).filter(Boolean));
  const extra = gwImages
    .filter((g) => !usedGw.has(g.id) && g.priceUsd != null)
    .map((g) => ({
      id: `imgw-${mediaSlug(g.id)}`, name: g.name, maker: g.maker, elo: null, eloCi: null, rank: null, rankLabel: null,
      samples: null, released: g.released, priceUsd: g.priceUsd, priceUnit: 'image', priceRaw: null, priceBasis: null,
      noApi: false, free: g.priceUsd === 0, lmarena: null, gatewayId: g.id, gateway: g, regionId: g.regionId,
      url: 'https://ai-gateway.vercel.sh/v1/models', source: 'gateway',
    }));
  return {
    models, edit, extra,
    top: {
      quality: quality ? quality.id : null,
      value: value ? value.id : null,
      free: models.find((m) => m.free) ? models.find((m) => m.free).id : null,
    },
    editTop: {
      quality: edit.find((m) => m.elo != null) ? edit.find((m) => m.elo != null).id : null,
      value: minBy(editPriced, (m) => m.priceUsd, (m) => m.elo) ? minBy(editPriced, (m) => m.priceUsd, (m) => m.elo).id : null,
    },
  };
}

export function buildVideoCategory({ aaRows = [], aaI2vRows = [], aaEditRows = [], lmRows = [], lmI2vRows = [], lmEditRows = [], gwVideos = [] } = {}) {
  const gwIdx = gatewayIndex(gwVideos);
  const lmByKey = new Map(lmRows.map((r) => [mediaNameKey(r.model), r]));
  const lmI2vByKey = new Map(lmI2vRows.map((r) => [mediaNameKey(r.model), r]));
  const lmEditByKey = new Map(lmEditRows.map((r) => [mediaNameKey(r.model), r]));
  const models = buildAaMedia({ rows: aaRows, boardUrl: AA_BOARDS.video, idPrefix: 'vid', lmByKey, gwIdx, kind: 'video' });
  const i2v = buildAaMedia({ rows: aaI2vRows, boardUrl: AA_BOARDS.videoI2v, idPrefix: 'i2v', lmByKey: lmI2vByKey, gwIdx, kind: 'video' });
  const edit = buildAaMedia({ rows: aaEditRows, boardUrl: AA_BOARDS.videoEdit, idPrefix: 'ved', lmByKey: lmEditByKey, gwIdx, kind: 'video' });
  const priced = models.filter((m) => m.pricePer5sUsd != null && m.pricePer5sUsd > 0 && m.elo != null);
  const quality = models.find((m) => m.elo != null) || models[0] || null;
  const value = minBy(priced, (m) => m.pricePer5sUsd, (m) => m.elo);
  const usedGw = new Set([...models, ...i2v, ...edit].map((m) => m.gatewayId).filter(Boolean));
  const extra = gwVideos
    .filter((g) => !usedGw.has(g.id) && g.pricePer5sUsd != null && g.pricePer5sUsd > 0)
    .map((g) => ({
      id: `vidw-${mediaSlug(g.id)}`, name: g.name, maker: g.maker, elo: null, eloCi: null, rank: null, rankLabel: null,
      samples: null, released: g.released, priceUsd: g.pricePer5sUsd != null ? round((g.pricePer5sUsd / MEDIA_UNITS.videoSeconds) * 60, 4) : null,
      priceUnit: 'min', priceRaw: null, priceBasis: g.priceBasis, pricePer5sUsd: g.pricePer5sUsd,
      noApi: false, free: g.free, lmarena: null, gatewayId: g.id, gateway: g, regionId: g.regionId,
      url: 'https://ai-gateway.vercel.sh/v1/models', source: 'gateway',
    }));
  return {
    models, i2v, edit, extra,
    top: {
      quality: quality ? quality.id : null,
      value: value ? value.id : null,
      free: models.find((m) => m.free) ? models.find((m) => m.free).id : null,
    },
    i2vTop: { quality: i2v.find((m) => m.elo != null) ? i2v.find((m) => m.elo != null).id : null },
    editTop: { quality: edit.find((m) => m.elo != null) ? edit.find((m) => m.elo != null).id : null },
  };
}

export function buildVoiceCategory({ gwSpeech = [] } = {}) {
  const models = [...gwSpeech].sort((a, b) => (a.per1kUsd - b.per1kUsd) || a.name.localeCompare(b.name));
  const free = models.filter((m) => m.free);
  const paid = models.filter((m) => !m.free);
  const value = paid.length ? paid.reduce((a, b) => (b.per1kUsd < a.per1kUsd ? b : a)) : null;
  return {
    models,
    top: { value: value ? value.id : null, free: free.length ? free[0].id : null },
  };
}
