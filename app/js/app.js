/* ============================================================
   오늘의AI (OneulAI) v0.3 — app.js (순수 JS · 외부 라이브러리 0)
   데이터: ./data/feed.json (로컬) + GitHub feed/main 브랜치 raw 최신 비교 (원격) + localStorage 캐시 선렌더
   언어 4개(ko · en · ja · zh): 정적 i18n 사전(번역 API 0) — 피드의 ko/en 필드 + 앱 내 ja/zh 사전
   v0.3: 카테고리 스위처(글·그림·영상·비서 + 더보기=음성·더빙) · 국가 사용 가능 상태 1칩 · 지원국 국기 그리드
   ============================================================ */

const LS = {
  lang: 'oneulai.lang',
  theme: 'oneulai.theme',
  fs: 'oneulai.fs',
  saved: 'oneulai.saved.v1',
  feed: 'oneulai.feed.v1',
  tab: 'oneulai.tab',
  cat: 'oneulai.cat',
};

const FEED_URL_LOCAL = './data/feed.json';
const FEED_URL_REMOTE_FEED = 'https://raw.githubusercontent.com/seongjoocho/oneulai/feed/app/data/feed.json';
const FEED_URL_REMOTE_MAIN = 'https://raw.githubusercontent.com/seongjoocho/oneulai/main/app/data/feed.json';
const FEED_REMOTE_TIMEOUT_MS = 6000;

const LANGS = ['ko', 'en', 'ja', 'zh'];

/* 표시용 어림 단위 — 상세 스펙에 정확한 수치를 따로 표시한다 */
const TOK_PER_10K_CHARS = { ko: 8000, en: 2500, ja: 8000, zh: 6000 };   // 1만 자 ≈ 토큰(언어별 어림)
const TOK_PER_BOOK = 100000;                        // 장편소설 1권 ≈ 10만 토큰 어림

const RANK_CHIPS = ['all', 'writing', 'coding', 'value', 'free'];

/* v0.3 카테고리 — 스위처 한 줄 4칩(글·그림·영상·비서) + 더보기 시트 안에 음성·더빙 */
const CATS = ['text', 'image', 'video', 'voice', 'assistant'];
const CAT_MAIN = ['text', 'image', 'video', 'assistant'];
const CAT_CHIPS = {
  text: ['all', 'writing', 'coding', 'value', 'free'],
  image: ['all', 'edit', 'value'],
  video: ['all', 'i2v', 'edit', 'value'],
  voice: ['all', 'free'],
  assistant: ['all', 'free', 'mail', 'korean'],
};
const REGION_TTL_DAYS = 30;
const ISSUE_KIND_LABEL = {
  news: { ko: '뉴스', en: 'News', ja: 'ニュース', zh: '新闻' },
  paper: { ko: '논문', en: 'Paper', ja: 'ペーパー', zh: '论文' },
};
const SRC_LABEL = { hn: 'Hacker News', hf: 'HF Paper', lobsters: 'Lobsters' };

const SHEET_IDS = ['modelSheet', 'compareSheet', 'promptSheet', 'settingsSheet', 'langSheet', 'catSheet'];

/* ───────────── 4개 언어 사전 (ja · zh) ───────────── */
/* AI 꿀팁 6장 — 제목 · 부제 · 프롬프트 본문 (ko/en 은 피드 tips 사용) */
const TIP_I18N = {
  email: {
    title: { ja: '仕事メールを整える', zh: '润色工作邮件' },
    desc: {
      ja: '下書きを丁寧で短く — お願いごとは最初の段落に、次のアクションは最後の行に',
      zh: '让草稿礼貌又简洁 — 请求放在第一段，下一步放在最后一行',
    },
    prompt: {
      ja: '下のメールの下書きを、丁寧で短くなるように整えてください。お願いごとは最初の段落に先に書き、最後の行には相手にしてほしい次のアクションを1行で書いてください。元の意味は変えないでください。\n\n[メールの下書きを貼り付け]',
      zh: '请把下面的邮件草稿润色得礼貌、简洁。请求事项先写在第一段，最后一行写清楚希望对方下一步做什么。不要改变原意。\n\n[粘贴邮件草稿]',
    },
  },
  meeting: {
    title: { ja: '会議を3行に要約', zh: '会议 3 行总结' },
    desc: {
      ja: 'メモを3行に縮め、決めるべき3つを「やること — 期限 — 担当」で',
      zh: '把笔记缩成 3 行，再列出 3 件待定事项「任务 — 期限 — 负责人」',
    },
    prompt: {
      ja: '下の会議メモを3行に要約し、すぐに決めるべき3つだけを「やること — 期限 — 担当」の形式で抜き出してください。分からないことは作り話をせず、確認が必要と書いてください。\n\n[会議メモを貼り付け]',
      zh: '请把下面的会议笔记总结成 3 行，然后只列出 3 件需要马上决定的事，格式为「任务 — 期限 — 负责人」。不知道的不要编造，注明需要确认。\n\n[粘贴会议笔记]',
    },
  },
  travel: {
    title: { ja: '旅行の日程表づくり', zh: '规划旅行行程表' },
    desc: {
      ja: '都市・日程を入れるだけ — 午前・昼・午後・夜の予定と予約先まで',
      zh: '只要输入城市和日期 — 上午·午餐·下午·晚上行程到需要预约的地点',
    },
    prompt: {
      ja: '下の都市で2泊3日の旅行日程を組んでください。日ごとに午前・昼・午後・夜に分け、移動にかかる時間と事前に予約が必要な場所を必ず示してください。詰め込みすぎず、1日3〜4か所にしてください。\n\n[都市・日程・予算]',
      zh: '请为下面的城市规划 3 天 2 晚的旅行行程。按天分成上午、午餐、下午、晚上，并标出路上所需时间和需要提前预约的地方。不要太赶，每天只安排 3~4 个地点。\n\n[城市 · 日期 · 预算]',
    },
  },
  translate: {
    title: { ja: '自然に翻訳', zh: '自然地翻译' },
    desc: {
      ja: '直訳調ではなく普段の言い方で、固有名詞は原語を括弧に',
      zh: '不用生硬直译，用日常说法，专有名词保留原文并加括号',
    },
    prompt: {
      ja: '下の文章を自然な日本語に翻訳してください。直訳調ではなく普段使う言い方で書き、人名・社名などの固有名詞は原語を括弧に残してください。\n\n[翻訳したい文章を貼り付け]',
      zh: '请把下面的文字翻译成自然流畅的中文。不要直译腔，用日常说法，人名、公司名等专有名词保留原文并加括号。\n\n[粘贴要翻译的文字]',
    },
  },
  digest: {
    title: { ja: '長い文書の要点3つ', zh: '长文核心 3 点' },
    desc: {
      ja: '契約書・報告書も要点3つを1文ずつ、やることは最後の行に',
      zh: '合同、报告也只取 3 点各一句，我要做的事放在最后一行',
    },
    prompt: {
      ja: '下の長い文書から、絶対に知っておくべき3つだけを抜き出してください。それぞれ1文で書き、私がすべきことがあれば最後の行に1行で書いてください。\n\n[文書を貼り付け]',
      zh: '请从下面的长文档中只提取必须知道的 3 点。每点一句话，如果我有需要做的事，请在最后一行写一句。\n\n[粘贴文档]',
    },
  },
  explain: {
    title: { ja: '難しい内容をやさしく説明', zh: '把难懂的内容讲简单' },
    desc: {
      ja: '中学生でも分かるように、たとえ話を1つ入れて5文で',
      zh: '让中学生也能听懂，用一个比喻，5 句话讲完',
    },
    prompt: {
      ja: '下の内容を、中学生でも分かるように、たとえ話を1つ入れて5文で説明してください。難しい言葉はやさしい言葉に置き換えてください。\n\n[説明が必要な内容を貼り付け]',
      zh: '请把下面的内容讲得让中学生也能听懂，用一个比喻、5 句话说明白。把难懂的词换成简单的说法。\n\n[粘贴需要解释的内容]',
    },
  },
};

/* 피드 meta 의 고정 문구(ko/en) → ja/zh */
const META_JA = {
  '모델·가격: OpenRouter 공개 API · 지능·전략 지수: Artificial Analysis · 코딩 Elo: Design Arena · 이슈: Hacker News · Hugging Face Daily Papers · Lobsters': 'モデル・価格: OpenRouter 公開 API · 知能・戦略指数: Artificial Analysis · コーディング Elo: Design Arena · トピック: Hacker News · Hugging Face Daily Papers · Lobsters',
  '참고용 정보예요. 최종 가격·조건은 각 공식 사이트에서 확인하세요.': '参考情報です。最終的な価格・条件は各公式サイトでご確認ください。',
  '이슈 제목·요약은 원문 언어 그대로이며 원문 링크를 함께 제공해요.': 'トピックのタイトル・要約は原文のまま、元記事へのリンク付きで掲載しています。',
};
const META_ZH = {
  '모델·가격: OpenRouter 공개 API · 지능·전략 지수: Artificial Analysis · 코딩 Elo: Design Arena · 이슈: Hacker News · Hugging Face Daily Papers · Lobsters': '模型与价格：OpenRouter 公开 API · 智能与策略指数：Artificial Analysis · 编程 Elo：Design Arena · 热点：Hacker News · Hugging Face Daily Papers · Lobsters',
  '참고용 정보예요. 최종 가격·조건은 각 공식 사이트에서 확인하세요.': '仅供参考。最终价格与条件请以各官方网站为准。',
  '이슈 제목·요약은 원문 언어 그대로이며 원문 링크를 함께 제공해요.': '热点标题与摘要保留原文语言，并附原文链接。',
};
function metaText(obj) {
  if (!obj) return '';
  if (state.lang === 'ko') return obj.ko || '';
  if (state.lang === 'en') return obj.en || '';
  const dict = state.lang === 'ja' ? META_JA : META_ZH;
  return dict[obj.ko] ?? obj.en ?? '';
}

/* ───────────── 상태 ───────────── */
const state = {
  lang: 'ko',
  themePref: 'system',
  fsPref: 'normal',
  tab: 'today',
  cat: 'text',
  catChip: { text: 'all', image: 'all', video: 'all', voice: 'all', assistant: 'all' },
  issueFilter: 'all',
  rankChip: 'all',
  rankLimit: 30,
  freeQuery: '',
  saved: { models: [], issues: [] },
  compare: [],
  openSheet: null,
  promptTipId: null,
  modelSheetId: null,
  modelSheetCat: 'text',
};

let feed = null;
let modelById = new Map();
let mediaById = new Map();
let assistantById = new Map();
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
/** 4개 언어 선택 — L(ko, en, ja, zh) */
function L(ko, en, ja, zh) {
  const l = state.lang;
  if (l === 'ko') return ko;
  if (l === 'ja') return ja != null ? ja : en;
  if (l === 'zh') return zh != null ? zh : en;
  return en != null ? en : ko;
}
function normalizeLang(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'ko' || s.startsWith('ko-') || s.startsWith('ko_')) return 'ko';
  if (s === 'ja' || s.startsWith('ja-') || s.startsWith('ja_')) return 'ja';
  if (s === 'zh' || s.startsWith('zh-') || s.startsWith('zh_')) return 'zh';
  if (s === 'en' || s.startsWith('en-') || s.startsWith('en_')) return 'en';
  return null;
}
function detectNavigatorLang() {
  let nav = '';
  try { nav = String((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase(); } catch { /* 무시 */ }
  if (nav.startsWith('ko')) return 'ko';
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('zh')) return 'zh';
  return 'en';
}
function htmlLang(l) { return l === 'zh' ? 'zh-CN' : l; }
function pageTitle() {
  return L('오늘의AI — 오늘 쓸 AI 1개, 10초 만에', "OneulAI — Today's AI pick in 10 seconds", 'OneulAI — 今日使うAIを10秒で', 'OneulAI — 10 秒找到今天该用的 AI');
}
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
function scoreText(pts) { return L(`${pts}점`, `${pts} pts`, `${pts}点`, `${pts}分`); }

/* 쉬운 단위: 글 1만 자당 비용 — ko 는 원(피드 환율), en/ja/zh 는 USD (추측 환율 없음) */
function costUsd10k(perM) { return (perM || 0) * (TOK_PER_10K_CHARS[state.lang] / 1e6); }
function fmtUsd10k(usd) {
  if (usd === 0) return '~$0';
  if (usd < 0.01) return `~$${usd.toFixed(4)}`;
  if (usd < 1) return `~$${usd.toFixed(2)}`;
  return `~$${usd.toFixed(1)}`;
}
function costPer10k(perM) {
  const usd = costUsd10k(perM);
  if (state.lang === 'ko') {
    const rate = fxRate();
    if (rate) return fmtKrw(usd * rate);
    return usd < 0.01 ? `약 $${usd.toFixed(4)}` : `약 $${usd.toFixed(2)}`;
  }
  const s = fmtUsd10k(usd);
  return state.lang === 'zh' ? s.replace(/^~/, '约 ') : s;
}
function shortCost(m) { return m.free ? L('무료', 'Free', '無料', '免费') : costPer10k(m.pavg); }
function per10kText(m) {
  if (m.free) return L('무료', 'Free', '無料', '免费');
  const c = costPer10k(m.pavg);
  if (state.lang === 'ko') return `글 1만 자 ${c}`;
  return `${c} / ${state.lang === 'en' ? '10k chars' : '1万字'}`;
}
/** 한 줄용 짧은 가격: ko `1만 자 약 128원` · en `~$0.03 / 10k chars` · ja/zh `~$0.10 / 1万字` */
function per10kCompact(perM) {
  const c = costPer10k(perM);
  if (state.lang === 'ko') return `1만 자 ${c}`;
  return `${c} / ${state.lang === 'en' ? '10k chars' : '1万字'}`;
}
function per10kSide(perM) {
  const c = costPer10k(perM);
  if (state.lang === 'ko') return `글 1만 자 ${c}`;
  return `${c} / ${state.lang === 'en' ? '10k chars' : '1万字'}`;
}

/* 쉬운 단위: 컨텍스트 = 책 권수 */
function ctxText(ctx) {
  if (!ctx) return '—';
  const books = ctx / TOK_PER_BOOK;
  if (state.lang === 'ko') {
    if (ctx >= TOK_PER_BOOK) return books >= 2 ? `장편소설 약 ${Math.round(books)}권` : `장편소설 약 ${Math.round(books * 10) / 10}권`;
    return `긴 보고서 약 ${Math.max(1, Math.round(ctx / 10000))}편`;
  }
  if (state.lang === 'en') {
    if (ctx >= TOK_PER_BOOK) return books >= 2 ? `~${Math.round(books)} novels` : `~${Math.round(books * 10) / 10} novels`;
    return `~${Math.max(1, Math.round(ctx / 10000))} long reports`;
  }
  const n = books >= 2 ? Math.round(books) : Math.round(books * 10) / 10;
  const reports = Math.max(1, Math.round(ctx / 10000));
  if (state.lang === 'ja') return ctx >= TOK_PER_BOOK ? `長編小説 約${n}冊` : `長いレポート 約${reports}本`;
  return ctx >= TOK_PER_BOOK ? `长篇小说约 ${n} 本` : `长报告约 ${reports} 篇`;
}

/* ───────────── v0.3 헬퍼: 단가 · 국가(지역) · 카테고리 라벨 ───────────── */
function kstDateStr(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  const pa = Date.parse(`${a}T00:00:00Z`);
  const pb = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return null;
  return Math.round((pb - pa) / 86400000);
}
/** 지원국 상태 판정 — collector/regions.mjs regionStatus 와 같은 규칙 (누락·30일 경과 → needs_check) */
function resolveRegion(regionId) {
  const r = regionId && feed && feed.regions ? feed.regions[regionId] : null;
  if (!r || !r.sourceUrl || !r.verifiedAt) return { status: 'needs_check', reason: 'missing', days: null, region: r || null };
  const age = daysBetween(r.verifiedAt, kstDateStr());
  if (age == null) return { status: 'needs_check', reason: 'bad_date', days: null, region: r };
  if (age > REGION_TTL_DAYS) return { status: 'needs_check', reason: 'stale', days: age, region: r };
  if (r.korea === true) return { status: r.scope === 'global' ? 'global' : 'korea', reason: null, days: age, region: r };
  if (r.korea === false) return { status: 'unavailable', reason: null, days: age, region: r };
  return { status: 'needs_check', reason: 'unknown', days: age, region: r };
}
function regionLabel(status) {
  if (status === 'korea') return `🇰🇷 ${L('한국 가능', 'Korea available', '韓国で利用可', '韩国可用')}`;
  if (status === 'global') return `🌐 ${L('글로벌', 'Global', 'グローバル', '全球')}`;
  if (status === 'unavailable') return L('한국 미지원', 'Not available in Korea', '韓国は対象外', '韩国不可用');
  return L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方');
}
function regionChipHtml(status) {
  const st = status || 'needs_check';
  return `<span class="region-chip" data-region="${st}">${esc(regionLabel(st))}</span>`;
}
function flagEmoji(cc) {
  const s = String(cc || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(s)) return '';
  return String.fromCodePoint(...[...s].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
}
/** 글 모델 제공사 이름 → 공식 지원국 확인 3곳 */
function providerRegionId(provider = '') {
  const p = String(provider).toLowerCase();
  if (p.includes('openai')) return 'openai';
  if (p.includes('google')) return 'google';
  if (p.includes('anthropic')) return 'anthropic';
  return null;
}
function fmtUsdShort(usd) {
  if (!(usd > 0)) return '$0';
  if (usd < 0.01) return `$${Number(usd.toFixed(5))}`;
  if (usd < 1) return `$${Number(usd.toFixed(3))}`;
  return `$${Number(usd.toFixed(2))}`;
}
/** 원화 표시: 100원 이상 10원 단위 · 100원 미만 1원 단위 · 10원 미만 0.1원 단위 */
function fmtKrwSmart(krw) {
  if (!(krw > 0)) return L('무료', 'Free', '無料', '免费');
  const f = (krw >= 100) ? Math.round(krw / 10) * 10 : (krw >= 10 ? Math.round(krw) : Math.round(krw * 10) / 10);
  return `약 ${Number(f).toLocaleString('ko-KR')}원`;
}
/** 금액 한 조각 — ko 는 원(피드 환율), en·ja·zh 는 USD (추측 환율 없음) */
function mediaMoney(usd) {
  if (usd == null || !Number.isFinite(Number(usd))) return L('가격 미표기', 'No listed price', '価格表記なし', '未标注价格');
  if (Number(usd) === 0) return L('무료', 'Free', '無料', '免费');
  const rate = fxRate();
  if (state.lang === 'ko' && rate) return fmtKrwSmart(Number(usd) * rate);
  return state.lang === 'zh' ? `约${fmtUsdShort(Number(usd))}` : `~${fmtUsdShort(Number(usd))}`;
}
/** 그림 1장 — ko `그림 1장 약 45원` · en `~$0.03 / image` */
function pricePerImageLine(usd) {
  if (usd == null) return L('가격 미표기', 'No listed price', '価格表記なし', '未标注价格');
  if (usd === 0) return L('무료', 'Free', '無料', '免费');
  if (state.lang === 'ko') return `그림 1장 ${mediaMoney(usd)}`;
  if (state.lang === 'en') return `~${fmtUsdShort(usd)} / image`;
  if (state.lang === 'ja') return `画像1枚 約${fmtUsdShort(usd)}`;
  return `图片每张 ${mediaMoney(usd)}`;
}
/** 영상 5초 — ko `영상 5초 약 1,640원` */
function pricePer5sLine(usd5) {
  if (usd5 == null) return L('가격 미표기', 'No listed price', '価格表記なし', '未标注价格');
  if (usd5 === 0) return L('무료', 'Free', '無料', '免费');
  if (state.lang === 'ko') return `영상 5초 ${mediaMoney(usd5)}`;
  if (state.lang === 'en') return `~${fmtUsdShort(usd5)} / 5s`;
  if (state.lang === 'ja') return `動画5秒 約${fmtUsdShort(usd5)}`;
  return `视频 5 秒 ${mediaMoney(usd5)}`;
}
/** 더빙 1,000자 — ko `1,000자 약 20원` */
function pricePer1kLine(usd) {
  if (usd == null) return '—';
  if (usd === 0) return L('무료', 'Free', '無料', '免费');
  if (state.lang === 'ko') return `1,000자 ${mediaMoney(usd)}`;
  if (state.lang === 'en') return `~${fmtUsdShort(usd)} / 1,000 chars`;
  if (state.lang === 'ja') return `1,000字 約${fmtUsdShort(usd)}`;
  return `1,000 字符 ${mediaMoney(usd)}`;
}
/** 더빙 1,000자 압축형 — 행 오른쪽 지표용 (ko `1,000자 약 17원` · en `~$0.013/1k`) */
function pricePer1kCompact(usd) {
  if (usd == null) return '—';
  if (usd === 0) return L('무료', 'Free', '無料', '免费');
  if (state.lang === 'ko') return `1,000자 ${mediaMoney(usd)}`;
  return state.lang === 'en' ? `~${fmtUsdShort(usd)}/1k` : `${state.lang === 'ja' ? '1,000字 約' : '1,000字 约'}${fmtUsdShort(usd)}`;
}
/** 더빙 1분(약 300자) — ko `더빙 1분(약 300자) 약 6원` */
function pricePerMinVoiceLine(usdMin) {
  if (usdMin == null) return '—';
  if (usdMin === 0) return L('무료', 'Free', '無料', '免费');
  if (state.lang === 'ko') return `더빙 1분(약 300자) ${mediaMoney(usdMin)}`;
  if (state.lang === 'en') return `~${fmtUsdShort(usdMin)} / min (≈300 chars)`;
  if (state.lang === 'ja') return `吹替1分（約300字）約${fmtUsdShort(usdMin)}`;
  return `配音 1 分钟（约 300 字）${mediaMoney(usdMin)}`;
}
function videoBasisText(m) {
  if (!m) return '';
  if (m.priceBasis) return L(`${m.priceBasis} 기준`, `based on ${m.priceBasis}`, `${m.priceBasis} 基準`, `${m.priceBasis} 基准`);
  return L('해상도 미표기', 'resolution not listed', '解像度の表記なし', '未标注分辨率');
}
function catLabel(cat) {
  return {
    text: L('글', 'Text', '文章', '文本'),
    image: L('그림', 'Image', '画像', '图片'),
    video: L('영상', 'Video', '動画', '视频'),
    assistant: L('비서', 'Assist', '秘書', '助手'),
    voice: L('음성·더빙', 'Voice', '音声・吹替', '语音·配音'),
  }[cat] || cat;
}
function catDesc(cat) {
  return {
    text: L('글 모델 랭킹 · 지능 지수와 1만 자 단가', 'Text model ranks · intelligence index & price per 10k chars', '文章モデルのランキング・知能指数と1万字単価', '文本模型排名 · 智能指数与每万字价格'),
    image: L('그림 생성·편집 모델 · 1장 단가', 'Image generation & editing · price per image', '画像の生成・編集モデル・1枚の単価', '图像生成与编辑模型 · 每张价格'),
    video: L('텍스트→영상 · 이미지→영상 · 5초 단가', 'Text-to-video & image-to-video · price per 5s', 'テキスト→動画・画像→動画・5秒の単価', '文生视频 · 图生视频 · 每 5 秒价格'),
    voice: L('더빙(TTS) 1분(약 300자) · 1,000자 단가', 'Dubbing (TTS) per minute (≈300 chars) & per 1,000 chars', '吹替（TTS）1分（約300字）・1,000字の単価', '配音（TTS）每分钟（约 300 字）与每千字价格'),
    assistant: L('무료로 시작하는 개인비서 AI · 기준 5가지', 'Personal assistants you can start free · five criteria', '無料で始められるパーソナルAI・5つの基準', '可免费开始的私人助手 AI · 5 项标准'),
  }[cat] || '';
}
function capLabel(v) {
  if (v === 'done') return L('된다', 'Yes', '対応', '支持');
  if (v === 'limited') return L('제한 있음', 'Limited', '制限あり', '有限');
  if (v === 'paid') return L('유료', 'Paid', '有料', '付费');
  return L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方');
}
function platformsText(ps) {
  if (!Array.isArray(ps) || !ps.length) return L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方');
  const has = (k) => ps.includes(k);
  const parts = [];
  if (has('ios') || has('android')) parts.push(L('앱', 'App', 'アプリ', '应用'));
  if (has('web')) parts.push(L('웹', 'Web', 'Web', '网页'));
  if (has('desktop') || has('mac') || has('windows')) parts.push(L('PC', 'Desktop', 'PC', '电脑'));
  return parts.join('·') || L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方');
}
/** 상세 시트: 사용 가능 국가 섹션 (상태 1칩 + 국기 그리드 + 출처·기준일) */
function regionSectionHtml(regionId) {
  const rs = resolveRegion(regionId);
  const r = rs.region;
  const head = `<h4 class="ms-h">${esc(L('사용 가능 국가', 'Available countries', '利用可能な国', '可用国家'))}</h4>`;
  if (rs.status === 'needs_check' || rs.status === 'unavailable') {
    let note;
    if (rs.status === 'unavailable') note = L('공식 지원국 목록에 한국이 없어요.', 'Korea is not on the official supported list.', '公式のサポート国リストに韓国がありません。', '官方支持国家列表中没有韩国。');
    else if (rs.reason === 'stale') note = L(`${r.verifiedAt} 기준 확인 후 ${rs.days}일이 지나 다시 확인이 필요해요.`, `Verified ${r.verifiedAt} — ${rs.days} days ago, needs a fresh check.`, `${r.verifiedAt} 基準の確認から${rs.days}日が経過し、再確認が必要です。`, `${r.verifiedAt} 确认后已过 ${rs.days} 天，需要重新确认。`);
    else note = L('공식 지원국 페이지에서 확인하지 못했어요. 공식 사이트에서 직접 확인하세요.', "Couldn't confirm from the official supported-countries page — check the official site.", '公式のサポート国ページで確認できませんでした。公式サイトでご確認ください。', '未能从官方支持国家页面确认，请以官网为准。');
    return `<div class="ms-section region-sec" data-region-sec data-region-id="${esc(regionId || '')}">
      ${head}
      <div class="region-line">${regionChipHtml(rs.status)}</div>
      <p class="region-meta">${esc(note)}</p>
      <p class="region-meta">${esc(L('공식 지원국 목록 기준 · 접속 위치 기준 아님', 'Based on official supported-country lists · not your connection location', '公式のサポート国リスト基準・接続場所基準ではありません', '以官方支持国家列表为准 · 非连接位置判断'))}</p>
    </div>`;
  }
  const countries = Array.isArray(r.countries) ? r.countries : [];
  const flag = (cc, extra) => `<span class="flag${extra ? ' is-extra' : ''}"${extra ? ' hidden' : ''} title="${esc(cc)}" aria-label="${esc(cc)}">${flagEmoji(cc)}</span>`;
  const flagsHtml = countries.map((cc, i) => flag(cc, i >= 20)).join('');
  const countText = r.scope === 'global'
    ? L(`글로벌 · ${fmtInt(r.count)}개국·지역`, `Global · ${fmtInt(r.count)} countries & territories`, `グローバル・${fmtInt(r.count)}の国・地域`, `全球 · ${fmtInt(r.count)} 个国家与地区`)
    : L(`지원국 ${r.count}개국`, `${r.count} countries`, `サポート国 ${r.count}か国`, `${r.count} 个支持国家`);
  let host = r.sourceUrl;
  try { const u = new URL(r.sourceUrl); host = u.hostname.replace(/^www\./, '') + u.pathname; } catch { /* 그대로 */ }
  return `<div class="ms-section region-sec" data-region-sec data-region-id="${esc(regionId)}">
    ${head}
    <div class="region-line">${regionChipHtml(rs.status)}<span class="region-meta"><b>${esc(countText)}</b></span></div>
    <div class="flag-grid">${flagsHtml}</div>
    ${countries.length > 20 ? `<button class="region-more-btn" type="button" data-region-more="${esc(regionId)}" aria-expanded="false">${esc(L(`전체 ${r.count}개국 보기`, `Show all ${r.count}`, `全${r.count}か国を見る`, `查看全部 ${r.count} 个`))}</button>` : ''}
    <p class="region-meta" style="margin-top:8px">${esc(L('기준일', 'Verified', '基準日', '确认日'))} ${esc(r.verifiedAt)} · <a class="meta-link" href="${esc(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(host)} ↗</a></p>
    <p class="region-meta">${esc(L('공식 지원국 목록 기준 · 접속 위치 기준 아님', 'Based on official supported-country lists · not your connection location', '公式のサポート国リスト基準・接続場所基準ではありません', '以官方支持国家列表为准 · 非连接位置判断'))}</p>
  </div>`;
}

function relTime(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return L('방금', 'just now', 'たった今', '刚刚');
  if (min < 60) return L(`${min}분 전`, `${min}m ago`, `${min}分前`, `${min} 分钟前`);
  const hr = Math.floor(min / 60);
  if (hr < 24) return L(`${hr}시간 전`, `${hr}h ago`, `${hr}時間前`, `${hr} 小时前`);
  const day = Math.floor(hr / 24);
  if (day < 7) return L(`${day}일 전`, `${day}d ago`, `${day}日前`, `${day} 天前`);
  const d = new Date(ts + 9 * 3600 * 1000);
  return state.lang === 'ko' ? `${d.getUTCMonth() + 1}.${String(d.getUTCDate()).padStart(2, '0')}` : `${d.getUTCMonth() + 1}/${String(d.getUTCDate()).padStart(2, '0')}`;
}
function feedTimeLabel(ms) {
  try {
    const loc = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN' }[state.lang] || 'en-US';
    return new Intl.DateTimeFormat(loc, {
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

/* ───────────── AI 꿀팁 · 픽 문장 현지화 ───────────── */
function tipField(t, field) {
  if (!t) return '';
  const l = state.lang;
  if (l === 'ko') return t[field]?.ko ?? '';
  if (l === 'en') return t[field]?.en ?? '';
  const tr = TIP_I18N[t.id]?.[field]?.[l];
  return tr ?? t[field]?.en ?? '';
}
function pickPromptText(p) {
  const tip = tipById.get(p.tipId);
  if (tip) return tipField(tip, 'prompt');
  return state.lang === 'ko' ? p.prompt.ko : p.prompt.en;
}
function pctInText(reason) {
  const s = `${reason?.ko || ''} ${reason?.en || ''}`;
  const mm = /(\d+(?:\.\d+)?)\s*%/.exec(s);
  return mm ? mm[1] : null;
}
/** 「오늘의 AI 픽」 제목 — ko/en 은 피드 문장, ja/zh 는 같은 신호 템플릿 */
function pickChangedText(p) {
  if (state.lang === 'ko') return p.changed.ko;
  if (state.lang === 'en') return p.changed.en;
  const name = p.name || '';
  const m = modelById.get(p.modelId);
  if (state.lang === 'ja') {
    if (p.signal === 'new-top') return `今週登場した${name}が総合性能1位に`;
    if (p.signal === 'price-drop') {
      const pct = pctInText(p.reason);
      return pct ? `${name}の価格が${pct}%下がりました — 今が使いどきです` : `${name}の価格が下がりました — 今が使いどきです`;
    }
    if (p.signal === 'free-change') return `無料1位が変わりました — 今は${name}`;
    if (p.signal === 'same') return `昨日と同じ1位です — 今日も${name}`;
    return `今日の性能1位は${name} — 知能指数${m?.ii ?? '—'}点`;
  }
  if (p.signal === 'new-top') return `本周新发布的${name}登上了综合性能第一`;
  if (p.signal === 'price-drop') {
    const pct = pctInText(p.reason);
    return pct ? `${name} 价格下降了 ${pct}% — 现在正是使用的好时机` : `${name} 价格下降了 — 现在正是使用的好时机`;
  }
  if (p.signal === 'free-change') return `免费第一换人了 — 现在是 ${name}`;
  if (p.signal === 'same') return `与昨天相同的第 1 名 — 今天还是 ${name}`;
  return `今日性能第一是${name} — 智能指数 ${m?.ii ?? '—'} 分`;
}

/* ───────────── 테마 · 글씨 크기 · 언어 ───────────── */
const mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function applyTheme() {
  const pref = state.themePref;
  const resolved = pref === 'system' ? (mqDark && mqDark.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#000000' : '#F5F5F7');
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
  const next = normalizeLang(lang) || 'en';
  state.lang = next;
  if (persist) lsSet(LS.lang, state.lang);
  document.documentElement.lang = htmlLang(state.lang);
  document.documentElement.dataset.lang = state.lang;
  document.title = pageTitle();
  render();
  if (state.openSheet === 'settingsSheet') renderSettingsSheet();
  if (state.openSheet === 'langSheet') renderLangSheet();
  if (state.openSheet === 'catSheet') renderCatSheet();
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
  // v0.3 미디어(그림·영상·음성) · 비서 맵
  mediaById = new Map();
  const c = feed.categories || {};
  const put = (cat, list) => { for (const it of Array.isArray(list) ? list : []) if (it && it.id) mediaById.set(it.id, { cat, item: it }); };
  put('image', c.image?.models); put('image', c.image?.edit); put('image', c.image?.extra);
  put('video', c.video?.models); put('video', c.video?.i2v); put('video', c.video?.edit); put('video', c.video?.extra);
  put('voice', c.voice?.models);
  assistantById = new Map((feed.assistants || []).map((a) => [a.id, a]));
  state.saved.models = state.saved.models.filter((id) => modelById.has(id));
  state.saved.issues = state.saved.issues.filter((id) => issueById.has(id));
  state.compare = state.compare.filter((id) => modelById.has(id));
  document.documentElement.dataset.feedSource = source;
}

let refreshing = false;
function setRefreshSpin(on) {
  const icon = document.querySelector('#setRefresh .set-row-ico');
  if (icon) icon.classList.toggle('is-spinning', !!on);
}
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
  setRefreshSpin(true);
  try {
    await loadFeed(true);
    toast(L('최신 정보로 불러왔어요', 'Updated with the latest', '最新情報に更新しました', '已更新为最新信息'));
    if (state.openSheet === 'settingsSheet') renderSettingsSheet();
    return true;
  } catch {
    toast(L('불러오지 못했어요 · 잠시 뒤 다시', "Couldn't refresh — try again", '読み込めませんでした · しばらくしてから再試行してください', '加载失败 · 请稍后重试'));
    return false;
  } finally {
    refreshing = false;
    setRefreshSpin(false);
  }
}
function updateOfflineBanner() {
  if (!el.offlineBanner) return;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || offlineFromFetch;
  el.offlineBanner.hidden = !offline;
  el.offlineBanner.textContent = offline
    ? L('오프라인 상태예요 · 마지막으로 받은 정보를 보여 드려요', "You're offline — showing the last saved data", 'オフラインです · 最後に取得した情報を表示しています', '当前离线 · 正在显示上次获取的信息')
    : '';
}

/* ───────────── 렌더: 공통 ───────────── */
function render() {
  applyStaticTexts();
  renderHeaderStat();
  renderCatBar();
  renderPick();
  renderTips();
  renderIssues();
  renderChanges();
  renderCatToday();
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
  el.brandName.textContent = L('오늘의AI', 'OneulAI', 'OneulAI', 'OneulAI');
  el.pickEyebrow.textContent = L('오늘의 AI 픽', "Today's AI Pick", '今日のAIピック', '今日 AI 精选');
  el.pickOpenBtn.textContent = L('바로 쓰기', 'Open & use', '今すぐ使う', '立即使用');
  el.pickDetailBtn.textContent = L('자세히 보기', 'Details', '詳細を見る', '查看详情');
  el.pickCopyBtn.textContent = L('복사', 'Copy', 'コピー', '复制');
  el.pickCopyBtn.setAttribute('aria-label', L('프롬프트 복사', 'Copy prompt', 'プロンプトをコピー', '复制提示词'));
  el.pickPromptOpenBtn.title = L('크게 보기', 'View full', '大きく表示', '放大查看');
  el.pickNote.textContent = L(
    '참고용 정보 · 최종 가격은 공식 사이트에서 확인하세요',
    'Reference only · check official sites for prices',
    '参考情報 · 最終価格は公式サイトでご確認ください',
    '仅供参考 · 最终价格请以官网为准',
  );
  el.tipsHeading.textContent = L('AI 꿀팁', 'AI Tips', 'AIのコツ', 'AI 技巧');
  el.tipsSub.textContent = L('눌러서 복사 — 오늘 바로 쓰세요', 'Tap to copy — use today', 'タップでコピー — 今日すぐ使える', '点按复制 — 今天就能用');
  el.issuesHeading.textContent = L('AI 이슈', 'AI Issues', 'AIトピック', 'AI 热点');
  el.changesHeading.textContent = L('무료·가격 변동', 'Free & price moves', '無料・価格の動き', '免费·价格变动');
  el.goFreeBtn.textContent = L('모두 보기 →', 'See all →', 'すべて見る →', '查看全部 →');
  el.issueNote.textContent = metaText(feed?.meta?.dataNote);
  el.rankHeading.textContent = L('AI 순위', 'AI Rankings', 'AIランキング', 'AI 排名');
  el.freeHeading.textContent = L('무료 AI', 'Free AI', '無料AI', '免费 AI');
  el.searchHeading.textContent = L('검색 결과', 'Search results', '検索結果', '搜索结果');
  el.newHeading.textContent = L('새로 나온 AI', 'Just launched', '新登場のAI', '新上线的 AI');
  el.dropHeading.textContent = L('가격 인하', 'Price drops', '値下げ', '降价');
  el.savedHeading.textContent = L('저장함', 'Saved', '保存済み', '收藏');
  el.savedClear.textContent = L('전체 비우기', 'Clear all', 'すべてクリア', '全部清空');
  el.savedModelsHeading.textContent = L('저장한 모델', 'Saved models', '保存したモデル', '已收藏的模型');
  el.savedIssuesHeading.textContent = L('저장한 이슈', 'Saved issues', '保存したトピック', '已收藏的热点');
  el.searchInput.placeholder = L('모델 이름으로 찾기 (예: Claude, GPT, 무료)', 'Search models (e.g. Claude, GPT)', 'モデル名で検索（例: Claude, GPT, 無料）', '按模型名称搜索（例：Claude、GPT、免费）');
  el.searchInput.setAttribute('aria-label', L('모델 이름 검색', 'Search models', 'モデル名を検索', '搜索模型名称'));
  el.compareOpen.textContent = L(`비교하기 (${state.compare.length})`, `Compare (${state.compare.length})`, `比較する (${state.compare.length})`, `对比 (${state.compare.length})`);
  el.compareClear.textContent = L('비우기', 'Clear', 'クリア', '清空');
  el.compareClear.setAttribute('aria-label', L('비교 비우기', 'Clear comparison', '比較をクリア', '清空对比'));
  el.scrollFab.setAttribute('aria-label', L('맨 위로', 'Back to top', '一番上へ', '回到顶部'));
  el.scrollFab.title = L('맨 위로', 'Back to top', '一番上へ', '回到顶部');
  if (el.langBtn) {
    el.langBtn.setAttribute('aria-label', L('언어', 'Language', '言語', '语言'));
    el.langBtn.title = L('언어', 'Language', '言語', '语言');
  }
  if (el.settingsBtn) {
    el.settingsBtn.setAttribute('aria-label', L('설정', 'Settings', '設定', '设置'));
    el.settingsBtn.title = L('설정', 'Settings', '設定', '设置');
  }
  const tabLabels = {
    today: L('오늘', 'Today', '今日', '今日'),
    rankings: L('순위', 'Rankings', 'ランキング', '排名'),
    free: L('무료·가격', 'Prices', '無料・価格', '免费·价格'),
    saved: L('저장함', 'Saved', '保存済み', '收藏'),
  };
  const tabAria = {
    today: L('오늘', 'Today', '今日', '今日'),
    rankings: L('순위', 'Rankings', 'ランキング', '排名'),
    free: L('무료·가격', 'Free & Prices', '無料・価格', '免费·价格'),
    saved: L('저장함', 'Saved', '保存済み', '收藏'),
  };
  for (const key of Object.keys(tabLabels)) {
    const lbl = document.getElementById(`tabLabel-${key}`);
    if (lbl) lbl.textContent = tabLabels[key];
    const btn = document.getElementById(`tab-${key}`);
    if (btn) btn.setAttribute('aria-label', tabAria[key]);
  }
  if (el.tabbar) el.tabbar.setAttribute('aria-label', L('메인 탭', 'Main tabs', 'メインタブ', '主标签'));
  const issueFiltersEl = document.getElementById('issueFilters');
  if (issueFiltersEl) issueFiltersEl.setAttribute('aria-label', L('이슈 필터', 'Issue filter', 'トピックの絞り込み', '热点筛选'));
  if (el.rankChips) el.rankChips.setAttribute('aria-label', L('순위 종류', 'Ranking type', 'ランキングの種類', '排名类型'));
  $$('#issueFilters .chip').forEach((c) => {
    const f = c.dataset.issueFilter;
    c.textContent = f === 'all' ? L('전체', 'All', 'すべて', '全部') : f === 'news' ? L('뉴스', 'News', 'ニュース', '新闻') : L('논문', 'Papers', 'ペーパー', '论文');
    c.setAttribute('aria-pressed', c.classList.contains('is-on') ? 'true' : 'false');
  });
  el.rankMore.textContent = L('더 보기', 'Show more', 'もっと見る', '查看更多');
  el.compareTitle.textContent = L('모델 비교', 'Compare models', 'モデル比較', '模型对比');
  el.promptSheetTitle.textContent = L('프롬프트', 'Prompt', 'プロンプト', '提示词');
  el.settingsTitle.textContent = L('설정', 'Settings', '設定', '设置');
  el.modelSheetTitle.textContent = L('모델 상세', 'Model details', 'モデルの詳細', '模型详情');
  document.querySelectorAll('.sheet-close').forEach((b) => b.setAttribute('aria-label', L('닫기', 'Close', '閉じる', '关闭')));
  el.savedEmpty.textContent = L(
    '저장한 모델과 이슈가 여기에 모여요. 카드의 북마크를 눌러 보세요.',
    'Bookmarked models and issues show up here. Tap the bookmark on any card.',
    '保存したモデルとトピックがここに集まります。カードのブックマークを押してみてください。',
    '收藏的模型和热点会集中显示在这里。点按卡片上的书签试试。',
  );
}

function renderHeaderStat() {
  if (!el.statLine) return;
  if (!feed) { el.statLine.textContent = L('불러오는 중…', 'Loading…', '読み込み中…', '加载中…'); return; }
  const ms = feed.meta.generatedAtMs || Date.parse(feed.meta.generatedAt);
  const when = feedTimeShort(ms);
  const c = feed.meta.counts || {};
  el.statLine.textContent = state.lang === 'ko'
    ? `${when} · 모델 ${c.models}개`
    : state.lang === 'ja'
      ? `${when} · モデル ${c.models}件`
      : state.lang === 'zh'
        ? `${when} · 模型 ${c.models} 个`
        : `${when} · ${c.models} models`;
  const titleBits = state.lang === 'ko'
    ? `무료 ${c.free}개 · 기준 ${when} KST`
    : state.lang === 'ja'
      ? `無料 ${c.free}件 · 基準 ${when} KST`
      : state.lang === 'zh'
        ? `免费 ${c.free} 个 · 截至 ${when} KST`
        : `${c.free} free · updated ${when} KST`;
  el.statLine.parentElement.setAttribute('title', `${titleBits} · ${feed.meta.attribution ? metaText(feed.meta.attribution) : ''}`);
}

/* ───────────── 렌더: 카테고리 스위처 (글 · 그림 · 영상 · 비서 + 더보기) ───────────── */
function renderCatBar() {
  if (!el.catBar) return;
  const show = state.tab === 'today' || state.tab === 'rankings';
  el.catBar.hidden = !show;
  if (!show) return;
  el.catBar.setAttribute('aria-label', L('카테고리', 'Category', 'カテゴリー', '分类'));
  const voiceOn = state.cat === 'voice';
  el.catBar.innerHTML = CAT_MAIN.map((cat) => {
    const on = state.cat === cat;
    return `<button class="cat-chip${on ? ' is-on' : ''}" type="button" role="tab" data-set-cat="${cat}" aria-selected="${on ? 'true' : 'false'}">${esc(catLabel(cat))}</button>`;
  }).join('') + `<button class="cat-chip cat-more${voiceOn ? ' is-on' : ''}" type="button" id="catMoreBtn" data-cat-more="1" aria-haspopup="dialog" aria-selected="${voiceOn ? 'true' : 'false'}" title="${esc(L('카테고리 더보기', 'More categories', 'カテゴリをもっと', '更多分类'))}">${esc(voiceOn ? L('음성', 'Voice', '音声', '语音') : L('더보기', 'More', 'もっと', '更多'))}</button>`;
}
function renderCatSheet() {
  if (!el.catSheetBody) return;
  el.catSheetTitle.textContent = L('카테고리', 'Category', 'カテゴリー', '分类');
  el.catSheetBody.innerHTML = CATS.map((cat) => {
    const on = state.cat === cat;
    return `<button class="lang-row${on ? ' is-on' : ''}" type="button" data-set-cat="${cat}" aria-pressed="${on ? 'true' : 'false'}">
      <span class="lang-row-text"><span class="lang-row-name">${esc(catLabel(cat))}</span><span class="lang-row-sub">${esc(catDesc(cat))}</span></span>
      <svg class="lang-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
    </button>`;
  }).join('');
}
function openCatSheet() {
  renderCatSheet();
  openSheet('catSheet');
}
function setCat(cat) {
  if (!CATS.includes(cat)) return;
  state.cat = cat;
  state.rankLimit = 30;
  lsSet(LS.cat, cat);
  renderCatBar();
  render();
  if (state.openSheet === 'catSheet') renderCatSheet();
  if (state.tab === 'rankings') { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); } }
}

/* ───────────── 렌더: ① 오늘 ───────────── */
function renderPick() {
  if (!feed) return;
  const p = feed.pick;
  const m = modelById.get(p.modelId);
  const signalLabels = {
    'new-top': L('새 모델 1위', 'New #1', '新モデル1位', '新模型第一'),
    'price-drop': L('가격 인하', 'Price drop', '値下げ', '降价'),
    'free-change': L('무료 1위 교체', 'Free leader changed', '無料1位が交代', '免费第一更换'),
    same: L('어제와 동일', 'Same as yesterday', '昨日と同じ', '与昨天相同'),
    top: L('오늘의 1위', "Today's #1", '今日の1位', '今日第一'),
  };
  el.pickSignal.textContent = signalLabels[p.signal] || '';
  el.pickSignal.dataset.signal = p.signal || 'top';
  el.pickTitle.textContent = pickChangedText(p);
  el.pickModelName.textContent = String(p.name || '').replace(/\s*\(free\)\s*$/i, '');
  // 제공사 줄은 이름만 (가격은 아래 pick-reason 에 한 번만)
  el.pickModelProvider.textContent = p.provider || '';
  // 국가 사용 가능 상태 1칩 — 오늘의 픽 카드 (제공사 → 공식 지원국 확인 3곳)
  if (el.pickRegionChip) {
    el.pickRegionChip.innerHTML = regionChipHtml(resolveRegion(providerRegionId(p.provider)).status);
  }
  // 픽 이유 — 쉬운 단위 한 줄: 점수 · 글 1만 자 가격 · 책 권수
  if (m) {
    const bits = [];
    if (m.ii != null) bits.push(scoreText(m.ii));
    bits.push(m.free ? L('무료', 'Free', '無料', '免费') : per10kCompact(m.pavg));
    bits.push(ctxText(m.ctx));
    el.pickReason.textContent = bits.join(' · ');
  } else {
    el.pickReason.textContent = state.lang === 'ko' ? p.reason.ko : p.reason.en;
  }
  el.pickOpenBtn.textContent = L('바로 쓰기', 'Open & use', '今すぐ使う', '立即使用');
  el.pickOpenBtn.href = p.url;
  const tip = tipById.get(p.tipId);
  const tipTitle = tip ? tipField(tip, 'title') : '';
  el.pickPromptLabel.textContent = L(
    `바로 쓰는 프롬프트 · ${tipTitle}`,
    `Prompt to copy · ${tipTitle}`,
    `すぐ使えるプロンプト · ${tipTitle}`,
    `即用提示词 · ${tipTitle}`,
  );
  el.pickPromptText.textContent = pickPromptText(p);
  el.pickCopyBtn.textContent = L('복사', 'Copy', 'コピー', '复制');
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
    const title = tipField(t, 'title');
    const desc = tipField(t, 'desc');
    const prompt = tipField(t, 'prompt');
    return `
      <article class="tip-card${isToday ? ' is-today' : ''}" data-tip-id="${esc(t.id)}">
        <div class="tip-top">
          <span class="tip-ico" aria-hidden="true">${tipIcoSvg(t.ico)}</span>
          <h3 class="tip-title">${esc(title)}</h3>
        </div>
        <p class="tip-desc">${esc(desc)}</p>
        <button class="tip-preview" type="button" data-open-tip="${esc(t.id)}" aria-label="${esc(L('프롬프트 크게 보기', 'Open prompt', 'プロンプトを大きく表示', '放大查看提示词'))}: ${esc(title)}">${esc(prompt)}</button>
        <div class="tip-foot">
          <span class="tip-today-tag">${isToday ? esc(L('오늘의 픽 프롬프트', "Today's pick prompt", '今日のピックのプロンプト', '今日精选提示词')) : ''}</span>
          <button class="tip-copy" type="button" data-copy-tip="${esc(t.id)}">${esc(L('복사', 'Copy', 'コピー', '复制'))}</button>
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
  if (it.comments > 0) {
    metaBits.push(`<span>${state.lang === 'ko' ? '댓글 ' + fmtInt(it.comments) : state.lang === 'ja' ? 'コメント ' + fmtInt(it.comments) : state.lang === 'zh' ? '评论 ' + fmtInt(it.comments) : fmtInt(it.comments) + ' comments'}</span>`);
  }
  if (it.ts) metaBits.push(`<span>${esc(relTime(it.ts))}</span>`);
  metaBits.push(`<a class="meta-link" href="${esc(it.discuss || it.url)}" target="_blank" rel="noopener noreferrer">${esc(L('원문 보기 ↗', 'Source ↗', '原文を見る ↗', '查看原文 ↗'))}</a>`);
  return `
    <article class="issue-item" data-issue-id="${esc(it.id)}">
      <div class="issue-top">
        <span class="src-badge" data-src="${esc(it.src)}">${esc(SRC_LABEL[it.src] || it.src)}</span>
        <span class="kind-badge">${esc(kind[state.lang] || kind.en)}</span>
        ${it.domain ? `<span class="kind-badge">${esc(it.domain)}</span>` : ''}
      </div>
      <a class="issue-title" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" data-issue-open="${esc(it.id)}">${esc(it.title)}</a>
      ${it.summary ? `<p class="issue-summary">${esc(it.summary)}</p>` : ''}
      <div class="issue-meta">${metaBits.join('')}</div>
      <button class="issue-save${saved ? ' is-on' : ''}" type="button" data-save-issue="${esc(it.id)}" aria-pressed="${saved ? 'true' : 'false'}" aria-label="${esc(saved ? L('저장 취소', 'Remove bookmark', '保存を解除', '取消收藏') : L('저장', 'Save', '保存', '收藏'))}">${saved ? BOOKMARK_ON_SVG : BOOKMARK_SVG}</button>
    </article>`;
}

function renderIssues() {
  if (!feed) return;
  const all = feed.issues || [];
  const list = state.issueFilter === 'all' ? all : all.filter((it) => it.kind === state.issueFilter);
  el.issuesSub.textContent = L(`${list.length}건 · 원문 언어 그대로`, `${list.length} items · original language`, `${list.length}件 · 原文のまま`, `${list.length} 条 · 保留原文语言`);
  el.issueList.innerHTML = list.map(issueCardHtml).join('');
  el.issueNote.textContent = metaText(feed.meta.dataNote);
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
        <span class="change-badge" data-kind="free">${esc(L('무료 1등', 'Top free', '無料1位', '免费第一'))}</span>
        <span class="change-main"><span class="change-name">${esc(dispName(freeTop))}</span><span class="change-sub">${esc(ctxText(freeTop.ctx))}</span></span>
      </button>`);
  }
  if (feed.changes?.basis === 'created') {
    cards.push(`<div class="change-empty">${esc(L('첫 가격 스냅샷을 저장했어요. 다음 수집부터 가격 인하·변동을 자동으로 잡아 드려요.', 'First price snapshot saved — price moves will show from the next update.', '最初の価格スナップショットを保存しました。次の収集から値下げ・変動を自動でお知らせします。', '已保存第一份价格快照。从下次采集起会自动捕捉降价和变动。'))}</div>`);
  } else if (!drops.length) {
    cards.push(`<div class="change-empty">${esc(L('직전 수집과 비교해 내려간 가격은 없어요.', 'No price drops since the last update.', '前回の収集と比べて下がった価格はありません。', '与上次采集相比没有降价。'))}</div>`);
  }
  el.changesList.innerHTML = cards.join('');
}

/* ───────────── 렌더: ① 오늘 — 카테고리 연계 (그림·영상·음성·비서) ───────────── */
function rankPos(n) { return L(`${n}위`, `#${n}`, `${n}位`, `第${n}名`); }
function renderCatToday() {
  if (!el.todayText || !el.catToday) return;
  if (!feed || state.cat === 'text') {
    el.todayText.hidden = false;
    el.catToday.hidden = true;
    el.catToday.innerHTML = '';
    return;
  }
  el.todayText.hidden = true;
  el.catToday.hidden = false;
  el.catToday.innerHTML = state.cat === 'assistant' ? assistantTodayHtml() : mediaTodayHtml(state.cat);
}

function mediaTodayHtml(cat) {
  const c = feed.categories && feed.categories[cat];
  if (!c || !Array.isArray(c.models) || !c.models.length) {
    return `<div class="block"><div class="change-empty">${esc(L('이 카테고리 데이터를 아직 불러오지 못했어요.', 'No data yet for this category.', 'このカテゴリのデータをまだ取得できていません。', '尚未获取该分类的数据。'))}</div></div>`;
  }
  const get = (id) => (id && mediaById.get(id) ? mediaById.get(id).item : null);
  const pick = get(cat === 'voice' ? (c.top && c.top.value) : (c.top && c.top.quality)) || c.models[0];
  const eyebrow = cat === 'image' ? L('오늘의 그림 픽', "Today's image pick", '今日の画像ピック', '今日图像精选')
    : cat === 'video' ? L('오늘의 영상 픽', "Today's video pick", '今日の動画ピック', '今日视频精选')
      : L('오늘의 음성·더빙 픽', "Today's voice pick", '今日の音声・吹替ピック', '今日语音·配音精选');
  const signal = cat === 'voice' ? L('가성비 1등', 'Best value', 'コスパ1位', '性价比第一') : L('성능 1등', 'Best overall', '総合1位', '综合第一');
  const name = pick.name;
  const title = cat === 'image'
    ? L(`오늘 그림 1등은 ${name}`, `Today's #1 image model: ${name}`, `今日の画像1位は${name}`, `今日图像第一是 ${name}`)
    : cat === 'video'
      ? L(`오늘 영상 1등은 ${name}`, `Today's #1 video model: ${name}`, `今日の動画1位は${name}`, `今日视频第一是 ${name}`)
      : L(`오늘 가성비 더빙은 ${name}`, `Today's best-value dubbing: ${name}`, `今日のコスパ吹替は${name}`, `今日性价比配音是 ${name}`);
  const bits = [];
  if (cat === 'image') {
    if (pick.elo != null) bits.push(`Elo ${pick.elo}${pick.rankLabel ? ` (AA ${rankPos(pick.rankLabel)})` : ''}`);
    bits.push(pricePerImageLine(pick.priceUsd));
    if (pick.lmarena) bits.push(`LMArena ${rankPos(pick.lmarena.rank)} (${fmtInt(pick.lmarena.votes)}${L('표', ' votes', '票', ' 票')})`);
  } else if (cat === 'video') {
    if (pick.elo != null) bits.push(`Elo ${pick.elo}${pick.rankLabel ? ` (AA ${rankPos(pick.rankLabel)})` : ''}`);
    bits.push(`${pricePer5sLine(pick.pricePer5sUsd)} · ${videoBasisText(pick)}`);
    if (pick.lmarena) bits.push(`LMArena ${rankPos(pick.lmarena.rank)} (${fmtInt(pick.lmarena.votes)}${L('표', ' votes', '票', ' 票')})`);
  } else {
    bits.push(pricePer1kLine(pick.per1kUsd));
    bits.push(pricePerMinVoiceLine(pick.perMinUsd));
    bits.push('Vercel AI Gateway');
  }
  const region = regionChipHtml(resolveRegion(pick.regionId).status);
  const listHeading = cat === 'image' ? L('그림 인기 순위', 'Top image models', '画像の人気ランキング', '图像热门排名')
    : cat === 'video' ? L('영상 인기 순위', 'Top video models', '動画の人気ランキング', '视频热门排名')
      : L('음성·더빙 인기 순위', 'Top voice models', '音声・吹替の人気ランキング', '语音·配音热门排名');
  const top5 = c.models.slice(0, 5);
  return `
    <article class="pick cat-pick" data-cat-pick="${cat}">
      <div class="pick-top">
        <span class="pick-eyebrow">${esc(eyebrow)}</span>
        <span class="pick-signal">${esc(signal)}</span>
      </div>
      <h2 class="pick-title">${esc(title)}</h2>
      <button class="pick-model" type="button" data-open-media="${cat}:${esc(pick.id)}">
        <span class="pick-model-ico" aria-hidden="true">✦</span>
        <span class="pick-model-text">
          <strong class="pick-model-name">${esc(pick.name)}</strong>
          <span class="pick-model-provider">${esc(pick.maker || '')}</span>
        </span>
      </button>
      <p class="pick-reason">${esc(bits.filter(Boolean).join(' · '))}</p>
      <p class="pick-region">${region}</p>
      <div class="pick-actions">
        <button class="btn-primary" type="button" data-open-media="${cat}:${esc(pick.id)}">${esc(L('자세히 보기', 'Details', '詳細を見る', '查看详情'))}</button>
      </div>
      <p class="pick-note">${esc(L('참고용 정보예요 · 최종 가격·조건은 각 공식 사이트에서 확인하세요.', 'For reference only · check official sites for final pricing and terms.', '参考情報です・最終的な価格・条件は各公式サイトでご確認ください。', '仅供参考 · 最终价格与条件请以各官方网站为准。'))}</p>
    </article>
    <div class="top3">${mediaTopHtml(cat).join('')}</div>
    <section class="cat-block">
      <div class="block-head">
        <h2 class="block-title" style="font-size:var(--t-lg)">${esc(listHeading)}</h2>
        <span class="block-sub">${esc(L(`상위 ${top5.length}개`, `Top ${top5.length}`, `上位${top5.length}件`, `前 ${top5.length} 名`))}</span>
      </div>
      <div class="cat-list">${top5.map((m, i) => mediaRowHtml(m, cat, i)).join('')}</div>
    </section>
    <div class="cat-go-wrap"><button class="btn-ghost" type="button" data-go-rank="1">${esc(L('전체 순위 보기 →', 'See full rankings →', '全ランキングを見る →', '查看完整排名 →'))}</button></div>`;
}

function assistantTodayHtml() {
  const items = feed.assistants || [];
  const show = items.slice(0, 4);
  const free = items.filter(assistantVerifiedFree);
  const names = free.slice(0, 3).map((a) => a.name).join(' · ');
  return `
    <article class="pick cat-pick" data-cat-pick="assistant">
      <div class="pick-top">
        <span class="pick-eyebrow">${esc(L('오늘의 비서 픽', "Today's assistant pick", '今日のパーソナルAIピック', '今日助手精选'))}</span>
        <span class="pick-signal">${esc(L('무료로 시작', 'Start free', '無料で始める', '免费开始'))}</span>
      </div>
      <h2 class="pick-title">${esc(L('무료로 시작할 수 있는 개인비서 AI', 'Personal assistants you can start free', '無料で始められるパーソナルAI', '可以免费开始的私人助手 AI'))}</h2>
      <p class="pick-reason">${esc(names)}</p>
      ${critChipsHtml()}
      <div class="pick-actions">
        <button class="btn-primary" type="button" data-go-rank="1">${esc(L('비서 전체 보기', 'See all assistants', 'パーソナルAIをすべて見る', '查看全部助手'))}</button>
      </div>
      <p class="pick-note">${esc(L('공식 페이지에서 확인한 사실만 · 점수·순위 없음 · 확인하지 못한 값은 공식 확인 필요', 'Only officially confirmed facts · no scores or ranks · unconfirmed values say Check official', '公式ページで確認した事実のみ・スコアや順位なし・確認できない値は公式確認が必要', '仅官方页面确认的事实 · 无评分与排名 · 未确认值标注需查官方'))}</p>
    </article>
    <div class="top3">${assistantHeroHtml()}</div>
    <section class="cat-block">
      <div class="block-head">
        <h2 class="block-title" style="font-size:var(--t-lg)">${esc(L('개인비서 AI', 'Personal AI assistants', 'パーソナルAI', '私人助手 AI'))}</h2>
        <span class="block-sub">${esc(L(`${show.length}개 서비스`, `${show.length} services`, `${show.length}サービス`, `${show.length} 个服务`))}</span>
      </div>
      <div class="cat-list">${show.map((a, i) => assistantRowHtml(a, i)).join('')}</div>
    </section>
    <div class="cat-go-wrap"><button class="btn-ghost" type="button" data-go-rank="1">${esc(L('전체 순위 보기 →', 'See full rankings →', '全ランキングを見る →', '查看完整排名 →'))}</button></div>`;
}

/* ───────────── 렌더: ② 순위 ───────────── */
function topBoxHtml(kind, modelId, label) {
  const m = modelById.get(modelId);
  if (!m) return '';
  let metric = '';
  if (kind === 'overall') {
    const score = m.ii != null ? scoreText(m.ii) : L('순위 1위', '#1', '1位', '第 1 名');
    const cost = m.free ? L('무료', 'Free', '無料', '免费') : per10kCompact(m.pavg);
    metric = `${score} · ${cost}`;
  } else if (kind === 'value') {
    metric = m.free ? L('무료', 'Free', '無料', '免费') : per10kCompact(m.pavg);
  } else {
    metric = L('무료', 'Free', '無料', '免费');
  }
  return `
    <button class="top-box" type="button" data-box="${kind}" data-open-model="${esc(m.id)}">
      <span class="top-box-head"><span class="top-label">${esc(label)}</span>${kind === 'overall' ? `<span class="top-provider">${esc(m.p)}</span>` : ''}</span>
      <span class="top-name">${esc(dispName(m))}</span>
      <span class="top-metric">${esc(metric)}</span>
    </button>`;
}

function renderTop3() {
  if (!feed) return;
  if (state.cat === 'text') {
    const t = feed.meta.top || {};
    el.top3.innerHTML = [
      topBoxHtml('overall', t.overall, L('성능 1등', 'Best overall', '総合1位', '综合第一')),
      topBoxHtml('value', t.value, L('가성비 1등', 'Best value', 'コスパ1位', '性价比第一')),
      topBoxHtml('free', t.free, L('무료 1등', 'Best free', '無料1位', '免费第一')),
    ].join('');
    return;
  }
  if (state.cat === 'assistant') {
    el.top3.innerHTML = assistantHeroHtml() + critChipsHtml();
    return;
  }
  el.top3.innerHTML = mediaTopHtml(state.cat).join('');
}

function mediaTopHtml(cat) {
  const c = feed.categories && feed.categories[cat];
  if (!c) return [];
  const get = (id) => (id && mediaById.get(id) ? mediaById.get(id).item : null);
  if (cat === 'image') {
    const q = get(c.top && c.top.quality);
    const v = get(c.top && c.top.value);
    const e = get(c.editTop && c.editTop.quality);
    return [
      q ? mediaTopBox('overall', 'image', q, L('성능 1등', 'Best overall', '総合1位', '综合第一')) : '',
      v ? mediaTopBox('value', 'image', v, L('가성비 1등', 'Best value', 'コスパ1位', '性价比第一')) : '',
      e ? mediaTopBox('edit', 'image', e, L('편집 1등', 'Best editing', '編集1位', '编辑第一')) : '',
    ];
  }
  if (cat === 'video') {
    const q = get(c.top && c.top.quality);
    const v = get(c.top && c.top.value);
    const e = get(c.i2vTop && c.i2vTop.quality);
    return [
      q ? mediaTopBox('overall', 'video', q, L('성능 1등', 'Best overall', '総合1位', '综合第一')) : '',
      v ? mediaTopBox('value', 'video', v, L('가성비 1등', 'Best value', 'コスパ1位', '性价比第一')) : '',
      e ? mediaTopBox('i2v', 'video', e, L('이미지→영상 1등', 'Best image-to-video', '画像→動画1位', '图生视频第一')) : '',
    ];
  }
  // voice — Elo 없음: 가성비(유료 최저가) + 무료 1등
  const v = get(c.top && c.top.value);
  const f = get(c.top && c.top.free);
  return [
    v ? mediaTopBox('overall', 'voice', v, L('가성비 1등', 'Best value', 'コスパ1位', '性价比第一')) : '',
    f ? mediaTopBox('free', 'voice', f, L('무료 1등', 'Best free', '無料1位', '免费第一')) : '',
  ];
}

function mediaTopBox(kind, cat, m, label) {
  if (!m) return '';
  let metric = '';
  const full = kind === 'overall';
  if (cat === 'image') {
    metric = (full && m.elo != null) ? `${pricePerImageLine(m.priceUsd)} · Elo ${m.elo}` : pricePerImageLine(m.priceUsd);
  } else if (cat === 'video') {
    metric = (full && m.elo != null) ? `${pricePer5sLine(m.pricePer5sUsd)} · Elo ${m.elo}` : pricePer5sLine(m.pricePer5sUsd);
  } else if (m.free) {
    metric = L('무료 · 가격표 $0', 'Free · $0 price', '無料・価格表 $0', '免费 · 价格表 $0');
  } else {
    metric = `${pricePer1kLine(m.per1kUsd)} · ${L('1분', 'per min', '1分', '每分钟')} ${mediaMoney(m.perMinUsd)}`;
  }
  return `
    <button class="top-box" type="button" data-box="${kind}" data-open-media="${cat}:${esc(m.id)}" aria-label="${esc(m.name)} ${esc(L('상세 보기', 'details', '詳細を見る', '查看详情'))}">
      <span class="top-box-head"><span class="top-label">${esc(label)}</span><span class="top-provider">${esc(m.maker || '')}</span></span>
      <span class="top-name">${esc(m.name)}</span>
      <span class="top-metric">${esc(metric)}</span>
    </button>`;
}

function assistantVerifiedFree(a) {
  return a && (a.priceStatus === 'verified' || a.priceStatus === 'verified_free');
}
function assistantHeroHtml() {
  const items = feed.assistants || [];
  const free = items.filter(assistantVerifiedFree);
  const names = free.slice(0, 3).map((a) => a.name).join(' · ');
  return `<div class="assist-hero" data-box="free">
      <span class="top-box-head"><span class="top-label">${esc(L('무료로 시작', 'Start free', '無料で始める', '免费开始'))}</span></span>
      <span class="assist-hero-title">${esc(L(`${free.length}개 서비스는 무료 플랜이 있어요`, `${free.length} services have a free plan`, `${free.length}サービスは無料プランがあります`, `${free.length} 个服务提供免费套餐`))}</span>
      <span class="assist-hero-sub">${esc(names)}${free.length > 3 ? ' …' : ''}</span>
    </div>`;
}
function critChipsHtml() {
  const items = [
    L('어디서 (앱·웹·PC)', 'Where (app·web·desktop)', 'どこで（アプリ・Web・PC）', '在哪用（应用·网页·电脑）'),
    L('메일·일정 처리', 'Mail & calendar', 'メール・予定の処理', '邮件与日程处理'),
    L('무료 범위', 'Free tier', '無料の範囲', '免费范围'),
    L('월 시작가', 'Monthly from', '月額の開始価格', '月费起步'),
    L('한국어', 'Korean', '韓国語', '韩语'),
  ];
  return `<div class="crit-chips" role="list" aria-label="${esc(L('비교 기준', 'Comparison criteria', '比較の基準', '对比标准'))}">${items.map((x) => `<span class="crit-chip" role="listitem">${esc(x)}</span>`).join('')}</div>`;
}

function catChipLabels(cat) {
  const common = { all: L('전체', 'All', 'すべて', '全部'), value: L('가성비', 'Best value', 'コスパ', '性价比'), free: L('무료', 'Free', '無料', '免费'), edit: L('편집', 'Editing', '編集', '编辑') };
  if (cat === 'image') return common;
  if (cat === 'video') return { ...common, i2v: L('이미지→영상', 'Image→video', '画像→動画', '图生视频') };
  if (cat === 'voice') return { all: common.all, free: common.free };
  if (cat === 'assistant') return {
    all: common.all,
    free: L('무료로 시작', 'Starts free', '無料で始める', '免费开始'),
    mail: L('메일·일정 연동', 'Mail & calendar', 'メール・予定連携', '邮件日历连接'),
    korean: L('한국어', 'Korean', '韓国語', '韩语'),
  };
  return common;
}
function catMetricNote(cat, chip) {
  if (cat === 'image') {
    if (chip === 'edit') return L('편집 순위 = Artificial Analysis 이미지 편집 Elo · 단가 = AA 장당 가격', 'Editing = Artificial Analysis image-editing Elo · price = AA per image', '編集 = Artificial Analysis 画像編集 Elo・単価 = AAの1枚あたり価格', '编辑 = Artificial Analysis 图像编辑 Elo · 单价 = AA 每张价格');
    if (chip === 'value') return L('가성비 = 1장 단가가 낮은 순 (같으면 Elo 높은 쪽) · 해상도는 확인된 경우만 표기', 'Best value = lowest price per image (tie: higher Elo) · resolution shown when known', 'コスパ = 1枚単価が安い順（同じならEloが高い方）・解像度は確認できた場合のみ', '性价比 = 每张单价从低到高（相同则 Elo 高者优先）· 仅在确认时标注分辨率');
    return L('그림 순위 = Artificial Analysis 텍스트→이미지 Elo · 단가 = AA 1,000장당 가격을 1장으로 환산', 'Image ranking = Artificial Analysis text-to-image Elo · price = AA per 1,000 images converted to one image', '画像ランキング = Artificial Analysis テキスト→画像 Elo・単価 = AAの1,000枚価格を1枚に換算', '图像排名 = Artificial Analysis 文生图 Elo · 单价 = AA 每千张价格折算为每张');
  }
  if (cat === 'video') {
    if (chip === 'i2v') return L('이미지→영상 순위 = Artificial Analysis 이미지→영상 Elo · 단가 = AA 분당 가격을 5초로 환산', 'Image-to-video = Artificial Analysis image-to-video Elo · price = AA per minute converted to 5 seconds', '画像→動画 = Artificial Analysis 画像→動画 Elo・単価 = AAの分単価を5秒に換算', '图生视频 = Artificial Analysis 图生视频 Elo · 单价 = AA 每分钟价格折算为 5 秒');
    if (chip === 'edit') return L('편집 순위 = Artificial Analysis 영상 편집 Elo · 단가 = AA 분당 가격을 5초로 환산', 'Editing = Artificial Analysis video-editing Elo · price = AA per minute converted to 5 seconds', '編集 = Artificial Analysis 動画編集 Elo・単価 = AAの分単価を5秒に換算', '编辑 = Artificial Analysis 视频编辑 Elo · 单价 = AA 每分钟价格折算为 5 秒');
    if (chip === 'value') return L('가성비 = 영상 5초 단가가 낮은 순 (같으면 Elo 높은 쪽) · 해상도는 확인된 경우만 표기', 'Best value = lowest price per 5s (tie: higher Elo) · resolution shown when known', 'コスパ = 動画5秒単価が安い順（同じならEloが高い方）・解像度は確認できた場合のみ', '性价比 = 每 5 秒单价从低到高（相同则 Elo 高者优先）· 仅在确认时标注分辨率');
    return L('영상 순위 = Artificial Analysis 텍스트→영상 Elo · 단가 = AA 분당 가격을 5초로 환산 · 해상도는 확인된 경우만 표기', 'Video ranking = Artificial Analysis text-to-video Elo · price = AA per minute converted to 5 seconds · resolution shown when known', '動画ランキング = Artificial Analysis テキスト→動画 Elo・単価 = AAの分単価を5秒に換算・解像度は確認できた場合のみ', '视频排名 = Artificial Analysis 文生视频 Elo · 单价 = AA 每分钟价格折算为 5 秒 · 仅在确认时标注分辨率');
  }
  if (cat === 'voice') {
    if (chip === 'free') return L('무료 = Vercel AI Gateway 가격표 기준 $0 (입력·자당 0)', 'Free = $0 in the Vercel AI Gateway price list (input and per character)', '無料 = Vercel AI Gateway の価格表で $0（入力・1文字あたり 0）', '免费 = 以 Vercel AI Gateway 价格表为准 $0（输入与每字符 0）');
    return L('단가 = Vercel AI Gateway 공개 가격표 기준 (자당 USD) · 1분 = 약 300자 가정 · 성능 순위 없음(가격 순)', 'Price = Vercel AI Gateway public price list (USD per character) · 1 min ≈ 300 chars · no quality score (sorted by price)', '単価 = Vercel AI Gateway 公開価格表基準（1文字あたり USD）・1分 = 約300字と仮定・性能順位なし（価格順）', '单价 = 以 Vercel AI Gateway 公开价格表为准（每字符 USD）· 1 分钟 ≈ 300 字 · 无性能评分（按价格排序）');
  }
  if (cat === 'assistant') {
    if (chip === 'free') return L('무료로 시작 = 공식 요금 페이지에서 무료 플랜을 확인한 서비스', 'Starts free = services with a free plan confirmed on the official pricing page', '無料で始める = 公式料金ページで無料プランを確認したサービス', '免费开始 = 在官方价格页确认有免费套餐的服务');
    if (chip === 'mail') return L('메일·일정 연동 = 공식 문서에서 확인된 Gmail·캘린더 연결 (된다 / 유료 / 제한 있음)', 'Mail & calendar = Gmail / Calendar connections confirmed in official docs (Yes / Paid / Limited)', 'メール・予定連携 = 公式資料で確認した Gmail・カレンダー連携（対応 / 有料 / 制限あり）', '邮件日历连接 = 官方文档确认的 Gmail、日历连接（支持 / 付费 / 有限）');
    if (chip === 'korean') return L('한국어 = 공식 앱·서비스에서 한국어를 확인한 경우', 'Korean = Korean confirmed in the official app or service', '韓国語 = 公式アプリ・サービスで韓国語を確認した場合', '韩语 = 在官方应用或服务中确认支持韩语');
    return L('공식 페이지에서 확인한 사실만 표시해요 · 확인하지 못한 값은 공식 확인 필요 · 점수·순위를 지어내지 않아요', 'Only facts confirmed on official pages · unconfirmed values say Check official · no invented scores or ranks', '公式ページで確認した事実のみ・確認できない値は公式確認が必要・スコアや順位の捏造なし', '仅显示官方页面确认的事实 · 未确认的值标注需查官方 · 不编造评分或排名');
  }
  return '';
}

function renderRankChips() {
  if (state.cat !== 'text') {
    const cat = state.cat;
    const chips = CAT_CHIPS[cat] || ['all'];
    const cur = state.catChip[cat] || 'all';
    const labels = catChipLabels(cat);
    el.rankChips.innerHTML = chips.map((key) => {
      const on = key === cur;
      return `<button class="chip${on ? ' is-on' : ''}" type="button" role="tab" data-rank-chip="${key}" aria-selected="${on ? 'true' : 'false'}">${esc(labels[key] || key)}</button>`;
    }).join('');
    el.rankMetricNote.textContent = catMetricNote(cat, cur);
    return;
  }
  const labels = {
    all: L('전체', 'All', 'すべて', '全部'),
    writing: L('글쓰기', 'Writing', '文章作成', '写作'),
    coding: L('코딩', 'Coding', 'コーディング', '编程'),
    value: L('가성비', 'Best Value', 'コスパ', '性价比'),
    free: L('공짜', 'Free', '無料', '免费'),
  };
  el.rankChips.innerHTML = RANK_CHIPS.map((key) => {
    const on = key === state.rankChip;
    return `<button class="chip${on ? ' is-on' : ''}" type="button" role="tab" data-rank-chip="${key}" aria-selected="${on ? 'true' : 'false'}">${esc(labels[key])}</button>`;
  }).join('');
  const notes = {
    all: L('종합 점수 = Artificial Analysis 지능 지수 (100점 만점)', 'Overall = Artificial Analysis intelligence index (out of 100)', '総合スコア = Artificial Analysis 知能指数（100点満点）', '综合评分 = Artificial Analysis 智能指数（满分 100）'),
    writing: L('글쓰기 = Artificial Analysis 다국어 지수 (100점 만점)', 'Writing = Artificial Analysis multilingual index (out of 100)', '文章作成 = Artificial Analysis 多言語指数（100点満点）', '写作 = Artificial Analysis 多语言指数（满分 100）'),
    coding: L('코딩 = Design Arena 코딩 아레나 순위 · 승률', 'Coding = Design Arena coding arena rank & win rate', 'コーディング = Design Arena コーディングアリーナ順位・勝率', '编程 = Design Arena 编程竞技场排名与胜率'),
    value: L('가성비 = 종합 30점 이상 모델의 점수 ÷ 가격 (자체 계산)', 'Best value = score ÷ price for models scoring 30+ (our own calculation)', 'コスパ = 総合30点以上のモデルのスコア ÷ 価格（独自計算）', '性价比 = 综合 30 分以上模型的分数 ÷ 价格（自行计算）'),
    free: L('공짜 = 입력·출력 $0, 요청당 과금 없는 모델', 'Free = $0 in/out with no per-request fee', '無料 = 入力・出力 $0、リクエスト課金なしのモデル', '免费 = 输入输出 $0、无按次收费的模型'),
  };
  el.rankMetricNote.textContent = notes[state.rankChip];
}

function metricFor(m, chip) {
  if (chip === 'all') return { score: m.ii != null ? scoreText(m.ii) : '—', sub: L('종합', 'overall', '総合', '综合') };
  if (chip === 'writing') return { score: m.ml != null ? scoreText(m.ml) : '—', sub: L('글쓰기', 'writing', '文章作成', '写作') };
  if (chip === 'coding') {
    const da = m.da && m.da.codecategories;
    if (!da) return { score: '—', sub: '' };
    const [, rank, win] = da;
    return {
      score: rank != null ? L(`${rank}위`, `#${rank}`, `${rank}位`, `第${rank}名`) : `Elo ${da[0]}`,
      sub: win != null ? L(`승률 ${win}%`, `${win}% win`, `勝率 ${win}%`, `胜率 ${win}%`) : `Elo ${da[0]}`,
    };
  }
  if (chip === 'value') {
    return {
      score: shortCost(m),
      sub: state.lang === 'ko'
        ? `1만 자 · 종합 ${m.ii ?? '—'}점`
        : state.lang === 'ja'
          ? `1万字 · 総合 ${m.ii ?? '—'}点`
          : state.lang === 'zh'
            ? `每万字 · 综合 ${m.ii ?? '—'} 分`
            : `per 10k chars · ${m.ii ?? '—'} pts`,
    };
  }
  // free
  return { score: L('무료', 'Free', '無料', '免费'), sub: m.ii != null ? scoreText(m.ii) : ctxText(m.ctx) };
}

function renderRankList() {
  if (!feed) return;
  if (state.cat === 'assistant') { renderAssistantRankList(); return; }
  if (state.cat !== 'text') { renderMediaRankList(state.cat); return; }
  el.rankHeading.textContent = L('AI 순위', 'AI Rankings', 'AIランキング', 'AI 排名');
  const chip = state.rankChip;
  const ids = feed.rankings[chip] || [];
  const shown = ids.slice(0, state.rankLimit);
  el.rankSub.textContent = L(`${ids.length}개 모델`, `${ids.length} models`, `${ids.length}モデル`, `${ids.length} 个模型`);
  el.rankList.innerHTML = shown.map((id, idx) => {
    const m = modelById.get(id);
    if (!m) return '';
    const mt = metricFor(m, chip);
    const inCmp = state.compare.includes(id);
    const subBits = [esc(m.p), esc(chip === 'free' ? ctxText(m.ctx) : per10kText(m))];
    return `
      <div class="rank-row" role="listitem" data-model-id="${esc(id)}">
        <button class="rank-open" type="button" data-open-model="${esc(id)}" aria-label="${esc(dispName(m))} ${esc(L('상세 보기', 'details', '詳細を見る', '查看详情'))}">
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
        <button class="rank-cmp${inCmp ? ' is-on' : ''}" type="button" data-rank-cmp="${esc(id)}" aria-pressed="${inCmp ? 'true' : 'false'}" aria-label="${esc(L('비교에 담기', 'Add to compare', '比較に追加', '加入对比'))}: ${esc(m.n)}">${inCmp ? '✓' : '+'}</button>
      </div>`;
  }).join('');
  const rest = ids.length - shown.length;
  el.rankMore.hidden = rest <= 0;
  el.rankMore.textContent = L(`더 보기 (${rest})`, `Show more (${rest})`, `もっと見る (${rest})`, `查看更多 (${rest})`);
  el.rankNote.textContent = `${L('출처', 'Source', '出典', '来源')}: OpenRouter · Artificial Analysis · Design Arena · ${L('기준', 'as of', '基準', '截至')} ${feed.meta.dateKst}`;
}

/* ───────────── v0.3 렌더: 그림·영상·음성 순위 · 비서 순위 ───────────── */
function mediaListFor(cat, chip) {
  const c = (feed.categories && feed.categories[cat]) || {};
  const models = Array.isArray(c.models) ? c.models : [];
  if (cat === 'image') {
    if (chip === 'edit') return Array.isArray(c.edit) ? c.edit : [];
    if (chip === 'value') return models.filter((m) => m.priceUsd > 0 && m.elo != null).sort((a, b) => (a.priceUsd - b.priceUsd) || (b.elo - a.elo));
    return [...models, ...(Array.isArray(c.extra) ? c.extra : [])];
  }
  if (cat === 'video') {
    if (chip === 'i2v') return Array.isArray(c.i2v) ? c.i2v : [];
    if (chip === 'edit') return Array.isArray(c.edit) ? c.edit : [];
    if (chip === 'value') return models.filter((m) => m.pricePer5sUsd > 0 && m.elo != null).sort((a, b) => (a.pricePer5sUsd - b.pricePer5sUsd) || (b.elo - a.elo));
    return [...models, ...(Array.isArray(c.extra) ? c.extra : [])];
  }
  if (chip === 'free') return models.filter((m) => m.free);
  return models;
}

function subLineHtml(regionHtml, parts) {
  const segs = [regionHtml, ...parts.filter(Boolean).map(esc)];
  return segs.join('<span class="dot-sep">·</span>');
}

function mediaRowHtml(m, cat, idx) {
  const region = regionChipHtml(resolveRegion(m.regionId).status);
  const subParts = [];
  let score = '';
  let scoreSub = '';
  if (cat === 'image') {
    if (m.elo != null) {
      subParts.push(m.maker, pricePerImageLine(m.priceUsd));
      score = `Elo ${m.elo}`;
      scoreSub = m.rankLabel ? L(`AA ${m.rankLabel}위`, `AA #${m.rankLabel}`, `AA ${m.rankLabel}位`, `AA 第${m.rankLabel}名`) : '';
    } else {
      subParts.push(m.maker, L('Gateway 추가 모델', 'Gateway-only model', 'Gateway追加モデル', 'Gateway 新增模型'));
      score = mediaMoney(m.priceUsd);
      scoreSub = L('그림 1장', 'per image', '画像1枚', '每张');
    }
  } else if (cat === 'video') {
    if (m.elo != null) {
      subParts.push(m.maker, pricePer5sLine(m.pricePer5sUsd), videoBasisText(m));
      score = `Elo ${m.elo}`;
      scoreSub = m.rankLabel ? L(`AA ${m.rankLabel}위`, `AA #${m.rankLabel}`, `AA ${m.rankLabel}位`, `AA 第${m.rankLabel}名`) : '';
    } else {
      subParts.push(m.maker, videoBasisText(m), 'Gateway');
      score = mediaMoney(m.pricePer5sUsd);
      scoreSub = L('영상 5초', 'per 5s', '動画5秒', '每 5 秒');
    }
  } else if (m.free) {
    subParts.push(m.maker, L('무료 (가격표 $0)', 'Free ($0 price)', '無料（価格表 $0）', '免费（价格表 $0）'));
    score = L('무료', 'Free', '無料', '免费');
    scoreSub = L('1,000자 기준', 'per 1,000 chars', '1,000字基準', '按千字符');
  } else {
    subParts.push(m.maker, pricePerMinVoiceLine(m.perMinUsd));
    score = pricePer1kCompact(m.per1kUsd);
    scoreSub = 'Gateway';
  }
  return `
      <div class="rank-row is-media" role="listitem" data-media-id="${esc(m.id)}">
        <button class="rank-open" type="button" data-open-media="${cat}:${esc(m.id)}" aria-label="${esc(m.name)} ${esc(L('상세 보기', 'details', '詳細を見る', '查看详情'))}">
          <span class="rank-no${idx < 3 ? ' is-top' : ''}">${idx + 1}</span>
          <span class="rank-main">
            <span class="rank-name-line"><span class="rank-name">${esc(m.name)}</span></span>
            <span class="rank-sub">${subLineHtml(region, subParts)}</span>
          </span>
          <span class="rank-metric">
            <span class="rank-score">${esc(score)}</span>
            ${scoreSub ? `<span class="rank-score-sub">${esc(scoreSub)}</span>` : ''}
          </span>
        </button>
      </div>`;
}

function renderMediaRankList(cat) {
  const chip = state.catChip[cat] || 'all';
  const list = mediaListFor(cat, chip);
  const headings = {
    image: L('그림 AI 순위', 'Image AI rankings', '画像AIランキング', '图像 AI 排名'),
    video: L('영상 AI 순위', 'Video AI rankings', '動画AIランキング', '视频 AI 排名'),
    voice: L('음성·더빙 AI 순위', 'Voice & dubbing ranks', '音声・吹替ランキング', '语音·配音排名'),
  };
  el.rankHeading.textContent = headings[cat] || '';
  el.rankSub.textContent = L(`${list.length}개 모델`, `${list.length} models`, `${list.length}モデル`, `${list.length} 个模型`);
  const shown = list.slice(0, state.rankLimit);
  el.rankList.innerHTML = shown.map((m, idx) => mediaRowHtml(m, cat, idx)).join('');
  const rest = list.length - shown.length;
  el.rankMore.hidden = rest <= 0;
  el.rankMore.textContent = L(`더 보기 (${rest})`, `Show more (${rest})`, `もっと見る (${rest})`, `查看更多 (${rest})`);
  const sourceLine = cat === 'voice'
    ? L('출처: Vercel AI Gateway 공개 가격표 · 성능 점수 없음 (가격 순)', 'Source: Vercel AI Gateway public price list · no quality score (sorted by price)', '出典: Vercel AI Gateway 公開価格表・性能スコアなし（価格順）', '来源：Vercel AI Gateway 公开价格表 · 无性能评分（按价格排序）')
    : L('출처: Artificial Analysis · LMArena (Hugging Face) · Vercel AI Gateway', 'Sources: Artificial Analysis · LMArena (Hugging Face) · Vercel AI Gateway', '出典: Artificial Analysis · LMArena (Hugging Face) · Vercel AI Gateway', '来源：Artificial Analysis · LMArena (Hugging Face) · Vercel AI Gateway');
  el.rankNote.textContent = `${sourceLine} · ${L('기준', 'as of', '基準', '截至')} ${feed.meta.dateKst}`;
}

function assistantListFor(chip) {
  const all = feed.assistants || [];
  if (chip === 'free') return all.filter(assistantVerifiedFree);
  if (chip === 'mail') return all.filter((a) => a.capabilities && (a.capabilities.mail === 'done' || a.capabilities.mail === 'paid' || a.capabilities.mail === 'limited'));
  if (chip === 'korean') return all.filter((a) => a.korean === true);
  return all;
}
function assistantPaidShort(usd) {
  if (usd == null) return '';
  if (state.lang === 'ko') {
    const rate = fxRate();
    return `월 $${usd}${rate ? ` (${fmtKrwSmart(usd * rate)}~)` : '~'}`;
  }
  if (state.lang === 'en') return `$${usd}/mo+`;
  if (state.lang === 'ja') return `月$${usd}〜`;
  return `每月 $${usd} 起`;
}
function assistantRowHtml(a, idx) {
  const region = regionChipHtml(resolveRegion(a.regionId).status);
  const mail = a.capabilities && a.capabilities.mail ? a.capabilities.mail : 'unknown';
  const subParts = [
    platformsText(a.platforms),
    `${L('메일·일정', 'Mail·calendar', 'メール・予定', '邮件·日历')}: ${capLabel(mail)}`,
  ];
  let rightMain;
  let rightSub = '';
  if (a.priceStatus === 'needs_check' || (!assistantVerifiedFree(a))) {
    rightMain = L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方');
  } else if (a.paidFromUsd == null) {
    rightMain = L('무료로 시작', 'Start free', '無料で始める', '免费开始');
    rightSub = L('유료 플랜 없음', 'No paid plan', '有料プランなし', '无付费套餐');
  } else {
    rightMain = L('무료로 시작', 'Start free', '無料で始める', '免费开始');
    rightSub = assistantPaidShort(a.paidFromUsd);
  }
  return `
      <div class="rank-row is-media" role="listitem" data-assistant-id="${esc(a.id)}">
        <button class="rank-open" type="button" data-open-assistant="${esc(a.id)}" aria-label="${esc(a.name)} ${esc(L('상세 보기', 'details', '詳細を見る', '查看详情'))}">
          <span class="rank-no${idx < 3 ? ' is-top' : ''}">${idx + 1}</span>
          <span class="rank-main">
            <span class="rank-name-line"><span class="rank-name">${esc(a.name)}</span></span>
            <span class="rank-sub">${subLineHtml(region, subParts)}</span>
          </span>
          <span class="rank-metric">
            <span class="rank-score">${esc(rightMain)}</span>
            ${rightSub ? `<span class="rank-score-sub">${esc(rightSub)}</span>` : ''}
          </span>
        </button>
      </div>`;
}
function renderAssistantRankList() {
  const chip = state.catChip.assistant || 'all';
  const list = assistantListFor(chip);
  el.rankHeading.textContent = L('개인비서 AI', 'Personal AI assistants', 'パーソナルAI', '私人助手 AI');
  el.rankSub.textContent = L(`${list.length}개 서비스`, `${list.length} services`, `${list.length}サービス`, `${list.length} 个服务`);
  const shown = list.slice(0, state.rankLimit);
  el.rankList.innerHTML = shown.map((a, idx) => assistantRowHtml(a, idx)).join('');
  const rest = list.length - shown.length;
  el.rankMore.hidden = rest <= 0;
  el.rankMore.textContent = L(`더 보기 (${rest})`, `Show more (${rest})`, `もっと見る (${rest})`, `查看更多 (${rest})`);
  el.rankNote.textContent = L('출처: 각 공식 요금·기능 페이지 (미국 USD 기준으로 확인) · 원화는 환율 환산 참고치이며 결제는 달러 기준이에요 · 확인하지 못한 값은 공식 확인 필요.', 'Source: official pricing and feature pages (checked in US USD) · KRW figures are converted for reference only; billing is in USD · unconfirmed values say Check official.', '出典: 各公式の料金・機能ページ（米国USD基準で確認）・円換算は参考値で請求はUSD基準です・確認できない値は公式確認が必要。', '来源：各官方价格与功能页面（按美国 USD 确认）· 韩元为汇率换算参考值，结算以美元为准 · 未确认的值标注需查官方。');
}

/* ───────────── 렌더: ③ 무료·가격 ───────────── */
function freeRowHtml(m, { showFreeBadge = true } = {}) {
  const sub = [m.p, ctxText(m.ctx)];
  if (m.ii != null) sub.push(scoreText(m.ii));
  const right = showFreeBadge
    ? `<span class="free-badge">${esc(L('무료', 'Free', '無料', '免费'))}</span>`
    : `<span class="free-price">${esc(shortCost(m))}</span><span class="free-score">${esc(L('글 1만 자', '10k chars', '1万字', '每万字'))}</span>`;
  return `
    <button class="free-row" type="button" data-open-model="${esc(m.id)}" aria-label="${esc(dispName(m))} ${esc(L('상세 보기', 'details', '詳細を見る', '查看详情'))}">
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
  el.searchSub.textContent = L(`${res.length}개`, `${res.length} found`, `${res.length}件`, `${res.length} 个`);
  const top = res.slice(0, 40);
  el.searchList.innerHTML = top.length
    ? top.map((m) => freeRowHtml(m, { showFreeBadge: m.free })).join('')
    : `<div class="change-empty">${esc(L('검색 결과가 없어요. 다른 이름으로 찾아보세요.', 'No matches — try another name.', '検索結果がありません。別の名前で探してみてください。', '没有搜索结果，换个名称试试。'))}</div>`;
}

function renderFreeList() {
  if (!feed) return;
  const ids = feed.rankings.free || [];
  el.freeSub.textContent = L(`${ids.length}개 · 입력·출력 $0, 요청당 과금 없음`, `${ids.length} models · $0 in/out, no per-request fee`, `${ids.length}モデル · 入力・出力 $0、リクエスト課金なし`, `${ids.length} 个 · 输入输出 $0，无按次收费`);
  el.freeList.innerHTML = ids.map((id) => { const m = modelById.get(id); return m ? freeRowHtml(m) : ''; }).join('');
  el.freeNote.textContent = L('무료 모델은 OpenRouter 가격표 기준(입력·출력 0, 요청당 과금 없음)이에요. 한도·조건은 공식 사이트에서 확인하세요.', 'Free = OpenRouter price list shows $0 in and out with no per-request fee. Check the official site for limits and terms.', '無料モデルは OpenRouter の価格表基準（入力・出力 0、リクエスト課金なし）です。上限・条件は公式サイトでご確認ください。', '免费模型以 OpenRouter 价格表为准（输入输出 0，无按次收费）。额度和条件请以官方网站为准。');
}

function renderNewList() {
  if (!feed) return;
  const ids = feed.changes?.newModels || [];
  const basis = feed.changes?.basis;
  const added = (feed.changes?.addedSincePrev || []).length;
  el.newSub.textContent = basis === 'created'
    ? L(`최근 7일 출시 · ${ids.length}개`, `Launched in last 7 days · ${ids.length}`, `直近7日に登場 · ${ids.length}件`, `最近 7 天上线 · ${ids.length} 个`)
    : L(`최근 7일 ${ids.length}개${added ? ` · 직전 수집 이후 +${added}` : ''}`, `Last 7 days: ${ids.length}${added ? ` · +${added} since last update` : ''}`, `直近7日 ${ids.length}件${added ? ` · 前回収集以降 +${added}` : ''}`, `最近 7 天 ${ids.length} 个${added ? ` · 上次采集后 +${added}` : ''}`);
  const models = ids.map((id) => modelById.get(id)).filter(Boolean);
  el.newList.innerHTML = models.length
    ? models.map((m) => freeRowHtml(m, { showFreeBadge: m.free })).join('')
    : `<div class="change-empty">${esc(L('새로 추가된 모델이 없어요.', 'No new models yet.', '新しく追加されたモデルはありません。', '暂时没有新上线的模型。'))}</div>`;
  el.newNote.textContent = L('신모델 = OpenRouter created 타임스탬프 최근 7일 + 직전 스냅샷 대비 추가분. 가격은 글 1만 자 어림값이에요.', 'New = OpenRouter created timestamp within 7 days, plus models added since the last snapshot. Prices are an estimate per 10k characters.', '新モデル = OpenRouter の created タイムスタンプが直近7日 + 前回スナップショットからの追加分。価格は1万字あたりの概算です。', '新模型 = OpenRouter created 时间在最近 7 天内，加上上次快照后的新增。价格为每万字的估算值。');
}

function fxLineText() {
  const fx = feed?.meta?.fx;
  if (!fx) return '';
  if (state.lang === 'ko') return `환율 1 USD = ${fmtInt(fx.usdKrw)}원 (${fx.date} 기준, ECB) · 글 1만 자 ≈ ${fmtInt(TOK_PER_10K_CHARS.ko)}토큰 · 장편소설 1권 ≈ 10만 토큰 어림`;
  if (state.lang === 'en') return `FX 1 USD = ₩${fmtInt(fx.usdKrw)} (${fx.date}, ECB) · 10k chars ≈ ${fmtInt(TOK_PER_10K_CHARS.en)} tokens · 1 novel ≈ 100k tokens (approx.)`;
  if (state.lang === 'ja') return `為替 1 USD = ₩${fmtInt(fx.usdKrw)}（${fx.date}、ECB）· 1万字 ≈ ${fmtInt(TOK_PER_10K_CHARS.ja)}トークン · 長編小説1冊 ≈ 10万トークン（概算）· 価格は USD 表示`;
  return `汇率 1 USD = ₩${fmtInt(fx.usdKrw)}（${fx.date}，ECB）· 1万字 ≈ ${fmtInt(TOK_PER_10K_CHARS.zh)} 词元 · 长篇小说 1 本 ≈ 10 万词元（估算）· 价格以 USD 显示`;
}

function renderDropList() {
  if (!feed) return;
  const drops = feed.changes?.priceDrops || [];
  const basis = feed.changes?.basis;
  el.dropSub.textContent = L(`${drops.length}건`, `${drops.length} found`, `${drops.length}件`, `${drops.length} 条`);
  if (!drops.length) {
    el.dropList.innerHTML = `<div class="change-empty">${esc(basis === 'created'
      ? L('첫 가격 스냅샷을 저장했어요. 다음 수집부터 가격 변동을 알려 드려요.', 'First price snapshot saved — price moves will show from the next update.', '最初の価格スナップショットを保存しました。次の収集から価格の変動をお知らせします。', '已保存第一份价格快照。从下次采集起会提示价格变动。')
      : L('직전 수집과 비교해 내려간 가격은 없어요.', 'No price drops since the last update.', '前回の収集と比べて下がった価格はありません。', '与上次采集相比没有降价。'))}</div>`;
  } else {
    el.dropList.innerHTML = drops.map((d) => {
      const m = modelById.get(d.id);
      if (!m) return '';
      const before = costPer10k((d.from[0] + d.from[1]) / 2);
      const after = costPer10k((d.to[0] + d.to[1]) / 2);
      const priceLine = state.lang === 'ko'
        ? `글 1만 자 ${before} → ${after}`
        : `${before} → ${after} / ${state.lang === 'en' ? '10k chars' : '1万字'}`;
      return `
        <button class="free-row" type="button" data-open-model="${esc(m.id)}">
          <span class="free-main">
            <span class="free-name-line"><span class="free-name">${esc(dispName(m))}</span></span>
            <span class="free-sub">${esc(priceLine)}</span>
          </span>
          <span class="free-right"><span class="free-badge">↓ ${Math.abs(d.pct)}%</span></span>
        </button>`;
    }).join('');
  }
  el.dropNote.textContent = L('직전 수집 스냅샷과 비교해 1% 이상 내린 모델만 표시해요.', 'Shows models down 1% or more versus the previous snapshot.', '前回の収集スナップショットと比べて1%以上下がったモデルだけを表示します。', '只显示比上次采集快照下降 1% 以上的模型。');
  const disc = metaText(feed.meta.disclaimer);
  el.priceDisclaimer.innerHTML = `<b>${esc(L('참고용 안내', 'Note', '参考情報', '温馨提示'))}</b><br>${esc(disc)}<br>${esc(fxLineText())}`;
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
  const a = metaText(feed.meta.attribution);
  const d = metaText(feed.meta.disclaimer);
  el.footer.innerHTML = `
    <p><b>${esc(L('출처', 'Sources', '出典', '来源'))}</b> · ${esc(a)} (${esc(L('기준', 'as of', '基準', '截至'))} ${esc(feed.meta.dateKst)})</p>
    <p>${esc(d)}</p>
    <p>${esc(L('오늘의AI (OneulAI) v0.3 — 로그인 없이 10초, 오늘 쓸 AI 1개와 무료·최저가 변화.', 'OneulAI v0.3 — a 10-second daily AI snapshot. No login needed.', 'OneulAI v0.3 — ログイン不要・10秒で今日使うAIと無料・最安値の変化を。', 'OneulAI v0.3 — 无需登录，10 秒了解今天该用的 AI 与免费·最低价变化。'))}</p>`;
}

function renderCompareBar() {
  const show = state.compare.length >= 2 && !state.openSheet;
  el.compareBar.hidden = !show;
  if (show) el.compareOpen.textContent = L(`비교하기 (${state.compare.length})`, `Compare (${state.compare.length})`, `比較する (${state.compare.length})`, `对比 (${state.compare.length})`);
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
  // 탭을 바꿀 때는 부드러운 스크롤 없이 즉시 맨 위로 (CSS scroll-behavior:smooth 를 'instant' 로 덮어쓴다)
  try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); }
  renderCatBar();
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
      if (btn.id === 'pickCopyBtn') btn.textContent = L('복사됨 ✓', 'Copied ✓', 'コピー済み ✓', '已复制 ✓');
      setTimeout(() => { btn.classList.remove('is-done'); if (btn.id === 'pickCopyBtn') btn.textContent = prev; }, 1600);
    }
  } else {
    toast(L('복사하지 못했어요', "Couldn't copy", 'コピーできませんでした', '复制失败'));
  }
  return ok;
}

/* ───────────── 저장 · 비교 ───────────── */
function toggleSavedModel(id) {
  const i = state.saved.models.indexOf(id);
  if (i >= 0) { state.saved.models.splice(i, 1); toast(L('저장을 풀었어요', 'Removed from saved', '保存を解除しました', '已取消收藏')); }
  else { state.saved.models.push(id); toast(L('모델을 저장했어요', 'Model saved', 'モデルを保存しました', '已收藏模型')); }
  lsSet(LS.saved, state.saved);
  render();
  if (state.openSheet === 'modelSheet') renderModelSheet();
}
function toggleSavedIssue(id) {
  const i = state.saved.issues.indexOf(id);
  if (i >= 0) { state.saved.issues.splice(i, 1); toast(L('저장을 풀었어요', 'Removed from saved', '保存を解除しました', '已取消收藏')); }
  else { state.saved.issues.push(id); toast(L('이슈를 저장했어요', 'Issue saved', 'トピックを保存しました', '已收藏热点')); }
  lsSet(LS.saved, state.saved);
  renderIssues();
  renderSaved();
  updateSavedDot();
}
function toggleCompare(id) {
  const i = state.compare.indexOf(id);
  if (i >= 0) state.compare.splice(i, 1);
  else {
    if (state.compare.length >= 3) { toast(L('한 번에 3개까지 비교할 수 있어요', 'You can compare up to 3 models', '一度に比較できるのは3つまでです', '一次最多可对比 3 个模型')); return; }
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
  if (state.modelSheetCat === 'assistant') { renderAssistantSheet(); return; }
  if (state.modelSheetCat && state.modelSheetCat !== 'text') { renderMediaSheet(state.modelSheetCat); return; }
  const m = modelById.get(state.modelSheetId);
  if (!m) return;
  const saved = state.saved.models.includes(m.id);
  const inCmp = state.compare.includes(m.id);
  el.modelSheetTitle.textContent = dispName(m);
  const scoreRows = [
    [L('종합 점수 (지능 지수)', 'Overall (intelligence)', '総合スコア（知能指数）', '综合评分（智能指数）'), m.ii],
    [L('다국어 · 글쓰기 지수', 'Multilingual (writing)', '多言語・文章作成指数', '多语言·写作指数'), m.ml],
    [L('전략 · 운영 (추론) 지수', 'Strategy & ops (reasoning)', '戦略・運営（推論）指数', '策略·运营（推理）指数'), m.so],
    [L('코딩 에이전트 지수', 'Coding agent', 'コーディングエージェント指数', '编程智能体指数'), m.ca],
    [L('사이버 보안 지수', 'Cyber', 'サイバーセキュリティ指数', '网络安全指数'), m.cy],
    [L('법률 지수', 'Legal', '法務指数', '法律指数'), m.law],
    [L('의료 지수', 'Healthcare', '医療指数', '医疗指数'), m.med],
    [L('공학 지수', 'Engineering', '工学指数', '工程指数'), m.eng],
    [L('경제 · 회계 지수', 'Economics', '経済・会計指数', '经济·会计指数'), m.eco],
    [L('재무 · 회계 지수', 'Finance', '財務・会計指数', '金融·会计指数'), m.fin],
    [L('개방성 지수', 'Openness', '開放性指数', '开放度指数'), m.op],
  ].filter(([, v]) => v != null).map(([k, v]) => specRow(k, String(v))).join('');
  const daRows = [];
  const daNames = {
    codecategories: L('코딩', 'Coding', 'コーディング', '编程'),
    website: L('웹사이트 제작', 'Website', 'ウェブサイト制作', '网站制作'),
    gamedev: L('게임 개발', 'Game dev', 'ゲーム開発', '游戏开发'),
  };
  for (const k of ['codecategories', 'website', 'gamedev']) {
    const d = m.da && m.da[k];
    if (!d) continue;
    daRows.push(specRow(`Design Arena · ${daNames[k]}`, `Elo ${d[0]}${d[1] != null ? ` · ${L(`${d[1]}위`, `#${d[1]}`, `${d[1]}位`, `第${d[1]}名`)}` : ''}${d[2] != null ? ` · ${L('승률', 'win', '勝率', '胜率')} ${d[2]}%` : ''}`));
  }
  const fxNote = fxLineText();
  el.modelSheetBody.innerHTML = `
    <div class="ms-hero">
      <span class="ms-provider">${esc(m.p)}${m.new ? ' · <span class="new-pill">NEW</span>' : ''}</span>
      <h3 class="ms-name">${esc(dispName(m))}</h3>
      ${m.d ? `<p class="ms-desc">${esc(m.d)}</p>` : ''}
    </div>
    <div class="ms-big">
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('종합 점수', 'Overall', '総合スコア', '综合评分'))}</div><div class="ms-big-v">${m.ii != null ? esc(scoreText(m.ii)) : '—'}</div></div>
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('글 1만 자', 'Per 10k chars', '1万字あたり', '每万字'))}</div><div class="ms-big-v">${esc(m.free ? L('무료', 'Free', '無料', '免费') : costPer10k(m.pavg))}</div></div>
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('한 번에 읽기', 'Context', '一度に読める量', '一次可读'))}</div><div class="ms-big-v">${esc(ctxText(m.ctx))}</div></div>
    </div>
    <div class="ms-actions">
      <a class="btn-primary" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(L('공식 페이지에서 쓰기', 'Open & use', '公式ページで使う', '前往官方页面使用'))}</a>
      <button class="btn-ghost${saved ? ' is-on' : ''}" type="button" data-save-model="${esc(m.id)}" aria-pressed="${saved ? 'true' : 'false'}">${esc(saved ? L('저장됨', 'Saved', '保存済み', '已收藏') : L('저장', 'Save', '保存', '收藏'))}</button>
      <button class="btn-ghost${inCmp ? ' is-on' : ''}" type="button" data-cmp-model="${esc(m.id)}" aria-pressed="${inCmp ? 'true' : 'false'}">${esc(inCmp ? L('비교 뺌', 'Remove', '比較から削除', '移出对比') : L('비교 담기', 'Compare', '比較に追加', '加入对比'))}</button>
    </div>
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('쉬운 가격 안내', 'Price in plain words', 'やさしい料金の説明', '白话价格说明'))}</h4>
      <table class="spec-table">
        ${specRow(L('질문할 때 (글 1만 자)', 'Prompt (10k chars)', '質問するとき（1万字）', '提问时（每万字）'), per10kSide(m.pin))}
        ${specRow(L('답변받을 때 (글 1만 자)', 'Answer (10k chars)', '回答を受けるとき（1万字）', '收到回答时（每万字）'), per10kSide(m.pout))}
      </table>
    </div>
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('상세 스펙', 'Full specs', '詳細スペック', '详细规格'))}</h4>
      <table class="spec-table">
        ${specRow(L('입력 가격 ($/1M 토큰)', 'Input ($/1M tokens)', '入力価格（$/1M トークン）', '输入价格（$/1M 词元）'), fmtUsdPerM(m.pin))}
        ${specRow(L('출력 가격 ($/1M 토큰)', 'Output ($/1M tokens)', '出力価格（$/1M トークン）', '输出价格（$/1M 词元）'), fmtUsdPerM(m.pout))}
        ${specRow(L('평균 가격 ($/1M 토큰)', 'Blended ($/1M tokens)', '平均価格（$/1M トークン）', '平均价格（$/1M 词元）'), fmtUsdPerM(m.pavg))}
        ${specRow(L('컨텍스트 (토큰)', 'Context (tokens)', 'コンテキスト（トークン）', '上下文（词元）'), fmtInt(m.ctx))}
        ${specRow(L('출시일', 'Released', 'リリース日', '发布日期'), m.createdDate || '—')}
        ${specRow(L('입력 형식', 'Input types', '入力形式', '输入类型'), (m.inMod || []).join(', ') || '—')}
        ${specRow(L('출력 형식', 'Output types', '出力形式', '输出类型'), (m.outMod || []).join(', ') || '—')}
        ${specRow(L('오픈 가중치', 'Open weights', 'オープンウェイト', '开放权重'), m.open ? L('예', 'Yes', 'はい', '是') : L('아니요', 'No', 'いいえ', '否'))}
        ${specRow(L('모델 ID', 'Model ID', 'モデルID', '模型 ID'), m.id)}
      </table>
    </div>
    ${(scoreRows || daRows) ? `<div class="ms-section">
      <h4 class="ms-h">${esc(L('벤치마크 (출처: Artificial Analysis · Design Arena)', 'Benchmarks (Artificial Analysis · Design Arena)', 'ベンチマーク（出典: Artificial Analysis · Design Arena）', '基准测试（来源：Artificial Analysis · Design Arena）'))}</h4>
      <table class="spec-table">${scoreRows}${daRows}</table>
    </div>` : ''}
    ${m.v != null ? `<p class="cmp-note">${esc(L('가성비 점수 = 지능 지수 ÷ 평균 $/1M (자체 계산): ', 'Value score = intelligence ÷ blended $/1M (our own calculation): ', 'コスパスコア = 知能指数 ÷ 平均 $/1M（独自計算）: ', '性价比得分 = 智能指数 ÷ 平均 $/1M（自行计算）：'))}${m.v}</p>` : ''}
    ${regionSectionHtml(providerRegionId(m.p))}
    <p class="cmp-note">${esc(fxNote)}<br>${esc(L('출처: OpenRouter 공개 API · Artificial Analysis · Design Arena · 기준 ', 'Sources: OpenRouter public API · Artificial Analysis · Design Arena · as of ', '出典: OpenRouter 公開 API · Artificial Analysis · Design Arena · 基準 ', '来源：OpenRouter 公开 API · Artificial Analysis · Design Arena · 截至 '))}${esc(feed.meta.dateKst)}</p>`;
}

/* ───────────── v0.3 상세 시트: 그림·영상·음성 모델 ───────────── */
function fmtSlugTier(t) {
  const bits = [t.size || t.resolution || '', t.quality || '', t.mode || '', t.audio === true ? L('오디오', 'audio', '音声', '音频') : (t.audio === false ? L('무음성', 'no audio', '音声なし', '无音频') : '')].filter(Boolean);
  return bits.join(' · ');
}
function tierTableHtml(cat, gateway) {
  if (!gateway) return '';
  const rows = [];
  if (cat === 'image' && Array.isArray(gateway.tiers)) {
    for (const t of gateway.tiers.slice(0, 10)) {
      rows.push(`<tr><td>${esc(fmtSlugTier(t))}</td><td>${esc(mediaMoney(t.usd))} (${esc(fmtUsdShort(t.usd))})</td></tr>`);
    }
  }
  if (cat === 'video' && Array.isArray(gateway.tiers)) {
    for (const t of gateway.tiers.slice(0, 10)) {
      rows.push(`<tr><td>${esc(fmtSlugTier(t))}</td><td>${esc(mediaMoney(t.usdPerSecond * 5))} / 5s (${esc(fmtUsdShort(t.usdPerSecond))}/s)</td></tr>`);
    }
  }
  if (!rows.length) return '';
  const more = (cat === 'image' ? gateway.tiers.length : gateway.tiers.length) > 10 ? `<p class="ms-sub-note">${esc(L('해상도·품질별 티어가 더 있어요 — Gateway에서 전체를 볼 수 있어요.', 'More resolution/quality tiers exist — see the Gateway for all.', '解像度・品質別のティアが他にもあります — Gateway で全件確認できます。', '还有更多分辨率与质量档位 — 可在 Gateway 查看全部。'))}</p>` : '';
  return `<table class="tier-table">${rows.join('')}</table>${more}`;
}

function renderMediaSheet(cat) {
  const hit = mediaById.get(state.modelSheetId);
  const m = hit && hit.cat === cat ? hit.item : null;
  if (!m) return;
  el.modelSheetTitle.textContent = m.name;
  const gw = m.gateway || null;
  const region = resolveRegion(m.regionId);
  const isVoice = cat === 'voice';
  const isVideo = cat === 'video';
  // ── 큰 숫자 3칸 ──
  const big = [];
  if (isVoice) {
    big.push([L('1,000자', 'Per 1,000 chars', '1,000字', '每千字符'), m.free ? L('무료', 'Free', '無料', '免费') : mediaMoney(m.per1kUsd)]);
    big.push([L('더빙 1분(약 300자)', 'Per minute (≈300 chars)', '吹替1分（約300字）', '配音每分钟（约 300 字）'), m.free ? L('무료', 'Free', '無料', '免费') : mediaMoney(m.perMinUsd)]);
    big.push([L('제공사', 'Maker', '提供元', '提供方'), m.maker || '—']);
  } else {
    big.push([L('성능 Elo', 'Quality Elo', '性能 Elo', '性能 Elo'), m.elo != null ? `Elo ${m.elo}` : '—']);
    big.push(isVideo ? [L('영상 5초', 'Per 5 seconds', '動画5秒', '每 5 秒'), mediaMoney(m.pricePer5sUsd)] : [L('그림 1장', 'Per image', '画像1枚', '每张图片'), mediaMoney(m.priceUsd)]);
    big.push([L('LMArena 투표', 'LMArena votes', 'LMArena 票', 'LMArena 票数'), m.lmarena ? `${rankPos(m.lmarena.rank)} · ${fmtInt(m.lmarena.votes)}` : '—']);
  }
  // ── 쉬운 가격 안내 ──
  const priceRows = [];
  if (isVoice) {
    priceRows.push(specRow(L('1,000자', '1,000 chars', '1,000字', '1,000 字符'), m.free ? L('무료 (가격표 $0)', 'Free ($0 price)', '無料（価格表 $0）', '免费（价格表 $0）') : `${mediaMoney(m.per1kUsd)} (${fmtUsdShort(m.per1kUsd)} / 1,000자)`));
    priceRows.push(specRow(L('더빙 1분(약 300자)', 'Per minute (≈300 chars)', '吹替1分（約300字）', '配音每分钟（约 300 字）'), m.free ? L('무료', 'Free', '無料', '免费') : mediaMoney(m.perMinUsd)));
    priceRows.push(specRow(L('자당 단가', 'Per character', '1文字あたり', '每字符'), `$${m.perCharUsd}`));
    priceRows.push(specRow(L('모델 ID (Gateway)', 'Gateway model ID', 'モデルID（Gateway）', 'Gateway 模型 ID'), m.gatewayId || m.id));
  } else if (isVideo) {
    priceRows.push(specRow(L('영상 5초 (Artificial Analysis)', '5 seconds (Artificial Analysis)', '動画5秒（Artificial Analysis）', '视频 5 秒（Artificial Analysis）'), `${mediaMoney(m.pricePer5sUsd)} · ${videoBasisText(m)}${m.priceRaw ? ` · ${m.priceRaw}` : ''}`));
    if (m.pricePer5sUsd != null) priceRows.push(specRow(L('영상 10초 (같은 기준)', '10 seconds (same basis)', '動画10秒（同じ基準）', '视频 10 秒（同一基准）'), mediaMoney(m.pricePer5sUsd * 2)));
    if (gw && gw.pricePer5sUsd != null) priceRows.push(specRow(L('Gateway 최저가 (해상도 기준)', 'Gateway lowest tier', 'Gateway 最安（解像度基準）', 'Gateway 最低档（含分辨率）'), `${mediaMoney(gw.pricePer5sUsd)} / 5초 · ${gw.priceBasis || '—'}`));
  } else {
    priceRows.push(specRow(L('그림 1장 (Artificial Analysis)', 'Per image (Artificial Analysis)', '画像1枚（Artificial Analysis）', '每张图片（Artificial Analysis）'), m.priceUsd == null ? L('가격 미표기', 'No listed price', '価格表記なし', '未标注价格') : `${mediaMoney(m.priceUsd)}${m.priceRaw ? ` · ${m.priceRaw}` : ''}`));
    if (m.elo != null) priceRows.push(specRow(L('기준 해상도 (AA 표)', 'Resolution basis (AA)', '解像度の基準（AA表）', '分辨率基准（AA 表）'), m.priceBasis ? m.priceBasis : L('해상도 미표기', 'not listed', '表記なし', '未标注')));
    if (gw && gw.priceUsd != null) priceRows.push(specRow(L('Gateway 기본 단가', 'Gateway base price', 'Gateway 基本単価', 'Gateway 基础单价'), `${mediaMoney(gw.priceUsd)} (${fmtUsdShort(gw.priceUsd)} / 장)`));
    if (gw && gw.priceUsd == null && gw.tiers && gw.tiers.length) priceRows.push(specRow(L('Gateway 최저가 (해상도 기준)', 'Gateway lowest tier', 'Gateway 最安（解像度基準）', 'Gateway 最低档（含分辨率）'), `${mediaMoney(Math.min(...gw.tiers.map((t) => t.usd)))} · ${fmtSlugTier(gw.tiers.reduce((a, b) => (b.usd < a.usd ? b : a)))}`));
  }
  // ── 기능 (영상) ──
  const featRows = [];
  if (isVideo && gw) {
    if (Array.isArray(gw.resolutions) && gw.resolutions.length) featRows.push(specRow(L('해상도', 'Resolutions', '解像度', '分辨率'), gw.resolutions.join(' · ')));
    if (Array.isArray(gw.durations) && gw.durations.length) featRows.push(specRow(L('길이', 'Duration', '長さ', '时长'), `${gw.durations[0]}~${gw.durations[1]}${L('초', 's', '秒', ' 秒')}`));
    if (gw.audio) featRows.push(specRow(L('오디오 동반', 'Audio', '音声', '音频'), capLabel('done')));
    if (Array.isArray(gw.aspectRatios) && gw.aspectRatios.length) featRows.push(specRow(L('화면 비율', 'Aspect ratios', 'アスペクト比', '画面比例'), gw.aspectRatios.join(' · ')));
    if (Array.isArray(gw.tokenTiers) && gw.tokenTiers.length && !gw.tiers.length) featRows.push(specRow(L('Gateway 과금 방식', 'Gateway billing', 'Gateway 課金方式', 'Gateway 计费方式'), L('토큰 과금 — 초당 단가는 공식 확인 필요', 'Token-based — check official for per-second price', 'トークン課金 — 秒単価は公式確認が必要', '按词元计费 — 每秒单价需查官方')));
  }
  if (!isVoice && Array.isArray(gw?.inMod) && gw.inMod.length) featRows.push(specRow(L('입력 형식', 'Input types', '入力形式', '输入类型'), gw.inMod.join(' · ')));
  // ── 순위·스펙 ──
  const rankRows = [];
  if (!isVoice) {
    if (m.elo != null) rankRows.push(specRow('Artificial Analysis Elo', `${m.elo}${m.eloCi ? ` (±${Math.round((m.eloCi[1] - m.eloCi[0]) / 2)})` : ''} · ${rankPos(m.rankLabel || m.rank)}`));
    if (m.samples != null) rankRows.push(specRow(L('AA 표본', 'AA samples', 'AA サンプル数', 'AA 样本数'), fmtInt(m.samples)));
    if (m.lmarena) rankRows.push(specRow('LMArena', `${rankPos(m.lmarena.rank)} · ${fmtInt(m.lmarena.rating)} · ${fmtInt(m.lmarena.votes)}${L('표', ' votes', '票', ' 票')}${m.lmarena.publishDate ? ` (${m.lmarena.publishDate})` : ''}`));
    rankRows.push(specRow(L('출시', 'Released', 'リリース', '发布'), m.released || '—'));
    rankRows.push(specRow(L('모델 ID', 'Model ID', 'モデルID', '模型 ID'), m.id));
    if (m.gatewayId) rankRows.push(specRow('Gateway ID', m.gatewayId));
  } else {
    if (m.released) rankRows.push(specRow(L('출시', 'Released', 'リリース', '发布'), m.released));
  }
  const sourceLabel = isVoice ? L('Vercel AI Gateway 가격표 보기 ↗', 'Open Vercel AI Gateway ↗', 'Vercel AI Gateway 価格表を見る ↗', '查看 Vercel AI Gateway ↗')
    : (isVideo || cat === 'image') ? L('Artificial Analysis 리더보드 보기 ↗', 'Open Artificial Analysis leaderboard ↗', 'Artificial Analysis リーダーボードを見る ↗', '查看 Artificial Analysis 榜单 ↗') : '';
  const sourceLinks = [];
  if (!isVoice) {
    sourceLinks.push(`<li><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Artificial Analysis ↗</a></li>`);
    if (m.lmarena) sourceLinks.push(`<li><a href="https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset" target="_blank" rel="noopener noreferrer">LMArena dataset (Hugging Face) ↗</a></li>`);
  }
  sourceLinks.push(`<li><a href="https://ai-gateway.vercel.sh/v1/models" target="_blank" rel="noopener noreferrer">Vercel AI Gateway /v1/models ↗</a></li>`);

  el.modelSheetBody.innerHTML = `
    <div class="ms-hero">
      <span class="ms-provider">${esc(m.maker || '')}${m.released ? ` · ${esc(String(m.released))}` : ''}</span>
      <h3 class="ms-name">${esc(m.name)}</h3>
      ${m.desc ? `<p class="ms-desc">${esc(m.desc)}</p>` : ''}
    </div>
    <div class="ms-big">
      ${big.map(([k, v]) => `<div class="ms-big-item"><div class="ms-big-k">${esc(k)}</div><div class="ms-big-v">${esc(v)}</div></div>`).join('')}
    </div>
    <div class="ms-actions">
      <a class="btn-primary" href="${esc(isVoice ? 'https://ai-gateway.vercel.sh/v1/models' : m.url)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel)}</a>
    </div>
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('쉬운 가격 안내', 'Price in plain words', 'やさしい料金の説明', '白话价格说明'))}</h4>
      <table class="spec-table">${priceRows.join('')}</table>
      ${tierTableHtml(cat, gw)}
      <p class="ms-sub-note">${esc(isVoice
        ? L('Vercel AI Gateway 공개 가격표 기준 · 1분 = 약 300자 가정 · 실제 결제는 각 제공사 요금 페이지 기준이에요.', 'Vercel AI Gateway public price list · 1 min ≈ 300 chars assumption · actual billing follows each provider\'s pricing page.', 'Vercel AI Gateway 公開価格表基準・1分 = 約300字と仮定・実際の請求は各提供元の料金ページ基準です。', '以 Vercel AI Gateway 公开价格表为准 · 1 分钟 ≈ 300 字假设 · 实际结算以各提供方价格页为准。')
        : L('같은 모델도 해상도·품질·출처에 따라 단가가 달라요. 참고용이며 최종 가격은 공식 사이트에서 확인하세요.', 'Even for the same model, prices differ by resolution, quality and source. For reference only — check official sites for final prices.', '同じモデルでも解像度・品質・出典により単価が異なります。参考情報で、最終価格は公式サイトでご確認ください。', '同一模型的价格也会随分辨率、质量与来源不同而变化。仅供参考，最终价格请以官网为准。'))}</p>
    </div>
    ${featRows.length ? `<div class="ms-section">\n      <h4 class="ms-h">${esc(L('기능', 'Features', '機能', '功能'))}</h4>\n      <table class="spec-table">${featRows.join('')}</table>\n    </div>` : ''}
    ${rankRows.length ? `<div class="ms-section">\n      <h4 class="ms-h">${esc(L('순위 · 상세 스펙', 'Ranking & specs', '順位・詳細スペック', '排名与详细规格'))}</h4>\n      <table class="spec-table">${rankRows.join('')}</table>\n    </div>` : ''}
    ${regionSectionHtml(m.regionId)}
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('출처', 'Sources', '出典', '来源'))}</h4>
      <ul class="src-links">${sourceLinks.join('')}</ul>
      <p class="ms-sub-note">${esc(L('기준', 'As of', '基準', '截至'))} ${esc(feed.meta.dateKst)} · ${esc(L('참고용 정보예요 — 최종 가격·조건은 각 공식 사이트에서 확인하세요.', 'Reference only — check official sites for final pricing and terms.', '参考情報です — 最終価格・条件は各公式サイトでご確認ください。', '仅供参考 — 最终价格与条件请以各官方网站为准。'))}</p>
    </div>`;
}

/* ───────────── v0.3 상세 시트: 개인비서 AI ───────────── */
function renderAssistantSheet() {
  const a = assistantById.get(state.modelSheetId);
  if (!a) return;
  el.modelSheetTitle.textContent = a.name;
  const cap = a.capabilities || {};
  const freeLabel = a.freeLabel ? (a.freeLabel[state.lang] || a.freeLabel.en || a.freeLabel.ko) : null;
  const paidNote = a.paidNote ? (a.paidNote[state.lang] || a.paidNote.en || a.paidNote.ko) : null;
  const verifiedPrice = assistantVerifiedFree(a);
  const rows = [];
  rows.push(specRow(L('어디서 (앱·웹·PC)', 'Where (app·web·desktop)', 'どこで（アプリ・Web・PC）', '在哪用（应用·网页·电脑）'), platformsText(a.platforms)));
  rows.push(specRow(L('메일·일정 처리', 'Mail & calendar', 'メール・予定の処理', '邮件与日程处理'), capLabel(cap.mail || 'unknown')));
  rows.push(specRow(L('대화·검색', 'Chat & search', '会話・検索', '对话与搜索'), `${capLabel(cap.chat || 'unknown')} · ${capLabel(cap.search || 'unknown')}`));
  rows.push(specRow(L('무료 범위', 'Free tier', '無料の範囲', '免费范围'), freeLabel || L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方')));
  rows.push(specRow(L('월 시작가', 'From / month', '月額の開始価格', '月费起步'), verifiedPrice && a.paidFromUsd != null ? assistantPaidShort(a.paidFromUsd) : (verifiedPrice ? L('무료 (유료 플랜 없음)', 'Free (no paid plan)', '無料（有料プランなし）', '免费（无付费套餐）') : L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方'))));
  if (Array.isArray(a.paidPlans) && a.paidPlans.length) rows.push(specRow(L('플랜 (USD/월)', 'Plans (USD/mo)', 'プラン（USD/月）', '套餐（USD/月）'), a.paidPlans.map((p) => `${p.name} $${p.usd}${p.usd >= 100 && p.name === 'Pro' && a.id === 'chatgpt' ? '~' : ''}`).join(' · ')));
  if (paidNote) rows.push(specRow(L('요금 메모', 'Pricing note', '料金メモ', '价格备注'), paidNote));
  rows.push(specRow(L('한국어', 'Korean', '韓国語', '韩语'), a.korean === true ? capLabel('done') : capLabel(null)));
  rows.push(specRow(L('가격 확인', 'Price check', '価格確認', '价格确认'), verifiedPrice ? L(`${a.currency} · 미국 페이지 · ${a.verifiedAt} 확인`, `${a.currency} · US page · checked ${a.verifiedAt}`, `${a.currency}・米国ページ・${a.verifiedAt}確認`, `${a.currency} · 美国页面 · ${a.verifiedAt} 确认`) : L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方')));
  const src = (Array.isArray(a.sources) && a.sources.length ? a.sources : [{ name: { ko: '공식 페이지', en: 'Official page', ja: '公式ページ', zh: '官方页面' }, url: a.sourceUrl }])
    .map((s) => { const nm = s.name ? (s.name[state.lang] || s.name.en || s.name.ko) : 'link'; return `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(nm)} ↗</a></li>`; }).join('');
  el.modelSheetBody.innerHTML = `
    <div class="ms-hero">
      <span class="ms-provider">${esc(a.maker || '')}</span>
      <h3 class="ms-name">${esc(a.name)}</h3>
      <p class="ms-desc">${esc(a.desc ? (a.desc[state.lang] || a.desc.en || a.desc.ko) : '')}</p>
    </div>
    <div class="ms-big">
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('무료로 시작', 'Start free', '無料で始める', '免费开始'))}</div><div class="ms-big-v">${esc(verifiedPrice ? L('된다', 'Yes', '対応', '支持') : L('공식 확인 필요', 'Check official', '公式確認が必要', '需查官方'))}</div></div>
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('월 시작가', 'From / month', '月額の開始価格', '月费起步'))}</div><div class="ms-big-v">${esc(verifiedPrice ? (a.paidFromUsd != null ? `$${a.paidFromUsd}~` : L('무료', 'Free', '無料', '免费')) : '—')}</div></div>
      <div class="ms-big-item"><div class="ms-big-k">${esc(L('메일·일정', 'Mail·calendar', 'メール・予定', '邮件·日历'))}</div><div class="ms-big-v">${esc(capLabel(cap.mail || 'unknown'))}</div></div>
    </div>
    <div class="ms-actions">
      <a class="btn-primary" href="${esc(a.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(L('공식 페이지에서 보기', 'Open official page', '公式ページを見る', '查看官方页面'))}</a>
    </div>
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('비교 기준 (공식 확인 사실만)', 'Criteria (officially confirmed facts only)', '比較基準（公式確認の事実のみ）', '对比标准（仅官方确认事实）'))}</h4>
      <table class="spec-table">${rows.join('')}</table>
      <p class="ms-sub-note">${esc(L('가격은 미국 지역 공식 페이지의 USD 기준이며 원화는 환율 환산 참고치예요 · 결제 통화·한국 가격은 공식 확인 필요 · 점수·순위는 없음', 'Prices are USD from the US official page; KRW figures are converted for reference only · billing currency and Korea pricing need an official check · no scores or ranks.', '価格は米国ページのUSD基準で、円換算は参考値です・請求通貨・韓国価格は公式確認が必要・スコアや順位はありません', '价格为美国官方页面的 USD；韩元仅为汇率换算参考值 · 结算货币与韩国价格需查官方 · 无评分与排名。'))}</p>
    </div>
    ${regionSectionHtml(a.regionId)}
    <div class="ms-section">
      <h4 class="ms-h">${esc(L('출처', 'Sources', '出典', '来源'))}</h4>
      <ul class="src-links">${src}</ul>
      <p class="ms-sub-note">${esc(L('기준일', 'Verified', '基準日', '确认日'))} ${esc(a.verifiedAt)}</p>
    </div>`;
}

function renderCompareSheet() {
  const models = state.compare.map((id) => modelById.get(id)).filter(Boolean);
  el.compareTitle.textContent = L(`모델 비교 (${models.length})`, `Compare models (${models.length})`, `モデル比較 (${models.length})`, `模型对比 (${models.length})`);
  if (models.length < 2) {
    el.compareSheetBody.innerHTML = `<div class="change-empty">${esc(L('순위에서 + 를 눌러 2개 이상 고르면 비교할 수 있어요.', 'Tap + on 2+ models in Rankings to compare them.', 'ランキングで + を押して2つ以上選ぶと比較できます。', '在排名中点击 + 选中 2 个以上即可对比。'))}</div>`;
    return;
  }
  const row = (label, fn) => `<tr><td>${esc(label)}</td>${models.map((m) => `<td>${esc(fn(m))}</td>`).join('')}</tr>`;
  const money = (v) => fmtUsdPerM(v);
  el.compareSheetBody.innerHTML = `
    <div class="cmp-wrap">
      <table class="cmp-table">
        <thead><tr><th></th>${models.map((m) => `<th><div class="cmp-name">${esc(dispName(m))}</div><div class="free-score">${esc(m.p)}</div></th>`).join('')}</tr></thead>
        <tbody>
          ${row(L('종합 점수', 'Overall', '総合スコア', '综合评分'), (m) => m.ii != null ? scoreText(m.ii) : '—')}
          ${row(L('글쓰기', 'Writing', '文章作成', '写作'), (m) => m.ml != null ? scoreText(m.ml) : '—')}
          ${row(L('코딩 순위', 'Coding rank', 'コーディング順位', '编程排名'), (m) => m.da?.codecategories?.[1] != null ? L(`${m.da.codecategories[1]}위`, `#${m.da.codecategories[1]}`, `${m.da.codecategories[1]}位`, `第${m.da.codecategories[1]}名`) : '—')}
          ${row(L('글 1만 자', 'Per 10k chars', '1万字あたり', '每万字'), (m) => m.free ? L('무료', 'Free', '無料', '免费') : costPer10k(m.pavg))}
          ${row(L('한 번에 읽기', 'Context', '一度に読める量', '一次可读'), (m) => ctxText(m.ctx))}
          ${row(L('입력 $/1M', 'Input $/1M', '入力 $/1M', '输入 $/1M'), (m) => money(m.pin))}
          ${row(L('출력 $/1M', 'Output $/1M', '出力 $/1M', '输出 $/1M'), (m) => money(m.pout))}
          ${row(L('출시일', 'Released', 'リリース日', '发布日期'), (m) => m.createdDate || '—')}
        </tbody>
      </table>
    </div>
    <p class="cmp-note">${esc(L('출처: OpenRouter · Artificial Analysis · Design Arena · 기준 ', 'Sources: OpenRouter · Artificial Analysis · Design Arena · as of ', '出典: OpenRouter · Artificial Analysis · Design Arena · 基準 ', '来源：OpenRouter · Artificial Analysis · Design Arena · 截至 '))}${esc(feed.meta.dateKst)}</p>`;
}

function renderPromptSheet() {
  const tip = tipById.get(state.promptTipId) || tipById.get(feed.pick?.tipId);
  if (!tip) return;
  const title = tipField(tip, 'title');
  const desc = tipField(tip, 'desc');
  const prompt = tipField(tip, 'prompt');
  el.promptSheetTitle.textContent = title;
  el.promptSheetBody.innerHTML = `
    <p class="prompt-desc">${esc(desc)}</p>
    <div class="prompt-big" id="promptBigText">${esc(prompt)}</div>
    <button class="btn-primary" type="button" data-copy-tip="${esc(tip.id)}" style="width:100%">${esc(L('이 프롬프트 복사', 'Copy this prompt', 'このプロンプトをコピー', '复制此提示词'))}</button>
    <p class="cmp-note">${esc(L('복사한 뒤 [ ] 안의 내용만 바꿔서 AI에 붙여넣으면 돼요.', 'Copy it, replace the part in [ ], and paste it into any AI.', 'コピーしたら [ ] の中だけ書き換えてAIに貼り付けてください。', '复制后只替换 [ ] 里的内容，再粘贴到 AI 里就行。'))}</p>`;
}

function langSheetRows() {
  return [
    { code: 'ko', name: '한국어', sub: '오늘의AI' },
    { code: 'en', name: 'English', sub: 'OneulAI' },
    { code: 'ja', name: '日本語', sub: 'OneulAI' },
    { code: 'zh', name: '中文', sub: 'OneulAI' },
  ];
}

function renderLangSheet() {
  if (!el.langSheetBody) return;
  el.langSheetTitle.textContent = L('언어', 'Language', '言語', '语言');
  el.langSheetBody.innerHTML = langSheetRows().map((x) => {
    const on = state.lang === x.code;
    return `
      <button class="lang-row${on ? ' is-on' : ''}" type="button" data-set-lang="${x.code}" aria-pressed="${on ? 'true' : 'false'}">
        <span class="lang-row-text"><span class="lang-row-name">${esc(x.name)}</span><span class="lang-row-sub">${esc(x.sub)}</span></span>
        <svg class="lang-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
      </button>`;
  }).join('');
}

function renderSettingsSheet() {
  const t = state.themePref;
  const f = state.fsPref;
  const lang = state.lang;
  const srcs = (feed?.meta?.sources || []).map((s) => `${s.name}${s.ok ? '' : ' (✗)'}`).join(' · ');
  const fx = feed?.meta?.fx;
  el.settingsTitle.textContent = L('설정', 'Settings', '設定', '设置');
  const langName = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文' };
  el.settingsSheetBody.innerHTML = `
    <div class="set-row col">
      <div class="set-label">${esc(L('언어', 'Language', '言語', '语言'))}</div>
      <div class="seg seg-4" role="group" aria-label="${esc(L('언어', 'Language', '言語', '语言'))}">
        ${LANGS.map((code) => `<button type="button" class="${lang === code ? 'is-on' : ''}" data-set-lang="${code}" aria-pressed="${lang === code ? 'true' : 'false'}">${langName[code]}</button>`).join('')}
      </div>
    </div>
    <div class="set-row">
      <div><div class="set-label">${esc(L('화면 테마', 'Appearance', '画面テーマ', '界面主题'))}</div></div>
      <div class="seg" role="group" aria-label="${esc(L('화면 테마', 'Appearance', '画面テーマ', '界面主题'))}">
        <button type="button" class="${t === 'system' ? 'is-on' : ''}" data-set-theme="system">${esc(L('자동', 'Auto', '自動', '自动'))}</button>
        <button type="button" class="${t === 'light' ? 'is-on' : ''}" data-set-theme="light">${esc(L('라이트', 'Light', 'ライト', '浅色'))}</button>
        <button type="button" class="${t === 'dark' ? 'is-on' : ''}" data-set-theme="dark">${esc(L('다크', 'Dark', 'ダーク', '深色'))}</button>
      </div>
    </div>
    <div class="set-row">
      <div><div class="set-label">${esc(L('글씨 크기', 'Text size', '文字サイズ', '字号'))}</div></div>
      <div class="seg" role="group" aria-label="${esc(L('글씨 크기', 'Text size', '文字サイズ', '字号'))}">
        <button type="button" class="${f === 'small' ? 'is-on' : ''}" data-set-fs="small">${esc(L('작게', 'Small', '小さく', '小'))}</button>
        <button type="button" class="${f === 'normal' ? 'is-on' : ''}" data-set-fs="normal">${esc(L('보통', 'Default', '普通', '标准'))}</button>
        <button type="button" class="${f === 'large' ? 'is-on' : ''}" data-set-fs="large">${esc(L('크게', 'Large', '大きく', '大'))}</button>
      </div>
    </div>
    <button class="set-row set-row-btn" type="button" id="setRefresh">
      <span class="set-row-text"><span class="set-label">${esc(L('새로고침', 'Refresh', '更新', '刷新'))}</span><span class="set-desc">${esc(L('최신 정보 다시 불러오기', 'Reload the latest data', '最新情報を再読み込み', '重新加载最新数据'))}</span></span>
      <svg class="set-row-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
    </button>
    <button class="btn-ghost set-danger" type="button" id="setClearSaved">${esc(L('저장한 모델·이슈 비우기', 'Clear saved models & issues', '保存したモデル・トピックを削除', '清空收藏的模型和热点'))}</button>
    <div class="set-about">
      <p><b>${esc(L('오늘의AI (OneulAI)', 'OneulAI', 'OneulAI', 'OneulAI'))}</b> · v0.3</p>
      <p>${esc(L('로그인 없이 10초, 오늘 쓸 AI 1개와 무료·최저가 변화를 알려 주는 AI 스냅샷.', "Your 10-second daily AI snapshot — today's pick, free models and price drops.", 'ログイン不要・10秒で、今日使うAI1つと無料・最安値の変化を伝えるAIスナップショット。', '无需登录，10 秒了解今天该用的 AI 与免费·最低价变化的 AI 快照。'))}</p>
      <p><b>${esc(L('데이터 출처', 'Sources', 'データ出典', '数据来源'))}</b> · ${esc(srcs || '—')}</p>
      ${fx ? `<p>${esc(`1 USD = ₩${fmtInt(fx.usdKrw)} (${fx.date}, ECB)`)}</p>` : ''}
      <p>${esc(metaText(feed?.meta?.disclaimer))}</p>
      <p><a class="meta-link" href="https://github.com/seongjoocho/oneulai" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text);font-weight:600">github.com/seongjoocho/oneulai ↗</a></p>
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
  try { window.scrollTo({ top: lockScrollY, left: 0, behavior: 'instant' }); } catch { window.scrollTo(0, lockScrollY); }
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
    if (id === 'modelSheet') { state.modelSheetId = null; state.modelSheetCat = 'text'; }
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch { /* 무시 */ } }
    lastFocus = null;
  }, () => {
    if (!state.openSheet) state.openSheet = id;   // 닫힘 중 재드래그로 잡으면 상태 복구
  });
}

function openModelSheet(id) {
  if (!modelById.has(id)) return;
  state.modelSheetCat = 'text';
  state.modelSheetId = id;
  renderModelSheet();
  openSheet('modelSheet');
}
function openMediaSheet(cat, id) {
  if (!mediaById.has(id)) return;
  state.modelSheetCat = cat;
  state.modelSheetId = id;
  renderModelSheet();
  openSheet('modelSheet');
}
function openAssistantSheet(id) {
  if (!assistantById.has(id)) return;
  state.modelSheetCat = 'assistant';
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
function openLangSheet() {
  renderLangSheet();
  openSheet('langSheet');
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
const PRESS_FEEDBACK_SEL = 'button, a, [role="button"], [role="tab"], .cat-chip, .rank-row, .issue-item, .tip-card, .free-row, .change-card, .top-box, .pick-model, .pick-prompt-text';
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

/* ───────────── 스크롤: ↑ 버튼 ───────────── */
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

    // v0.3 카테고리 스위처 · 더보기 시트
    const catBtn = t.closest('[data-set-cat]');
    if (catBtn) {
      const fromSheet = !!catBtn.closest('#catSheet');
      setCat(catBtn.dataset.setCat);
      if (fromSheet) closeSheet('catSheet', 0);
      return;
    }
    if (t.closest('[data-cat-more]')) { openCatSheet(); return; }
    if (t.closest('[data-go-rank]')) { setTab('rankings'); return; }

    // v0.3 지원국 국기 그리드 «전체 보기»
    const regMore = t.closest('[data-region-more]');
    if (regMore) {
      const sec = regMore.closest('[data-region-sec]');
      const show = regMore.getAttribute('aria-expanded') !== 'true';
      $$('.flag.is-extra', sec).forEach((f) => { f.hidden = !show; });
      regMore.setAttribute('aria-expanded', show ? 'true' : 'false');
      const rr = resolveRegion(regMore.dataset.regionMore).region;
      regMore.textContent = show ? L('접기', 'Show less', '折りたたむ', '收起') : L(`전체 ${rr ? rr.count : ''}개국 보기`, `Show all ${rr ? rr.count : ''}`, `全${rr ? rr.count : ''}か国を見る`, `查看全部 ${rr ? rr.count : ''} 个`);
      return;
    }

    // v0.3 미디어 · 비서 열기 (상세 시트)
    const openMedia = t.closest('[data-open-media]');
    if (openMedia) {
      const [mcat, mid] = String(openMedia.dataset.openMedia).split(':');
      if (mcat && mid) openMediaSheet(mcat, mid);
      return;
    }
    const openAssistant = t.closest('[data-open-assistant]');
    if (openAssistant) { openAssistantSheet(openAssistant.dataset.openAssistant); return; }

    // 언어 버튼 (헤더 지구본) / 설정 (헤더 톱니)
    if (t.closest('#langBtn')) { openLangSheet(); return; }
    if (t.closest('#settingsBtn')) { openSettingsSheet(); return; }
    if (t.closest('#goFreeBtn')) { setTab('free'); return; }
    if (t.closest('#scrollFab')) { window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); return; }
    if (t.closest('#setRefresh')) { refreshFeed(); return; }

    // 픽 카드
    if (t.closest('#pickCopyBtn')) {
      e.preventDefault();
      const p = feed?.pick;
      if (p) copyWithFeedback(pickPromptText(p), el.pickCopyBtn, L('프롬프트를 복사했어요', 'Prompt copied', 'プロンプトをコピーしました', '已复制提示词'));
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
      if (tip) copyWithFeedback(tipField(tip, 'prompt'), copyTip, L('꿀팁 프롬프트를 복사했어요', 'Tip prompt copied', 'コツのプロンプトをコピーしました', '已复制技巧提示词'));
      return;
    }
    const openTip = t.closest('[data-open-tip]');
    if (openTip) { openPromptSheet(openTip.dataset.openTip); return; }

    // 이슈 북마크
    const saveIssue = t.closest('[data-save-issue]');
    if (saveIssue) { e.preventDefault(); toggleSavedIssue(saveIssue.dataset.saveIssue); return; }

    // 순위 칩 — 글 카테고리는 기존 state.rankChip · 나머지는 카테고리별 catChip
    const rChip = t.closest('[data-rank-chip]');
    if (rChip) {
      if (state.cat === 'text') state.rankChip = rChip.dataset.rankChip;
      else state.catChip[state.cat] = rChip.dataset.rankChip;
      state.rankLimit = 30;
      renderRankChips();
      renderRankList();
      return;
    }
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
      toast(L('저장함을 비웠어요', 'Saved list cleared', '保存済みをすべて削除しました', '已清空收藏'));
      return;
    }

    // 설정 시트 · 언어 시트 컨트롤
    const th = t.closest('[data-set-theme]');
    if (th) { state.themePref = th.dataset.setTheme; lsSet(LS.theme, state.themePref); applyTheme(); renderSettingsSheet(); return; }
    const fs = t.closest('[data-set-fs]');
    if (fs) { state.fsPref = fs.dataset.setFs; lsSet(LS.fs, state.fsPref); applyFontPref(); renderSettingsSheet(); return; }
    const lg = t.closest('[data-set-lang]');
    if (lg) {
      const next = normalizeLang(lg.dataset.setLang);
      const fromLangSheet = !!lg.closest('#langSheet');
      if (next && next !== state.lang) setLang(next);
      if (fromLangSheet) closeSheet('langSheet', 0);
      return;
    }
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
    'offlineBanner', 'brandName', 'statLine', 'langBtn', 'settingsBtn', 'main', 'footer', 'scrollFab',
    'compareBar', 'compareClear', 'compareOpen', 'tabbar', 'toast', 'savedTabDot',
    'pickCard', 'pickEyebrow', 'pickSignal', 'pickTitle', 'pickModelBtn', 'pickModelName', 'pickModelProvider',
    'pickReason', 'pickOpenBtn', 'pickDetailBtn', 'pickPromptLabel', 'pickCopyBtn', 'pickPromptOpenBtn', 'pickPromptText', 'pickNote', 'pickRegionChip',
    'tipsHeading', 'tipsSub', 'tipsList', 'issuesHeading', 'issuesSub', 'issueFilters', 'issueList', 'issueNote',
    'changesHeading', 'goFreeBtn', 'changesList',
    'top3', 'rankHeading', 'rankSub', 'rankChips', 'rankMetricNote', 'rankList', 'rankMore', 'rankNote',
    'freeSearch', 'searchBlock', 'searchHeading', 'searchSub', 'searchList', 'freeHeading', 'freeSub', 'freeList', 'freeNote',
    'newHeading', 'newSub', 'newList', 'newNote', 'dropHeading', 'dropSub', 'dropList', 'dropNote', 'priceDisclaimer',
    'savedHeading', 'savedClear', 'savedEmpty', 'savedModelsWrap', 'savedModelsHeading', 'savedModels', 'savedIssuesWrap', 'savedIssuesHeading', 'savedIssues',
    'modelSheet', 'modelSheetTitle', 'modelSheetBody', 'compareSheet', 'compareTitle', 'compareSheetBody',
    'promptSheet', 'promptSheetTitle', 'promptSheetBody', 'settingsSheet', 'settingsTitle', 'settingsSheetBody',
    'langSheet', 'langSheetTitle', 'langSheetBody',
    'catBar', 'todayText', 'catToday', 'catSheet', 'catSheetTitle', 'catSheetBody',
  ];
  for (const id of ids) el[id] = document.getElementById(id);
  el.settingsTitle = document.getElementById('settingsSheetTitle');
  el.searchInput = document.getElementById('freeSearch');   // 검색창(input) 은 el.freeSearch 와 같은 노드
}

function loadPrefs() {
  const savedLang = normalizeLang(lsGet(LS.lang, null));
  state.lang = savedLang || detectNavigatorLang();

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

  const savedCat = lsGet(LS.cat, null);
  if (CATS.includes(savedCat)) state.cat = savedCat;
}

function applyDeepLinks() {
  const q = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const get = (k) => q.get(k) ?? hash.get(k);
  const lang = normalizeLang(get('lang'));
  if (lang) { state.lang = lang; lsSet(LS.lang, lang); }
  const theme = get('theme');
  if (['system', 'light', 'dark'].includes(theme)) state.themePref = theme;
  const fs = get('fs');
  if (['small', 'normal', 'large'].includes(fs)) state.fsPref = fs;
  const tab = get('tab');
  if (['today', 'rankings', 'free', 'saved'].includes(tab)) state.tab = tab;
  const cat = get('cat');
  if (CATS.includes(cat)) { state.cat = cat; lsSet(LS.cat, cat); }
}

async function init() {
  cacheEls();
  loadPrefs();
  applyDeepLinks();
  applyTheme();
  applyFontPref();
  document.documentElement.lang = htmlLang(state.lang);
  document.documentElement.dataset.lang = state.lang;
  document.title = pageTitle();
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
    if (!feed) toast(L('불러오지 못했어요 · 잠시 뒤 다시', "Couldn't load — try again", '読み込めませんでした · しばらくしてから再試行してください', '加载失败 · 请稍后重试'));
  }
  // 저장된 탭이면 내용 최신화
  if (state.tab === 'saved') renderSaved();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
