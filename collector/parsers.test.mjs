// 오늘의AI 수집기 단위 테스트 — node --test collector/parsers.test.mjs
// 픽스처는 실제 OpenRouter models API 응답과 같은 모양(필드명·타입 동일)만 사용.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toPerM, round, isFreePricing, isAliasModel, isBatchOrTee, providerOf, shortName,
  normalizeModel, parseModelList, buildRankings, buildSnapshot, diffSnapshots, buildPick,
  hasAnyBenchmark, formatUsd, formatCtx, createdDateKst,
  isAiRelated, isAiHnStory, filterHnStories, normalizeHn, filterLobsters, normalizeLobsters,
  normalizeHf, selectHfPapers, selectIssues, cleanText, hostOf,
} from './parsers.mjs';
import { AI_TIPS, pickDailyTip } from './tips.mjs';

const NOW = Date.parse('2026-12-27T21:30:00+09:00');

function rawModel(over = {}) {
  const base = {
    id: 'anthropic/claude-opus-5.6',
    canonical_slug: 'anthropic/claude-opus-5.6',
    name: 'Anthropic: Claude Opus 5.6',
    created: Math.floor(Date.parse('2026-12-22T03:22:00Z') / 1000),
    description: '  Claude Opus 5.6 is a frontier model.  ',
    context_length: 1000000,
    architecture: { modality: 'text+image->text', input_modalities: ['text', 'image'], output_modalities: ['text'] },
    pricing: { prompt: '0.000004', completion: '0.00002' },
    is_open_weight: false,
    top_provider: { context_length: 1000000 },
    benchmarks: {
      design_arena: [
        { arena: 'models', category: 'codecategories', elo: 1527, win_rate: 68.3, rank: 2 },
        { arena: 'models', category: 'website', elo: 1500, win_rate: 61, rank: 3 },
        { arena: 'models', category: '3d', elo: 1521, win_rate: 71, rank: 2 },
      ],
      artificial_analysis: {
        intelligence_index: 65, coding_index: null, agentic_index: null,
        strategy_and_ops_index: 74, legal_index: 60, openness_index: 20,
        engineering_index: 62, healthcare_and_medical_index: 58, economics_index: 66,
        multilingual_index: 70, cyber_index: 55, finance_and_accounting_index: 63,
        decision_index: null, coding_agent_index: 64,
      },
    },
  };
  return {
    ...base, ...over,
    pricing: over.pricing ? { ...over.pricing } : base.pricing,
    benchmarks: over.benchmarks !== undefined ? over.benchmarks : base.benchmarks,
    architecture: over.architecture || base.architecture,
  };
}

const freeRaw = rawModel({
  id: 'nvidia/nemotron-3.5-super-vl:free', name: 'NVIDIA: Nemotron 3.5 Super VL (free)',
  created: Math.floor(Date.parse('2026-12-24T11:07:00Z') / 1000),
  pricing: { prompt: '0', completion: '0' }, context_length: 1000000,
  benchmarks: { design_arena: [], artificial_analysis: { intelligence_index: 13, strategy_and_ops_index: 21 } },
});
const lyriaRaw = rawModel({
  id: 'google/lyria-4', name: 'Google: Lyria 4', created: Math.floor(Date.parse('2026-12-16T08:07:00Z') / 1000),
  pricing: { prompt: '0', completion: '0', request: '0.1' }, context_length: 1000000, benchmarks: { design_arena: [], artificial_analysis: null },
});
const cheapRaw = rawModel({
  id: 'deepseek/deepseek-v4.1-flash-1214', name: 'DeepSeek: DeepSeek V4.1 Flash 1214',
  created: Math.floor(Date.parse('2026-12-14T21:23:00Z') / 1000),
  pricing: { prompt: '0.00000002', completion: '0.0000001' }, context_length: 262144,
  benchmarks: { design_arena: [], artificial_analysis: { intelligence_index: 40, strategy_and_ops_index: 50, multilingual_index: 60 } },
});
const codingTopRaw = rawModel({
  id: 'openai/gpt-6.3-astra', name: 'OpenAI: GPT-6.3 Astra',
  pricing: { prompt: '0.000008', completion: '0.00004' }, context_length: 1000000,
  benchmarks: { design_arena: [{ arena: 'models', category: 'codecategories', elo: 1542, win_rate: 70, rank: 1 }], artificial_analysis: { intelligence_index: 61, strategy_and_ops_index: 66 } },
});
const batchRaw = rawModel({
  id: 'anthropic/claude-opus-5.6:batch', name: 'Anthropic: Claude Opus 5.6 (batch)',
  pricing: { prompt: '0.000002', completion: '0.00001' },
});
const teeRaw = rawModel({
  id: 'anthropic/claude-opus-5.6:tee', name: 'Anthropic: Claude Opus 5.6 (TEE)',
  pricing: { prompt: '0.000004', completion: '0.00002' },
});
const aliasRaw = rawModel({
  id: '~anthropic/claude-opus-latest', name: 'Anthropic: Claude Opus Latest',
});
const noScoreRaw = rawModel({
  id: 'acme/tiny-chat', name: 'Acme: Tiny Chat', pricing: { prompt: '0.000001', completion: '0.000002' },
  context_length: 128000, created: Math.floor(Date.parse('2025-01-01T00:00:00Z') / 1000),
  benchmarks: { design_arena: [], artificial_analysis: null },
});

/* ───────── 단가·무료 판정 ───────── */

test('toPerM: 1토큰당 달러 문자열 → 1M 토큰당 달러', () => {
  assert.equal(round(toPerM('0.000004'), 6), 4);
  assert.equal(round(toPerM('0.000000029'), 6), 0.029);
  assert.equal(toPerM('0'), 0);
  assert.equal(toPerM(undefined), 0);
  assert.equal(toPerM('not-a-number'), 0);
});

test('isFreePricing: 입력·출력 0 + 요청당 과금 0 일 때만 무료', () => {
  assert.equal(isFreePricing({ prompt: '0', completion: '0' }), true);
  assert.equal(isFreePricing({ prompt: '0', completion: '0', request: '0' }), true);
  assert.equal(isFreePricing({ prompt: '0', completion: '0', input_cache_read: '0' }), true);
  assert.equal(isFreePricing({ prompt: '0', completion: '0', request: '0.1' }), false, 'Lyria 같은 요청당 과금 모델은 무료 아님');
  assert.equal(isFreePricing({ prompt: '0', completion: '0', web_search: '0.01' }), false);
  assert.equal(isFreePricing({ prompt: '0.000001', completion: '0' }), false);
  assert.equal(isFreePricing(null), false);
});

test('providerOf / shortName / 별칭·batch·tee 판별', () => {
  assert.equal(providerOf('Anthropic: Claude Opus 5.6', 'anthropic/claude-opus-5.6'), 'Anthropic');
  assert.equal(shortName('Anthropic: Claude Opus 5.6 (batch)'), 'Claude Opus 5.6 (batch)');
  assert.equal(providerOf('Free Models Router', 'openrouter/free'), 'Openrouter');
  assert.equal(isAliasModel('~z-ai/glm-latest:free'), true);
  assert.equal(isAliasModel('z-ai/glm-5.3:free'), false);
  assert.equal(isBatchOrTee('anthropic/claude-opus-5.6:batch', 'Anthropic: Claude Opus 5.6 (batch)'), true);
  assert.equal(isBatchOrTee('anthropic/claude-opus-5.6:tee', 'Anthropic: Claude Opus 5.6 (TEE)'), true);
  assert.equal(isBatchOrTee('anthropic/claude-opus-5.6', 'Anthropic: Claude Opus 5.6'), false);
});

/* ───────── 모델 정규화 ───────── */

test('normalizeModel: 가격·컨텍스트·벤치마크·링크·플래그', () => {
  const m = normalizeModel(rawModel(), { nowMs: NOW });
  assert.equal(m.n, 'Claude Opus 5.6');
  assert.equal(m.p, 'Anthropic');
  assert.equal(m.ctx, 1000000);
  assert.equal(m.pin, 4);
  assert.equal(m.pout, 20);
  assert.equal(m.pavg, 12);
  assert.equal(m.free, false);
  assert.equal(m.ii, 65);
  assert.equal(m.so, 74);
  assert.equal(m.ca, 64);
  assert.equal(m.ce, 1527);
  assert.deepEqual(m.da.codecategories, [1527, 2, 68.3]);
  assert.equal(m.da['3d'], undefined, '상세 시트용 3종(코딩·웹·게임) 외 아레나 범주는 저장하지 않음');
  assert.equal(m.url, 'https://openrouter.ai/anthropic/claude-opus-5.6');
  assert.equal(m.new, true, '12-22 생성 → 12-27 기준 7일 이내 신모델');
  assert.equal(m.batch, false);
  assert.equal(m.alias, false);
  assert.equal(m.createdDate, '2026-12-22');
  assert.equal(m.v, round(65 / 12, 2));
  assert.equal(hasAnyBenchmark(m), true);
});

test('normalizeModel: 무료 모델은 free=true · 가성비 점수 없음', () => {
  const m = normalizeModel(freeRaw, { nowMs: NOW });
  assert.equal(m.free, true);
  assert.equal(m.pin, 0);
  assert.equal(m.v, null);
  assert.equal(m.alias, false);
  assert.equal(m.url, 'https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free');
});

test('normalizeModel: 요청당 과금(Lyria)은 free=false, 별칭은 url 에서 ~ 제거', () => {
  const l = normalizeModel(lyriaRaw, { nowMs: NOW });
  assert.equal(l.free, false);
  const a = normalizeModel(aliasRaw, { nowMs: NOW });
  assert.equal(a.alias, true);
  assert.equal(a.url, 'https://openrouter.ai/anthropic/claude-opus-latest');
});

test('normalizeModel: 지능 30 미만은 가성비 후보에서 제외 · 오래된 모델은 new=false', () => {
  const m = normalizeModel(noScoreRaw, { nowMs: NOW });
  assert.equal(m.ii, null);
  assert.equal(m.v, null);
  assert.equal(m.new, false);
  const low = normalizeModel({ ...cheapRaw, benchmarks: { design_arena: [], artificial_analysis: { intelligence_index: 19 } } }, { nowMs: NOW });
  assert.equal(low.v, null);
});

test('parseModelList: 형식 오류는 throw', () => {
  assert.throws(() => parseModelList(null));
  assert.throws(() => parseModelList({ data: 'nope' }));
  assert.equal(parseModelList({ data: [1, 2] }).length, 2);
});

/* ───────── 랭킹 ───────── */

function fixtureModels() {
  return [rawModel(), freeRaw, lyriaRaw, cheapRaw, codingTopRaw, batchRaw, teeRaw, aliasRaw, noScoreRaw]
    .map((r) => normalizeModel(r, { nowMs: NOW }));
}

test('buildRankings: batch·tee·alias 는 성능·코딩·추론·가성비·전체에서 제외, 무료 목록엔 free 만', () => {
  const r = buildRankings(fixtureModels());
  for (const list of [r.all, r.coding, r.writing, r.value]) {
    assert.equal(list.includes('anthropic/claude-opus-5.6:batch'), false);
    assert.equal(list.includes('anthropic/claude-opus-5.6:tee'), false);
    assert.equal(list.includes('~anthropic/claude-opus-latest'), false);
  }
  assert.deepEqual(r.free, ['nvidia/nemotron-3.5-super-vl:free']);
  assert.equal(r.free.includes('google/lyria-4'), false, '요청당 과금 모델은 무료 랭킹 제외');
});

test('buildRankings: 전체 랭킹은 지능 지수 내림차순 → 점수 없는 모델은 뒤(컨텍스트 순)', () => {
  const r = buildRankings(fixtureModels());
  assert.equal(r.all[0], 'anthropic/claude-opus-5.6');       // ii 65
  assert.equal(r.all[1], 'openai/gpt-6.3-astra');            // ii 61
  assert.equal(r.all[2], 'deepseek/deepseek-v4.1-flash-1214'); // ii 40
  assert.equal(r.all[3], 'nvidia/nemotron-3.5-super-vl:free'); // ii 13
  const lastTwo = r.all.slice(-2);
  assert.ok(lastTwo.includes('google/lyria-4') && lastTwo.includes('acme/tiny-chat'), '점수 없는 모델은 맨 뒤');
  assert.equal(r.all.at(-1), 'acme/tiny-chat', '같은 무점수끼리는 컨텍스트 큰 쪽이 먼저');
});

test('buildRankings: 코딩은 Design Arena Elo, 글쓰기는 Artificial Analysis 다국어 지수 내림차순', () => {
  const r = buildRankings(fixtureModels());
  assert.equal(r.coding[0], 'openai/gpt-6.3-astra');          // Elo 1542
  assert.equal(r.coding[1], 'anthropic/claude-opus-5.6');     // Elo 1527
  assert.equal(r.coding.includes('deepseek/deepseek-v4.1-flash-1214'), false, 'Design Arena Elo 없는 모델은 코딩 랭킹 제외');
  assert.equal(r.writing[0], 'anthropic/claude-opus-5.6');    // 다국어 70
  assert.equal(r.writing[1], 'deepseek/deepseek-v4.1-flash-1214'); // 다국어 60
  assert.equal(r.writing.includes('openai/gpt-6.3-astra'), false, '다국어 지수 없는 모델은 글쓰기 랭킹 제외');
  assert.equal(r.reasoning, undefined, '추론 칩은 글쓰기·코딩·가성비·공짜 로 재편');
});

test('normalizeModel: 벤치마크 null 값은 0 이 아니라 null 로 유지 (Number(null) 함정 방지)', () => {
  const nulls = { intelligence_index: null, strategy_and_ops_index: null, coding_agent_index: null, multilingual_index: null, openness_index: null };
  const m = normalizeModel(rawModel({ benchmarks: { design_arena: [], artificial_analysis: nulls } }), { nowMs: NOW });
  assert.equal(m.ii, null);
  assert.equal(m.so, null);
  assert.equal(m.ca, null);
  assert.equal(m.ml, null);
  assert.equal(hasAnyBenchmark(m), false);
  const empty = normalizeModel(rawModel({ benchmarks: { design_arena: [], artificial_analysis: {} } }), { nowMs: NOW });
  assert.equal(empty.ii, null);
});

test('buildRankings: 가성비(지능 30+ ÷ 평균 $/1M)는 DeepSeek 이 1등', () => {
  const r = buildRankings(fixtureModels());
  assert.equal(r.value[0], 'deepseek/deepseek-v4.1-flash-1214'); // 40 / 0.06 = 666.67
  const models = fixtureModels();
  const cheap = models.find((m) => m.id === r.value[0]);
  assert.equal(cheap.v, round(40 / 0.06, 2));
  const free = models.find((m) => m.free);
  assert.equal(r.value.includes(free.id), false);
});

/* ───────── 스냅샷 · diff ───────── */

test('buildSnapshot → diffSnapshots: 첫 수집은 created 7일 이내 무료·유료(중복 제외) 신모델, 가격 인하 0', () => {
  const models = fixtureModels();
  const snap = buildSnapshot(models, { nowIso: '2026-12-27T21:30:00+09:00' });
  assert.equal(snap.count, models.length);
  assert.equal(snap.prices['anthropic/claude-opus-5.6'][0], 4);
  const changes = diffSnapshots(models, null, { nowMs: NOW });
  assert.equal(changes.basis, 'created');
  assert.deepEqual(changes.priceDrops, []);
  assert.ok(changes.newModels.includes('anthropic/claude-opus-5.6'));
  assert.equal(changes.newModels.includes('anthropic/claude-opus-5.6:batch'), false);
  assert.equal(changes.newModels.includes('anthropic/claude-opus-5.6:tee'), false);
  assert.equal(changes.newModels.includes('~anthropic/claude-opus-latest'), false);
  assert.equal(changes.newModels.includes('nvidia/nemotron-3.5-super-vl:free'), true);
  assert.equal(changes.newModels.includes('deepseek/deepseek-v4.1-flash-1214'), false, '생성일이 오래된 기존 모델은 제외');
});

test('diffSnapshots: 직전 스냅샷 대비 신규 모델 추가 · 30% 인하 감지 · 인상은 무시', () => {
  const models = fixtureModels();
  const prev = buildSnapshot(models, { nowIso: '2026-12-27T09:00:00+09:00' });
  // 하루 만에: Opus 가 입력 4→2.8 (-30%), GPT-6.3 Astra 출력 40→48(+20%, 무시)
  models.find((m) => m.id === 'anthropic/claude-opus-5.6').pin = 2.8;
  models.find((m) => m.id === 'openai/gpt-6.3-astra').pout = 48;
  // 새 모델 추가
  const added = normalizeModel(rawModel({ id: 'newco/fresh-1', name: 'NewCo: Fresh 1', pricing: { prompt: '0.000001', completion: '0.000003' } }), { nowMs: NOW });
  models.push(added);
  const changes = diffSnapshots(models, prev, { nowMs: NOW });
  assert.equal(changes.basis, 'snapshot');
  assert.deepEqual(changes.addedSincePrev, ['newco/fresh-1']);
  assert.ok(changes.newModels.includes('newco/fresh-1'), '직전 스냅샷 이후 추가분은 새 모델에 포함');
  assert.ok(changes.newModels.includes('anthropic/claude-opus-5.6'), '최근 7일 출시 모델은 계속 새 모델 목록에');
  assert.equal(changes.newModels.includes('deepseek/deepseek-v4.1-flash-1214'), false, '오래된 기존 모델은 제외');
  assert.equal(changes.priceDrops.length, 1);
  assert.equal(changes.priceDrops[0].id, 'anthropic/claude-opus-5.6');
  assert.equal(changes.priceDrops[0].pct, -30);
  assert.equal(changes.priceDrops[0].field, 'in');
  assert.equal(changes.priceDrops[0].from[0], 4);
  assert.equal(changes.priceDrops[0].to[0], 2.8);
});

test('diffSnapshots: 1% 미만 변동은 노이즈로 무시 · 0원(무료화)은 -100% 로 기록', () => {
  const a = normalizeModel(rawModel(), { nowMs: NOW });
  const b = normalizeModel(cheapRaw, { nowMs: NOW });
  const prev = buildSnapshot([a, b], { nowIso: 'x' });
  a.pin = 3.98;        // -0.5% → 무시
  b.pin = 0; b.pout = 0; b.free = true; b.pavg = 0;
  const ch = diffSnapshots([a, b], prev, { nowMs: NOW });
  assert.equal(ch.priceDrops.length, 1);
  assert.equal(ch.priceDrops[0].id, b.id);
  assert.equal(ch.priceDrops[0].pct, -100);
});

/* ───────── 오늘의 AI 픽 ───────── */

test('buildPick: 이번 주 새 모델이 종합 1위 → new-top 신호 · 한/영 문장 · 프롬프트', () => {
  const models = fixtureModels();
  const rankings = buildRankings(models);
  const changes = diffSnapshots(models, null, { nowMs: NOW });
  const pick = buildPick(models, rankings, changes, null);
  assert.equal(pick.signal, 'new-top');
  assert.equal(pick.modelId, 'anthropic/claude-opus-5.6');
  assert.match(pick.changed.ko, /이번 주 새로 나온 Claude Opus 5\.6/);
  assert.match(pick.changed.en, /New this week: Claude Opus 5\.6/);
  assert.match(pick.reason.ko, /지능 지수 65점\(전체 1위\)/);
  assert.match(pick.reason.en, /Intelligence index 65 \(#1 overall\)/);
  assert.ok(pick.prompt.ko.length > 20 && pick.prompt.en.length > 20);
  assert.ok(pick.tipId, '생활형 꿀팁 프롬프트가 픽에 붙는다');
  assert.equal(pick.url, 'https://openrouter.ai/anthropic/claude-opus-5.6');
});

test('pickDailyTip: KST 날짜마다 꿀팁이 돌아가고 한/영 프롬프트가 분리돼 있다', () => {
  const a = pickDailyTip('2026-12-27');
  const b = pickDailyTip('2026-12-28');
  assert.ok(a.tip && a.tip.prompt.ko && a.tip.prompt.en);
  assert.notEqual(a.idx, b.idx, '다음 날에는 다음 꿀팁');
  assert.equal(pickDailyTip('2026-12-27').tip.id, a.tip.id, '같은 날은 같은 꿀팁');
  const pick = buildPick(fixtureModels(), buildRankings(fixtureModels()), { basis: 'created', newModels: [], priceDrops: [] }, null, { dateKst: '2026-12-27' });
  assert.equal(pick.tipId, a.tip.id);
  assert.equal(pick.prompt.ko, a.tip.prompt.ko);
  assert.match(pick.promptLabel.ko, /바로 쓰는 프롬프트 · /);
});

test('buildPick: 가격 인하가 있으면 가장 큰 인하 모델을 픽으로', () => {
  const models = fixtureModels();
  const rankings = buildRankings(models);
  const changes = {
    basis: 'snapshot', newModels: [],
    priceDrops: [{ id: 'openai/gpt-6.3-astra', pct: -25, pctIn: -25, pctOut: null, field: 'in', from: [8, 40], to: [6, 40] }],
  };
  const pick = buildPick(models, rankings, changes, { top: { overall: 'anthropic/claude-opus-5.6', free: 'x' } });
  assert.equal(pick.signal, 'price-drop');
  assert.equal(pick.modelId, 'openai/gpt-6.3-astra');
  assert.match(pick.changed.ko, /25% 내렸어요/);
  assert.match(pick.reason.en, /Price cut by 25%/);
});

test('buildPick: 변동이 없으면 어제와 같은 1위(same), 첫 수집이면 top', () => {
  const models = fixtureModels().map((m) => ({ ...m, new: false }));
  const rankings = buildRankings(models);
  const changes = { basis: 'snapshot', newModels: [], priceDrops: [] };
  const same = buildPick(models, rankings, changes, { top: { overall: 'anthropic/claude-opus-5.6', free: rankings.free[0] } });
  assert.equal(same.signal, 'same');
  assert.match(same.changed.ko, /어제와 같은 1위예요/);
  const first = buildPick(models, rankings, changes, null);
  assert.equal(first.signal, 'top');
  assert.match(first.changed.ko, /오늘의 성능 1등은 Claude Opus 5\.6/);
});

test('buildPick: 무료 1등이 바뀌면 free-change', () => {
  const models = fixtureModels().map((m) => ({ ...m, new: false }));
  const rankings = buildRankings(models);
  const changes = { basis: 'snapshot', newModels: [], priceDrops: [] };
  const pick = buildPick(models, rankings, changes, { top: { overall: rankings.all[0], free: 'old/free-model' } });
  assert.equal(pick.signal, 'free-change');
  assert.equal(pick.modelId, 'nvidia/nemotron-3.5-super-vl:free');
  assert.match(pick.changed.ko, /무료 1등이 바뀌었어요/);
});

/* ───────── 포맷터 ───────── */

test('formatUsd · formatCtx · createdDateKst', () => {
  assert.equal(formatUsd(0), '0');
  assert.equal(formatUsd(0.029), '0.029');
  assert.equal(formatUsd(1.5), '1.5');
  assert.equal(formatUsd(12), '12');
  assert.equal(formatCtx(1048576), '1M');
  assert.equal(formatCtx(262144), '262K');
  assert.equal(formatCtx(0), '—');
  assert.equal(createdDateKst(Date.parse('2026-12-22T03:22:00Z') / 1000), '2026-12-22');
});

/* ───────── 이슈 소스 ───────── */

test('AI 키워드 필터: AI 기사 true · 일반 보안/리눅스 기사 false', () => {
  assert.equal(isAiRelated('Frontier AI arrives in laptop-sized open models approximately 11 months later'), true);
  assert.equal(isAiRelated('Japan\'s word of the year is \'gyurareru\', a term for losing your job to AI'), true);
  assert.equal(isAiRelated('New Collision Attacks on SHA-512 (37- and 38-step practical collisions)'), false);
  assert.equal(isAiRelated('Asahi Linux Progress Linux 7.4'), false);
  assert.equal(isAiRelated('10-411: Compilers for Machine Learning'), true);
  assert.equal(isAiRelated('Rust’s LLM policy doesn’t work'), true);
  assert.equal(isAiRelated('The Grug Brained AI-Developer: An LLM appendix (2025)'), true);
  assert.equal(isAiRelated('WorldFlow – Large-scale Text-to-Video Generation in Representation Space'), true);
  assert.equal(isAiRelated('Dither is a programming language for creative coding'), false);
  assert.equal(isAiRelated('AI'), true, '단어 경계: 대문자 약어');
});

test('HN: AI 기사만 골라내고 호스트(openai.com 등)도 잡는다', () => {
  const items = [
    { id: 1, type: 'story', title: 'Frontier AI arrives in laptop-sized open models', score: 1068, descendants: 414, time: 1798369856, url: 'https://epoch.ai/x', by: 'a' },
    { id: 2, type: 'story', title: 'New Collision Attacks on SHA-512', score: 64, descendants: 14, time: 1798369856, url: 'https://eprint.iacr.org/2026/3595' },
    { id: 3, type: 'story', title: 'A new API for structured outputs', score: 20, descendants: 3, time: 1798369856, url: 'https://openai.com/index/structured' },
    { id: 4, type: 'job', title: 'AI Engineer', score: 1, time: 1798369856 },
    { id: 5, type: 'story', title: 'Ask HN: How are you hoping to build a business in the AI era?', score: 194, descendants: 278, time: 1798369856 },
  ];
  const f = filterHnStories(items);
  assert.deepEqual(f.map((x) => x.id), [1, 3, 5]);
  assert.equal(isAiHnStory(items[1]), false);
  const n = normalizeHn(items[0]);
  assert.equal(n.id, 'hn-1');
  assert.equal(n.src, 'hn');
  assert.equal(n.kind, 'news');
  assert.equal(n.domain, 'epoch.ai');
  assert.equal(n.points, 1068);
  assert.equal(n.comments, 414);
  assert.equal(n.discuss, 'https://news.ycombinator.com/item?id=1');
  const noUrl = normalizeHn(items[4]);
  assert.equal(noUrl.url, 'https://news.ycombinator.com/item?id=5');
});

test('Lobsters: 제목·태그 기준 AI 필터 — 요약문만 관련된 글은 제외', () => {
  const items = [
    { short_id: 'a', title: 'Rust’s LLM policy doesn’t work', url: '', score: 11, comment_count: 0, created_at: '2026-12-26T13:56:57.124-06:00', tags: ['rust'], description_plain: '' },
    { short_id: 'b', title: 'Dev Mystery Hunt', url: 'https://x.dev', score: 14, comment_count: 0, created_at: '2026-12-26T13:56:57.124-06:00', tags: ['games'], description_plain: 'a puzzle about AI models' },
    { short_id: 'c', title: 'The Grug Brained AI-Developer: An LLM appendix', url: 'https://x.dev/2', score: 58, comment_count: 36, created_at: '2026-12-26T13:56:57.124-06:00', tags: ['ai', 'programming'], description_plain: '' },
  ];
  const f = filterLobsters(items);
  assert.deepEqual(f.map((x) => x.short_id), ['a', 'c']);
  const n = normalizeLobsters(items[0]);
  assert.equal(n.id, 'lob-a');
  assert.equal(n.src, 'lobsters');
  assert.equal(n.url, 'https://lobste.rs/s/a');
  assert.equal(n.comments, 0);
  assert.equal(n.points, 11);
});

test('HF Daily Papers: upvote 는 paper.upvotes 에서 · 상위 추천순 · 요약 정리', () => {
  const raw = [
    { title: 'Paper A', publishedAt: '2026-12-23T19:00:00.000Z', numComments: 2, upvotes: null,
      paper: { id: '2612.1', upvotes: 5, authors: [{ name: 'Ann' }], summary: '  Short   summary  ', publishedAt: '2026-12-24T00:00:00.000Z' } },
    { title: 'Paper B', publishedAt: '2026-12-23T19:00:00.000Z', numComments: 5, upvotes: null,
      paper: { id: '2612.2', upvotes: 181, authors: [{ name: 'Bob' }], summary: 'Top paper ' + 'x'.repeat(400) } },
    { title: 'Paper C', publishedAt: '2026-12-22T19:00:00.000Z', numComments: 1, upvotes: null,
      paper: { id: '2612.3', upvotes: 222, authors: [{ name: 'Cid' }], summary: 'Top one' } },
  ];
  const top = selectHfPapers(raw, 2);
  assert.equal(top.length, 2);
  assert.equal(top[0].id, 'hf-2612.3');
  assert.equal(top[0].points, 222);
  assert.equal(top[1].id, 'hf-2612.2');
  assert.equal(top[1].url, 'https://huggingface.co/papers/2612.2');
  assert.equal(top[1].kind, 'paper');
  assert.ok(top[1].summary.length <= 240);
  const single = normalizeHf(raw[0]);
  assert.equal(single.points, 5);
  assert.equal(single.summary, 'Short summary');
  assert.equal(single.by, 'Ann');
  assert.equal(single.ts, Date.parse('2026-12-23T19:00:00.000Z'));
});

test('selectIssues: HN → HF → Lobsters 번갈아 섞고 중복 제거 · 총 14건 상한', () => {
  const mk = (n, p) => ({ id: n, type: 'story', title: `AI story ${n}`, score: p, descendants: 1, time: 1798369856, url: 'https://example.com/' + n });
  const hn = [mk(1, 10), mk(2, 20), mk(3, 30), mk(1, 40)]; // story 1 제목 중복 → 1건으로 합침
  const hf = [{ id: 'hf-a', src: 'hf', kind: 'paper', title: 'Paper A', url: 'u', points: 50, comments: 1, ts: 1, summary: '' }];
  const lob = [{ short_id: 'l1', title: 'AI lobsters', url: '', score: 7, comment_count: 2, created_at: '2026-12-26T13:56:57Z', tags: [] }];
  const out = selectIssues({ hn, hf, lobsters: lob }, { limit: 14 });
  assert.equal(out.length, 5);
  assert.deepEqual(out.map((x) => x.src), ['hn', 'hf', 'lobsters', 'hn', 'hn']);
  assert.equal(out[0].title, 'AI story 3', 'HN 안에서는 점수 내림차순');
  assert.equal(out[3].title, 'AI story 2');
  assert.equal(out[4].title, 'AI story 1');
  const titles = out.map((x) => x.title);
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(cleanText(' a <b>bold</b> &amp; more '), 'a bold & more');
  assert.equal(hostOf('https://www.anthropic.com/news/x'), 'anthropic.com');
});

test('AI_TIPS: 생활형 꿀팁 6장 — 한/영 제목·설명·프롬프트가 모두 분리돼 있다', () => {
  assert.equal(AI_TIPS.length, 6);
  const ids = new Set(AI_TIPS.map((t) => t.id));
  assert.equal(ids.size, 6);
  for (const t of AI_TIPS) {
    for (const k of ['ko', 'en']) {
      assert.ok(t.title[k].length > 3, `${t.id} title.${k}`);
      assert.ok(t.desc[k].length > 8, `${t.id} desc.${k}`);
      assert.ok(t.prompt[k].length > 40, `${t.id} prompt.${k}`);
    }
    assert.notEqual(t.prompt.ko, t.prompt.en, `${t.id}: 번역이 아니라 별도 필드`);
    assert.match(t.prompt.ko, /\[/, '붙여넣기 자리 표시');
  }
  assert.ok(AI_TIPS.some((t) => /메일/.test(t.title.ko)));
  assert.ok(AI_TIPS.some((t) => /일정/.test(t.title.ko)));
  assert.ok(AI_TIPS.some((t) => /번역/.test(t.title.ko)));
  assert.ok(AI_TIPS.some((t) => /요약/.test(t.title.ko)));
});

/* ═════════════ v0.3 — 미디어(그림·영상·음성) · 지원국 테스트 ═════════════ */

import { readFileSync } from 'node:fs';
import {
  mediaNameKey, mediaSlug, normalizeGatewayImage, normalizeGatewayVideo, normalizeGatewaySpeech,
  parseGatewayModels, parseAaLeaderboard, parseLmarenaRows,
  buildImageCategory, buildVideoCategory, buildVoiceCategory, MEDIA_UNITS,
} from './parsers.mjs';
import {
  parseAnthropicRegions, parseOpenaiRegions, parseGoogleRegions, regionStatus, daysBetween, buildRegionEntry,
} from './regions.mjs';

/* 실제 응답의 모양 그대로 축약한 조각 (Vercel AI Gateway /v1/models · Artificial Analysis 표 · LMArena HF rows) */
const GW_IMAGE = {
  id: 'bfl/flux-3.1-image', object: 'model', owned_by: 'bfl', name: 'FLUX 3.1 Image', type: 'image',
  description: 'FLUX 3.1 Image generates and edits images.',
  modalities: { input: ['text', 'image'], output: ['image'] },
  released: 1796601600,
  pricing: { image: '0.015', image_dimension_quality_pricing: [
    { size: '1024x1024', cost: '0.015' }, { size: '2048x2048', cost: '0.03' }, { size: '1024x1024', quality: 'fast', cost: '0.0075' },
  ] },
};
const GW_IMAGE_OPENAI = {
  id: 'openai/gpt-image-2.6-sunburst', object: 'model', owned_by: 'openai', name: 'GPT Image 2.6 Sunburst', type: 'image',
  description: 'OpenAI image model.', modalities: { input: ['text', 'image'], output: ['image'] }, pricing: {},
};
const GW_VIDEO = {
  id: 'klingai/kling-4.5-preview', object: 'model', owned_by: 'klingai', name: 'Kling 4.5 Preview', type: 'video',
  description: 'Kling video model.',
  video_capabilities: { supported_resolutions: ['480p', '1080p'], supported_durations_seconds: [5, 10], generate_audio: true, supported_aspect_ratios: ['16:9', '9:16'], supported_operations: ['text-to-video'] },
  pricing: { video_duration_pricing: [{ resolution: '480p', cost_per_second: '0.066' }, { resolution: '1080p', cost_per_second: '0.246' }] },
};
const GW_SPEECH = {
  id: 'openai/tts-1', object: 'model', owned_by: 'openai', name: 'TTS-1', type: 'speech', description: 'TTS model.',
  pricing: { input: '0.000015', speech_input_character_cost: '0.000015' },
};
const GW_MUSIC = {
  id: 'elevenlabs/music-v2.5', object: 'model', owned_by: 'elevenlabs', name: 'Eleven Music v2.5', type: 'speech',
  pricing: { speech_output_cost_per_second: '0.0025' },
};
const GW_FREE_SPEECH = {
  id: 'fish-audio/s3-pro-free', object: 'model', owned_by: 'fish-audio', name: 'S3 Pro Free', type: 'speech',
  pricing: { input: '0', speech_input_character_cost: '0' },
};

const AA_HTML = `<table><tbody class="x">
<tr class="border-b"><td>1</td><td>1</td><td><div><img alt="OpenAI logo" src="/x.svg"/><div><span class="font-medium min-w-0 truncate">GPT Image 2.6 Sunburst (max)</span><button></button></div></div></td><td><span><span class="w-10 text-right">1265</span><span>±13</span></span></td><td>6,391</td><td>Nov 2026</td><td>$210.72 /1k imgs</td></tr>
<tr class="border-b"><td>5</td><td>5</td><td><div><img alt="Google logo" src="/g.svg"/><div><span class="font-medium min-w-0 truncate">Nano Banana 3</span><button></button></div></div></td><td><span><span class="w-10 text-right">1214</span><span>±12</span></span></td><td>9,072</td><td>Dec 2026</td><td>$33.60 /1k imgs</td></tr>
<tr class="border-b"><td>32-36</td><td>32-36</td><td><div><img alt="Alibaba logo" src="/a.svg"/><div><span class="font-medium min-w-0 truncate">Qwen-Image-2.1</span><button></button></div></div></td><td><span><span class="w-10 text-right">1046</span><span>±11</span></span></td><td>7,390</td><td>Sep 2026</td><td>No API available</td></tr>
</tbody></table>`;
const AA_VIDEO_HTML = `<table><tbody>
<tr class="border-b"><td>1</td><td>1-2</td><td><div><img alt="KlingAI logo" src="/k.svg"/><div><span class="font-medium min-w-0 truncate">Kling 4.5 Preview</span></div></div></td><td><span><span class="w-10 text-right">1269</span><span>±15</span></span></td><td>4,842</td><td>Dec 2026</td><td>$14.76 /min</td></tr>
<tr class="border-b"><td>2</td><td>1-2</td><td><div><img alt="Meta logo" src="/m.svg"/><div><span class="font-medium min-w-0 truncate">Muse Video 2 (720p)</span></div></div></td><td><span><span class="w-10 text-right">1262</span><span>±13</span></span></td><td>6,289</td><td>Dec 2026</td><td>$4.80 /min</td></tr>
</tbody></table>`;
const LM_ROWS = { rows: [
  { row_idx: 0, row: { model_name: 'GPT-Image-2.6 Sunburst (Medium)', organization: 'openai', rating: 1415.3769, vote_count: 27810, rank: 2, category: 'overall', leaderboard_publish_date: '2026-12-16' } },
  { row_idx: 1, row: { model_name: 'Gemini Nano Banana 3', organization: 'google', rating: 1341.2, vote_count: 9072, rank: 8, category: 'overall', leaderboard_publish_date: '2026-12-16' } },
  { row_idx: 2, row: { model_name: 'Seedream 5.5', organization: 'bytedance', rating: 1200.1, vote_count: 10, rank: 10, category: '3d_modeling', leaderboard_publish_date: '2026-12-16' } },
] };

test('Gateway: parseGatewayModels · 그림·영상·음성 가격 정규화 (장당·초당·자당 USD)', () => {
  const list = parseGatewayModels({ data: [GW_IMAGE, GW_VIDEO, GW_SPEECH, GW_MUSIC, { broken: true }] });
  assert.equal(list.length, 4, 'id·type 없는 항목은 버린다');
  const img = normalizeGatewayImage(GW_IMAGE);
  assert.equal(img.priceUsd, 0.015);
  assert.equal(img.tiers.length, 3);
  assert.equal(img.tiers[2].quality, 'fast');
  assert.equal(img.regionId, null, 'bfl은 공식 지원국 확인 3곳이 아니다');
  assert.equal(normalizeGatewayImage(GW_IMAGE_OPENAI).priceUsd, null, 'pricing 이 비면 null (0원으로 지어내지 않는다)');
  assert.equal(normalizeGatewayImage(GW_IMAGE_OPENAI).regionId, 'openai');
  const vid = normalizeGatewayVideo(GW_VIDEO);
  assert.equal(vid.pricePer5sUsd, round(0.066 * MEDIA_UNITS.videoSeconds, 5));
  assert.equal(vid.priceBasis, '480p', '최저가 티어의 해상도가 기준');
  assert.equal(vid.audio, true);
  assert.deepEqual(vid.durations, [5, 10]);
  const tts = normalizeGatewaySpeech(GW_SPEECH);
  assert.equal(tts.per1kUsd, 0.015, '$0.000015/자 × 1,000자');
  assert.equal(tts.perMinUsd, 0.0045, '1분 ≈ 300자 가정');
  assert.equal(tts.free, false);
  assert.equal(tts.regionId, 'openai');
  assert.equal(normalizeGatewaySpeech(GW_MUSIC), null, '음악(초당 과금)은 더빙 목록에서 제외');
  assert.equal(normalizeGatewaySpeech(GW_FREE_SPEECH).free, true);
});

test('Artificial Analysis 표: Elo·신뢰구간·표본·출시·가격($/1k imgs · $/min) 파싱 · No API 는 가격 null', () => {
  const rows = parseAaLeaderboard(AA_HTML);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, 'GPT Image 2.6 Sunburst (max)');
  assert.equal(rows[0].maker, 'OpenAI');
  assert.equal(rows[0].elo, 1265);
  assert.deepEqual(rows[0].eloCi, [1252, 1278]);
  assert.equal(rows[0].samples, 6391);
  assert.equal(rows[0].released, 'Nov 2026');
  assert.equal(rows[0].priceUnit, 'image');
  assert.equal(rows[0].priceUsd, 0.21072);
  assert.equal(rows[0].priceRaw, '$210.72 /1k imgs');
  assert.equal(rows[1].elo, 1214);
  assert.equal(rows[1].priceUsd, 0.0336);
  assert.equal(rows[2].rankLabel, '32-36');
  assert.equal(rows[2].priceUsd, null);
  assert.equal(rows[2].noApi, true);
  const vid = parseAaLeaderboard(AA_VIDEO_HTML);
  assert.equal(vid[0].priceUnit, 'min');
  assert.equal(vid[0].priceUsd, 14.76);
  assert.equal(vid[1].name, 'Muse Video 2 (720p)');
  assert.throws(() => parseAaLeaderboard('<html>차트만 있음</html>'), /tbody/);
});

test('LMArena HF rows: category=overall 만 · rating 반올림 · votes·rank·publishDate', () => {
  const rows = parseLmarenaRows(LM_ROWS, { category: 'overall' });
  assert.equal(rows.length, 2, '3d_modeling 행은 제외');
  assert.equal(rows[0].model, 'GPT-Image-2.6 Sunburst (Medium)');
  assert.equal(rows[0].rating, 1415);
  assert.equal(rows[0].votes, 27810);
  assert.equal(rows[0].rank, 2);
  assert.equal(rows[0].publishDate, '2026-12-16');
  assert.throws(() => parseLmarenaRows({ error: 'x' }), /rows/);
});

test('buildImageCategory: AA 순위 + LMArena 별칭 매칭 + Gateway 연결 · 성능/가성비 1등 · 무료 없음', () => {
  const aa = parseAaLeaderboard(AA_HTML);
  const gw = [GW_IMAGE, GW_IMAGE_OPENAI].map(normalizeGatewayImage);
  const lm = parseLmarenaRows(LM_ROWS);
  const cat = buildImageCategory({ aaRows: aa, aaEditRows: [], lmRows: lm, lmEditRows: [], gwImages: gw });
  assert.equal(cat.models.length, 3);
  const nb = cat.models.find((m) => m.name === 'Nano Banana 3');
  assert.equal(nb.maker, 'Google');
  assert.equal(nb.regionId, 'google');
  assert.equal(nb.priceUsd, 0.0336);
  assert.equal(nb.lmarena.rank, 8, 'AA "Nano Banana 3" ↔ LMArena "Gemini Nano Banana 3" 별칭');
  assert.equal(nb.lmarena.votes, 9072);
  const gpt = cat.models[0];
  assert.equal(gpt.id, 'img-gpt-image-2-6-sunburst-max');
  assert.equal(gpt.gatewayId, 'openai/gpt-image-2.6-sunburst');
  assert.equal(gpt.gateway.priceUsd, null, 'Gateway 가격이 비면 AA 가격을 그대로 쓴다');
  assert.equal(cat.top.quality, gpt.id);
  assert.equal(cat.top.value, nb.id, '가격 있는 모델 중 최저 장당 단가');
  assert.equal(cat.top.free, null, '무료 그림 모델이 없으면 null — 지어내지 않는다');
  assert.equal(cat.extra.length, 1, 'AA 순위에 없는 Gateway 그림 모델(FLUX 3.1 Image)만 extra 로 남는다');
  assert.equal(cat.extra[0].id, 'imgw-bfl-flux-3-1-image');
  assert.equal(cat.extra[0].priceUsd, 0.015);
});

test('buildVideoCategory: $/min → 5초 단가 · 해상도 기준(이름 괄호 또는 Gateway 티어 일치)', () => {
  const aaV = parseAaLeaderboard(AA_VIDEO_HTML);
  const gw = [normalizeGatewayVideo(GW_VIDEO)];
  const cat = buildVideoCategory({ aaRows: aaV, aaI2vRows: [], aaEditRows: [], lmRows: [], lmI2vRows: [], lmEditRows: [], gwVideos: gw });
  const kling = cat.models[0];
  assert.equal(kling.pricePer5sUsd, 1.23, '$14.76/min ÷ 60 × 5 = $1.23');
  assert.equal(kling.priceBasis, '1080p', '$0.246/s × 60 = $14.76 → Gateway 1080p 티어와 일치');
  assert.equal(kling.gatewayId, 'klingai/kling-4.5-preview');
  const muse = cat.models[1];
  assert.equal(muse.pricePer5sUsd, 0.4);
  assert.equal(muse.priceBasis, '720p', '이름의 (720p) 표기');
  assert.equal(cat.top.quality, kling.id);
  assert.equal(cat.top.value, muse.id);
  assert.equal(cat.top.free, null);
});

test('buildVoiceCategory: 1,000자 단가 오름차순 · 무료 1등과 가성비(유료 최저가) 분리', () => {
  const speech = [GW_SPEECH, GW_FREE_SPEECH].map(normalizeGatewaySpeech).filter(Boolean);
  const cat = buildVoiceCategory({ gwSpeech: [...speech, { ...normalizeGatewaySpeech(GW_SPEECH), id: 'vo-x', name: 'Cheap TTS', per1kUsd: 0.01 }] });
  assert.equal(cat.models[0].per1kUsd, 0);
  assert.equal(cat.top.free, 'vo-fish-audio-s3-pro-free');
  assert.equal(cat.top.value, 'vo-x', '유료 중 최저 1,000자 단가');
  const paidMin = cat.models.find((m) => m.name === 'TTS-1');
  assert.equal(paidMin.perMinUsd, 0.0045, '$0.000015/자 × 300자 = $0.0045/분');
});

test('지원국 파서: Anthropic ul · OpenAI br 목록 · Google 표 → ISO alpha-2 · 한국 포함', () => {
  const an = parseAnthropicRegions('<div><ul><li>Albania</li><li>South Korea</li><li>United States of America</li></ul></div>');
  assert.deepEqual(an, ['AL', 'KR', 'US']);
  const oa = parseOpenaiRegions('<p>Albania<br/>Cabo Verde<br/>South Korea<br/>Zimbabwe<br/>Was this article helpful?<br/>Submit</p>');
  assert.deepEqual(oa, ['AL', 'CV', 'KR', 'ZW']);
  const gg = parseGoogleRegions('<h2>Supported countries &amp; territories</h2><div><table class="wide"><tr><td><ul><li>Åland Islands</li><li>South Korea</li><li>Zimbabwe</li></ul></td></tr></table></div>');
  assert.deepEqual(gg, ['AX', 'KR', 'ZW']);
  const entry = buildRegionEntry('google', '<h2>Supported countries</h2><table><ul><li>South Korea</li></ul></table>', { verifiedAt: '2026-12-27' });
  assert.equal(entry.korea, true);
  assert.equal(entry.count, 1);
  assert.equal(entry.scope, 'global');
});

test('지원국 상태: 누락·30일 경과 자동 강등 / scope global → global / korea false → unavailable', () => {
  const live = { sourceUrl: 'https://www.anthropic.com/legal/supported-regions', verifiedAt: '2026-12-27', scope: 'list', korea: true };
  assert.equal(regionStatus(live, '2026-12-27').status, 'korea');
  assert.equal(regionStatus(live, '2027-01-26').status, 'korea', '30일째는 유지 (정확히 30일)');
  assert.equal(regionStatus(live, '2027-01-27').status, 'needs_check', '31일째 자동 강등');
  assert.equal(regionStatus(live, '2027-01-27').reason, 'stale');
  assert.equal(regionStatus({ ...live, scope: 'global' }, '2026-12-27').status, 'global');
  assert.equal(regionStatus({ ...live, sourceUrl: '' }, '2026-12-27').status, 'needs_check');
  assert.equal(regionStatus({ ...live, verifiedAt: undefined }, '2026-12-27').status, 'needs_check');
  assert.equal(regionStatus({ ...live, korea: false }, '2026-12-27').status, 'unavailable');
  assert.equal(regionStatus(null, '2026-12-27').status, 'needs_check');
  assert.equal(daysBetween('2026-12-27', '2027-01-26'), 30);
  assert.equal(daysBetween('2026-12-27', 'bad'), null);
});

test('assistants.json: sourceUrl·verifiedAt 필수 · 점수/순위 날조 0 · 4개 언어 설명', () => {
  const file = JSON.parse(readFileSync(new URL('../app/data/assistants.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(file.items) && file.items.length >= 6);
  const ids = ['chatgpt', 'claude', 'gemini', 'pickle'];
  for (const id of ids) assert.ok(file.items.some((a) => a.id === id), `${id} 포함`);
  for (const a of file.items) {
    assert.ok(a.id && a.name && a.maker, `${a.id}: id·name·maker`);
    assert.ok(a.sourceUrl && /^https:\/\//.test(a.sourceUrl), `${a.id}: sourceUrl 필수`);
    assert.match(a.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, `${a.id}: verifiedAt`);
    for (const l of ['ko', 'en', 'ja', 'zh']) assert.ok(a.desc?.[l]?.length > 10, `${a.id}: desc.${l}`);
    assert.ok(!('elo' in a) && !('score' in a) && !('rank' in a), `${a.id}: 점수·순위 필드 금지`);
    if (a.priceStatus === 'needs_check') assert.equal(a.paidFromUsd, null, `${a.id}: 미확인 가격은 null`);
  }
  const gpt = file.items.find((a) => a.id === 'chatgpt');
  assert.equal(gpt.paidFromUsd, 8);
  assert.equal(gpt.regionId, 'openai');
  const claude = file.items.find((a) => a.id === 'claude');
  assert.equal(claude.capabilities.mail, 'done');
});
