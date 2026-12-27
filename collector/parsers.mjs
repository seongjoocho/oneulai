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
