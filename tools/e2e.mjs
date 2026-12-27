#!/usr/bin/env node
// 오늘의AI (OneulAI) E2E — Playwright (Chromium)
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright/index.mjs node tools/e2e.mjs
// 검증: 390px 라이트/다크 · 한↔영 토글 · 3탭(+저장함) 이동 · 픽 프롬프트 복사 · 꿀팁 복사
//       모델 상세 시트 관성 플릭 닫힘 · 복귀/닫힘 중 재드래그(인터럽트) · 와이드 780px · 200% 큰 글자 독
//       pageerror 0 · console error 0 · 스크린샷 3장 (downloads/)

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
    const statClip = await pa.evaluate(() => { const s = document.getElementById('statLine'); const p = s.parentElement; return { sp: s.getBoundingClientRect().width, pw: p.getBoundingClientRect().width, sw: p.scrollWidth, cw: p.clientWidth }; });
    check(`헤더 상태줄 잘림 없음 (${Math.round(statClip.sp)} ≤ ${Math.round(statClip.pw)})`, statClip.sp <= statClip.pw + 1 && statClip.sw <= statClip.cw + 1);
    check('한/영 토글 — 한 활성', await pa.locator('[data-lang-opt="ko"]').evaluate((b) => b.classList.contains('is-on') && b.getAttribute('aria-pressed') === 'true'));
    check('픽 제목 = 피드 문장', (await pa.textContent('#pickTitle')).trim() === feed.pick.changed.ko, await pa.textContent('#pickTitle'));
    const pickBox = await pa.locator('#pickCard').boundingBox();
    check(`픽 카드가 첫 화면 안 (top ${Math.round(pickBox.y)} → bottom ${Math.round(pickBox.y + pickBox.height)} < 844)`, pickBox.y >= 0 && pickBox.y + pickBox.height <= 844);
    check('픽 "바로 쓰기" 링크 = 공식 URL', (await pa.getAttribute('#pickOpenBtn', 'href')) === feed.pick.url);
    check('픽 프롬프트 표시', (await pa.textContent('#pickPromptText')).trim() === feed.pick.prompt.ko);
    const pickText = await pa.textContent('#pickCard');
    check('픽 카드에 원시 $/1M 없이 쉬운 단위 (글 1만 자·권)', pickText.includes('글 1만 자') && pickText.includes('권') && !/per 1M|\$\d+\s*\/\s*1M/.test(pickText), pickText.slice(0, 120));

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

    await pa.waitForTimeout(2200);   // 저장 토스트가 사라진 뒤
    await pa.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pa.waitForTimeout(300);
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v01_today_kr_390.png') });
    console.log('  📸 downloads/oneulai_v01_today_kr_390.png');
    allErrors.push(['A', A.errors]);

    /* ───────────── B. 390px 라이트 · 한글 (순위 + 시트 물리) ───────────── */
    console.log('\n[B] 390px 라이트 · 한글 — 순위 탭 · 모델 상세 시트 물리');
    await pa.click('#tab-rankings');
    await pa.waitForSelector('#panel-rankings:not([hidden])');
    check('순위 탭 — 상단 3칸', (await pa.locator('#top3 .top-box').count()) === 3);
    const topLabels = await pa.locator('#top3 .top-label').allTextContents();
    check(`3칸 라벨 = 성능·가성비·무료 1등 (${topLabels.join(' / ')})`, topLabels.join('|') === '성능 1등|가성비 1등|무료 1등');
    const chipLabels = await pa.locator('#rankChips .chip').allTextContents();
    check(`순위 칩 = 전체·글쓰기·코딩·가성비·공짜 (${chipLabels.join(' / ')})`, chipLabels.join('|') === '전체|글쓰기|코딩|가성비|공짜');
    check('전체 1위 = Claude Opus 5.6', (await pa.locator('#rankList .rank-row').first().locator('.rank-name').textContent()).trim() === 'Claude Opus 5.6');
    check('처음 30개 표시 + 더 보기', (await pa.locator('#rankList .rank-row').count()) === 30 && !(await pa.locator('#rankMore').evaluate((b) => b.hidden)));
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

    // 스크린샷 (순위 탭 · 한글 · 390)
    await pa.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pa.waitForTimeout(300);
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v01_rankings_kr_390.png') });
    console.log('  📸 downloads/oneulai_v01_rankings_kr_390.png');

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
    check('가격 인하 섹션 — 첫 스냅샷 안내', (await pa.textContent('#dropList')).includes('첫 가격 스냅샷'));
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

    /* ───────────── D. 한↔영 토글 + 다크 ───────────── */
    console.log('\n[D] 한↔영 토글 · 다크 테마 (390)');
    await pa.click('#tab-today');
    await pa.click('[data-lang-opt="en"]');
    await pa.waitForFunction(() => document.getElementById('brandName').textContent.trim() === 'OneulAI', null, { timeout: 3000 });
    check('영문 브랜드 = OneulAI', (await pa.textContent('#brandName')).trim() === 'OneulAI');
    check('영문 title = OneulAI', (await pa.title()).startsWith('OneulAI'));
    check('html lang=en', await pa.evaluate(() => document.documentElement.lang === 'en'));
    check('영문 픽 제목', (await pa.textContent('#pickTitle')).trim() === feed.pick.changed.en);
    check('영문 픽 프롬프트', (await pa.textContent('#pickPromptText')).trim() === feed.pick.prompt.en);
    const tabsEn = [await pa.textContent('#tabLabel-today'), await pa.textContent('#tabLabel-rankings'), await pa.textContent('#tabLabel-free'), await pa.textContent('#tabLabel-saved')];
    check(`영문 탭 라벨 (${tabsEn.join(' / ')})`, tabsEn.join('|') === 'Today|Rankings|Free & Prices|Saved');
    await pa.click('#tab-rankings');
    const chipsEn = await pa.locator('#rankChips .chip').allTextContents();
    check(`영문 칩 = All·Writing·Coding·Best Value·Free (${chipsEn.join(' / ')})`, chipsEn.join('|') === 'All|Writing|Coding|Best Value|Free');
    check('영문 가격 표기 ~$ / 10k chars', /\/ 10k chars|~?\$\d/.test(await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent()), await pa.locator('#rankList .rank-row').first().locator('.rank-sub').textContent());

    // 다크 테마 (설정 시트에서)
    await pa.click('#tab-today');
    await pa.click('#settingsBtn');
    await pa.waitForSelector('#settingsSheet.is-open .sheet');
    check('설정 시트 열림', (await pa.textContent('#settingsSheetTitle')).trim() === 'Settings');
    await pa.click('[data-set-theme="dark"]');
    await pa.keyboard.press('Escape');
    await pa.waitForFunction(() => document.getElementById('settingsSheet').hidden === true, null, { timeout: 2500 });
    check('다크 테마 적용', await pa.evaluate(() => document.documentElement.dataset.theme === 'dark' && document.documentElement.style.colorScheme === 'dark'));
    const bgDark = await pa.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(`다크 배경색 (#0B0E16 = rgb(11, 14, 22)) → ${bgDark}`, bgDark === 'rgb(11, 14, 22)');
    await pa.evaluate(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.activeElement && document.activeElement.blur(); });
    await pa.waitForTimeout(320);
    await pa.screenshot({ path: path.join(DOWNLOADS, 'oneulai_v01_today_en_dark_390.png') });
    console.log('  📸 downloads/oneulai_v01_today_en_dark_390.png');
    // 한↔영 되돌리기
    await pa.click('[data-lang-opt="ko"]');
    await pa.waitForFunction(() => document.getElementById('brandName').textContent.trim() === '오늘의AI', null, { timeout: 3000 });
    check('한글로 되돌리기', (await pa.textContent('#pickTitle')).trim() === feed.pick.changed.ko);
    await pa.click('#settingsBtn');
    await pa.waitForSelector('#settingsSheet.is-open .sheet');
    await pa.click('[data-set-theme="light"]');
    await pa.keyboard.press('Escape');
    await pa.waitForFunction(() => document.getElementById('settingsSheet').hidden === true, null, { timeout: 2500 });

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
    await pe.click('#tab-today');
    const tipCols = await pe.locator('#tipsList').evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
    check(`와이드 — 꿀팁 그리드 3열 (${tipCols}열)`, tipCols === 3);
    const issueCols = await pe.locator('#issueList').evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
    check(`와이드 — 이슈 2열 (${issueCols}열)`, issueCols === 2);
    await pe.screenshot({ path: path.join(EXTRA_DIR, 'wide_780_today.png') });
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
    await pf.screenshot({ path: path.join(EXTRA_DIR, 'font_200pct_dock.png') });
    // 글씨 크기 설정 '크게'
    await pf.locator('#tab-today').click();
    await pf.locator('#settingsBtn').click();
    await pf.waitForSelector('#settingsSheet.is-open .sheet');
    await pf.click('[data-set-fs="large"]');
    await pf.keyboard.press('Escape');
    await pf.waitForFunction(() => document.getElementById('settingsSheet').hidden === true, null, { timeout: 2500 });
    check('글씨 크기 "크게" → html[data-fs=large]', await pf.evaluate(() => document.documentElement.dataset.fs === 'large' && parseFloat(getComputedStyle(document.documentElement).fontSize) > 16));
    check('글씨 크게 — 가로 넘침 없음', await pf.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // 리듀스드 모션
    const FR = await newPage(browser, base, { viewport: { width: 390, height: 844 }, dsf: 1, query: '/?lang=ko&theme=light' });
    await FR.ctx.close();
    allErrors.push(['F', F.errors]);
    await F.ctx.close();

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
