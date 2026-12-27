/* ============================================================
   오늘의AI (OneulAI) v0.1 — app.js (순수 JS · 외부 라이브러리 0)
   데이터: ./data/feed.json (로컬) + GitHub feed/main 브랜치 raw 최신 비교 (원격) + localStorage 캐시 선렌더
   한/영: 같은 데이터의 별도 ko/en 필드만 사용 (번역 API 0)
   ============================================================ */

const LS = {
  lang: 'oneulai.lang',
  theme: 'oneulai.theme',
  fs: 'oneulai.fs',
  saved: 'oneulai.saved.v1',
  feed: 'oneulai.feed.v1',
  tab: 'oneulai.tab',
};

const FEED_URL_LOCAL = './data/feed.json';
const FEED_URL_REMOTE_FEED = 'https://raw.githubusercontent.com/seongjoocho/oneulai/feed/app/data/feed.json';
const FEED_URL_REMOTE_MAIN = 'https://raw.githubusercontent.com/seongjoocho/oneulai/main/app/data/feed.json';
const FEED_REMOTE_TIMEOUT_MS = 6000;

/* 표시용 어림 단위 — 상세 스펙에 정확한 수치를 따로 표시한다 */
const TOK_PER_10K_CHARS = { ko: 8000, en: 2500 };   // 글 1만 자 ≈ 토큰(한글/영문 어림)
const TOK_PER_BOOK = 100000;                        // 장편소설 1권 ≈ 10만 토큰 어림

const RANK_CHIPS = ['all', 'writing', 'coding', 'value', 'free'];
const ISSUE_KIND_LABEL = { news: ['뉴스', 'News'], paper: ['논문', 'Paper'] };
const SRC_LABEL = { hn: 'Hacker News', hf: 'HF Paper', lobsters: 'Lobsters' };

const SHEET_IDS = ['modelSheet', 'compareSheet', 'promptSheet', 'settingsSheet'];

/* ───────────── 상태 ───────────── */
const state = {
  lang: 'ko',
  themePref: 'system',
  fsPref: 'normal',
  tab: 'today',
  issueFilter: 'all',
  rankChip: 'all',
  rankLimit: 30,
  freeQuery: '',
  saved: { models: [], issues: [] },
  compare: [],
  openSheet: null,
  promptTipId: null,
  modelSheetId: null,
};

let feed = null;
let modelById = new Map();
let issueById = new Map();
let tipById = new Map();
let offlineFromFetch = false;
let feedSource = 'none';
let lastFocus = null;
let lockScrollY = 0;
let scrollLocked = false;
let toastTimer = 0;

const el = {};
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ───────────── helpers ───────────── */
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function L(ko, en) { return state.lang === 'ko' ? ko : en; }
function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* 저장 공간 부족 등 무시 */ }
}
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}
function fmtInt(n) { return Number(n || 0).toLocaleString('en-US'); }
function fmtUsdPerM(v) {
  if (!(v > 0)) return '$0';
  if (v >= 10) return '$' + (Math.round(v * 100) / 100);
  if (v >= 0.1) return '$' + (Math.round(v * 100) / 100);
  return '$' + (Math.round(v * 10000) / 10000);
}
function fxRate() { return Number(feed?.meta?.fx?.usdKrw) || 0; }
function fmtKrw(n) {
  if (n < 10) return `약 ${n.toFixed(1)}원`;
  return `약 ${Math.round(n).toLocaleString('ko-KR')}원`;
}

/* 쉬운 단위: 글 1만 자당 비용 */
function costUsd10k(perM) { return (perM || 0) * (TOK_PER_10K_CHARS[state.lang] / 1e6); }
function costPer10k(perM) {
  const usd = costUsd10k(perM);
  if (state.lang === 'ko') {
    const rate = fxRate();
    if (rate) return fmtKrw(usd * rate);
    return usd < 0.01 ? `약 $${usd.toFixed(4)}` : `약 $${usd.toFixed(2)}`;
  }
  if (usd === 0) return '~$0';
  if (usd < 0.01) return `~$${usd.toFixed(4)}`;
  if (usd < 1) return `~$${usd.toFixed(2)}`;
  return `~$${usd.toFixed(1)}`;
}
function shortCost(m) { return m.free ? L('무료', 'Free') : costPer10k(m.pavg); }
function per10kText(m) {
  if (m.free) return L('무료', 'Free');
  return state.lang === 'ko' ? `글 1만 자 ${costPer10k(m.pavg)}` : `${costPer10k(m.pavg)} / 10k chars`;
}
function per10kSide(perM) {
  return state.lang === 'ko' ? `글 1만 자 ${costPer10k(perM)}` : `${costPer10k(perM)} / 10k chars`;
}

/* 쉬운 단위: 컨텍스트 = 책 권수 */
function ctxText(ctx) {
  if (!ctx) return '—';
  const books = ctx / TOK_PER_BOOK;
  if (state.lang === 'ko') {
    if (ctx >= TOK_PER_BOOK) return books >= 2 ? `장편소설 약 ${Math.round(books)}권` : `장편소설 약 ${Math.round(books * 10) / 10}권`;
    return `긴 보고서 약 ${Math.max(1, Math.round(ctx / 10000))}편`;
  }
  if (ctx >= TOK_PER_BOOK) return books >= 2 ? `~${Math.round(books)} novels` : `~${Math.round(books * 10) / 10} novels`;
  return `~${Math.max(1, Math.round(ctx / 10000))} long reports`;
}

function relTime(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return L('방금', 'just now');
  if (min < 60) return L(`${min}분 전`, `${min}m ago`);
  const hr = Math.floor(min / 60);
  if (hr < 24) return L(`${hr}시간 전`, `${hr}h ago`);
  const day = Math.floor(hr / 24);
  if (day < 7) return L(`${day}일 전`, `${day}d ago`);
  const d = new Date(ts + 9 * 3600 * 1000);
  return `${d.getUTCMonth() + 1}.${String(d.getUTCDate()).padStart(2, '0')}`;
}
function feedTimeLabel(ms) {
  try {
    return new Intl.DateTimeFormat(state.lang === 'ko' ? 'ko-KR' : 'en-US', {
      timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date(ms));
  } catch { return ''; }
}
/** 헤더용 압축 시각 — 12.27 21:22 (KST) / 12/27 21:22 */
function feedTimeShort(ms) {
  const d = new Date(ms + 9 * 3600 * 1000);
  const mm = d.getUTCMonth() + 1;
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return state.lang === 'ko' ? `${mm}.${dd} ${hh}:${mi}` : `${mm}/${dd} ${hh}:${mi}`;
}
/** 화면 표시용 이름 — 무료 모델의 '(free)' 꾸미개는 빼고 (무료 뱃지가 대신한다) */
function dispName(m) {
  if (!m) return '';
  return (m.dn || (m.dn = String(m.n || '').replace(/\s*\(free\)\s*$/i, '')));
}

/* ───────────── 테마 · 글씨 크기 · 언어 ───────────── */
const mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function applyTheme() {
  const pref = state.themePref;
  const resolved = pref === 'system' ? (mqDark && mqDark.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0B0E16' : '#F5F5F7');
}
if (mqDark && mqDark.addEventListener) {
  mqDark.addEventListener('change', () => { if (state.themePref === 'system') applyTheme(); });
}

function applyFontPref() {
  document.documentElement.dataset.fs = state.fsPref || 'normal';
}

/** 시스템 글자 1.8배 이상 확대 감지 → html.font-x2 (하단 독 라벨을 시각적으로 숨기고 아이콘만 · aria-label 유지) */
function detectFontScale() {
  const html = document.documentElement;
  if (!document.body) return;
  let probe = document.getElementById('fsProbe');
  if (!probe) {
    probe = document.createElement('span');
    probe.id = 'fsProbe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;display:inline-block;padding:0;margin:0;border:0;font-size:1rem;line-height:1;white-space:nowrap;';
    probe.textContent = '가Ag';
    document.body.appendChild(probe);
  }
  const ratio = probe.getBoundingClientRect().height / 15;
  html.classList.toggle('font-x2', ratio >= 1.8);
}

function setLang(lang, { persist = true } = {}) {
  state.lang = lang === 'en' ? 'en' : 'ko';
  if (persist) lsSet(LS.lang, state.lang);
  document.documentElement.lang = state.lang;
  document.documentElement.dataset.lang = state.lang;
  document.title = L('오늘의AI — 오늘 쓸 AI 1개, 10초 만에', "OneulAI — Today's AI pick in 10 seconds");
  $$('.lang-opt').forEach((b) => {
    const on = b.dataset.langOpt === state.lang;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  render();
  if (state.openSheet === 'settingsSheet') renderSettingsSheet();
  if (state.openSheet === 'modelSheet') renderModelSheet();
  if (state.openSheet === 'compareSheet') renderCompareSheet();
  if (state.openSheet === 'promptSheet') renderPromptSheet();
}

/* ───────────── 데이터 불러오기 ───────────── */
function isLocalDev() {
  if (location.protocol === 'file:') return true;
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}
function feedCacheBust() { return new Date().toISOString().slice(0, 16).replace(/\D/g, ''); }
function feedTimeMs(d) {
  const n = Number(d?.meta?.generatedAtMs);
  if (Number.isFinite(n) && n > 0) return n;
  const t = Date.parse(d?.meta?.generatedAt || '');
  return Number.isFinite(t) ? t : 0;
}
function isFeedData(d) { return !!d && Array.isArray(d.models) && d.models.length > 0 && !!d.meta && Array.isArray(d.rankings?.all); }

async function fetchFeedJson(url, timeoutMs = 0) {
  const ctrl = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    const res = await fetch(url, ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!isFeedData(data)) throw new Error('피드 형식 오류');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFeed() {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isLocalDev() && !offline) {
    const v = feedCacheBust();
    const settled = await Promise.allSettled([
      fetchFeedJson(`${FEED_URL_REMOTE_FEED}?v=${v}`, FEED_REMOTE_TIMEOUT_MS),
      fetchFeedJson(`${FEED_URL_REMOTE_MAIN}?v=${v}`, FEED_REMOTE_TIMEOUT_MS),
    ]);
    const ok = settled
      .map((r, i) => (r.status === 'fulfilled' ? { data: r.value, branch: i === 0 ? 'feed' : 'main' } : null))
      .filter(Boolean);
    if (ok.length) {
      offlineFromFetch = false;
      updateOfflineBanner();
      ok.sort((a, b) => feedTimeMs(b.data) - feedTimeMs(a.data));
      return { data: ok[0].data, source: 'remote', branch: ok[0].branch };
    }
    offlineFromFetch = true;
    updateOfflineBanner();
  }
  return { data: await fetchFeedJson(FEED_URL_LOCAL), source: 'local', branch: 'local' };
}

function applyFeedData(data, source = 'local') {
  if (!isFeedData(data)) throw new Error('피드 형식 오류');
  feed = data;
  feedSource = source;
  modelById = new Map(feed.models.map((m) => [m.id, m]));
  issueById = new Map((feed.issues || []).map((it) => [it.id, it]));
  tipById = new Map((feed.tips || []).map((t) => [t.id, t]));
  state.saved.models = state.saved.models.filter((id) => modelById.has(id));
  state.saved.issues = state.saved.issues.filter((id) => issueById.has(id));
  state.compare = state.compare.filter((id) => modelById.has(id));
  document.documentElement.dataset.feedSource = source;
}

let refreshing = false;
async function loadFeed(silent = false) {
  const { data, source } = await fetchFeed();
  applyFeedData(data, source);
  lsSet(LS.feed, data);          // 다음 콜드스타트 선렌더용
  updateOfflineBanner();
  render();
}
async function refreshFeed() {
  if (refreshing) return false;
  refreshing = true;
  el.refreshBtn?.classList.add('is-spinning');
  try {
    await loadFeed(true);
    toast(L('최신 정보로 불러왔어요', 'Updated with the latest'));
    return true;
  } catch {
    toast(L('불러오지 못했어요 · 잠시 뒤 다시', "Couldn't refresh — try again"));
    return false;
  } finally {
    refreshing = false;
    el.refreshBtn?.classList.remove('is-spinning');
  }
}
function updateOfflineBanner() {
  if (!el.offlineBanner) return;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || offlineFromFetch;
  el.offlineBanner.hidden = !offline;
  el.offlineBanner.textContent = offline ? L('오프라인 상태예요 · 마지막으로 받은 정보를 보여 드려요', "You're offline — showing the last saved data") : '';
}

/* ───────────── 렌더: 공통 ───────────── */
function render() {
  applyStaticTexts();
  renderHeaderStat();
  renderPick();
  renderTips();
  renderIssues();
  renderChanges();
  renderTop3();
  renderRankChips();
  renderRankList();
  renderFreeSearch();
  renderFreeList();
  renderNewList();
  renderDropList();
  renderSaved();
  renderFooter();
  renderCompareBar();
  updateSavedDot();
}

function applyStaticTexts() {
  el.brandName.textContent = L('오늘의AI', 'OneulAI');
  el.pickEyebrow.textContent = L('오늘의 AI 픽', "Today's AI Pick");
  el.pickOpenBtn.textContent = L('바로 쓰기', 'Open & use');
  el.pickDetailBtn.textContent = L('자세히 보기', 'Details');
  el.pickCopyBtn.textContent = L('복사', 'Copy');
  el.pickNote.textContent = L(
    '점수·가격은 아래 출처 기준의 참고용 정보예요. 최종 가격은 공식 사이트에서 확인하세요.',
    'Scores and prices are for reference — check the official site for final pricing.',
  );
  el.tipsHeading.textContent = L('AI 꿀팁', 'AI Tips');
  el.tipsSub.textContent = L('눌러서 복사 — 오늘 바로 쓰세요', 'Tap to copy — use today');
  el.issuesHeading.textContent = L('AI 이슈', 'AI Issues');
  el.changesHeading.textContent = L('무료·가격 변동', 'Free & price moves');
  el.goFreeBtn.textContent = L('모두 보기 →', 'See all →');
  el.issueNote.textContent = feed?.meta?.dataNote ? (state.lang === 'ko' ? feed.meta.dataNote.ko : feed.meta.dataNote.en) : '';
  el.rankHeading.textContent = L('AI 순위', 'AI Rankings');
  el.freeHeading.textContent = L('무료 AI', 'Free AI');
  el.searchHeading.textContent = L('검색 결과', 'Search results');
  el.newHeading.textContent = L('새로 나온 AI', 'Just launched');
  el.dropHeading.textContent = L('가격 인하', 'Price drops');
  el.savedHeading.textContent = L('저장함', 'Saved');
  el.savedClear.textContent = L('전체 비우기', 'Clear all');
  el.savedModelsHeading.textContent = L('저장한 모델', 'Saved models');
  el.savedIssuesHeading.textContent = L('저장한 이슈', 'Saved issues');
  el.searchInput.placeholder = L('모델 이름으로 찾기 (예: Claude, GPT, 무료)', 'Search models (e.g. Claude, GPT)');
  el.searchInput.setAttribute('aria-label', L('모델 이름 검색', 'Search models'));
  el.compareOpen.textContent = L(`비교하기 (${state.compare.length})`, `Compare (${state.compare.length})`);
  el.compareClear.textContent = L('비우기', 'Clear');
  el.scrollFab.setAttribute('aria-label', L('맨 위로', 'Back to top'));
  const tabLabels = { today: L('오늘', 'Today'), rankings: L('순위', 'Rankings'), free: L('무료·가격', 'Free & Prices'), saved: L('저장함', 'Saved') };
  for (const key of Object.keys(tabLabels)) {
    const lbl = document.getElementById(`tabLabel-${key}`);
    if (lbl) lbl.textContent = tabLabels[key];
    const btn = document.getElementById(`tab-${key}`);
    if (btn) btn.setAttribute('aria-label', state.lang === 'ko' ? { today: '오늘', rankings: '순위', free: '무료·가격', saved: '저장함' }[key] : tabLabels[key]);
  }
  $$('#issueFilters .chip').forEach((c) => {
    const f = c.dataset.issueFilter;
    c.textContent = f === 'all' ? L('전체', 'All') : f === 'news' ? L('뉴스', 'News') : L('논문', 'Papers');
    c.setAttribute('aria-pressed', c.classList.contains('is-on') ? 'true' : 'false');
  });
  el.rankMore.textContent = L('더 보기', 'Show more');
  el.compareTitle.textContent = L('모델 비교', 'Compare models');
  el.promptSheetTitle.textContent = L('프롬프트', 'Prompt');
  el.settingsTitle.textContent = L('설정', 'Settings');
  el.modelSheetTitle.textContent = L('모델 상세', 'Model details');
  document.querySelectorAll('.sheet-close').forEach((b) => b.setAttribute('aria-label', L('닫기', 'Close')));
  el.savedEmpty.textContent = L(
    '저장한 모델과 이슈가 여기에 모여요. 카드의 북마크를 눌러 보세요.',
    'Bookmarked models and issues show up here. Tap the bookmark on any card.',
  );
}

function renderHeaderStat() {
  if (!el.statLine) return;
  if (!feed) { el.statLine.textContent = L('불러오는 중…', 'Loading…'); return; }
  const ms = feed.meta.generatedAtMs || Date.parse(feed.meta.generatedAt);
  const when = feedTimeShort(ms);
  const c = feed.meta.counts || {};
  el.statLine.textContent = state.lang === 'ko'
    ? `${when} · 모델 ${c.models}개`
    : `${when} · ${c.models} models`;
  const titleBits = state.lang === 'ko'
    ? `무료 ${c.free}개 · 기준 ${when} KST`
    : `${c.free} free · updated ${when} KST`;
  el.statLine.parentElement.setAttribute('title', `${titleBits} · ${feed.meta.attribution ? (state.lang === 'ko' ? feed.meta.attribution.ko : feed.meta.attribution.en) : ''}`);
}

/* ───────────── 렌더: ① 오늘 ───────────── */
function renderPick() {
  if (!feed) return;
  const p = feed.pick;
  const m = modelById.get(p.modelId);
  const signalLabels = {
    'new-top': L('새 모델 1위', 'New #1'),
    'price-drop': L('가격 인하', 'Price drop'),
    'free-change': L('무료 1위 교체', 'Free leader changed'),
    same: L('어제와 동일', 'Same as yesterday'),
    top: L('오늘의 1위', "Today's #1"),
  };
  el.pickSignal.textContent = signalLabels[p.signal] || '';
  el.pickSignal.dataset.signal = p.signal || 'top';
  el.pickTitle.textContent = state.lang === 'ko' ? p.changed.ko : p.changed.en;
  el.pickModelName.textContent = String(p.name || '').replace(/\s*\(free\)\s*$/i, '');
  el.pickModelProvider.textContent = `${p.provider}${m && !m.free ? ' · ' + per10kText(m) : (m && m.free ? ' · ' + L('무료', 'Free') : '')}`;
  // 픽 이유도 쉬운 단위로 다시 조립한다 (원시 $/1M·토큰 수치는 상세 시트 '상세 스펙'에만)
  if (m) {
    const bits = [];
    if (m.ii != null) bits.push(L(`종합 ${m.ii}점`, `${m.ii} pts overall`));
    bits.push(m.free ? L('무료', 'Free') : per10kText(m));
    bits.push(ctxText(m.ctx));
    el.pickReason.textContent = bits.join(' · ');
  } else {
    el.pickReason.textContent = state.lang === 'ko' ? p.reason.ko : p.reason.en;
  }
  el.pickOpenBtn.textContent = L('바로 쓰기', 'Open & use');
  el.pickOpenBtn.href = p.url;
  el.pickPromptLabel.textContent = state.lang === 'ko' ? p.promptLabel.ko : p.promptLabel.en;
  el.pickPromptText.textContent = state.lang === 'ko' ? p.prompt.ko : p.prompt.en;
  el.pickCopyBtn.textContent = L('복사', 'Copy');
  el.pickCopyBtn.classList.remove('is-done');
}

function tipIcoSvg(ico) {
  const paths = {
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M4 7l8 6 8-6"/>',
    note: '<path d="M5 4h14v16H5z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h6M10 16h6"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[ico] || paths.bulb}</svg>`;
}

function renderTips() {
  if (!feed) return;
  const tips = feed.tips || [];
  const todayTipId = feed.pick?.tipId;
  el.tipsList.innerHTML = tips.map((t) => {
    const isToday = t.id === todayTipId;
    const title = state.lang === 'ko' ? t.title.ko : t.title.en;
    const desc = state.lang === 'ko' ? t.desc.ko : t.desc.en;
    const prompt = state.lang === 'ko' ? t.prompt.ko : t.prompt.en;
    return `
      <article class="tip-card${isToday ? ' is-today' : ''}" data-tip-id="${esc(t.id)}">
        <div class="tip-top">
          <span class="tip-ico" aria-hidden="true">${tipIcoSvg(t.ico)}</span>
          <h3 class="tip-title">${esc(title)}</h3>
        </div>
        <p class="tip-desc">${esc(desc)}</p>
        <button class="tip-preview" type="button" data-open-tip="${esc(t.id)}" aria-label="${esc(L('프롬프트 크게 보기', 'Open prompt'))}: ${esc(title)}">${esc(prompt)}</button>
        <div class="tip-foot">
          <span class="tip-today-tag">${isToday ? esc(L('오늘의 픽 프롬프트', "Today's pick prompt")) : ''}</span>
          <button class="tip-copy" type="button" data-copy-tip="${esc(t.id)}">${esc(L('복사', 'Copy'))}</button>
        </div>
      </article>`;
  }).join('');
}

const BOOKMARK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>';
const BOOKMARK_ON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>';

function issueCardHtml(it) {
  const saved = state.saved.issues.includes(it.id);
  const kind = ISSUE_KIND_LABEL[it.kind] || ISSUE_KIND_LABEL.news;
  const metaBits = [];
  if (it.points > 0) metaBits.push(`<span>▲ ${fmtInt(it.points)}</span>`);
  if (it.comments > 0) metaBits.push(`<span>${state.lang === 'ko' ? '댓글 ' + fmtInt(it.comments) : fmtInt(it.comments) + ' comments'}</span>`);
  if (it.ts) metaBits.push(`<span>${esc(relTime(it.ts))}</span>`);
  metaBits.push(`<a class="meta-link" href="${esc(it.discuss || it.url)}" target="_blank" rel="noopener noreferrer">${esc(L('원문 보기 ↗', 'Source ↗'))}</a>`);
  return `
    <article class="issue-item" data-issue-id="${esc(it.id)}">
      <div class="issue-top">
        <span class="src-badge" data-src="${esc(it.src)}">${esc(SRC_LABEL[it.src] || it.src)}</span>
        <span class="kind-badge">${esc(state.lang === 'ko' ? kind[0] : kind[1])}</span>
        ${it.domain ? `<span class="kind-badge">${esc(it.domain)}</span>` : ''}
      </div>
      <a class="issue-title" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" data-issue-open="${esc(it.id)}">${esc(it.title)}</a>
      ${it.summary ? `<p class="issue-summary">${esc(it.summary)}</p>` : ''}
      <div class="issue-meta">${metaBits.join('')}</div>
      <button class="issue-save${saved ? ' is-on' : ''}" type="button" data-save-issue="${esc(it.id)}" aria-pressed="${saved ? 'true' : 'false'}" aria-label="${esc(saved ? L('저장 취소', 'Remove bookmark') : L('저장', 'Save'))}">${saved ? BOOKMARK_ON_SVG : BOOKMARK_SVG}</button>
    </article>`;
}

function renderIssues() {
  if (!feed) return;
  const all = feed.issues || [];
  const list = state.issueFilter === 'all' ? all : all.filter((it) => it.kind === state.issueFilter);
  el.issuesSub.textContent = L(`${list.length}건 · 원문 언어 그대로`, `${list.length} items · original language`);
  el.issueList.innerHTML = list.map(issueCardHtml).join('');
  el.issueNote.textContent = feed.meta.dataNote ? (state.lang === 'ko' ? feed.meta.dataNote.ko : feed.meta.dataNote.en) : '';
  $$('#issueFilters .chip').forEach((c) => {
    const on = c.dataset.issueFilter === state.issueFilter;
    c.classList.toggle('is-on', on);
    c.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function renderChanges() {
  if (!feed) return;
  const cards = [];
  const drops = feed.changes?.priceDrops || [];
  const news = feed.changes?.newModels || [];
  for (const d of drops.slice(0, 3)) {
    const m = modelById.get(d.id);
    if (!m) continue;
    cards.push(`
      <button class="change-card" type="button" data-open-model="${esc(m.id)}">
        <span class="change-badge" data-kind="drop">↓ ${Math.abs(d.pct)}%</span>
        <span class="change-main"><span class="change-name">${esc(dispName(m))}</span><span class="change-sub">${esc(per10kText(m))}</span></span>
      </button>`);
  }
  for (const id of news.slice(0, 4)) {
    const m = modelById.get(id);
    if (!m) continue;
    cards.push(`
      <button class="change-card" type="button" data-open-model="${esc(m.id)}">
        <span class="change-badge" data-kind="new">NEW</span>
        <span class="change-main"><span class="change-name">${esc(dispName(m))}</span><span class="change-sub">${esc(m.p)} · ${esc(per10kText(m))}</span></span>
      </button>`);
  }
  const freeTop = modelById.get(feed.meta.top?.free);
  if (freeTop) {
    cards.push(`
      <button class="change-card" type="button" data-open-model="${esc(freeTop.id)}">
        <span class="change-badge" data-kind="free">${esc(L('무료 1등', 'Top free'))}</span>
        <span class="change-main"><span class="change-name">${esc(dispName(freeTop))}</span><span class="change-sub">${esc(ctxText(freeTop.ctx))}</span></span>
      </button>`);
  }
  if (feed.changes?.basis === 'created') {
    cards.push(`<div class="change-empty">${esc(L('첫 가격 스냅샷을 저장했어요. 다음 수집부터 가격 인하·변동을 자동으로 잡아 드려요.', 'First price snapshot saved — price moves will show from the next update.'))}</div>`);
  } else if (!drops.length) {
    cards.push(`<div class="change-empty">${esc(L('직전 수집과 비교해 내려간 가격은 없어요.', 'No price drops since the last update.'))}</div>`);
  }
  el.changesList.innerHTML = cards.join('');
}

/* ───────────── 렌더: ② 순위 ───────────── */
function topBoxHtml(kind, modelId, label) {
  const m = modelById.get(modelId);
  if (!m) return '';
  let metric = '';
  let metricSub = '';
  if (kind === 'overall') {
    metric = m.ii != null ? L(`종합 ${m.ii}점`, `${m.ii} pts overall`) : L('순위 1위', '#1');
    metricSub = per10kText(m);
  } else if (kind === 'value') {
    metric = shortCost(m);
    metricSub = L(`1만 자 · 종합 ${m.ii ?? '—'}점`, `per 10k chars · ${m.ii ?? '—'} pts`);
  } else if (kind === 'free') {
    metric = L('무료', 'Free');
    metricSub = ctxText(m.ctx);
  }
  return `
    <button class="top-box" type="button" data-box="${kind}" data-open-model="${esc(m.id)}">
      <span class="top-label">${esc(label)}</span>
      <span class="top-name">${esc(dispName(m))}</span>
      <span class="top-provider">${esc(m.p)}</span>
      <span class="top-metric">${esc(metric)}<br><span class="top-metric-sub">${esc(metricSub)}</span></span>
    </button>`;
}

function renderTop3() {
  if (!feed) return;
  const t = feed.meta.top || {};
  el.top3.innerHTML = [
    topBoxHtml('overall', t.overall, L('성능 1등', 'Best overall')),
    topBoxHtml('value', t.value, L('가성비 1등', 'Best value')),
    topBoxHtml('free', t.free, L('무료 1등', 'Best free')),
  ].join('');
}

function renderRankChips() {
  const labels = {
    all: L('전체', 'All'), writing: L('글쓰기', 'Writing'), coding: L('코딩', 'Coding'),
    value: L('가성비', 'Best Value'), free: L('공짜', 'Free'),
  };
  el.rankChips.innerHTML = RANK_CHIPS.map((key) => {
    const on = key === state.rankChip;
    return `<button class="chip${on ? ' is-on' : ''}" type="button" role="tab" data-rank-chip="${key}" aria-selected="${on ? 'true' : 'false'}">${esc(labels[key])}</button>`;
  }).join('');
  const notes = {
    all: L('종합 점수 = Artificial Analysis 지능 지수 (100점 만점)', 'Overall = Artificial Analysis intelligence index (out of 100)'),
    writing: L('글쓰기 = Artificial Analysis 다국어 지수 (100점 만점)', 'Writing = Artificial Analysis multilingual index (out of 100)'),
    coding: L('코딩 = Design Arena 코딩 아레나 순위 · 승률', 'Coding = Design Arena coding arena rank & win rate'),
    value: L('가성비 = 종합 30점 이상 모델의 점수 ÷ 가격 (자체 계산)', 'Best value = score ÷ price for models scoring 30+ (our own calculation)'),
    free: L('공짜 = 입력·출력 $0, 요청당 과금 없는 모델', 'Free = $0 in/out with no per-request fee'),
  };
  el.rankMetricNote.textContent = notes[state.rankChip];
}

function metricFor(m, chip) {
  if (chip === 'all') return { score: m.ii != null ? L(`${m.ii}점`, `${m.ii} pts`) : '—', sub: L('종합', 'overall') };
  if (chip === 'writing') return { score: m.ml != null ? L(`${m.ml}점`, `${m.ml} pts`) : '—', sub: L('글쓰기', 'writing') };
  if (chip === 'coding') {
    const da = m.da && m.da.codecategories;
    if (!da) return { score: '—', sub: '' };
    const [, rank, win] = da;
    return {
      score: rank != null ? L(`${rank}위`, `#${rank}`) : `Elo ${da[0]}`,
      sub: win != null ? L(`승률 ${win}%`, `${win}% win`) : `Elo ${da[0]}`,
    };
  }
  if (chip === 'value') {
    return { score: shortCost(m), sub: `1만 자 · ${L(`종합 ${m.ii ?? '—'}점`, `${m.ii ?? '—'} pts`)}` };
  }
  // free
  return { score: L('무료', 'Free'), sub: m.ii != null ? L(`종합 ${m.ii}점`, `${m.ii} pts`) : ctxText(m.ctx) };
}

function renderRankList() {
  if (!feed) return;
  const chip = state.rankChip;
  const ids = feed.rankings[chip] || [];
  const shown = ids.slice(0, state.rankLimit);
  el.rankSub.textContent = L(`${ids.length}개 모델`, `${ids.length} models`);
  el.rankList.innerHTML = shown.map((id, idx) => {
    const m = modelById.get(id);
    if (!m) return '';
    const mt = metricFor(m, chip);
    const inCmp = state.compare.includes(id);
    const subBits = [esc(m.p), esc(chip === 'free' ? ctxText(m.ctx) : per10kText(m))];
    return `
      <div class="rank-row" role="listitem" data-model-id="${esc(id)}">
        <button class="rank-open" type="button" data-open-model="${esc(id)}" aria-label="${esc(dispName(m))} ${esc(L('상세 보기', 'details'))}">
          <span class="rank-no${idx < 3 ? ' is-top' : ''}">${idx + 1}</span>
          <span class="rank-main">
            <span class="rank-name-line">
              <span class="rank-name">${esc(dispName(m))}</span>
              ${m.new ? '<span class="new-pill">NEW</span>' : ''}
            </span>
            <span class="rank-sub">${subBits.join('<span class="dot-sep">·</span>')}</span>
          </span>
          <span class="rank-metric">
            <span class="rank-score">${esc(mt.score)}</span>
            <span class="rank-score-sub">${esc(mt.sub)}</span>
          </span>
        </button>
        <button class="rank-cmp${inCmp ? ' is-on' : ''}" type="button" data-rank-cmp="${esc(id)}" aria-pressed="${inCmp ? 'true' : 'false'}" aria-label="${esc(L('비교에 담기', 'Add to compare'))}: ${esc(m.n)}">${inCmp ? '✓' : '+'}</button>
      </div>`;
  }).join('');
  const rest = ids.length - shown.length;
  el.rankMore.hidden = rest <= 0;
  el.rankMore.textContent = L(`더 보기 (${rest})`, `Show more (${rest})`);
  el.rankNote.textContent = `${L('출처', 'Source')}: OpenRouter · Artificial Analysis · Design Arena · ${L('기준', 'as of')} ${feed.meta.dateKst}`;
}

/* ───────────── 렌더: ③ 무료·가격 ───────────── */
function freeRowHtml(m, { showFreeBadge = true } = {}) {
  const sub = [m.p, ctxText(m.ctx)];
  if (m.ii != null) sub.push(L(`종합 ${m.ii}점`, `${m.ii} pts`));
  const right = showFreeBadge
    ? `<span class="free-badge">${esc(L('무료', 'Free'))}</span>`
    : `<span class="free-price">${esc(shortCost(m))}</span><span class="free-score">${esc(L('글 1만 자', '10k chars'))}</span>`;
  return `
    <button class="free-row" type="button" data-open-model="${esc(m.id)}" aria-label="${esc(dispName(m))} ${esc(L('상세 보기', 'details'))}">
      <span class="free-main">
        <span class="free-name-line"><span class="free-name">${esc(dispName(m))}</span>${m.new ? '<span class="new-pill">NEW</span>' : ''}</span>
        <span class="free-sub">${sub.map(esc).join(' · ')}</span>
      </span>
      <span class="free-right">${right}</span>
    </button>`;
}

function searchModels(q) {
  if (!feed) return [];
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const out = [];
  for (const m of feed.models) {
    if (m.alias || m.batch || m.tee) continue;
    const hay = `${m.n} ${m.full} ${m.id} ${m.p}`.toLowerCase();
    if (!hay.includes(s)) continue;
    let rank = 3;
    if (m.n.toLowerCase().startsWith(s)) rank = 0;
    else if (m.n.toLowerCase().includes(s)) rank = 1;
    else if (m.p.toLowerCase().includes(s)) rank = 2;
    if (m.free) rank -= 0.5;
    out.push([rank, m]);
  }
  out.sort((a, b) => (a[0] - b[0]) || ((b[1].ii ?? -1) - (a[1].ii ?? -1)));
  return out.map((x) => x[1]);
}

function renderFreeSearch() {
  const q = state.freeQuery.trim();
  if (!q) {
    el.searchBlock.hidden = true;
    el.searchList.innerHTML = '';
    return;
  }
  const res = searchModels(q);
  el.searchBlock.hidden = false;
  el.searchSub.textContent = L(`${res.length}개`, `${res.length} found`);
  const top = res.slice(0, 40);
  el.searchList.innerHTML = top.length
    ? top.map((m) => freeRowHtml(m, { showFreeBadge: m.free })).join('')
    : `<div class="change-empty">${esc(L('검색 결과가 없어요. 다른 이름으로 찾아보세요.', 'No matches — try another name.'))}</div>`;
}

function renderFreeList() {
  if (!feed) return;
  const ids = feed.rankings.free || [];
  el.freeSub.textContent = L(`${ids.length}개 · 입력·출력 $0, 요청당 과금 없음`, `${ids.length} models · $0 in/out, no per-request fee`);
  el.freeList.innerHTML = ids.map((id) => { const m = modelById.get(id); return m ? freeRowHtml(m) : ''; }).join('');
  el.freeNote.textContent = L('무료 모델은 OpenRouter 가격표 기준(입력·출력 0, 요청당 과금 없음)이에요. 한도·조건은 공식 사이트에서 확인하세요.', 'Free = OpenRouter price list shows $0 in and out with no per-request fee. Check the official site for limits and terms.');
}

function renderNewList() {
  if (!feed) return;
  const ids = feed.changes?.newModels || [];
  const basis = feed.changes?.basis;
  const added = (feed.changes?.addedSincePrev || []).length;
  el.newSub.textContent = basis === 'created'
    ? L(`최근 7일 출시 · ${ids.length}개`, `Launched in last 7 days · ${ids.length}`)
    : L(`최근 7일 ${ids.length}개${added ? ` · 직전 수집 이후 +${added}` : ''}`, `Last 7 days: ${ids.length}${added ? ` · +${added} since last update` : ''}`);
  const models = ids.map((id) => modelById.get(id)).filter(Boolean);
  el.newList.innerHTML = models.length
    ? models.map((m) => freeRowHtml(m, { showFreeBadge: m.free })).join('')
    : `<div class="change-empty">${esc(L('새로 추가된 모델이 없어요.', 'No new models yet.'))}</div>`;
  el.newNote.textContent = L('신모델 = OpenRouter created 타임스탬프 최근 7일 + 직전 스냅샷 대비 추가분. 가격은 글 1만 자 어림값이에요.', 'New = OpenRouter created timestamp within 7 days, plus models added since the last snapshot. Prices are an estimate per 10k characters.');
}

function renderDropList() {
  if (!feed) return;
  const drops = feed.changes?.priceDrops || [];
  const basis = feed.changes?.basis;
  el.dropSub.textContent = L(`${drops.length}건`, `${drops.length} found`);
  if (!drops.length) {
    el.dropList.innerHTML = `<div class="change-empty">${esc(basis === 'created'
      ? L('첫 가격 스냅샷을 저장했어요. 다음 수집부터 가격 변동을 알려 드려요.', 'First price snapshot saved — price moves will show from the next update.')
      : L('직전 수집과 비교해 내려간 가격은 없어요.', 'No price drops since the last update.'))}</div>`;
  } else {
    el.dropList.innerHTML = drops.map((d) => {
      const m = modelById.get(d.id);
      if (!m) return '';
      const before = costPer10k((d.from[0] + d.from[1]) / 2);
      const after = costPer10k((d.to[0] + d.to[1]) / 2);
      return `
        <button class="free-row" type="button" data-open-model="${esc(m.id)}">
          <span class="free-main">
            <span class="free-name-line"><span class="free-name">${esc(dispName(m))}</span></span>
            <span class="free-sub">${esc(state.lang === 'ko' ? `글 1만 자 ${before} → ${after}` : `${before} → ${after} / 10k chars`)}</span>
          </span>
          <span class="free-right"><span class="free-badge">↓ ${Math.abs(d.pct)}%</span></span>
        </button>`;
    }).join('');
  }
  el.dropNote.textContent = L('직전 수집 스냅샷과 비교해 1% 이상 내린 모델만 표시해요.', 'Shows models down 1% or more versus the previous snapshot.');
  const disc = feed.meta.disclaimer ? (state.lang === 'ko' ? feed.meta.disclaimer.ko : feed.meta.disclaimer.en) : '';
  const fx = feed.meta.fx;
  const fxLine = fx ? (state.lang === 'ko'
    ? `환율 1 USD = ${fmtInt(fx.usdKrw)}원 (${fx.date} 기준, ECB) · 글 1만 자 ≈ ${fmtInt(TOK_PER_10K_CHARS.ko)}토큰 · 장편소설 1권 ≈ 10만 토큰 어림`
    : `FX 1 USD = ₩${fmtInt(fx.usdKrw)} (${fx.date}, ECB) · 10k chars ≈ ${fmtInt(TOK_PER_10K_CHARS.en)} tokens · 1 novel ≈ 100k tokens (approx.)`) : '';
  el.priceDisclaimer.innerHTML = `<b>${esc(L('참고용 안내', 'Note'))}</b><br>${esc(disc)}<br>${esc(fxLine)}`;
}

/* ───────────── 렌더: ④ 저장함 ───────────── */
function renderSaved() {
  if (!feed) return;
  const models = state.saved.models.map((id) => modelById.get(id)).filter(Boolean);
  const issues = state.saved.issues.map((id) => issueById.get(id)).filter(Boolean);
  const empty = models.length === 0 && issues.length === 0;
  el.savedEmpty.hidden = !empty;
  el.savedModelsWrap.hidden = models.length === 0;
  el.savedIssuesWrap.hidden = issues.length === 0;
  el.savedModels.innerHTML = models.map((m) => freeRowHtml(m, { showFreeBadge: m.free })).join('');
  el.savedIssues.innerHTML = issues.map(issueCardHtml).join('');
  el.savedClear.hidden = empty;
}
function updateSavedDot() {
  const n = state.saved.models.length + state.saved.issues.length;
  if (el.savedTabDot) el.savedTabDot.hidden = n === 0;
}

function renderFooter() {
  if (!feed) return;
  const a = feed.meta.attribution ? (state.lang === 'ko' ? feed.meta.attribution.ko : feed.meta.attribution.en) : '';
  const d = feed.meta.disclaimer ? (state.lang === 'ko' ? feed.meta.disclaimer.ko : feed.meta.disclaimer.en) : '';
  el.footer.innerHTML = `
    <p><b>${esc(L('출처', 'Sources'))}</b> · ${esc(a)} (${esc(L('기준', 'as of'))} ${esc(feed.meta.dateKst)})</p>
    <p>${esc(d)}</p>
    <p>${esc(L('오늘의AI (OneulAI) v0.1 — 로그인 없이 10초, 오늘 쓸 AI 1개와 무료·최저가 변화.', 'OneulAI v0.1 — a 10-second daily AI snapshot. No login needed.'))}</p>`;
}

function renderCompareBar() {
  const show = state.compare.length >= 2 && !state.openSheet;
  el.compareBar.hidden = !show;
  if (show) el.compareOpen.textContent = L(`비교하기 (${state.compare.length})`, `Compare (${state.compare.length})`);
}

/* ───────────── 탭 ───────────── */
function setTab(tab, { persist = true } = {}) {
  const valid = ['today', 'rankings', 'free', 'saved'];
  state.tab = valid.includes(tab) ? tab : 'today';
  if (persist) lsSet(LS.tab, state.tab);
  $$('.tab-panel').forEach((p) => { p.hidden = p.dataset.panel !== state.tab; });
  $$('#tabbar .tab').forEach((b) => {
    const on = b.dataset.tab === state.tab;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  // 탭을 바꿀 때는 부드러운 스크롤 없이 즉시 맨 위로
  document.documentElement.style.scrollBehavior = 'auto';
  window.scrollTo(0, 0);
  document.documentElement.style.scrollBehavior = '';
  if (state.tab === 'saved') renderSaved();
  if (state.tab === 'free') renderFreeSearch();
}

/* ───────────── 토스트 ───────────── */
function toast(msg) {
  if (!el.toast) return;
  el.toast.textContent = msg;
  el.toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('is-on'), 2000);
}

/* ───────────── 복사 ───────────── */
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* 폴백 시도 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}
async function copyWithFeedback(text, btn, okMsg) {
  const ok = await copyText(text);
  if (ok) {
    toast(okMsg);
    if (btn) {
      const prev = btn.textContent;
      btn.classList.add('is-done');
      if (btn.id === 'pickCopyBtn') btn.textContent = L('복사됨 ✓', 'Copied ✓');
      setTimeout(() => { btn.classList.remove('is-done'); if (btn.id === 'pickCopyBtn') btn.textContent = prev; }, 1600);
    }
  } else {
    toast(L('복사하지 못했어요', "Couldn't copy"));
  }
  return ok;
}

/* ───────────── 저장 · 비교 ───────────── */
function toggleSavedModel(id) {
  const i = state.saved.models.indexOf(id);
  if (i >= 0) { state.saved.models.splice(i, 1); toast(L('저장을 풀었어요', 'Removed from saved')); }
  else { state.saved.models.push(id); toast(L('모델을 저장했어요', 'Model saved')); }
  lsSet(LS.saved, state.saved);
  render();
  if (state.openSheet === 'modelSheet') renderModelSheet();
}
function toggleSavedIssue(id) {
  const i = state.saved.issues.indexOf(id);
  if (i >= 0) { state.saved.issues.splice(i, 1); toast(L('저장을 풀었어요', 'Removed from saved')); }
  else { state.saved.issues.push(id); toast(L('이슈를 저장했어요', 'Issue saved')); }
  lsSet(LS.saved, state.saved);
  renderIssues();
  renderSaved();
  updateSavedDot();
}
function toggleCompare(id) {
  const i = state.compare.indexOf(id);
  if (i >= 0) state.compare.splice(i, 1);
  else {
    if (state.compare.length >= 3) { toast(L('한 번에 3개까지 비교할 수 있어요', 'You can compare up to 3 models')); return; }
    state.compare.push(id);
  }
  renderRankList();
  renderCompareBar();
  if (state.openSheet === 'modelSheet') renderModelSheet();
}

/* ───────────── 시트 본문 ───────────── */
function specRow(label, value) {
  return `<tr><td>${esc(label)}</td><td>${esc(value)}</td></tr>`;
}

function renderModelSheet() {
  const m = modelById.get(state.modelSheetId);
  if (!m) return;
  const saved = state.saved.models.includes(m.id);
  const inCmp = state.compare.includes(m.id);
  el.modelSheetTitle.textContent = dispName(m);
  const scoreRows = [
    [L('종합 점수 (지능 지수)', 'Overall (intelligence)'), m.ii],
    [L('다국어 · 글쓰기 지수', 'Multilingual (writing)'), m.ml],
    [L('전략 · 운영 (추론) 지수', 'Strategy & ops (reasoning)'), m.so],
    [L('코딩 에이전트 지수', 'Coding agent'), m.ca],
    [L('사이버 보안 지수', 'Cyber'), m.cy],
    [L('법률 지수', 'Legal'), m.law],
    [L('의료 지수', 'Healthcare'), m.med],
    [L('공학 지수', 'Engineering'), m.eng],
    [L('경제 · 회계 지수', 'Economics'), m.eco],
    [L('재무 · 회계 지수', 'Finance'), m.fin],
    [L('개방성 지수', 'Openness'), m.op],
  ].filter(([, v]) => v != null).map(([k, v]) => specRow(k, String(v))).join('');
  const daRows = [];
  const daNames = { codecategories: L('코딩', 'Coding'), website: L('웹사이트 제작', 'Website'), gamedev: L('게임 개발', 'Game dev') };
  for (const k of ['codecategories', 'website', 'gamedev']) {
    const d = m.da && m.da[k];
    if (!d) continue;
    daRows.push(specRow(`Design Arena · ${daNames[k]}`, `Elo ${d[0]}${d[1] != null ? ` · ${d[1]}${L('위', '')}` : ''}${d[2] != null ? ` · ${L('승률', 'win')} ${d[2]}%` : ''}`));
  }
  const fx = feed.meta.fx;
  const fxNote = fx ? (state.lang === 'ko'
    ? `환율 1 USD = ${fmtInt(fx.usdKrw)}원 (${fx.date}, ECB) · 글 1만 자 ≈ ${fmtInt(TOK_PER_10K_CHARS.ko)}토큰 어림`
    : `FX 1 USD = ₩${fmtInt(fx.usdKrw)} (${fx.date}, ECB) · 10k chars ≈ ${fmtInt(TOK_PER_10K_CHARS.en)} tokens (approx.)`) : '';
  el.modelSheetBody.innerHTML = `
    <div class="ms-hero">
      <span class="ms-provider">${esc(m.p)}${m.new ? ' · <span class="new-pill">NEW</span>' : ''}</span>
      <h3 class="ms-name">${esc(dispName(m))}</h3>
      ${m.d ? `<p class="ms-desc">${esc(m.d)}</p>` : ''}
    </div>
    <div class="ms-big">
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('종합 점수', 'Overall'))}</div><div class="ms-big-v">${m.ii != null ? L(`${m.ii}점`, `${m.ii} pts`) : '—'}</div></div>
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('글 1만 자', 'Per 10k chars'))}</div><div class="ms-big-v">${esc(m.free ? L('무료', 'Free') : costPer10k(m.pavg))}</div></div>
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('한 번에 읽기', 'Context'))}</div><div class="ms-big-v">${esc(ctxText(m.ctx))}</div></div>
    </div>
    <div class="ms-actions">
      <a class="btn-primary" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(L('공식 페이지에서 쓰기', 'Open & use'))}</a>
      <button class="btn-ghost${saved ? ' is-on' : ''}" type="button" data-save-model="${esc(m.id)}" aria-pressed="${saved ? 'true' : 'false'}">${esc(saved ? L('저장됨', 'Saved') : L('저장', 'Save'))}</button>
      <button class="btn-ghost${inCmp ? ' is-on' : ''}" type="button" data-cmp-model="${esc(m.id)}" aria-pressed="${inCmp ? 'true' : 'false'}">${esc(inCmp ? L('비교 뺌', 'Remove') : L('비교 담기', 'Compare'))}</button>
    </div>
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('쉬운 가격 안내', 'Price in plain words'))}</h4>
      <table class="spec-table">
        ${specRow(L('질문할 때 (글 1만 자)', 'Prompt (10k chars)'), per10kSide(m.pin))}
        ${specRow(L('답변받을 때 (글 1만 자)', 'Answer (10k chars)'), per10kSide(m.pout))}
      </table>
    </div>
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('상세 스펙', 'Full specs'))}</h4>
      <table class="spec-table">
        ${specRow(L('입력 가격 ($/1M 토큰)', 'Input ($/1M tokens)'), fmtUsdPerM(m.pin))}
        ${specRow(L('출력 가격 ($/1M 토큰)', 'Output ($/1M tokens)'), fmtUsdPerM(m.pout))}
        ${specRow(L('평균 가격 ($/1M 토큰)', 'Blended ($/1M tokens)'), fmtUsdPerM(m.pavg))}
        ${specRow(L('컨텍스트 (토큰)', 'Context (tokens)'), fmtInt(m.ctx))}
        ${specRow(L('출시일', 'Released'), m.createdDate || '—')}
        ${specRow(L('입력 형식', 'Input types'), (m.inMod || []).join(', ') || '—')}
        ${specRow(L('출력 형식', 'Output types'), (m.outMod || []).join(', ') || '—')}
        ${specRow(L('오픈 가중치', 'Open weights'), m.open ? L('예', 'Yes') : L('아니요', 'No'))}
        ${specRow(L('모델 ID', 'Model ID'), m.id)}
      </table>
    </div>
    ${(scoreRows || daRows) ? `<div class="ms-section">
      <h4 class="ms-h">${esc(L('벤치마크 (출처: Artificial Analysis · Design Arena)', 'Benchmarks (Artificial Analysis · Design Arena)'))}</h4>
      <table class="spec-table">${scoreRows}${daRows}</table>
    </div>` : ''}
    ${m.v != null ? `<p class="cmp-note">${esc(L('가성비 점수 = 지능 지수 ÷ 평균 $/1M (자체 계산): ', 'Value score = intelligence ÷ blended $/1M (our own calculation): '))}${m.v}</p>` : ''}
    <p class="cmp-note">${esc(fxNote)}<br>${esc(L('출처: OpenRouter 공개 API · Artificial Analysis · Design Arena · 기준 ', 'Sources: OpenRouter public API · Artificial Analysis · Design Arena · as of '))}${esc(feed.meta.dateKst)}</p>`;
}

function renderCompareSheet() {
  const models = state.compare.map((id) => modelById.get(id)).filter(Boolean);
  el.compareTitle.textContent = L(`모델 비교 (${models.length})`, `Compare models (${models.length})`);
  if (models.length < 2) {
    el.compareSheetBody.innerHTML = `<div class="change-empty">${esc(L('순위에서 ⊕ 를 눌러 2개 이상 고르면 비교할 수 있어요.', 'Tap ⊕ on 2+ models in Rankings to compare them.'))}</div>`;
    return;
  }
  const row = (label, fn) => `<tr><td>${esc(label)}</td>${models.map((m) => `<td>${esc(fn(m))}</td>`).join('')}</tr>`;
  const money = (v) => fmtUsdPerM(v);
  el.compareSheetBody.innerHTML = `
    <div class="cmp-wrap">
      <table class="cmp-table">
        <thead><tr><th></th>${models.map((m) => `<th><div class="cmp-name">${esc(dispName(m))}</div><div class="free-score">${esc(m.p)}</div></th>`).join('')}</tr></thead>
        <tbody>
          ${row(L('종합 점수', 'Overall'), (m) => m.ii != null ? L(`${m.ii}점`, `${m.ii} pts`) : '—')}
          ${row(L('글쓰기', 'Writing'), (m) => m.ml != null ? L(`${m.ml}점`, `${m.ml} pts`) : '—')}
          ${row(L('코딩 순위', 'Coding rank'), (m) => m.da?.codecategories?.[1] != null ? L(`${m.da.codecategories[1]}위`, `#${m.da.codecategories[1]}`) : '—')}
          ${row(L('글 1만 자', 'Per 10k chars'), (m) => m.free ? L('무료', 'Free') : costPer10k(m.pavg))}
          ${row(L('한 번에 읽기', 'Context'), (m) => ctxText(m.ctx))}
          ${row(L('입력 $/1M', 'Input $/1M'), (m) => money(m.pin))}
          ${row(L('출력 $/1M', 'Output $/1M'), (m) => money(m.pout))}
          ${row(L('출시일', 'Released'), (m) => m.createdDate || '—')}
        </tbody>
      </table>
    </div>
    <p class="cmp-note">${esc(L('출처: OpenRouter · Artificial Analysis · Design Arena · 기준 ', 'Sources: OpenRouter · Artificial Analysis · Design Arena · as of '))}${esc(feed.meta.dateKst)}</p>`;
}

function renderPromptSheet() {
  const tip = tipById.get(state.promptTipId) || tipById.get(feed.pick?.tipId);
  if (!tip) return;
  const title = state.lang === 'ko' ? tip.title.ko : tip.title.en;
  const desc = state.lang === 'ko' ? tip.desc.ko : tip.desc.en;
  const prompt = state.lang === 'ko' ? tip.prompt.ko : tip.prompt.en;
  el.promptSheetTitle.textContent = title;
  el.promptSheetBody.innerHTML = `
    <p class="prompt-desc">${esc(desc)}</p>
    <div class="prompt-big" id="promptBigText">${esc(prompt)}</div>
    <button class="btn-primary" type="button" data-copy-tip="${esc(tip.id)}" style="width:100%">${esc(L('이 프롬프트 복사', 'Copy this prompt'))}</button>
    <p class="cmp-note">${esc(L('복사한 뒤 [ ] 안의 내용만 바꿔서 AI에 붙여넣으면 돼요.', 'Copy it, replace the part in [ ], and paste it into any AI.'))}</p>`;
}

function renderSettingsSheet() {
  const t = state.themePref;
  const f = state.fsPref;
  const lang = state.lang;
  const srcs = (feed?.meta?.sources || []).map((s) => `${s.name}${s.ok ? '' : ' (✗)'}`).join(' · ');
  const fx = feed?.meta?.fx;
  el.settingsTitle.textContent = L('설정', 'Settings');
  el.settingsSheetBody.innerHTML = `
    <div class="set-row">
      <div><div class="set-label">${esc(L('화면 테마', 'Appearance'))}</div></div>
      <div class="seg" role="group" aria-label="${esc(L('화면 테마', 'Appearance'))}">
        <button type="button" class="${t === 'system' ? 'is-on' : ''}" data-set-theme="system">${esc(L('자동', 'Auto'))}</button>
        <button type="button" class="${t === 'light' ? 'is-on' : ''}" data-set-theme="light">${esc(L('라이트', 'Light'))}</button>
        <button type="button" class="${t === 'dark' ? 'is-on' : ''}" data-set-theme="dark">${esc(L('다크', 'Dark'))}</button>
      </div>
    </div>
    <div class="set-row">
      <div><div class="set-label">${esc(L('글씨 크기', 'Text size'))}</div></div>
      <div class="seg" role="group" aria-label="${esc(L('글씨 크기', 'Text size'))}">
        <button type="button" class="${f === 'small' ? 'is-on' : ''}" data-set-fs="small">${esc(L('작게', 'Small'))}</button>
        <button type="button" class="${f === 'normal' ? 'is-on' : ''}" data-set-fs="normal">${esc(L('보통', 'Default'))}</button>
        <button type="button" class="${f === 'large' ? 'is-on' : ''}" data-set-fs="large">${esc(L('크게', 'Large'))}</button>
      </div>
    </div>
    <div class="set-row">
      <div><div class="set-label">${esc(L('언어', 'Language'))}</div></div>
      <div class="seg" role="group" aria-label="${esc(L('언어', 'Language'))}">
        <button type="button" class="${lang === 'ko' ? 'is-on' : ''}" data-set-lang="ko">한국어</button>
        <button type="button" class="${lang === 'en' ? 'is-on' : ''}" data-set-lang="en">English</button>
      </div>
    </div>
    <button class="btn-ghost set-danger" type="button" id="setClearSaved">${esc(L('저장한 모델·이슈 비우기', 'Clear saved models & issues'))}</button>
    <div class="set-about">
      <p><b>${esc(L('오늘의AI (OneulAI)', 'OneulAI'))}</b> · v0.1</p>
      <p>${esc(L('로그인 없이 10초, 오늘 쓸 AI 1개와 무료·최저가 변화를 알려 주는 AI 스냅샷.', "Your 10-second daily AI snapshot — today's pick, free models and price drops."))}</p>
      <p><b>${esc(L('데이터 출처', 'Sources'))}</b> · ${esc(srcs || '—')}</p>
      ${fx ? `<p>${esc(`1 USD = ₩${fmtInt(fx.usdKrw)} (${fx.date}, ECB)`)}</p>` : ''}
      <p>${esc(feed?.meta?.disclaimer ? (state.lang === 'ko' ? feed.meta.disclaimer.ko : feed.meta.disclaimer.en) : '')}</p>
      <p><a class="meta-link" href="https://github.com/seongjoocho/oneulai" target="_blank" rel="noopener noreferrer" style="color:var(--accent);font-weight:700">github.com/seongjoocho/oneulai ↗</a></p>
    </div>`;
}

/* ───────────── 바텀시트 물리 (apple-design) ───────────── */
const SHEET_DECEL = 0.996;
const SHEET_VEL_CLAMP = 6000;
const SHEET_PROJECT_CLAMP = 900;

/** Apple 감속 투영: project(v, decel) = (v/1000)·decel/(1−decel) */
function sheetProject(vy, decel = SHEET_DECEL) {
  const v = Math.max(-SHEET_VEL_CLAMP, Math.min(SHEET_VEL_CLAMP, vy));
  const d = (v / 1000) * decel / (1 - decel);
  return Math.max(-SHEET_PROJECT_CLAMP, Math.min(SHEET_PROJECT_CLAMP, d));
}
/** 경계 위(위로) 당김 — 고무줄 저항: -|dy|^0.7 (최대 64px) */
function sheetRubber(dy) {
  return dy >= 0 ? dy : -Math.min(64, Math.pow(-dy, 0.7));
}
function sheetYNow(sheet) {
  const tr = getComputedStyle(sheet).transform;
  if (!tr || tr === 'none') return 0;
  try { return new DOMMatrixReadOnly(tr).m42; } catch { return 0; }
}
function cancelSheetAnim(sheet) {
  const a = sheet && sheet._anim;
  if (!a) return null;
  if (a.raf) cancelAnimationFrame(a.raf);
  if (a.timer) clearTimeout(a.timer);
  sheet._anim = null;
  return a;
}
/** 1D 스프링(rAF) — 릴리즈 속도 이어받기 · 중간 인터럽트 가능 */
function runSheetSpring(sheet, { from, to, velocity = 0, response = 0.34, damping = 1, kind = 'return', onDone }) {
  cancelSheetAnim(sheet);
  const anim = { kind, x: from, v: velocity, raf: 0, timer: 0 };
  sheet._anim = anim;
  const paint = (x) => { sheet.style.transform = `translateY(${x.toFixed(1)}px)`; };
  const finish = () => {
    if (sheet._anim !== anim) return;
    if (anim.raf) cancelAnimationFrame(anim.raf);
    if (anim.timer) clearTimeout(anim.timer);
    sheet._anim = null;
    paint(to);
    if (onDone) onDone();
  };
  paint(from);
  if (reducedMotion()) { anim.timer = setTimeout(finish, 16); return anim; }
  const w0 = (2 * Math.PI) / response;
  const k = w0 * w0;
  const c = 2 * damping * w0;
  let last = performance.now();
  const step = (now) => {
    if (sheet._anim !== anim) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const acc = -k * (anim.x - to) - c * anim.v;
      anim.v += acc * h;
      anim.x += anim.v * h;
    }
    if (Math.abs(anim.x - to) < 0.6 && Math.abs(anim.v) < 12) { finish(); return; }
    paint(anim.x);
    anim.raf = requestAnimationFrame(step);
  };
  anim.raf = requestAnimationFrame(step);
  anim.timer = setTimeout(finish, 900);
  return anim;
}

function lockBodyScroll() {
  if (scrollLocked) return;
  lockScrollY = window.scrollY || 0;
  document.body.style.top = `-${lockScrollY}px`;
  document.body.classList.add('sheet-open');
  scrollLocked = true;
}
function unlockBodyScroll() {
  if (!scrollLocked) return;
  if (document.querySelector('.sheet-backdrop:not([hidden])')) return;   // 다른 시트가 아직 열려 있으면 유지
  document.body.classList.remove('sheet-open');
  document.body.style.top = '';
  scrollLocked = false;
  window.scrollTo(0, lockScrollY);
}

function resetSheetMotion(backdrop) {
  if (!backdrop) return;
  const sheet = backdrop.querySelector('.sheet');
  clearTimeout(backdrop._closeTimer);
  backdrop._closeTimer = 0;
  backdrop._closing = false;
  backdrop._onCatch = null;
  if (sheet) {
    cancelSheetAnim(sheet);
    sheet.classList.remove('is-dragging');
    sheet.style.transition = '';
    sheet.style.animation = '';
    sheet.style.opacity = '';
    sheet.style.transform = '';
  }
}

function openSheet(id) {
  const backdrop = document.getElementById(id);
  if (!backdrop) return;
  if (state.openSheet && state.openSheet !== id) {
    const cur = document.getElementById(state.openSheet);
    if (cur && !cur.hidden) { resetSheetMotion(cur); cur.classList.remove('is-open'); cur.hidden = true; }
  }
  lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.openSheet = id;
  resetSheetMotion(backdrop);
  backdrop.classList.remove('is-open');
  backdrop.hidden = false;
  lockBodyScroll();
  renderCompareBar();
  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
    backdrop.querySelector('.sheet')?.focus({ preventScroll: true });
  });
}

function dismissSheet(backdrop, vy, afterHidden, onCatch) {
  if (!backdrop || backdrop.hidden || backdrop._closing) return;
  const sheet = backdrop.querySelector('.sheet');
  if (!sheet) {
    backdrop.hidden = true;
    if (afterHidden) afterHidden();
    return;
  }
  const h = Math.max(sheet.offsetHeight + 8, 1);
  const from = sheetYNow(sheet);
  const prev = sheet._anim;
  const v0 = (typeof vy === 'number' && vy) ? vy : (prev ? prev.v : 0);
  backdrop._closing = true;
  backdrop._onCatch = onCatch || null;
  backdrop.classList.remove('is-open');
  sheet.classList.add('is-dragging');
  sheet.style.transition = 'none';
  sheet.style.animation = 'none';
  sheet.style.opacity = '1';
  clearTimeout(backdrop._closeTimer);
  backdrop._closeTimer = setTimeout(() => {
    if (backdrop._closing) {
      cancelSheetAnim(sheet);
      backdrop._closing = false;
      backdrop._onCatch = null;
      backdrop.hidden = true;
      sheet.classList.remove('is-dragging');
      sheet.style.transition = ''; sheet.style.animation = ''; sheet.style.opacity = ''; sheet.style.transform = '';
      if (afterHidden) afterHidden();
    }
  }, 950);
  runSheetSpring(sheet, {
    from, to: h, velocity: v0, response: 0.26, damping: 0.94, kind: 'close',
    onDone: () => {
      if (!backdrop._closing) return;
      clearTimeout(backdrop._closeTimer);
      backdrop._closeTimer = 0;
      backdrop._closing = false;
      backdrop._onCatch = null;
      sheet.classList.remove('is-dragging');
      sheet.style.transition = ''; sheet.style.animation = ''; sheet.style.opacity = ''; sheet.style.transform = '';
      backdrop.classList.remove('is-open');
      backdrop.hidden = true;
      if (afterHidden) afterHidden();
    },
  });
}

function closeSheet(id, vy = 0) {
  const backdrop = document.getElementById(id);
  if (!backdrop || backdrop.hidden || backdrop._closing) return;
  dismissSheet(backdrop, typeof vy === 'number' ? vy : 0, () => {
    if (state.openSheet === id) state.openSheet = null;
    unlockBodyScroll();
    renderCompareBar();
    if (id === 'modelSheet') state.modelSheetId = null;
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch { /* 무시 */ } }
    lastFocus = null;
  }, () => {
    if (!state.openSheet) state.openSheet = id;   // 닫힘 중 재드래그로 잡으면 상태 복구
  });
}

function openModelSheet(id) {
  if (!modelById.has(id)) return;
  state.modelSheetId = id;
  renderModelSheet();
  openSheet('modelSheet');
}
function openCompareSheet() {
  if (state.compare.length < 2) return;
  renderCompareSheet();
  openSheet('compareSheet');
}
function openPromptSheet(tipId) {
  state.promptTipId = tipId || feed?.pick?.tipId || null;
  renderPromptSheet();
  openSheet('promptSheet');
}
function openSettingsSheet() {
  renderSettingsSheet();
  openSheet('settingsSheet');
}

function bindSheetDrag() {
  const CLOSE_RATIO = 0.22;
  const MIN_CLOSE_PX = 90;
  const FLICK_VY = 700;
  const VEL_WINDOW_MS = 120;
  const MAX_SAMPLES = 6;
  const VEL_STALE_MS = 90;
  for (const id of SHEET_IDS) {
    const backdrop = document.getElementById(id);
    if (!backdrop) continue;
    const sheet = backdrop.querySelector('.sheet');
    if (!sheet) continue;
    let drag = null;

    const sampleVel = (d, now) => {
      const s = d.samples;
      if (s.length < 2 || now - s[s.length - 1].t > VEL_STALE_MS) return 0;
      const first = s[0], last = s[s.length - 1];
      const dt = last.t - first.t;
      if (dt < 8) return 0;
      return ((last.y - first.y) / dt) * 1000;
    };

    sheet.addEventListener('pointerdown', (e) => {
      if (backdrop.hidden || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const closing = !!backdrop._closing;
      const animating = !!sheet._anim;
      const caught = closing || animating;
      if (!caught && !target.closest('.sheet-grab')) return;
      if (!caught) {
        let node = target;
        while (node && node !== sheet) {
          if (node.scrollHeight > node.clientHeight + 1 && node.scrollTop > 0) return;
          node = node.parentElement;
        }
        if (sheet.scrollTop > 0) return;
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const baseY = sheetYNow(sheet);
      if (caught) {
        cancelSheetAnim(sheet);
        clearTimeout(backdrop._closeTimer);
        backdrop._closeTimer = 0;
        backdrop._closing = false;
        const cb = backdrop._onCatch;
        backdrop._onCatch = null;
        if (typeof cb === 'function') cb();
        backdrop.classList.add('is-open');
      }
      drag = { id: e.pointerId, startY: e.clientY, baseY, y: baseY, caught, moved: 0, samples: [{ y: e.clientY, t: now }] };
      sheet.classList.add('is-dragging');
      sheet.style.transition = 'none';
      sheet.style.animation = 'none';
      sheet.style.opacity = '1';
      sheet.style.transform = `translateY(${baseY.toFixed(1)}px)`;
      try { sheet.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    });

    sheet.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      const raw = e.clientY - drag.startY;
      const y = sheetRubber(drag.baseY + raw);
      drag.y = y;
      drag.moved = Math.max(drag.moved, Math.abs(raw));
      drag.samples.push({ y: e.clientY, t: now });
      while (drag.samples.length > MAX_SAMPLES || (drag.samples.length > 2 && now - drag.samples[0].t > VEL_WINDOW_MS)) drag.samples.shift();
      sheet.style.transform = `translateY(${y.toFixed(1)}px)`;
    });

    const finish = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag;
      drag = null;
      const now = performance.now();
      sheet.classList.remove('is-dragging');
      try { sheet.releasePointerCapture(d.id); } catch { /* 무시 */ }
      const vy = sampleVel(d, now);
      const h = sheet.offsetHeight;
      const closeLine = Math.max(MIN_CLOSE_PX, h * CLOSE_RATIO);
      const curY = d.y;
      const projected = curY + sheetProject(vy);
      const shouldClose = vy > FLICK_VY || projected > closeLine;
      if (d.moved > 6 || d.caught) sheet._suppressClickUntil = now + 350;
      if (shouldClose) {
        closeSheet(id, vy);
      } else if (reducedMotion()) {
        cancelSheetAnim(sheet);
        sheet.style.transition = ''; sheet.style.opacity = ''; sheet.style.transform = '';
      } else {
        const flung = Math.abs(vy) >= 250;
        runSheetSpring(sheet, {
          from: curY, to: 0, velocity: vy, response: 0.34, damping: flung ? 0.9 : 1.0, kind: 'return',
          onDone: () => { sheet.style.transition = ''; sheet.style.opacity = ''; sheet.style.transform = ''; },
        });
      }
    };
    sheet.addEventListener('pointerup', finish);
    sheet.addEventListener('pointercancel', finish);
    sheet.addEventListener('dragstart', (e) => { if (drag) e.preventDefault(); });
    sheet.addEventListener('pointerleave', (e) => { if (drag && e.pointerId === drag.id && e.buttons === 0) finish(e); });
    sheet.addEventListener('click', (e) => {
      if (sheet._suppressClickUntil && performance.now() < sheet._suppressClickUntil) {
        sheet._suppressClickUntil = 0;
        e.preventDefault(); e.stopPropagation();
      }
    }, true);

    // 바깥(딤) 탭 → 닫기
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSheet(id, 0);
    });
  }
}

/* ───────────── apple-design: pointerdown 즉시 눌림 피드백 ───────────── */
const PRESS_FEEDBACK_SEL = 'button, a, [role="button"], [role="tab"], .rank-row, .issue-item, .tip-card, .free-row, .change-card, .top-box, .pick-model, .pick-prompt-text';
function bindPressFeedback() {
  let pressed = null;
  const clear = () => {
    if (!pressed) return;
    if (pressed.el) pressed.el.classList.remove('is-pressing');
    pressed = null;
  };
  const pick = (target) => {
    if (!(target instanceof Element)) return null;
    const el2 = target.closest(PRESS_FEEDBACK_SEL);
    if (!el2) return null;
    if (el2.disabled || el2.getAttribute('aria-disabled') === 'true') return null;
    return el2;
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el2 = pick(e.target);
    if (!el2) return;
    clear();
    pressed = { el: el2, id: e.pointerId, x: e.clientX, y: e.clientY, scroll: window.scrollY };
    el2.classList.add('is-pressing');
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!pressed || e.pointerId !== pressed.id) return;
    if (Math.abs(e.clientX - pressed.x) > 8 || Math.abs(e.clientY - pressed.y) > 8 || Math.abs(window.scrollY - pressed.scroll) > 2) clear();
  }, { passive: true });
  document.addEventListener('pointerup', clear, { passive: true });
  document.addEventListener('pointercancel', clear, { passive: true });
  document.addEventListener('pointerleave', clear, { passive: true });
  window.addEventListener('scroll', clear, { passive: true });
  window.addEventListener('blur', clear);
}

/* ───────────── 스크롤: ↑ 버튼 + 독 ───────────── */
function bindScrollFx() {
  let raf = 0;
  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (el.scrollFab) el.scrollFab.hidden = window.scrollY < 700;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ───────────── 이벤트 위임 ───────────── */
function bindEvents() {
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;

    // 시트 닫기
    const closer = t.closest('[data-sheet-close]');
    if (closer) { closeSheet(closer.dataset.sheetClose, 0); return; }

    // 탭
    const tabBtn = t.closest('#tabbar [data-tab]');
    if (tabBtn) { setTab(tabBtn.dataset.tab); return; }

    // 언어 토글
    const langBtn = t.closest('[data-lang-opt]');
    if (langBtn) { if (langBtn.dataset.langOpt !== state.lang) setLang(langBtn.dataset.langOpt); return; }

    if (t.closest('#refreshBtn')) { refreshFeed(); return; }
    if (t.closest('#settingsBtn')) { openSettingsSheet(); return; }
    if (t.closest('#goFreeBtn')) { setTab('free'); return; }
    if (t.closest('#scrollFab')) { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); return; }

    // 픽 카드
    if (t.closest('#pickCopyBtn')) {
      e.preventDefault();
      const p = feed?.pick;
      if (p) copyWithFeedback(state.lang === 'ko' ? p.prompt.ko : p.prompt.en, el.pickCopyBtn, L('프롬프트를 복사했어요', 'Prompt copied'));
      return;
    }
    if (t.closest('#pickPromptOpenBtn')) { openPromptSheet(feed?.pick?.tipId); return; }
    if (t.closest('#pickModelBtn') || t.closest('#pickDetailBtn')) { if (feed?.pick) openModelSheet(feed.pick.modelId); return; }

    // 이슈 필터
    const fBtn = t.closest('[data-issue-filter]');
    if (fBtn) { state.issueFilter = fBtn.dataset.issueFilter; renderIssues(); return; }

    // 꿀팁
    const copyTip = t.closest('[data-copy-tip]');
    if (copyTip) {
      const tip = tipById.get(copyTip.dataset.copyTip);
      if (tip) copyWithFeedback(state.lang === 'ko' ? tip.prompt.ko : tip.prompt.en, copyTip, L('꿀팁 프롬프트를 복사했어요', 'Tip prompt copied'));
      return;
    }
    const openTip = t.closest('[data-open-tip]');
    if (openTip) { openPromptSheet(openTip.dataset.openTip); return; }

    // 이슈 북마크
    const saveIssue = t.closest('[data-save-issue]');
    if (saveIssue) { e.preventDefault(); toggleSavedIssue(saveIssue.dataset.saveIssue); return; }

    // 순위 칩
    const rChip = t.closest('[data-rank-chip]');
    if (rChip) { state.rankChip = rChip.dataset.rankChip; state.rankLimit = 30; renderRankChips(); renderRankList(); return; }
    if (t.closest('#rankMore')) { state.rankLimit += 30; renderRankList(); return; }

    // 비교 담기
    const cmpBtn = t.closest('[data-rank-cmp]');
    if (cmpBtn) { toggleCompare(cmpBtn.dataset.rankCmp); return; }
    const cmpBtn2 = t.closest('[data-cmp-model]');
    if (cmpBtn2) { toggleCompare(cmpBtn2.dataset.cmpModel); return; }
    if (t.closest('#compareOpen')) { openCompareSheet(); return; }
    if (t.closest('#compareClear')) { state.compare = []; renderRankList(); renderCompareBar(); if (state.openSheet === 'modelSheet') renderModelSheet(); return; }

    // 모델 저장 (상세 시트)
    const saveModel = t.closest('[data-save-model]');
    if (saveModel) { toggleSavedModel(saveModel.dataset.saveModel); return; }

    // 모델 상세 열기 (가장 마지막: 위 버튼들과 겹치지 않게)
    const openModel = t.closest('[data-open-model]');
    if (openModel) { openModelSheet(openModel.dataset.openModel); return; }

    // 저장함 비우기
    if (t.closest('#savedClear') || t.closest('#setClearSaved')) {
      state.saved = { models: [], issues: [] };
      lsSet(LS.saved, state.saved);
      render();
      if (state.openSheet === 'settingsSheet') renderSettingsSheet();
      toast(L('저장함을 비웠어요', 'Saved list cleared'));
      return;
    }

    // 설정 시트 컨트롤
    const th = t.closest('[data-set-theme]');
    if (th) { state.themePref = th.dataset.setTheme; lsSet(LS.theme, state.themePref); applyTheme(); renderSettingsSheet(); return; }
    const fs = t.closest('[data-set-fs]');
    if (fs) { state.fsPref = fs.dataset.setFs; lsSet(LS.fs, state.fsPref); applyFontPref(); renderSettingsSheet(); return; }
    const lg = t.closest('[data-set-lang]');
    if (lg) { if (lg.dataset.setLang !== state.lang) setLang(lg.dataset.setLang); return; }
  });

  el.freeSearch.addEventListener('input', () => {
    state.freeQuery = el.freeSearch.value || '';
    renderFreeSearch();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.openSheet) { closeSheet(state.openSheet, 0); }
  });

  window.addEventListener('online', () => { offlineFromFetch = false; updateOfflineBanner(); });
  window.addEventListener('offline', updateOfflineBanner);
}

/* ───────────── 시작 ───────────── */
function cacheEls() {
  const ids = [
    'offlineBanner', 'brandName', 'statLine', 'langToggle', 'refreshBtn', 'settingsBtn', 'main', 'footer', 'scrollFab',
    'compareBar', 'compareClear', 'compareOpen', 'tabbar', 'tabbar', 'toast', 'savedTabDot',
    'pickCard', 'pickEyebrow', 'pickSignal', 'pickTitle', 'pickModelBtn', 'pickModelName', 'pickModelProvider',
    'pickReason', 'pickOpenBtn', 'pickDetailBtn', 'pickPromptLabel', 'pickCopyBtn', 'pickPromptOpenBtn', 'pickPromptText', 'pickNote',
    'tipsHeading', 'tipsSub', 'tipsList', 'issuesHeading', 'issuesSub', 'issueFilters', 'issueList', 'issueNote',
    'changesHeading', 'goFreeBtn', 'changesList',
    'top3', 'rankHeading', 'rankSub', 'rankChips', 'rankMetricNote', 'rankList', 'rankMore', 'rankNote',
    'freeSearch', 'searchBlock', 'searchHeading', 'searchSub', 'searchList', 'freeHeading', 'freeSub', 'freeList', 'freeNote',
    'newHeading', 'newSub', 'newList', 'newNote', 'dropHeading', 'dropSub', 'dropList', 'dropNote', 'priceDisclaimer',
    'savedHeading', 'savedClear', 'savedEmpty', 'savedModelsWrap', 'savedModelsHeading', 'savedModels', 'savedIssuesWrap', 'savedIssuesHeading', 'savedIssues',
    'modelSheet', 'modelSheetTitle', 'modelSheetBody', 'compareSheet', 'compareTitle', 'compareSheetBody',
    'promptSheet', 'promptSheetTitle', 'promptSheetBody', 'settingsSheet', 'settingsTitle', 'settingsSheetBody',
  ];
  for (const id of ids) el[id] = document.getElementById(id);
  el.settingsTitle = document.getElementById('settingsSheetTitle');
  el.searchInput = document.getElementById('freeSearch');   // 검색창(input) 은 el.freeSearch 와 같은 노드
}

function loadPrefs() {
  const savedLang = lsGet(LS.lang, null);
  if (savedLang === 'ko' || savedLang === 'en') state.lang = savedLang;
  else state.lang = (navigator.language || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en';

  const savedTheme = lsGet(LS.theme, null);
  state.themePref = ['system', 'light', 'dark'].includes(savedTheme) ? savedTheme : 'system';

  const savedFs = lsGet(LS.fs, null);
  state.fsPref = ['small', 'normal', 'large'].includes(savedFs) ? savedFs : 'normal';

  const saved = lsGet(LS.saved, null);
  if (saved && typeof saved === 'object') {
    state.saved = {
      models: Array.isArray(saved.models) ? saved.models.filter((x) => typeof x === 'string') : [],
      issues: Array.isArray(saved.issues) ? saved.issues.filter((x) => typeof x === 'string') : [],
    };
  }
  const lastTab = lsGet(LS.tab, null);
  if (['today', 'rankings', 'free', 'saved'].includes(lastTab)) state.tab = lastTab;
}

function applyDeepLinks() {
  const q = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const get = (k) => q.get(k) ?? hash.get(k);
  const lang = get('lang');
  if (lang === 'ko' || lang === 'en') state.lang = lang;
  const theme = get('theme');
  if (['system', 'light', 'dark'].includes(theme)) state.themePref = theme;
  const fs = get('fs');
  if (['small', 'normal', 'large'].includes(fs)) state.fsPref = fs;
  const tab = get('tab');
  if (['today', 'rankings', 'free', 'saved'].includes(tab)) state.tab = tab;
}

async function init() {
  cacheEls();
  loadPrefs();
  applyDeepLinks();
  applyTheme();
  applyFontPref();
  document.documentElement.lang = state.lang;
  document.documentElement.dataset.lang = state.lang;
  document.title = L('오늘의AI — 오늘 쓸 AI 1개, 10초 만에', "OneulAI — Today's AI pick in 10 seconds");
  $$('.lang-opt').forEach((b) => {
    const on = b.dataset.langOpt === state.lang;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  bindEvents();
  bindPressFeedback();
  bindSheetDrag();
  bindScrollFx();
  detectFontScale();
  if (window.visualViewport) window.visualViewport.addEventListener('resize', detectFontScale, { passive: true });
  window.addEventListener('resize', detectFontScale, { passive: true });

  setTab(state.tab, { persist: false });
  render();

  // 1) 콜드스타트 선렌더: 캐시 → 즉시 표시
  const cached = lsGet(LS.feed, null);
  if (isFeedData(cached)) {
    applyFeedData(cached, 'cache');
    render();
  } else {
    try {
      const local = await fetchFeedJson(FEED_URL_LOCAL);
      if (isFeedData(local)) { applyFeedData(local, 'local'); render(); }
    } catch { /* 아래 원격 시도로 넘어감 */ }
  }
  // 2) 최신 피드
  try {
    await loadFeed(true);
  } catch {
    offlineFromFetch = true;
    updateOfflineBanner();
    if (!feed) toast(L('불러오지 못했어요 · 잠시 뒤 다시', "Couldn't load — try again"));
  }
  // 저장된 탭이면 내용 최신화
  if (state.tab === 'saved') renderSaved();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
