#!/usr/bin/env node
// 오늘의AI (OneulAI) v0.2 E2E — Playwright (Chromium)
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright/index.mjs node tools/e2e.mjs
// 검증: 390px 라이트/다크 · 4개 언어(ko/en/ja/zh) 전환(지구본 시트 + 설정 시트) · 자동 감지 · 딥링크 · localStorage
//       픽 카드(≤380px · 중첩 0 · 가격 1회) · 1+2 상단 · 헤더 2버튼 · statLine 말줄임 수정
//       터치 44px · 12px 미만 0 · 최대 굵기 700 · 보라 hex 0 · 대비 AA · 그림자 1종 이하
//       모델 상세 시트 관성 플릭 닫힘 · 복귀/닫힘 중 재드래그(인터럽트) · 와이드 780px · 200% 큰 글자 독
//       pageerror 0 · console error 0 · 스크린샷 4장 (downloads/)

import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PLAYWRIGHT_PATH || 'playwright';
const { chromium } = await import(PW);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APP = path.join(ROOT, 'app');
const DOWNLOADS = process.env.SCREENSHOT_DIR || path.resolve(__dirname, '..', '..', '..', 'downloads');
const EXTRA_DIR = process.env.EXTRA_SHOT_DIR || path.resolve(__dirname, '..', '..', 'oneulai_shots');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let p = decodeURIComponent(u.pathname);
      if (p === '/' || p.endsWith('/')) p += 'index.html';
      const file = path.join(APP, p);
      if (!file.startsWith(APP)) { res.writeHead(403); res.end(); return; }
      const buf = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(buf);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${cond ? '' : '  ← ' + detail}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, base, opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 390, height: 844 },
    deviceScaleFactor: opts.dsf || 2,
    locale: opts.locale || 'ko-KR',
    colorScheme: opts.colorScheme || 'light',
    reducedMotion: opts.reducedMotion || 'no-preference',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  const errors = { page: [], console: [] };
  page.on('pageerror', (e) => errors.page.push(String(e && e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.console.push(m.text()); });
  await page.goto(base + (opts.query || '/'), { waitUntil: 'domcontentloaded' });
  if (opts.waitPick !== false) {
    await page.waitForFunction(() => {
      const t = document.getElementById('pickTitle');
      return t && t.textContent && t.textContent.trim().length > 3;
    }, null, { timeout: 15000 });
  }
  return { ctx, page, errors };
}

async function switchLang(page, lang) {
  await page.click('#langBtn');
  await page.waitForSelector('#langSheet.is-open .sheet');
  await page.click(`#langSheet [data-set-lang="${lang}"]`);
  await page.waitForFunction(() => document.getElementById('langSheet').hidden === true, null, { timeout: 2500 });
  await page.waitForTimeout(120);
}

async function dragSheet(page, sheetSel, { flick = false, dy = 120 } = {}) {
  await page.waitForTimeout(420);   // 시트 열림/복귀 트랜지션이 끝나 손잡이 위치가 고정된 뒤 잡는다
  const grab = await page.locator(`${sheetSel} .sheet-grab`).boundingBox();
  const x = grab.x + grab.width / 2;
  const y = grab.y + grab.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (flick) {
    // 사람 손 속도에 가깝게 15ms 간격 × 4스텝 (관성 투영에 쓰는 최근 120ms 속도 표본이 잡히도록)
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(x, y + (dy * i) / steps);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
  } else {
    await page.mouse.move(x, y + 26, { steps: 3 });
    await page.waitForTimeout(170);
    await page.mouse.move(x, y + 36, { steps: 2 });
    await page.waitForTimeout(120);
    await page.mouse.up();
  }
}

/** 현재 페이지의 토큰 대비 (--sub·--mute vs --bg·--card) */
async function contrastCheck(page, label, pairs) {
  const res = await page.evaluate((pairs2) => {
    const hexToRgb = (h) => {
      h = String(h || '').trim();
      const m = /^#([0-9a-f]{6})$/i.exec(h);
      if (!m) return null;
      const n = parseInt(m[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const lum = ([r, g, b]) => {
      const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return (hi + 0.05) / (lo + 0.05); };
    const cs = getComputedStyle(document.documentElement);
    const tok = (name) => hexToRgb(cs.getPropertyValue(name));
    return pairs2.map(([fg, bg]) => ({ fg, bg, r: +ratio(tok(fg), tok(bg)).toFixed(2) }));
  }, pairs);
  for (const p of res) {
    check(`대비 ${label} ${p.fg} on ${p.bg} ≥ 4.5 (${p.r})`, p.r >= 4.5, String(p.r));
  }
}

/** 화면 전체 QA 스캔: 12px 미만 텍스트 0 · 최대 굵기 700 · 그림자 1종 이하(독·시트 제외) */
async function scanTypography(page, label) {
  const r = await page.evaluate(() => {
    const visible = (e) => {
      if (!(e instanceof Element)) return false;
      const r2 = e.getBoundingClientRect();
      if (r2.width < 1 || r2.height < 1) return false;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) return false;
      return true;
    };
    const hasText = (e) => Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    let minFs = 999, minEl = '';
    let maxFw = 0, maxEl = '';
    const shadows = new Map();
    for (const e of Array.from(document.querySelectorAll('body *'))) {
      if (e.id === 'fsProbe') continue;
      if (e.closest('svg')) continue;
      if (!visible(e)) continue;
      const cs = getComputedStyle(e);
      if (hasText(e)) {
        const fs = parseFloat(cs.fontSize);
        if (fs < minFs) { minFs = fs; minEl = `${e.tagName}.${e.className}`.slice(0, 50) + ' "' + e.textContent.trim().slice(0, 16) + '"'; }
        const fw = parseInt(cs.fontWeight, 10) || 400;
        if (fw > maxFw) { maxFw = fw; maxEl = `${e.tagName}.${e.className}`.slice(0, 50) + ' "' + e.textContent.trim().slice(0, 16) + '"'; }
      }
      const sh = cs.boxShadow;
      if (sh && sh !== 'none' && !e.closest('#tabbar') && !e.closest('.sheet') && !e.closest('#toast') && !e.closest('.compare-bar')) {
        shadows.set(sh, (shadows.get(sh) || []).concat(`${e.tagName}.${e.className}`).slice(0, 3));
      }
    }
    return { minFs, minEl, maxFw, maxEl, shadows: Array.from(shadows.entries()) };
  });
  check(`${label} — 12px 미만 텍스트 0 (min ${r.minFs}px ${r.minEl})`, r.minFs >= 12, r.minEl);
  check(`${label} — 최대 굵기 700 (max ${r.maxFw} ${r.maxEl})`, r.maxFw <= 700, r.maxEl);
  check(`${label} — 그림자 1종 이하(독·시트 제외) (${r.shadows.length}종)`, r.shadows.length <= 1, JSON.stringify(r.shadows).slice(0, 160));
}

async function main() {
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  await mkdir(DOWNLOADS, { recursive: true });
  await mkdir(EXTRA_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const allErrors = [];

  try {
    /* ───────────── A. 390px 라이트 · 한글 (오늘) ───────────── */
    console.log('\n[A] 390px 라이트 · 한글 — 오늘 탭');
    const A = await newPage(browser, base, { query: '/?lang=ko&theme=light' });
    const pa = A.page;
    const feed = await pa.evaluate(() => fetch('./data/feed.json').then((r) => r.json()));

    check('브랜드 = 오늘의AI', (await pa.textContent('#brandName')).trim() === '오늘의AI');
    check('제목 = 오늘의AI', (await pa.title()).startsWith('오늘의AI'));
    const stat = await pa.textContent('#statLine');
    check(`기준시각·모델수 표시 (${stat})`, /\d{2}\.\d{2} \d{2}:\d{2} · 모델 \d+개/.test(stat) && stat.includes(`${feed.meta.counts.models}개`));
    const statClip = await pa.evaluate(() => { const s = document.getElementById('statLine'); const p = s.parentElement; return { sp: s.getBoundingClientRect().width, pw: p.getBoundingClientRect().width, sw: s.scrollWidth, cw: s.clientWidth }; });
    check(`헤더 상태줄 잘림 없음 (${Math.round(statClip.sp)} ≤ ${Math.round(statClip.pw)})`, statClip.sw <= statClip.cw + 1);
    check('헤더 버튼 2개 (지구본 + 톱니), 새로고침·한|EN 토글 제거', (await pa.locator('#header .icon-btn').count()) === 2 && (await pa.locator('#langBtn').count()) === 1 && (await pa.locator('#settingsBtn').count()) === 1 && (await pa.locator('#refreshBtn').count()) === 0 && (await pa.locator('.lang-toggle').count()) === 0);
    check('헤더 버튼 터치 44px', await pa.locator('#header .icon-btn').evaluateAll((els) => els.every((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })));

    check('픽 제목 = 피드 문장', (await pa.textContent('#pickTitle')).trim() === feed.pick.changed.ko, await pa.textContent('#pickTitle'));
    check('픽 카드 — 제공사 공식 지원국 상태 1칩 (한국 가능)', (await pa.textContent('#pickRegionChip')).trim().includes('한국 가능'), await pa.textContent('#pickRegionChip'));
    check('픽 카드 — 국기 나열 없음 (상태 칩 1개)', (await pa.locator('#pickRegionChip .region-chip').count()) === 1);
    const pickBox = await pa.locator('#pickCard').boundingBox();
    check(`픽 카드가 첫 화면 안 (top ${Math.round(pickBox.y)} → bottom ${Math.round(pickBox.y + pickBox.height)} < 844)`, pickBox.y >= 0 && pickBox.y + pickBox.height <= 844);
    check(`픽 카드 높이 ≤ 380px (${Math.round(pickBox.height)}px)`, pickBox.height <= 380, String(pickBox.height));
    const pickStyle = await pa.evaluate(() => {
      const cs = (sel) => getComputedStyle(document.querySelector(sel));
      const pick = cs('#pickCard'); const model = cs('.pick-model'); const prompt = cs('.pick-prompt');
      const promptBtn = cs('#pickPromptOpenBtn'); const promptSpan = cs('#pickPromptText');
      return {
        pickShadow: pick.boxShadow, pickRadius: pick.borderRadius,
        modelBg: model.backgroundColor, modelBorder: model.borderTopWidth,
        promptBg: prompt.backgroundColor, promptTop: prompt.borderTopWidth, promptSide: prompt.borderLeftWidth,
        clip: promptSpan.webkitLineClamp,
        btnH: cs('#pickOpenBtn').height, btnBg: cs('#pickOpenBtn').backgroundColor,
      };
    });
    check(`픽 카드 1겹: 그림자 ${pickStyle.pickShadow} · r${parseFloat(pickStyle.pickRadius)}`, pickStyle.pickShadow === 'none' && Math.round(parseFloat(pickStyle.pickRadius)) === 24);
    check('픽 내부 박스 0개 (.pick-model·.pick-prompt 배경/테두리 없음, 헤어라인 1px만)', pickStyle.modelBg === 'rgba(0, 0, 0, 0)' && pickStyle.modelBorder === '0px' && pickStyle.promptBg === 'rgba(0, 0, 0, 0)' && pickStyle.promptTop === '1px' && pickStyle.promptSide === '0px');
    check(`픽 프롬프트 2줄 클램프 (${pickStyle.clip})`, String(pickStyle.clip) === '2');
    check(`주 버튼 전폭 h52 r14 단색 #007AFF (${pickStyle.btnH} ${pickStyle.btnBg})`, pickStyle.btnH === '52px' && pickStyle.btnBg === 'rgb(0, 122, 255)');
    check('픽 "바로 쓰기" 링크 = 공식 URL', (await pa.getAttribute('#pickOpenBtn', 'href')) === feed.pick.url);
    check('픽 프롬프트 표시', (await pa.textContent('#pickPromptText')).trim() === feed.pick.prompt.ko);
    const pickText = await pa.textContent('#pickCard');
    check('픽 카드에 원시 $/1M 없이 쉬운 단위 (1만 자·권)', pickText.includes('1만 자') && pickText.includes('권') && !/per 1M|\$\d+\s*\/\s*1M/.test(pickText), pickText.slice(0, 120));
    check(`가격 문구 픽 카드 내 1회 (${(pickText.match(/1만 자/g) || []).length}회) · 제공사 줄에 가격 없음`, (pickText.match(/1만 자/g) || []).length === 1 && !/원/.test(await pa.textContent('#pickModelProvider')));
    const dockBox = await pa.locator('#tabbar').boundingBox();
    const tipBox = await pa.locator('.tip-card').first().boundingBox();
    check(`첫 화면에 AI 꿀팁 첫 카드 하단까지 독 위로 보임 (tip bottom ${Math.round(tipBox.y + tipBox.height)} < 독 top ${Math.round(dockBox.y)})`, tipBox.y + tipBox.height <= dockBox.y);
    const scrim = await pa.evaluate(() => { const s = document.querySelector('.dock-scrim'); if (!s) return null; const cs = getComputedStyle(s); return { h: cs.height, pos: cs.position, pe: cs.pointerEvents }; });
    check('독 위 페이드 스크림 (fixed · 104px · pointer-events none)', !!scrim && scrim.h === '104px' && scrim.pos === 'fixed' && scrim.pe === 'none', JSON.stringify(scrim));
    const dockStyle = await pa.evaluate(() => { const t = getComputedStyle(document.querySelector('#tabbar')); const on = getComputedStyle(document.querySelector('.tab.is-on')); return { h: document.querySelector('#tabbar').getBoundingClientRect().height, bgOn: on.backgroundColor, colorOn: on.color, shadow: t.boxShadow, plausible: t.width }; });
    check(`독 높이 ~64 (${Math.round(dockStyle.h)}) · 활성 탭 배경 알약 없음 · 색만 변경`, dockStyle.h <= 68 && dockStyle.bgOn === 'rgba(0, 0, 0, 0)' && dockStyle.colorOn === 'rgb(0, 122, 255)');

    // 스크린샷 (오늘 탭 · 한글 · 390) — 상호작용/북마크 전 깨끗한 상태
    await pa.waitForTimeout(500);
    await pa.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v02_today_kr_390.png') });
    console.log('  📸 downloads/oneulai_v02_today_kr_390.png');

    // 픽 프롬프트 복사 → 클립보드 + 토스트
    await pa.click('#pickCopyBtn');
    await pa.waitForSelector('#toast.is-on', { timeout: 3000 });
    const toast1 = await pa.textContent('#toast');
    const clip1 = await pa.evaluate(() => navigator.clipboard.readText());
    check(`픽 프롬프트 복사 토스트 ("${toast1}")`, toast1.includes('복사했어요'));
    check('클립보드 = 픽 프롬프트 원문', clip1 === feed.pick.prompt.ko, `clip=${clip1.slice(0, 40)}`);
    check('복사 버튼 완료 상태', await pa.locator('#pickCopyBtn').evaluate((b) => b.classList.contains('is-done')));
    await pa.waitForTimeout(2100);

    // AI 꿀팁 6장 · 복사
    check('AI 꿀팁 카드 6장', (await pa.locator('.tip-card').count()) === 6, String(await pa.locator('.tip-card').count()));
    check('오늘의 꿀팁 카드 1장 표시', (await pa.locator('.tip-card.is-today').count()) === 1);
    const tipInset = await pa.evaluate(() => { const c = document.querySelector('.tip-card'); const p = document.querySelector('.tip-preview'); const cs = getComputedStyle(p); return { bg: cs.backgroundColor, radius: cs.borderRadius, border: cs.borderTopWidth, cardBorder: getComputedStyle(c).borderTopWidth, cardShadow: getComputedStyle(c).boxShadow }; });
    check('꿀팁 카드 1겹: preview 박스 배경·라운드 제거 · 카드 그림자 0', tipInset.bg === 'rgba(0, 0, 0, 0)' && tipInset.radius === '0px' && tipInset.border === '0px' && tipInset.cardShadow === 'none');
    const tipId = await pa.locator('.tip-card.is-today').getAttribute('data-tip-id');
    const tip = feed.tips.find((t) => t.id === tipId);
    await pa.click(`.tip-card[data-tip-id="${tipId}"] .tip-preview`);
    await pa.waitForSelector('#promptSheet.is-open .sheet');
    check('꿀팁 프롬프트 시트 — 제목 = 꿀팁 이름', (await pa.textContent('#promptSheetTitle')).trim() === tip.title.ko);
    check('꿀팁 프롬프트 시트 — 본문 일치', (await pa.textContent('#promptBigText')).trim() === tip.prompt.ko);
    await pa.click('#promptSheet [data-copy-tip]');
    await pa.waitForSelector('#toast.is-on');
    const clip2 = await pa.evaluate(() => navigator.clipboard.readText());
    check('꿀팁 프롬프트 복사 = 클립보드 일치', clip2 === tip.prompt.ko);
    await pa.click('#promptSheet [data-sheet-close]');
    await pa.waitForFunction(() => document.getElementById('promptSheet').hidden === true, null, { timeout: 2500 });
    check('프롬프트 시트 닫힘', await pa.locator('#promptSheet').evaluate((b) => b.hidden === true));

    // AI 이슈 14건 + 필터 + 북마크
    const issueCount = await pa.locator('#issueList .issue-item').count();
    check(`AI 이슈 ${feed.issues.length}건 표시 (${issueCount})`, issueCount === feed.issues.length);
    check('이슈 북마크 터치 44px', await pa.locator('#issueList .issue-save').first().evaluate((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }));
    const srcBadge = await pa.locator('#issueList .src-badge').first().evaluate((b) => getComputedStyle(b).color);
    check('출처 배지 무채색(sub) 통일', srcBadge === 'rgb(110, 110, 115)', srcBadge);
    await pa.click('[data-issue-filter="news"]');
    const newsCnt = await pa.locator('#issueList .issue-item').count();
    check(`이슈 필터 뉴스 = ${feed.meta.counts.issueKinds.news}건`, newsCnt === feed.meta.counts.issueKinds.news, String(newsCnt));
    await pa.click('[data-issue-filter="paper"]');
    const paperCnt = await pa.locator('#issueList .issue-item').count();
    check(`이슈 필터 논문 = ${feed.meta.counts.issueKinds.paper}건`, paperCnt === feed.meta.counts.issueKinds.paper, String(paperCnt));
    check('논문 카드 = HF Paper 뱃지', (await pa.locator('#issueList .src-badge').first().textContent()).trim() === 'HF Paper');
    await pa.click('[data-issue-filter="all"]');
    const firstIssueId = feed.issues[0].id;
    await pa.click(`#issueList [data-save-issue="${firstIssueId}"]`);
    check('이슈 북마크 → 저장함 점 표시', await pa.locator('#savedTabDot').evaluate((d) => d.hidden === false));
    check('무료·가격 변동 카드 ≥ 1', (await pa.locator('#changesList .change-card').count()) >= 1);
    check('가로 넘침 없음 (390)', await pa.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // 정적 QA: 보라 hex 0 · font-weight 800 0 · 12px 미만 0 · 그림자 1종 이하 · 대비
    const cssText = await pa.evaluate(() => fetch('./css/styles.css').then((r) => r.text()));
    check('보라/바이올렛 hex 0 (styles.css)', !/#5E5CE6|#8C8CFF|#7B7BFF|#4B49D6|#ECEEFF/i.test(cssText));
    check('--accent-glow·--pick-a 등 그라데이션 토큰 0', !/--accent-glow|--pick-a|--pick-b|--pick-glow|--glass-highlight/.test(cssText));
    check('font-weight 800/900 0 (styles.css)', !/font-weight:\s*(800|900)/.test(cssText));
    const iconCssText = await pa.evaluate(() => fetch('./icons/favicon.svg').then((r) => r.text()));
    check('favicon.svg Apple Blue 단색 (#007AFF) · 보라 0', iconCssText.includes('#007AFF') && !/#5E5CE6|#7C7CFF|#4B49D6/i.test(iconCssText));
    const icon512 = await pa.evaluate(async () => { const r = await fetch('./icons/icon-512.png'); const b = new Uint8Array(await r.arrayBuffer()); return b.length; });
    check(`icon-512 응답 (${icon512} bytes)`, icon512 > 1000);
    await scanTypography(pa, 'light');
    await contrastCheck(pa, 'light', [['--sub', '--card'], ['--sub', '--bg'], ['--sub', '--card-2'], ['--mute', '--card'], ['--accent-text', '--card'], ['--accent-text', '--bg'], ['--text', '--card']]);

    allErrors.push(['A', A.errors]);

    /* ───────────── B. 390px 라이트 · 한글 (순위 + 시트 물리) ───────────── */
    console.log('\n[B] 390px 라이트 · 한글 — 순위 탭 · 모델 상세 시트 물리');
    await pa.click('#tab-rankings');
    await pa.waitForSelector('#panel-rankings:not([hidden])');
    check('순위 탭 — 상단 1+2 비대칭 3칸', (await pa.locator('#top3 .top-box').count()) === 3);
    const topLabels = await pa.locator('#top3 .top-label').allTextContents();
    check(`3칸 라벨 = 성능·가성비·무료 1등 (${topLabels.join(' / ')})`, topLabels.join('|') === '성능 1등|가성비 1등|무료 1등');
    const topGeo = await pa.evaluate(() => Array.from(document.querySelectorAll('#top3 .top-box')).map((b) => { const r = b.getBoundingClientRect(); return { box: b.dataset.box, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) }; }));
    const gOverall = topGeo.find((g) => g.box === 'overall'); const gValue = topGeo.find((g) => g.box === 'value'); const gFree = topGeo.find((g) => g.box === 'free');
    check(`1등 전폭 (${gOverall.w}px vs 반반 ${gValue.w}/${gFree.w}px) · 같은 줄 2열`, gOverall.w > gValue.w * 1.8 && Math.abs(gValue.w - gFree.w) <= 2 && Math.abs(gValue.y - gFree.y) <= 2 && gValue.y >= gOverall.y + gOverall.h);
    check(`높이 ~76/${'~68'} (${gOverall.h}px / ${gValue.h}px / ${gFree.h}px)`, gOverall.h >= 68 && gOverall.h <= 90 && gValue.h >= 60 && gValue.h <= 82);
    const topText = await pa.locator('#top3 .top-box').first().textContent();
    check('성능 1등 지표 한 줄 (점수 · 1만 자 가격)', /65점 · 1만 자 약 \d+(\.\d+)?원/.test(topText.replace(/\s+/g, ' ')), topText.replace(/\s+/g, ' '));
    check('top-name 1줄 ellipsis', await pa.locator('#top3 .top-name').evaluateAll((els) => els.every((e) => { const cs = getComputedStyle(e); return cs.whiteSpace === 'nowrap' && cs.textOverflow === 'ellipsis' && cs.overflow === 'hidden' && e.getBoundingClientRect().height <= 28; })));
    const chipLabels = await pa.locator('#rankChips .chip').allTextContents();
    check(`순위 칩 = 전체·글쓰기·코딩·가성비·공짜 (${chipLabels.join(' / ')})`, chipLabels.join('|') === '전체|글쓰기|코딩|가성비|공짜');
    check('순위 칩 터치 44px', await pa.locator('#rankChips .chip').evaluateAll((els) => els.every((b) => b.getBoundingClientRect().height >= 44)));
    check('전체 1위 = Claude Opus 5.6', (await pa.locator('#rankList .rank-row').first().locator('.rank-name').textContent()).trim() === 'Claude Opus 5.6');
    check('처음 30개 표시 + 더 보기', (await pa.locator('#rankList .rank-row').count()) === 30 && !(await pa.locator('#rankMore').evaluate((b) => b.hidden)));
    check('비교 담기 ⊕ 터치 44px', await pa.locator('#rankList .rank-cmp').first().evaluate((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }));
    // pointerdown 즉시 눌림(.is-pressing)
    const chipBox = await pa.locator('[data-rank-chip="coding"]').boundingBox();
    await pa.mouse.move(chipBox.x + chipBox.width / 2, chipBox.y + chipBox.height / 2);
    await pa.mouse.down();
    const pressingDown = await pa.locator('[data-rank-chip="coding"]').evaluate((b) => b.classList.contains('is-pressing'));
    await pa.mouse.up();
    const pressingUp = await pa.locator('[data-rank-chip="coding"]').evaluate((b) => b.classList.contains('is-pressing'));
    check('pointerdown 즉시 .is-pressing (누르는 중 true → 떼면 false)', pressingDown === true && pressingUp === false, `down=${pressingDown} up=${pressingUp}`);
    await pa.waitForTimeout(150);
    // 코딩 칩
    await pa.click('[data-rank-chip="coding"]');
    const codingFirst = (await pa.locator('#rankList .rank-row').first().locator('.rank-name').textContent()).trim();
    check(`코딩 1위 = ${feed.models.find((m) => m.id === feed.meta.top.coding).n} (${codingFirst})`, codingFirst === feed.models.find((m) => m.id === feed.meta.top.coding).n);
    check('코딩 지표 = 순위·승률 (Elo 원시값 숨김)', /^\d+위$/.test((await pa.locator('#rankList .rank-row').first().locator('.rank-score').textContent()).trim()) && /승률/.test(await pa.locator('#rankList .rank-row').first().locator('.rank-score-sub').textContent()));
    await pa.click('[data-rank-chip="value"]');
    const valFirst = (await pa.locator('#rankList .rank-row').first().locator('.rank-name').textContent()).trim();
    check(`가성비 1위 = ${feed.models.find((m) => m.id === feed.meta.top.value).n}`, valFirst === feed.models.find((m) => m.id === feed.meta.top.value).n);
    check('가성비 지표 = 쉬운 가격(원)', /원/.test(await pa.locator('#rankList .rank-row').first().locator('.rank-score').textContent()));
    await pa.click('[data-rank-chip="writing"]');
    check('글쓰기 칩 — 결과 있음', (await pa.locator('#rankList .rank-row').count()) >= 5);
    await pa.click('[data-rank-chip="free"]');
    check(`공짜 칩 = ${feed.meta.counts.free}개`, (await pa.locator('#rankList .rank-row').count()) === feed.meta.counts.free);
    await pa.click('[data-rank-chip="all"]');
    check('칩 되돌리면 30개', (await pa.locator('#rankList .rank-row').count()) === 30);
    await pa.click('#rankMore');
    check('더 보기 → 60개', (await pa.locator('#rankList .rank-row').count()) === 60);
    const rowText = await pa.locator('#rankList .rank-row').first().textContent();
    check('기본 화면에 $/1M·Elo 원시 수치 없음', !/\$\/1M|Elo \d/.test(rowText), rowText.slice(0, 80));
    check('기본 화면에 쉬운 가격·책 분량/점수 표시', /글 1만 자 약 |점|위/.test(rowText));
    check('NEW 배지 = 배경 없는 텍스트 (accent-text)', await pa.locator('#rankList .new-pill').first().evaluate((b) => { const cs = getComputedStyle(b); return cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.color === 'rgb(0, 102, 204)'; }));

    // 스크린샷 (순위 탭 · 한글 · 390)
    await pa.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pa.waitForTimeout(300);
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v02_rankings_kr_390.png') });
    console.log('  📸 downloads/oneulai_v02_rankings_kr_390.png');

    // 모델 상세 시트 열기
    await pa.locator('#rankList .rank-row').first().locator('.rank-open').click();
    await pa.waitForSelector('#modelSheet.is-open .sheet');
    check('모델 상세 시트 열림 + body 스크롤 잠금', await pa.evaluate(() => document.body.classList.contains('sheet-open')));
    check('상세 시트 제목 = 모델명', (await pa.textContent('#modelSheetTitle')).trim() === 'Claude Opus 5.6');
    const msBody = await pa.textContent('#modelSheetBody');
    check('상세 시트 — 쉬운 가격 안내', msBody.includes('쉬운 가격 안내') && msBody.includes('글 1만 자'));
    check('상세 시트 — 상세 스펙에 $/1M·컨텍스트 원시값', msBody.includes('입력 가격 ($/1M 토큰)') && msBody.includes('컨텍스트 (토큰)'));
    check('상세 시트 — 출처 표기', msBody.includes('Artificial Analysis') && msBody.includes('Design Arena') && msBody.includes(feed.meta.dateKst));

    // (a) 관성 플릭 → 닫힘
    await dragSheet(pa, '#modelSheet', { flick: true, dy: 130 });
    await pa.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 }).catch(() => {});
    const flickClosed = await pa.locator('#modelSheet').evaluate((b) => b.hidden === true);
    check('시트 관성 플릭(아래로 빠르게) → 닫힘', flickClosed);
    check('닫힘 후 body 스크롤 잠금 해제', await pa.evaluate(() => !document.body.classList.contains('sheet-open')));

    // (b) 천천히 끌어 복귀 스프링 중 재드래그 인터럽트
    await pa.locator('#rankList .rank-row').first().locator('.rank-open').click();
    await pa.waitForSelector('#modelSheet.is-open .sheet');
    await dragSheet(pa, '#modelSheet', { flick: false, dy: 36 });
    await pa.waitForTimeout(70);   // 복귀 스프링 진행 중
    const midY = await pa.locator('#modelSheet .sheet').evaluate((s) => { const t = getComputedStyle(s).transform; return t === 'none' ? 0 : new DOMMatrixReadOnly(t).m42; });
    const grabB = await pa.locator('#modelSheet .sheet-grab').boundingBox();
    await pa.mouse.move(grabB.x + grabB.width / 2, grabB.y + grabB.height / 2);
    await pa.mouse.down();
    await pa.mouse.move(grabB.x + grabB.width / 2, grabB.y + grabB.height / 2 - 40, { steps: 3 });
    await pa.waitForTimeout(30);
    const caught = await pa.locator('#modelSheet').evaluate((b) => !b.hidden && b.classList.contains('is-open') === true || b._closing === false);
    await pa.mouse.up();
    await pa.waitForTimeout(450);
    const stillOpen = await pa.locator('#modelSheet').evaluate((b) => b.hidden === false && b.classList.contains('is-open') === true);
    check(`복귀 스프링 중 재드래그 인터럽트 → 시트 유지 (중간 Y ${midY.toFixed(0)}px, caught=${caught})`, stillOpen && midY > 1);

    // (c) 닫힘 스프링 도중 재드래그(잡기) → 다시 열림
    await dragSheet(pa, '#modelSheet', { flick: true, dy: 130 });
    await pa.waitForTimeout(55);   // 닫힘 스프링 진행 중
    const closingNow = await pa.locator('#modelSheet').evaluate((b) => b._closing === true);
    const sheetBox = await pa.locator('#modelSheet .sheet').boundingBox();
    const vh = await pa.evaluate(() => window.innerHeight);
    const cx = sheetBox.x + sheetBox.width / 2;
    const cy = Math.min(vh - 40, sheetBox.y + sheetBox.height - 60);   // 닫힘 중 아래로 빠르게 내려가도 아직 시트 안인 하단을 잡는다
    await pa.mouse.move(cx, cy);
    await pa.mouse.down();
    for (let i = 1; i <= 5; i++) {
      await pa.mouse.move(cx, cy - 60 * i);
      await pa.waitForTimeout(16);
    }
    await pa.mouse.up();
    await pa.waitForTimeout(500);
    const reopened = await pa.locator('#modelSheet').evaluate((b) => b.hidden === false && b.classList.contains('is-open') === true);
    check(`닫힘 스프링 도중 재드래그(잡아 올림) → 다시 열림 (closing=${closingNow})`, reopened && closingNow === true);

    // 닫기 버튼
    await pa.click('#modelSheet [data-sheet-close]');
    await pa.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 });
    check('닫기 버튼으로 시트 닫힘', await pa.locator('#modelSheet').evaluate((b) => b.hidden === true));

    // 비교 시트
    await pa.locator('#rankList .rank-row').nth(0).locator('.rank-cmp').click();
    await pa.locator('#rankList .rank-row').nth(1).locator('.rank-cmp').click();
    await pa.waitForSelector('#compareBar:not([hidden])');
    check('비교 바 등장 (2개)', (await pa.textContent('#compareOpen')).includes('2'));
    await pa.click('#compareOpen');
    await pa.waitForSelector('#compareSheet.is-open .sheet');
    check('비교 시트 — 열 2개 + 행 8개', (await pa.locator('#compareSheet th').count()) === 3 && (await pa.locator('#compareSheet tbody tr').count()) === 8);
    await pa.keyboard.press('Escape');
    await pa.waitForFunction(() => document.getElementById('compareSheet').hidden === true, null, { timeout: 2500 });
    check('Esc 로 비교 시트 닫힘', await pa.locator('#compareSheet').evaluate((b) => b.hidden === true));
    await pa.click('#compareClear');
    check('비교 비우기 → 바 숨김', await pa.locator('#compareBar').evaluate((b) => b.hidden === true));

    // 저장함 탭
    await pa.click('#tab-saved');
    await pa.waitForSelector('#panel-saved:not([hidden])');
    check('저장함 탭 — 저장한 이슈 1건', (await pa.locator('#savedIssues .issue-item').count()) === 1);

    /* ───────────── C. 무료·가격 탭 ───────────── */
    console.log('\n[C] 무료·가격 탭 · 검색');
    await pa.click('#tab-free');
    await pa.waitForSelector('#panel-free:not([hidden])');
    check(`무료 AI ${feed.meta.counts.free}개`, (await pa.locator('#freeList .free-row').count()) === feed.meta.counts.free);
    check(`새로 나온 AI ${feed.changes.newModels.length}개`, (await pa.locator('#newList .free-row').count()) === feed.changes.newModels.length);
    check('가격 인하 섹션 — 변동 없음/첫 스냅샷 안내', (await pa.textContent('#dropList')).includes(feed.changes.basis === 'created' ? '첫 가격 스냅샷' : '내려간 가격은 없어요'), await pa.textContent('#dropList'));
    check('참고용 안내 + 환율 표기', (await pa.textContent('#priceDisclaimer')).includes('참고용') && (await pa.textContent('#priceDisclaimer')).includes('ECB'));
    check('검색창 font-size 16px', (await pa.locator('#freeSearch').evaluate((i) => getComputedStyle(i).fontSize)) === '16px');
    await pa.fill('#freeSearch', 'claude');
    await pa.waitForSelector('#searchBlock:not([hidden])');
    const sc = await pa.locator('#searchList .free-row').count();
    check(`검색 "claude" → 결과 ${sc}개`, sc > 0);
    await pa.fill('#freeSearch', 'zzzzqqqq');
    check('검색 결과 없음 안내', (await pa.textContent('#searchList')).includes('검색 결과가 없어요'));
    await pa.fill('#freeSearch', '');
    check('검색 비우면 결과 블록 숨김', await pa.locator('#searchBlock').evaluate((b) => b.hidden === true));
    await pa.locator('#freeList .free-row').first().click();
    await pa.waitForSelector('#modelSheet.is-open .sheet');
    check('무료 모델 행 → 상세 시트', (await pa.textContent('#modelSheetBody')).includes('무료'));
    await pa.keyboard.press('Escape');
    await pa.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 });

    /* ───────────── V. v0.3 카테고리 스위처 · 그림·영상·비서·음성·국가 표시 ───────────── */
    console.log('\n[V] v0.3 — 카테고리 스위처(글·그림·영상·비서+더보기) · 국가 상태 1칩 · 지원국 그리드');
    const V = await newPage(browser, base, { query: '/?lang=ko&theme=light&tab=rankings' });
    const pv = V.page;
    const vfeed = await pv.evaluate(() => fetch('./data/feed.json').then((r) => r.json()));
    const vImg = vfeed.categories.image;
    const vVid = vfeed.categories.video;
    const vVoice = vfeed.categories.voice;
    const vAs = vfeed.assistants;

    const catLabels = (await pv.locator('#catBar .cat-chip').allTextContents()).map((x) => x.trim());
    check(`v0.3 스위처 = 글·그림·영상·비서 + 더보기 (${catLabels.join(' / ')})`, catLabels.join('|') === '글|그림|영상|비서|더보기');
    const catGeo = await pv.evaluate(() => {
      const chips = [...document.querySelectorAll('#catBar .cat-chip')];
      const rects = chips.map((c) => c.getBoundingClientRect());
      const on = chips.filter((c) => c.classList.contains('is-on'));
      return {
        oneLine: new Set(rects.map((r) => Math.round(r.top))).size === 1,
        right: Math.max(...rects.map((r) => r.right)),
        minH: Math.min(...rects.map((r) => r.height)),
        onCount: on.length,
        onBg: on[0] ? getComputedStyle(on[0]).backgroundColor : '',
        otherBg: chips.filter((c) => !c.classList.contains('is-on')).map((c) => getComputedStyle(c).backgroundColor),
      };
    });
    check(`스위처 4칩+더보기 한 줄 · 390px 안 (right ${Math.round(catGeo.right)})`, catGeo.oneLine && catGeo.right <= 390.5, JSON.stringify(catGeo));
    check(`스위처 터치 44px (min ${Math.round(catGeo.minH)})`, catGeo.minH >= 44);
    check(`선택 칩 1개만 #007AFF (${catGeo.onBg}) · 비선택 배경 없음`, catGeo.onCount === 1 && catGeo.onBg === 'rgb(0, 122, 255)' && catGeo.otherBg.every((b) => b === 'rgba(0, 0, 0, 0)'), JSON.stringify(catGeo));
    check('스위처는 순위 탭에서 보임', await pv.evaluate(() => !document.getElementById('catBar').hidden));
    await pv.click('#tab-free');
    check('스위처는 무료·가격 탭에서 숨김', await pv.evaluate(() => document.getElementById('catBar').hidden === true));
    await pv.click('#tab-rankings');
    await pv.waitForSelector('#panel-rankings:not([hidden])');

    // ── 그림 ──
    await pv.click('#catBar [data-set-cat="image"]');
    await pv.waitForFunction(() => document.querySelector('#rankList .rank-row')?.dataset.mediaId?.startsWith('img-'), null, { timeout: 3000 });
    check('그림 탭 — 상단 1+2 (성능·가성비·편집 1등)', (await pv.locator('#top3 .top-box').count()) === 3 && (await pv.locator('#top3 .top-label').allTextContents()).join('|') === '성능 1등|가성비 1등|편집 1등', (await pv.locator('#top3 .top-label').allTextContents()).join('|'));
    const imgTopText = (await pv.locator('#top3 .top-box').first().textContent()).replace(/\s+/g, ' ');
    check(`그림 성능 1등 = ${vImg.models[0].name} · 그림 1장 약 ○원 · Elo`, imgTopText.includes(vImg.models[0].name) && /그림 1장 약 [\d,]+원/.test(imgTopText) && /Elo \d+/.test(imgTopText), imgTopText);
    const imgChips = (await pv.locator('#rankChips .chip').allTextContents()).map((x) => x.trim());
    check(`그림 칩 = 전체·편집·가성비 (${imgChips.join(' / ')})`, imgChips.join('|') === '전체|편집|가성비');
    check(`그림 목록 = ${vImg.models.length + vImg.extra.length}개 (30개씩 더 보기)`, (await pv.locator('#rankList .rank-row').count()) === 30 && (await pv.locator('#rankSub').textContent()).includes(`${vImg.models.length + vImg.extra.length}개`), await pv.locator('#rankSub').textContent());
    const imgRow = (await pv.locator('#rankList .rank-row').first().textContent()).replace(/\s+/g, ' ');
    check('그림 행 — 이름 + 국가 상태 1칩 + 그림 1장 가격 + Elo', imgRow.includes(vImg.models[0].name) && imgRow.includes('한국 가능') && /그림 1장 약 [\d,]+원/.test(imgRow) && /Elo \d+/.test(imgRow) && !/\$\/1M/.test(imgRow), imgRow.slice(0, 160));
    const imgFlagCount = await pv.locator('#rankList .rank-row').first().evaluate((r) => r.querySelectorAll('.region-chip').length);
    check('그림 행에 국기 나열 없음 (상태 칩 1개만)', imgFlagCount === 1);
    await pv.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pv.waitForTimeout(350);
    await pv.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v03_image_kr_390.png') });
    console.log('  📸 downloads/oneulai_v03_image_kr_390.png');
    // 그림 상세 시트
    await pv.locator('#rankList .rank-row').first().locator('.rank-open').click();
    await pv.waitForSelector('#modelSheet.is-open .sheet');
    const imgSheet = await pv.textContent('#modelSheetBody');
    check('그림 상세 — Elo·LMArena·AA 가격·원천 표기', imgSheet.includes('Artificial Analysis Elo') && imgSheet.includes('LMArena') && imgSheet.includes(vImg.models[0].priceRaw) && imgSheet.includes('해상도 미표기'), imgSheet.slice(0, 120));
    const regHrefs = await pv.locator('#modelSheetBody .region-sec a').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    check('그림 상세 — 사용 가능 국가 섹션 (칩 + 지원국 수 + 출처 링크 + 기준일)', imgSheet.includes('사용 가능 국가') && imgSheet.includes('한국 가능') && imgSheet.includes(`지원국 ${vfeed.regions.openai.count}개국`) && regHrefs.includes(vfeed.regions.openai.sourceUrl) && imgSheet.includes(vfeed.regions.openai.verifiedAt) && imgSheet.includes('접속 위치 기준 아님'), JSON.stringify(regHrefs));
    const flagState0 = await pv.evaluate(() => ({ total: document.querySelectorAll('#modelSheetBody .flag').length, hidden: document.querySelectorAll('#modelSheetBody .flag.is-extra:not([hidden])').length }));
    check(`지원국 국기 그리드 — 20개 미리보기 + 나머지 숨김 (${flagState0.total}개)`, flagState0.total === vfeed.regions.openai.count && flagState0.hidden === 0);
    await pv.click('#modelSheetBody [data-region-more]');
    const flagState1 = await pv.evaluate(() => ({ shown: document.querySelectorAll('#modelSheetBody .flag:not([hidden])').length, label: document.querySelector('#modelSheetBody [data-region-more]').textContent.trim() }));
    check(`«전체 보기» → 전국 표시 (${flagState1.shown}개 · ${flagState1.label})`, flagState1.shown === vfeed.regions.openai.count && flagState1.label === '접기');
    await pv.keyboard.press('Escape');
    await pv.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 });
    // 그림 편집 · 가성비 칩
    await pv.click('#rankChips [data-rank-chip="edit"]');
    const editFirst = (await pv.locator('#rankList .rank-row').first().locator('.rank-name').textContent()).trim();
    check(`그림 편집 1위 = ${vImg.edit[0].name} (${editFirst})`, editFirst === vImg.edit[0].name);
    await pv.click('#rankChips [data-rank-chip="value"]');
    const valText = (await pv.locator('#rankList .rank-row').first().textContent()).replace(/\s+/g, ' ');
    const cheapest = [...vImg.models].filter((m) => m.priceUsd > 0 && m.elo != null).sort((a, b) => (a.priceUsd - b.priceUsd) || (b.elo - a.elo))[0];
    check(`그림 가성비 1위 = ${cheapest.name} · 그림 1장 약 ${Math.round(cheapest.priceUsd * vfeed.meta.fx.usdKrw / 10) * 10}원`, valText.includes(cheapest.name) && /그림 1장 약 [\d,]+원/.test(valText), valText.slice(0, 120));
    await pv.click('#rankChips [data-rank-chip="all"]');
    await scanTypography(pv, 'v0.3 그림');
    check('그림 탭 — 가로 넘침 없음 (390)', await pv.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // ── 영상 ──
    await pv.click('#catBar [data-set-cat="video"]');
    await pv.waitForFunction(() => document.querySelector('#rankList .rank-row')?.dataset.mediaId?.startsWith('vid-'), null, { timeout: 3000 });
    check('영상 탭 — 상단 1+2 (성능·가성비·이미지→영상 1등)', (await pv.locator('#top3 .top-label').allTextContents()).join('|') === '성능 1등|가성비 1등|이미지→영상 1등', (await pv.locator('#top3 .top-label').allTextContents()).join('|'));
    const vidRow = (await pv.locator('#rankList .rank-row').first().textContent()).replace(/\s+/g, ' ');
    check(`영상 1위 = ${vVid.models[0].name} · 영상 5초 약 ○원 · 기준 해상도 ${vVid.models[0].priceBasis}`, vidRow.includes(vVid.models[0].name) && /영상 5초 약 [\d,]+원/.test(vidRow) && vidRow.includes(`${vVid.models[0].priceBasis} 기준`), vidRow.slice(0, 160));
    check('공식 지원국 미확인 모델 → «공식 확인 필요» 칩 (KlingAI)', (await pv.locator('#rankList .rank-row').first().locator('.region-chip').textContent()).trim() === '공식 확인 필요');
    const vidRow3 = (await pv.locator('#rankList .rank-row').nth(2).textContent()).replace(/\s+/g, ' ');
    check('해상도 미표기 모델은 정직하게 «해상도 미표기»', vVid.models[2].priceBasis ? vidRow3.includes(`${vVid.models[2].priceBasis} 기준`) : vidRow3.includes('해상도 미표기'), vidRow3.slice(0, 160));
    const vidChips = (await pv.locator('#rankChips .chip').allTextContents()).map((x) => x.trim());
    check(`영상 칩 = 전체·이미지→영상·편집·가성비 (${vidChips.join(' / ')})`, vidChips.join('|') === '전체|이미지→영상|편집|가성비');
    await pv.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pv.waitForTimeout(350);
    await pv.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v03_video_kr_390.png') });
    console.log('  📸 downloads/oneulai_v03_video_kr_390.png');
    await pv.locator('#rankList .rank-row').first().locator('.rank-open').click();
    await pv.waitForSelector('#modelSheet.is-open .sheet');
    const vidSheet = await pv.textContent('#modelSheetBody');
    check('영상 상세 — 5초·10초·해상도별 Gateway 티어·오디오·길이', vidSheet.includes('영상 5초') && vidSheet.includes('영상 10초') && vidSheet.includes('1080p 기준') && vidSheet.includes('480p') && vidSheet.includes('오디오 동반') && vidSheet.includes('길이'));
    await pv.keyboard.press('Escape');
    await pv.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 });
    await pv.click('#rankChips [data-rank-chip="i2v"]');
    const i2vFirst = (await pv.locator('#rankList .rank-row').first().locator('.rank-name').textContent()).trim();
    check(`이미지→영상 1위 = ${vVid.i2v[0].name} (${i2vFirst})`, i2vFirst === vVid.i2v[0].name);
    await pv.click('#rankChips [data-rank-chip="all"]');

    // ── 비서 ──
    await pv.click('#catBar [data-set-cat="assistant"]');
    await pv.waitForFunction(() => document.querySelector('#rankList .rank-row')?.dataset.assistantId === 'chatgpt', null, { timeout: 3000 });
    const asHero = (await pv.locator('#top3 .assist-hero').textContent()).replace(/\s+/g, ' ');
    check(`비서 — Elo 대신 «무료로 시작» 카드 (${asHero.slice(0, 50)})`, asHero.includes('무료로 시작') && asHero.includes('무료 플랜'));
    const critCount = await pv.locator('#top3 .crit-chip').count();
    check(`비서 기준 칩 5개 (어디서·메일·일정·무료 범위·월 시작가·한국어) — ${critCount}`, critCount === 5 && (await pv.locator('#top3 .crit-chips').textContent()).includes('메일·일정 처리'));
    const asChips = (await pv.locator('#rankChips .chip').allTextContents()).map((x) => x.trim());
    check(`비서 칩 = 전체·무료로 시작·메일·일정 연동·한국어 (${asChips.join(' / ')})`, asChips.join('|') === '전체|무료로 시작|메일·일정 연동|한국어');
    check(`비서 목록 = ${vAs.length}개 서비스`, (await pv.locator('#rankList .rank-row').count()) === vAs.length);
    const asRows = await pv.locator('#rankList .rank-row').allTextContents();
    check('비서 행 — ChatGPT 한국 가능 · 메일·일정 유료 · 무료로 시작 · 월 $8', asRows[0].includes('ChatGPT') && asRows[0].includes('한국 가능') && asRows[0].includes('메일·일정: 유료') && asRows[0].includes('무료로 시작') && asRows[0].includes('$8'), asRows[0].replace(/\s+/g, ' ').slice(0, 140));
    check('비서 행 — Claude 메일·일정 된다', asRows[1].includes('Claude') && asRows[1].includes('한국 가능') && asRows[1].includes('메일·일정: 된다'), asRows[1].replace(/\s+/g, ' ').slice(0, 140));
    check('비서 행 — Google Gemini 글로벌', asRows[2].includes('Google Gemini') && asRows[2].includes('글로벌'), asRows[2].replace(/\s+/g, ' ').slice(0, 140));
    check('비서 행 — 미확인 서비스는 «공식 확인 필요»', asRows.some((t) => t.includes('Perplexity') && t.includes('공식 확인 필요')));
    check('비서 — 점수·Elo 없음 (날조 0)', !(await pv.textContent('#rankList')).match(/Elo \d|\d+점/));
    await pv.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pv.waitForTimeout(350);
    await pv.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v03_assistant_kr_390.png') });
    console.log('  📸 downloads/oneulai_v03_assistant_kr_390.png');
    await pv.locator('#rankList .rank-row').first().locator('.rank-open').click();
    await pv.waitForSelector('#modelSheet.is-open .sheet');
    const asSheet = await pv.textContent('#modelSheetBody');
    check('비서 상세 — 월 시작가 $8 · 원화 환산 참고 · 출처·확인일', asSheet.includes('$8') && /약 [\d,]+원/.test(asSheet) && asSheet.includes('chatgpt.com/pricing') === false && (await pv.locator('#modelSheetBody .src-links a').count()) >= 2);
    const asSheetLinks = await pv.locator('#modelSheetBody .src-links a').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    check('비서 상세 — 공식 출처 링크 (요금·메일 연결) + 확인일', asSheetLinks.includes('https://chatgpt.com/pricing/') && asSheet.includes('2026-12-27') && asSheet.includes('비교 기준'), JSON.stringify(asSheetLinks));
    check('비서 상세 — 사용 가능 국가 섹션 + 국기 그리드 20개+', asSheet.includes('사용 가능 국가') && asSheet.includes('한국 가능') && (await pv.locator('#modelSheetBody .flag').count()) === vfeed.regions.openai.count);
    await pv.keyboard.press('Escape');
    await pv.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 });
    await scanTypography(pv, 'v0.3 비서');
    check('비서 탭 — 가로 넘침 없음 (390)', await pv.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // ── 더보기 시트 → 음성·더빙 1클릭 ──
    await pv.click('#catMoreBtn');
    await pv.waitForSelector('#catSheet.is-open .sheet');
    const catSheetLabels = (await pv.locator('#catSheet .lang-row-name').allTextContents()).map((x) => x.trim());
    check(`더보기 시트 = 5개 카테고리 (${catSheetLabels.join(' / ')})`, catSheetLabels.join('|') === '글|그림|영상|음성·더빙|비서');
    await pv.click('#catSheet [data-set-cat="voice"]');
    await pv.waitForFunction(() => document.getElementById('catSheet').hidden === true, null, { timeout: 2500 });
    await pv.waitForFunction(() => document.querySelector('#rankList .rank-row')?.dataset.mediaId?.startsWith('vo-'), null, { timeout: 3000 });
    const moreChip = (await pv.locator('#catBar .cat-more').textContent()).trim();
    check(`음성·더빙 선택 → 더보기 칩이 «음성» + 활성 (#007AFF) (${moreChip})`, moreChip === '음성' && (await pv.locator('#catBar .cat-more').evaluate((b) => b.classList.contains('is-on') && getComputedStyle(b).backgroundColor === 'rgb(0, 122, 255)')));
    check('음성·더빙 — 상단 가성비·무료 1등 2칸', (await pv.locator('#top3 .top-box').count()) === 2 && (await pv.locator('#top3 .top-label').allTextContents()).join('|') === '가성비 1등|무료 1등');
    check(`음성·더빙 목록 = ${vVoice.models.length}개`, (await pv.locator('#rankList .rank-row').count()) === vVoice.models.length);
    const voiceRow3 = (await pv.locator('#rankList .rank-row').nth(2).textContent()).replace(/\s+/g, ' ');
    check('음성 행 — 더빙 1분(약 300자) ○원 + 1,000자 약 ○원', /더빙 1분\(약 300자\) 약 [\d.,]+원/.test(voiceRow3) && /1,000자 약 [\d.,]+원/.test(voiceRow3), voiceRow3.slice(0, 160));
    const voiceFreeRow = (await pv.locator('#rankList .rank-row').first().textContent()).replace(/\s+/g, ' ');
    check('음성 무료 1등 = 가격표 $0 (무료)', voiceFreeRow.includes('무료') && voiceFreeRow.includes('$0'));
    await pv.locator('#rankList .rank-row').nth(2).locator('.rank-open').click();
    await pv.waitForSelector('#modelSheet.is-open .sheet');
    const voiceSheet = await pv.textContent('#modelSheetBody');
    check('음성 상세 — 1,000자·1분(약 300자)·자당 단가·모델 ID', voiceSheet.includes('1,000자') && voiceSheet.includes('더빙 1분(약 300자)') && voiceSheet.includes('자당 단가') && voiceSheet.includes('Vercel AI Gateway'));
    await pv.keyboard.press('Escape');
    await pv.waitForFunction(() => document.getElementById('modelSheet').hidden === true, null, { timeout: 2500 });
    await scanTypography(pv, 'v0.3 음성');
    check('음성 탭 — 가로 넘침 없음 (390)', await pv.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // ── 오늘 탭 연계 ──
    await pv.click('#tab-today');
    await pv.waitForSelector('#panel-today:not([hidden])');
    const todayVoice = await pv.evaluate(() => ({ catHidden: document.getElementById('catToday').hidden, textHidden: document.getElementById('todayText').hidden, text: document.getElementById('catToday').textContent.replace(/\s+/g, ' ').slice(0, 120), barVisible: !document.getElementById('catBar').hidden }));
    check('오늘 탭 연계 — 음성·더빙 픽 카드 표시 · 글 콘텐츠 숨김', todayVoice.catHidden === false && todayVoice.textHidden === true && todayVoice.text.includes('오늘의 음성·더빙 픽'), JSON.stringify(todayVoice));
    await pv.click('#catBar [data-set-cat="image"]');
    await pv.waitForFunction(() => document.getElementById('catToday').textContent.includes('오늘의 그림 픽'), null, { timeout: 3000 });
    check('오늘 탭 연계 — 그림 선택 시 «오늘의 그림 픽» 갱신', (await pv.textContent('#catToday')).includes('오늘의 그림 픽'));
    await pv.click('#catBar [data-set-cat="text"]');
    const todayText = await pv.evaluate(() => ({ catHidden: document.getElementById('catToday').hidden, textHidden: document.getElementById('todayText').hidden, pick: document.getElementById('pickCard').getBoundingClientRect().height }));
    check('오늘 탭 연계 — 글 선택 시 기존 오늘 화면 복귀', todayText.catHidden === true && todayText.textHidden === false && todayText.pick > 100, JSON.stringify(todayText));
    allErrors.push(['V', V.errors]);

    // ── V2. 음성·더빙 영문 · 다크 스크린샷 ──
    const V2 = await newPage(browser, base, { query: '/?lang=en&theme=dark&tab=rankings&cat=voice', colorScheme: 'dark' });
    const pv2 = V2.page;
    const catEn = (await pv2.locator('#catBar .cat-chip').allTextContents()).map((x) => x.trim());
    check(`EN 스위처 = Text·Image·Video·Assist·Voice (${catEn.join(' / ')})`, catEn.join('|') === 'Text|Image|Video|Assist|Voice');
    const voiceEnRow = (await pv2.locator('#rankList .rank-row').nth(2).textContent()).replace(/\s+/g, ' ');
    check('EN 음성 행 — ~$/min (≈300 chars) · ~$/1k', /~\$[\d.]+ \/ min \(≈300 chars\)/.test(voiceEnRow) && /~\$[\d.]+\/1k/.test(voiceEnRow), voiceEnRow.slice(0, 160));
    check('EN 음성 — 원화 없음 · USD (추측 환율 없음)', !/원/.test(await pv2.textContent('#panel-rankings')));
    check('다크 테마 — 배경 #000000', await pv2.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)'));
    await pv2.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pv2.waitForTimeout(350);
    await pv2.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v03_tts_en_dark_390.png') });
    console.log('  📸 downloads/oneulai_v03_tts_en_dark_390.png');
    await scanTypography(pv2, 'v0.3 음성 EN dark');
    allErrors.push(['V2', V2.errors]);
    await V2.ctx.close();
    await V.ctx.close();

    /* ───────────── D. 4개 언어 전환 (ko→en→ja→zh→en) + 다크 ───────────── */
    console.log('\n[D] 4개 언어 전환(지구본 시트) · 다크 테마 (390)');
    await pa.click('#tab-today');
    await pa.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

    // 언어 시트 열기
    await pa.click('#langBtn');
    await pa.waitForSelector('#langSheet.is-open .sheet');
    check('지구본 → 언어 시트 열림 · 4개 언어 행', (await pa.locator('#langSheet .lang-row').count()) === 4);
    const langNames = await pa.locator('#langSheet .lang-row-name').allTextContents();
    check(`언어 행 = 한국어·English·日本語·中文 (${langNames.join(' / ')})`, langNames.join('|') === '한국어|English|日本語|中文');
    check('언어 행 터치 ≥ 44px', await pa.locator('#langSheet .lang-row').evaluateAll((els) => els.every((b) => b.getBoundingClientRect().height >= 44)));
    await pa.click('#langSheet [data-set-lang="en"]');
    await pa.waitForFunction(() => document.getElementById('langSheet').hidden === true, null, { timeout: 2500 });
    await pa.waitForFunction(() => document.getElementById('brandName').textContent.trim() === 'OneulAI', null, { timeout: 3000 });
    check('EN — 브랜드 = OneulAI', (await pa.textContent('#brandName')).trim() === 'OneulAI');
    check('EN — title = OneulAI', (await pa.title()).startsWith('OneulAI'));
    check('EN — html lang=en', await pa.evaluate(() => document.documentElement.lang === 'en' && document.documentElement.dataset.lang === 'en'));
    check('EN — 픽 제목 = 피드 문장', (await pa.textContent('#pickTitle')).trim() === feed.pick.changed.en);
    check('EN — 픽 프롬프트 = 피드 문장', (await pa.textContent('#pickPromptText')).trim() === feed.pick.prompt.en);
    const statEn = await pa.textContent('#statLine');
    const statEnClip = await pa.evaluate(() => { const s = document.getElementById('statLine'); return { sw: s.scrollWidth, cw: s.clientWidth, sp: s.getBoundingClientRect().width, pw: s.parentElement.getBoundingClientRect().width }; });
    check(`EN — "496 models" 전체 표시 (${statEn}) · 잘림 없음`, statEn.includes(`${feed.meta.counts.models} models`) && statEnClip.sw <= statEnClip.cw + 1 && statEnClip.sp <= statEnClip.pw + 1, JSON.stringify(statEnClip));
    const tabsEn = [await pa.textContent('#tabLabel-today'), await pa.textContent('#tabLabel-rankings'), await pa.textContent('#tabLabel-free'), await pa.textContent('#tabLabel-saved')];
    check(`EN — 탭 라벨 (${tabsEn.join(' / ')})`, tabsEn.join('|') === 'Today|Rankings|Prices|Saved');
    check('EN — 픽 이유 = 점수 · USD/10k chars · 책', /65 pts · ~\$0\.\d+ \/ 10k chars · ~10 novels/.test(await pa.textContent('#pickReason')), await pa.textContent('#pickReason'));
    await pa.click('#tab-rankings');
    const chipsEn = await pa.locator('#rankChips .chip').allTextContents();
    check(`EN — 칩 = All·Writing·Coding·Best Value·Free (${chipsEn.join(' / ')})`, chipsEn.join('|') === 'All|Writing|Coding|Best Value|Free');
    check('EN — 가격 표기 ~$ / 10k chars', /\/ 10k chars|~?\$\d/.test(await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent()), await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent());
    const topEn = (await pa.locator('#top3 .top-box').first().textContent()).replace(/\s+/g, ' ');
    check('EN — 상단 1등 지표 (pts · USD/10k chars)', /65 pts · ~\$\d/.test(topEn), topEn);
    const freeEn = await pa.evaluate(() => fetch('./data/feed.json').then((r) => r.json()).then(() => null));
    await pa.click('#tab-today');

    // JA
    await switchLang(pa, 'ja');
    await pa.waitForFunction(() => document.documentElement.lang === 'ja', null, { timeout: 3000 });
    // 스크린샷 정리를 위해 A 단계에서 저장한 이슈 북마크를 해제(저장함 점 제거) + 토스트가 사라질 때까지 대기
    if (await pa.locator('#issueList [data-save-issue].is-on').count()) {
      await pa.locator('#issueList [data-save-issue].is-on').first().click();
      await pa.waitForTimeout(2300);
    }
    check('JA — 브랜드 = OneulAI · html lang=ja', (await pa.textContent('#brandName')).trim() === 'OneulAI' && await pa.evaluate(() => document.documentElement.dataset.lang === 'ja'));
    check('JA — 픽 제목 (ja 문장)', (await pa.textContent('#pickTitle')).trim().includes('今週登場したClaude Opus 5.6'), await pa.textContent('#pickTitle'));
    check('JA — 픽 프롬프트 = 日本語 프롬프트', (await pa.textContent('#pickPromptText')).includes('メールの下書き') && !/[\uac00-\ud7af]/.test(await pa.textContent('#pickPromptText')));
    check('JA — 픽 프롬프트 라벨 日本語', (await pa.textContent('#pickPromptLabel')).includes('すぐ使えるプロンプト'));
    const tabsJa = [await pa.textContent('#tabLabel-today'), await pa.textContent('#tabLabel-rankings'), await pa.textContent('#tabLabel-free'), await pa.textContent('#tabLabel-saved')];
    check(`JA — 탭 라벨 (${tabsJa.join(' / ')})`, tabsJa.join('|') === '今日|ランキング|無料・価格|保存済み');
    const statJa = await pa.textContent('#statLine');
    check(`JA — 상태줄 (${statJa})`, statJa.includes(`モデル ${feed.meta.counts.models}件`));
    const pickJa = await pa.locator('#pickCard').boundingBox();
    check(`JA — 픽 카드 높이 ≤ 380px (${Math.round(pickJa.height)}px)`, pickJa.height <= 380, String(pickJa.height));
    await pa.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
    await pa.waitForTimeout(300);
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v02_today_ja_390.png') });
    console.log('  📸 downloads/oneulai_v02_today_ja_390.png');
    const tipJaTitle = await pa.locator('.tip-card .tip-title').first().textContent();
    check(`JA — AI 꿀팁 제목 日本語 (${tipJaTitle})`, /[\u3040-\u30ff]/.test(tipJaTitle) && !/[\uac00-\ud7af]/.test(tipJaTitle));
    await pa.click('#tab-rankings');
    check('JA — 가격 표기 1万字 · USD (추측 환율 없음)', /\/ 1万字/.test(await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent()) && !/원/.test(await pa.locator('#rankList .rank-row').first().textContent()), await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent());
    await pa.click('#tab-today');

    // ZH
    await switchLang(pa, 'zh');
    await pa.waitForFunction(() => document.documentElement.lang === 'zh-CN', null, { timeout: 3000 });
    check('ZH — html lang=zh-CN · data-lang=zh', await pa.evaluate(() => document.documentElement.lang === 'zh-CN' && document.documentElement.dataset.lang === 'zh'));
    check('ZH — 픽 제목 (중문 문장)', (await pa.textContent('#pickTitle')).trim().includes('本周新发布的Claude Opus 5.6'), await pa.textContent('#pickTitle'));
    check('ZH — 픽 프롬프트 = 中文 프롬프트', (await pa.textContent('#pickPromptText')).includes('邮件草稿') && !/[\uac00-\ud7af\u3040-\u30ff]/.test(await pa.textContent('#pickPromptText')));
    const tabsZh = [await pa.textContent('#tabLabel-today'), await pa.textContent('#tabLabel-rankings'), await pa.textContent('#tabLabel-free'), await pa.textContent('#tabLabel-saved')];
    check(`ZH — 탭 라벨 (${tabsZh.join(' / ')})`, tabsZh.join('|') === '今日|排名|免费·价格|收藏');
    const statZh = await pa.textContent('#statLine');
    check(`ZH — 상태줄 (${statZh})`, statZh.includes(`模型 ${feed.meta.counts.models} 个`));
    check('ZH — 픽 이유 约 $ · 1万字', /约 \$|~?\$/.test(await pa.textContent('#pickReason')) && (await pa.textContent('#pickReason')).includes('1万字'), await pa.textContent('#pickReason'));
    await pa.click('#tab-rankings');
    check('ZH — 가격 표기 1万字 · 约 $', /约 \$[\d.]+ \/ 1万字/.test(await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent()), await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent());
    await pa.click('#tab-today');

    // EN + 설정 시트(4개 언어 · 새로고침 행) + 다크
    await switchLang(pa, 'en');
    await pa.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 3000 });
    await pa.click('#settingsBtn');
    await pa.waitForSelector('#settingsSheet.is-open .sheet');
    check('설정 시트 열림 (Settings)', (await pa.textContent('#settingsSheetTitle')).trim() === 'Settings');
    check('설정 시트 — 언어 4개 버튼 (한국어·English·日本語·中文)', (await pa.locator('#settingsSheet [data-set-lang]').count()) === 4 && (await pa.locator('#settingsSheet .seg-4 button').allTextContents()).join('|') === '한국어|English|日本語|中文');
    check('설정 시트 — 새로고침 행 (헤더에서 이동) · 터치 ≥ 44px', await pa.locator('#setRefresh').evaluate((b) => { const r = b.getBoundingClientRect(); return r.width >= 200 && r.height >= 44; }));
    await pa.click('#setRefresh');
    await pa.waitForSelector('#toast.is-on', { timeout: 3000 });
    check('새로고침 행 → 토스트 "Updated with the latest"', (await pa.textContent('#toast')).includes('Updated with the latest'), await pa.textContent('#toast'));
    await pa.waitForTimeout(2300);   // 토스트가 사라진 뒤 스크린샷
    await pa.click('[data-set-theme="dark"]');
    await pa.keyboard.press('Escape');
    await pa.waitForFunction(() => document.getElementById('settingsSheet').hidden === true, null, { timeout: 2500 });
    check('다크 테마 적용', await pa.evaluate(() => document.documentElement.dataset.theme === 'dark' && document.documentElement.style.colorScheme === 'dark'));
    const bgDark = await pa.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(`다크 배경색 (#000000 = rgb(0, 0, 0)) → ${bgDark}`, bgDark === 'rgb(0, 0, 0)');
    const cardDark = await pa.evaluate(() => getComputedStyle(document.querySelector('#pickCard')).backgroundColor);
    check(`다크 카드색 (#1C1C1E = rgb(28, 28, 30)) → ${cardDark}`, cardDark === 'rgb(28, 28, 30)');
    await contrastCheck(pa, 'dark', [['--sub', '--card'], ['--sub', '--bg'], ['--sub', '--card-2'], ['--mute', '--card'], ['--accent-text', '--card'], ['--text', '--card']]);
    await scanTypography(pa, 'dark');
    await pa.evaluate(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.activeElement && document.activeElement.blur(); });
    await pa.waitForTimeout(320);
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v02_today_en_dark_390.png') });
    console.log('  📸 downloads/oneulai_v02_today_en_dark_390.png');

    // 설정 시트에서 한국어로 되돌리기 + 라이트 복귀
    await pa.click('#settingsBtn');
    await pa.waitForSelector('#settingsSheet.is-open .sheet');
    await pa.click('#settingsSheet [data-set-lang="ko"]');
    await pa.waitForFunction(() => document.getElementById('brandName').textContent.trim() === '오늘의AI', null, { timeout: 3000 });
    check('설정 시트 언어 버튼 → 한국어 전환', (await pa.textContent('#pickTitle')).trim() === feed.pick.changed.ko);
    await pa.click('[data-set-theme="light"]');
    await pa.keyboard.press('Escape');
    await pa.waitForFunction(() => document.getElementById('settingsSheet').hidden === true, null, { timeout: 2500 });
    check('라이트 복귀', await pa.evaluate(() => document.documentElement.dataset.theme === 'light'));

    allErrors.push(['A~D', A.errors]);
    await A.ctx.close();

    /* ───────────── E. 와이드 780px ───────────── */
    console.log('\n[E] 와이드 780px');
    const E = await newPage(browser, base, { viewport: { width: 780, height: 900 }, dsf: 1, query: '/?lang=ko&theme=light&tab=rankings' });
    const pe = E.page;
    check('와이드 — 순위 탭 딥링크', await pe.locator('#panel-rankings').evaluate((p) => p.hidden === false));
    const gridCols = await pe.locator('#rankList').evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
    check(`와이드 — 순위 리스트 2열 (${gridCols}열)`, gridCols === 2);
    const appW = await pe.locator('#app').evaluate((n) => n.getBoundingClientRect().width);
    check(`와이드 — 앱 폭 780 (${Math.round(appW)})`, Math.abs(appW - 780) <= 1);
    check('와이드 — 가로 넘침 없음', await pe.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const topWide = await pe.locator('#top3 .top-box[data-box="overall"]').boundingBox();
    check(`와이드 — 상단 1등은 전폭 유지 (${Math.round(topWide.width)}px)`, topWide.width >= 700);
    await pe.click('#tab-today');
    const tipCols = await pe.locator('#tipsList').evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
    check(`와이드 — 꿀팁 그리드 3열 (${tipCols}열)`, tipCols === 3);
    const issueCols = await pe.locator('#issueList').evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
    check(`와이드 — 이슈 2열 (${issueCols}열)`, issueCols === 2);
    await pe.screenshot({ path: path.join(EXTRA_DIR, 'wide_780_today_v02.png') });
    allErrors.push(['E', E.errors]);
    await E.ctx.close();

    /* ───────────── F. 200% 큰 글자 — 독 안전 (html.font-x2) ───────────── */
    console.log('\n[F] 200% 큰 글자 — 하단 독 안전');
    const F = await newPage(browser, base, { viewport: { width: 390, height: 844 }, dsf: 1, query: '/?lang=ko&theme=light' });
    const pf = F.page;
    await pf.evaluate(() => { document.documentElement.style.fontSize = '30px'; window.dispatchEvent(new Event('resize')); });
    await pf.waitForTimeout(150);
    check('200% 글자 → html.font-x2', await pf.evaluate(() => document.documentElement.classList.contains('font-x2')));
    const labelsDisplay = await pf.locator('#tab-today .tab-label').evaluate((n) => getComputedStyle(n).display);
    check('font-x2 — 독 라벨 시각적 숨김', labelsDisplay === 'none');
    const dock = await pf.locator('#tabbar').boundingBox();
    check(`font-x2 — 독 화면 안 (x ${Math.round(dock.x)}~${Math.round(dock.x + dock.width)} / 390, 높이 ${Math.round(dock.height)})`, dock.x >= 0 && dock.x + dock.width <= 390.5 && dock.height <= 72);
    const tabRects = await pf.locator('#tabbar .tab').evaluateAll((els) => els.map((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, r: r.right }; }));
    check('font-x2 — 탭 4개 모두 터치 크기 유지', tabRects.length === 4 && tabRects.every((r) => r.w >= 40 && r.h >= 44 && r.l >= 0 && r.r <= 390.5), JSON.stringify(tabRects));
    const ariaOk = await pf.locator('#tabbar .tab').evaluateAll((els) => els.every((b) => (b.getAttribute('aria-label') || '').length > 0));
    check('font-x2 — 탭 aria-label 유지', ariaOk);
    check('font-x2 — 가로 넘침 없음', await pf.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await pf.locator('#tab-rankings').click();
    check('font-x2 — 아이콘 독으로 탭 이동 동작', await pf.locator('#panel-rankings').evaluate((p) => p.hidden === false));
    await pf.screenshot({ path: path.join(EXTRA_DIR, 'font_200pct_dock_v02.png') });
    // 글씨 크기 설정 '크게'
    await pf.locator('#tab-today').click();
    await pf.locator('#settingsBtn').click();
    await pf.waitForSelector('#settingsSheet.is-open .sheet');
    await pf.click('[data-set-fs="large"]');
    await pf.keyboard.press('Escape');
    await pf.waitForFunction(() => document.getElementById('settingsSheet').hidden === true, null, { timeout: 2500 });
    check('글씨 크기 "크게" → html[data-fs=large]', await pf.evaluate(() => document.documentElement.dataset.fs === 'large' && parseFloat(getComputedStyle(document.documentElement).fontSize) > 16));
    check('글씨 크게 — 가로 넘침 없음', await pf.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    allErrors.push(['F', F.errors]);
    await F.ctx.close();

    /* ───────────── H. 언어 자동 감지 · 딥링크 · localStorage · reduced-motion ───────────── */
    console.log('\n[H] 언어 자동 감지 · 딥링크 · 저장 · 모션 최소화');
    const H1 = await newPage(browser, base, { locale: 'ja-JP', query: '/' });
    const ph1 = H1.page;
    check('navigator.language=ja-JP → 자동 ja', await ph1.evaluate(() => document.documentElement.lang === 'ja' && document.documentElement.dataset.lang === 'ja'));
    check('자동 감지 ja — 픽 제목 日本語', (await ph1.textContent('#pickTitle')).includes('今週登場したClaude Opus 5.6'), await ph1.textContent('#pickTitle'));
    await ph1.goto(base + '/?lang=zh', { waitUntil: 'domcontentloaded' });
    await ph1.waitForFunction(() => document.querySelector('#pickTitle')?.textContent.trim().length > 3, null, { timeout: 15000 });
    check('딥링크 ?lang=zh → 中文', await ph1.evaluate(() => document.documentElement.lang === 'zh-CN' && document.documentElement.dataset.lang === 'zh'));
    await ph1.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await ph1.waitForFunction(() => document.querySelector('#pickTitle')?.textContent.trim().length > 3, null, { timeout: 15000 });
    check('localStorage 저장 — 쿼리 없이 재방문해도 zh 유지', await ph1.evaluate(() => document.documentElement.lang === 'zh-CN'));
    allErrors.push(['H1', H1.errors]);
    await H1.ctx.close();

    const H2 = await newPage(browser, base, { locale: 'en-US', query: '/' });
    check('navigator.language=en-US → 자동 en', await H2.page.evaluate(() => document.documentElement.lang === 'en' && document.getElementById('brandName').textContent.trim() === 'OneulAI'));
    allErrors.push(['H2', H2.errors]);
    await H2.ctx.close();

    const HR = await newPage(browser, base, { query: '/?lang=ko&theme=light', reducedMotion: 'reduce' });
    const motion = await HR.page.evaluate(() => {
      const d = (sel) => getComputedStyle(document.querySelector(sel)).animationDuration;
      const s = (sel) => getComputedStyle(document.querySelector(sel)).transitionDuration;
      return { pick: d('#pickCard'), panel: d('#panel-today'), chip: s('.chip') };
    });
    const fast = (v) => v.split(',').every((x) => (x.trim().endsWith('ms') ? parseFloat(x) < 10 : parseFloat(x) < 0.01));
    check(`reduced-motion — 애니/전환 사실상 0 (${motion.pick} / ${motion.panel} / ${motion.chip})`, fast(motion.pick) && fast(motion.panel) && fast(motion.chip));
    allErrors.push(['HR', HR.errors]);
    await HR.ctx.close();

    const HM = await newPage(browser, base, { query: '/?lang=ko&theme=light' });
    const motionNormal = await HM.page.evaluate(() => { const c = getComputedStyle(document.querySelector('#pickCard')); const p = getComputedStyle(document.querySelector('#panel-today')); const b = getComputedStyle(document.querySelector('#pickOpenBtn')); return { pickDur: c.animationDuration, pickIter: c.animationIterationCount, panelDur: p.animationDuration, pressDur: b.transitionDuration }; });
    check(`모션 — 픽 카드 첫 진입 0.4s 1회 (${motionNormal.pickDur} × ${motionNormal.pickIter})`, motionNormal.pickDur === '0.4s' && motionNormal.pickIter === '1');
    check(`모션 — 탭 전환 160ms (${motionNormal.panelDur})`, motionNormal.panelDur === '0.16s');
    check(`모션 — 눌림 100ms (${motionNormal.pressDur})`, /^0\.1s|0\.1s,/.test(motionNormal.pressDur.split(',')[0].trim()), motionNormal.pressDur);
    allErrors.push(['HM', HM.errors]);
    await HM.ctx.close();

    /* ───────────── G. 오류 0 ───────────── */
    console.log('\n[G] 오류 검사');
    for (const [label, errs] of allErrors) {
      check(`${label} — pageerror 0`, errs.page.length === 0, errs.page.slice(0, 3).join(' | '));
      check(`${label} — console error 0`, errs.console.length === 0, errs.console.slice(0, 3).join(' | '));
    }
  } finally {
    await browser.close();
    server.close();
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  console.log(`\n════════ E2E 결과: ${passed}/${results.length} 통과 · 실패 ${failed} ════════`);
  if (failed) {
    for (const r of results.filter((x) => !x.ok)) console.log(`  ✗ ${r.name} — ${r.detail}`);
    process.exit(1);
  }
}

main().catch((e) => { console.error('E2E 실행 오류:', e); process.exit(1); });
