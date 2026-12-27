# 오늘의AI (OneulAI) — AI Model Rank & Free Deals

> **로그인 없이 10초, 오늘 쓸 AI 1개와 무료·최저가 변화를 알려 주는 AI 스냅샷.**
> *EN: Your 10-second daily AI snapshot — today's pick, free models and price drops.*

`오늘의탑`(커뮤니티 인기글) · `오늘의쇼핑`(쇼핑몰 랭킹)에 이은 **3호기** — 2026-12-27 **v0.1.0 MVP** → **v0.2.0 리디자인 + 4개 언어** → **v0.3.0 카테고리 확장(그림·영상·비서·음성·더빙) + 국가 사용 가능 표시**.
서버 0원 정적 구조(순수 HTML/CSS/JS, 외부 프레임워크·CDN 0) · 수집은 GitHub Actions 6시간마다 · 결과는 정적 `feed.json`.

- 저장소: <https://github.com/seongjoocho/oneulai>
- 앱(Vercel Root Directory): `app/`
- 첫 실수집(2026-12-27 21:22 KST): **모델 496개** · 벤치마크 보유 290 · 지능지수 보유 77 · 무료 15 · 이슈 14건(뉴스 9·논문 5) · 신모델 6 · 가격 인하 0(첫 스냅샷)

---

## v0.3.0 — 카테고리 확장(글 · 그림 · 영상 · 비서 · 음성·더빙) + 국가 사용 가능 표시

- **카테고리 스위처**: 헤더 아래 한 줄 4칩 **`글 · 그림 · 영상 · 비서`** + **`더보기`** → 시트에서 **`음성·더빙`**(1클릭). 선택 칩만 `#007AFF`/`#0A84FF` 채움 · 오늘·순위 탭 공통, 카테고리는 앱 전체(오늘·순위)에 연계. EN `Text·Image·Video·Assist·Voice`, JA `文章·画像·動画·秘書·音声・吹替`, ZH `文本·图片·视频·助手·语音·配音`.
- **그림** (`feed.categories.image`): Artificial Analysis 텍스트→이미지 87행(Elo·±CI·표본·출시·`$/1k imgs`) + 편집 62행 · LMArena(HF) `text_to_image` 사람 투표 Elo 별칭 매칭 · Vercel AI Gateway 45개(해상도·품질별 `image_dimension_quality_pricing`, AA에 없는 Gateway 단독 모델 13개 포함). 1줄 단위 **`그림 1장 약 ○원`**. 상단 1+2 = 성능 1등(AA Elo) · 가성비 1등(장당 최저) · 편집 1등.
- **영상** (`feed.categories.video`): AA `text-to-video` 45 · `image-to-video` 46 · `video-editing` 17행 + LMArena HF · Gateway 46개(`video_duration_pricing` 초당·해상도·오디오·모드). 1줄 단위 **`영상 5초 약 ○원`** + **해상도 기준**(이름 괄호 또는 Gateway 티어 일치로 확인, 모르면 `해상도 미표기`). 상단 1+2 = 성능 1등 · 가성비 1등(5초 최저) · 이미지→영상 1등.
- **음성·더빙** (`feed.categories.voice`): Gateway speech 33개 중 자당 가격(`speech_input_character_cost`)이 있는 TTS 28개 · **`더빙 1분(약 300자) 약 ○원`** + **`1,000자 약 ○원`** · 무료 1등(S3 Pro $0). 성능 점수 없음(가격 순).
- **개인비서 AI** (`app/data/assistants.json` → `feed.assistants`): 공개 API·랭킹이 없어 **정적 큐레이션**(ChatGPT · Claude · Google Gemini · 피클 · Perplexity · Meta AI · 카나나 · 루튼). `sourceUrl`·`verifiedAt` 필수, 점수·순위 필드 금지. **Elo 대신 「무료로 시작」 카드 + 기준 칩 5개**(어디서 · 메일·일정 처리 · 무료 범위 · 월 시작가 · 한국어) — `된다 / 제한 있음 / 유료 / 공식 확인 필요`로만 표기. 미국 USD 공식 가격 + ECB 환율 환산 참고치.
- **국가 사용 가능 표시**: 카드·행에는 **상태 1칩만** — `🇰🇷 한국 가능` / `🌐 글로벌` / `공식 확인 필요`(회색 · 국기 없음). 상세 시트에만 **국기 그리드(20개 미리보기 + 전체 보기)** · `지원국 ○개국` · 출처 URL · `verifiedAt` · **「공식 지원국 목록 기준 · 접속 위치 기준 아님」**. 공식 확인 3곳: Anthropic(`/legal/supported-regions` 185개국) · OpenAI(help 7947663, 207개국) · Google Gemini(support 13575153, 242개국 · 글로벌). **출처·확인일 누락 또는 30일 경과 → 자동 `공식 확인 필요`** (앱 렌더 시점 + `regionStatus()` 양쪽 같은 규칙) · VPN 우회 안내 없음.
- **수집기**: 위 4개 소스 모두 무료·무키 · 실패한 소스만 직전 feed 값 유지(카테고리별 안전 폴백) · 단위 테스트 37개 · E2E 262개 체크.
- **캐시 버스팅**: `styles.css?v=030` · `app.js?v=030` · 딥링크 `?cat=image|video|voice|assistant|text`.

---

## v0.2.0 — Apple Blue 리디자인 + 4개 언어(ko · en · ja · zh)

- **색**: 보라 그라데이션·글로우 0 → 무채색 캔버스 + 단일 액센트 Apple Blue(`#007AFF` 라이트 / `#0A84FF` 다크) · 다크 배경 `#000000` · 카드 `#1C1C1E` · 앱 아이콘·favicon 재생성(단색 `#007AFF` + 흰 "AI").
- **픽 카드 1겹**(r24 · p20 · 그림자 0 · 내부 박스 0 · 프롬프트 2줄 클램프 · 가격 1회 · 전폭 h52 r14 버튼) → **높이 470px → 377px**.
- **헤더 2버튼**: 언어 지구본(`🌐` → 4개 언어 시트) + 설정 톱니 · 새로고침은 설정 시트 안 행으로 이동 · `#statLine` 말줄임 수정(`496 models` 전체 표시).
- **순위 상단 1+2 비대칭**: 성능 1등 전폭(77px) + 가성비·무료 반반(73px) · 이름 1줄 ellipsis · 지표 한 줄(`65점 · 1만 자 약 128원`).
- **타이포·터치·독·모션**: 12px 미만 0 · 최대 굵기 700 · 터치 44px(`rank-cmp`·`issue-save`·칩·아이콘 버튼 등) · 활성 알약 제거 + 독 위 104px 페이드 스크림 · `.app` 하단 120px · 픽 카드 0.4s 1회 진입 · 탭 160ms 크로스페이드 · 눌림 0.98/100ms · reduced-motion 존중 · 바텀시트 물리 유지.
- **언어 4개**(`ko`·`en`·`ja`·`zh`): `navigator.language` 자동 감지 + `?lang=` 딥링크 + `localStorage` 저장 · 정적 i18n 사전(번역 API 0) · UI 라벨·탭·칩·시트·오류·빈 상태 전부 4개 언어 · 픽 제목·픽 이유·AI 꿀팁 6장(제목·부제·프롬프트 본문) 4개 언어 · 이슈 뉴스·논문 제목만 원문 유지 · 가격은 ko 원(피드 환율) / en·ja·zh USD(추측 환율 없음, 1万字 기준) · ja/zh 글꼴 폴백 추가.
- **캐시 버스팅**: `styles.css?v=020` · `app.js?v=020`.

---

## v0.1.0 — 대중화(비개발자 친화) + 물리 손맛

### 4탭 구조
| 탭 | 내용 |
|---|---|
| **① 오늘** | **「오늘의 AI 픽 1장」** (오늘 바뀐 것 1줄 + 지금 쓸 모델 + 바로 쓰는 생활형 프롬프트 + 복사) → **AI 꿀팁 6장**(원터치 복사) → **AI 이슈**(Hacker News · HF Daily Papers · Lobsters, 필터 전체/뉴스/논문, 북마크) → **무료·가격 변동** |
| **② 순위** | **성능 1등 / 가성비 1등 / 무료 1등** 3칸 → 칩 **전체 · 글쓰기 · 코딩 · 가성비 · 공짜** → 모델 랭킹 리스트(더 보기 30개씩) → ⊕ 로 2~3개 골라 **비교 시트** |
| **③ 무료·가격** | 검색창(`font-size:16px`) · **무료 AI 15개** · **새로 나온 AI** · **가격 인하 diff** · 참고용 안내 + 환율(ECB) |
| **④ 저장함** | 북마크한 모델·이슈 모아 보기 · 전체 비우기 |

### 쉬운 말 우선 (디폴트 화면)
- **가격**: `$4 / $20 per 1M` 대신 → **`글 1만 자 약 128원`**(ko) / **`~$0.03 / 10k chars`**(en).
  글 1만 자 ≈ 8,000토큰(한글) · 2,500토큰(영문) 어림, 환율은 `frankfurter.app(ECB)` 실측값으로 원화 환산.
- **컨텍스트**: `1,000,000 tokens` 대신 → **`장편소설 약 10권`**(1권 ≈ 10만 토큰 어림).
- **점수**: `종합 65점`(Artificial Analysis 지능 지수, 100점 만점) · 코딩은 `1위 · 승률 70%`(Elo 원시값 숨김).
- **원시 수치**(`$/1M 토큰`, Elo, 토큰 수, 벤치마크 지수, 출시일, 모달리티, 모델 ID)는 **모델 상세 시트 하단 「상세 스펙」** 안에만.
- **AI 꿀팁 6장**(한/영 분리 · 원터치 복사): 업무 메일 다듬기 · 회의 3줄 요약 · 여행 일정표 · 자연스럽게 번역 · 긴 문서 핵심 3가지 · 어려운 내용 쉽게 설명.
  오늘의 픽 프롬프트는 이 6장 중 날짜(KST)에 따라 하루 하나씩 돌아간다.
- **이슈 제목·요약은 원문 언어 그대로**(번역 API 0) + 출처 · 기준일 · 원문 링크. 핵심 UI 문구·픽·꿀팁은 같은 데이터의 별도 `ko`/`en` 필드.

### apple-design 물리 손맛
- `pointerdown` 즉시 눌림 `.is-pressing` (click 지연 0 · 8px 이동/스크롤에서 해제)
- 바텀시트 4종(모델 상세 · 비교 · 프롬프트 · 설정): **관성 투영** `project(v, 0.996) = (v/1000)·decel/(1−decel)` + 최근 120ms 속도 표본 → 빠른 플릭(`vy>700px/s`) 또는 `현재 Y + project > 닫힘 임계값(높이 22%·최소 90px)`이면 닫힘
- rAF 1D 스프링 복귀(던진 복귀만 damping 0.9) · 위로 당김 고무줄 `-|dy|^0.7`(최대 64px)
- **닫힘·복귀 애니 도중 재드래그 인터럽트**: `DOMMatrixReadOnly(transform).m42` 현재 Y에서 점프 0 · `setPointerCapture` · 다시 잡으면 열림 상태 복구
- `body.sheet-open` 스크롤 잠금(현재 위치 복원) · `prefers-reduced-motion` 존중(즉시 전환)

### 그 외
- 라이트/다크 자동·수동(설정 시트, `color-scheme`·`theme-color` 동기화) · 글씨 크기 3단(작게/보통/크게)
- **한/영 즉시 토글**(헤더 `한 | EN`) — 번역이 아니라 같은 데이터의 별도 ko/en 문장
- **200% 큰 글자 독 안전**: 시스템 글자 1.8배 이상이면 `html.font-x2` → 독 라벨 숨기고 아이콘만(aria-label 유지)
- 와이드 반응형: 680px+ 780px(2열) · 1024px+ 1120px(3열, 꿀팁 6열)
- 오프라인: `localStorage` 캐시 선렌더 → 원격(feed/main raw 중 최신) → 실패 시 로컬 `./data/feed.json` · 오프라인 배너
- 딥링크: `?tab=today|rankings|free|saved` · `?lang=ko|en` · `?theme=system|light|dark` · `?fs=small|normal|large` (해시 동일)
- PWA manifest · 자체 아이콘(SVG/PNG, 로고 미사용) · Pretendard Variable(OFL)

---

## 데이터 소스 (전부 무료·공개 API, 인증 0)

| 소스 | URL | 용도 | 비고 |
|---|---|---|---|
| **OpenRouter models** | `https://openrouter.ai/api/v1/models` | 모델·가격·컨텍스트·출시일·벤치마크 (핵심 단일 소스) | 496개 · `benchmarks.artificial_analysis` · `design_arena` |
| Hacker News | `hacker-news.firebaseio.com/v0/topstories` → `item/{id}` | 이슈 | top 70건 스캔 → AI 키워드·호스트 필터 → 상위 6건 |
| Hugging Face Daily Papers | `https://huggingface.co/api/daily_papers?limit=20` | 이슈(논문) | `paper.upvotes` 상위 5건 |
| Lobsters | `https://lobste.rs/hottest.json` | 이슈 | 제목·태그·URL 기준 AI 필터 → 상위 3건 |
| USD/KRW 환율 | `https://api.frankfurter.app/latest?from=USD&to=KRW` | 원화 환산(표시용) | ECB 기준환율 · 실패 시 달러만 표시 |
| *(직전 스냅샷)* | `app/data/prev_snapshot.json` | 가격 인하 · 신모델 감지 | 추가 API 호출 0 |
| **Vercel AI Gateway** | `https://ai-gateway.vercel.sh/v1/models` | 그림·영상·음성 모델 · 가격·기능 | 574개(무키) · image 45 · video 46 · speech 33 → TTS 28 |
| **Artificial Analysis 표** | `artificialanalysis.ai/{image,video}/leaderboard/…` | 그림·영상 Elo 순위 + `$/1k imgs`·`$/min` | text-to-image 87 · editing 62 · text-to-video 45 · image-to-video 46 · video-editing 17행 |
| **LMArena (HF)** | `datasets-server.huggingface.co/rows?dataset=lmarena-ai/leaderboard-dataset` | 그림·영상 사람 투표 Elo · 표본 수 | config 5종 `overall` 상위 100행 · text_to_image 90 · text_to_video 53행 |
| **지원국 공식 페이지** | Anthropic `/legal/supported-regions` · OpenAI help 7947663 · Google `support 13575153` | 사용 가능 국가(ISO alpha-2) | 2026-12-27 기준 185 · 207 · 242개국 (한국 포함) · 30일 자동 강등 |
| **개인비서 AI** | `app/data/assistants.json` (정적 큐레이션) | 공식 확인 플랜·가격·기능 | `sourceUrl`·`verifiedAt` 필수 · 점수 없음 |

**제외(실측 근거)**: Reddit 403(데이터센터 IP 차단) · Product Hunt 토큰 필요 · OpenRouter rankings HTML 스크래핑 보류 · Google News RSS(간헐 429) — MVP 미사용.

### 수치 정의 (지어낸 값 0 — 전부 API 응답에서 계산)
| 항목 | 정의 |
|---|---|
| **성능(전체)** | Artificial Analysis `intelligence_index` 내림차순 (0~100) |
| **글쓰기** | Artificial Analysis `multilingual_index` (다국어·언어 지수, 0~100) |
| **코딩** | Design Arena `models / codecategories` Elo → 순위 · 승률 |
| **가성비** | 지능 지수 30 이상 모델의 `지능 지수 ÷ 평균 $/1M` (자체 계산, 1M당 평균 = 입력·출력 평균) |
| **무료** | `prompt == 0 && completion == 0` 이고 요청당(request)·이미지·검색 등 **추가 과금도 0** (요청당 $0.04~0.10인 Lyria 3종은 제외) |
| **신모델** | `created` 7일 이내 ∪ 직전 스냅샷에 없던 모델 |
| **가격 인하** | 직전 스냅샷 대비 입력 또는 출력 1M 단가 1% 이상 하락 |
| 제외 | `(batch)` · `(tee)` · `~latest` 별칭은 성능·코딩·글쓰기·가성비 랭킹에서 제외 (무료 목록의 `:free` 별칭은 포함) |

> "참고용 정보예요. 최종 가격·조건은 각 공식 사이트에서 확인하세요." — 앱 픽 카드·무료·가격 탭·푸터·설정에 표기.
> 출처: `OpenRouter 공개 API · Artificial Analysis · Design Arena · Hacker News · Hugging Face Daily Papers · Lobsters` + 기준일(`meta.dateKst`).

---

## 폴더 구조

```
oneulai/
├─ .github/workflows/collect.yml  6시간마다 수집 → feed 브랜치에만 커밋(→ Vercel 재배포 0)
├─ collector/
│  ├─ collect.mjs                 수집기 (Node 18+ · 의존성 0)
│  ├─ parsers.mjs                 정규화 · 랭킹 · 스냅샷 diff · 픽 · 이슈 필터 · 미디어(그림·영상·음성) 파서 (순수 함수)
│  ├─ regions.mjs                 지원국 파서 · 국가명→ISO alpha-2 매핑 · 30일 자동 강등 규칙
│  ├─ tips.mjs                    생활형 AI 꿀팁 6장 (ko/en 필드 분리)
│  └─ parsers.test.mjs            단위 테스트 37개 — `node --test collector/parsers.test.mjs`
├─ app/                           ← Vercel Root Directory
│  ├─ index.html                  단일 화면 (헤더 · 4탭 · 시트 4종 · 플로팅 독)
│  ├─ css/styles.css              Apple·Toss 미니멀 토큰 · 라이트/다크 · 반응형 · font-x2
│  ├─ js/app.js                   탭/필터/복사/북마크/비교/시트 물리/캐시/딥링크 (외부 라이브러리 0)
│  ├─ data/feed.json              수집 결과 (수집기가 갱신 · categories·assistants·regions 포함)
│  ├─ data/prev_snapshot.json     직전 가격 스냅샷 (다음 수집 diff 용)
│  ├─ data/assistants.json        개인비서 AI 정적 큐레이션 (공식 확인분만 · sourceUrl·verifiedAt)
│  ├─ data/regions.json           지원국 기준값 (3곳 · collector 가 공식 페이지로 매 수집 재확인)
│  ├─ icons/ · favicon.ico        자체 아이콘 (tools/make_icons.py 생성)
│  ├─ fonts/PretendardVariable.woff2  (SIL OFL 1.1)
│  ├─ manifest.json
│  └─ vercel.json                 git.deploymentEnabled.feed = false
├─ tools/
│  ├─ e2e.mjs                     Playwright E2E 262개 체크 + 스크린샷 (v0.3 4장 포함)
│  └─ make_icons.py               아이콘 생성기 (PIL)
└─ README.md
```

## 로컬에서 보기

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory app
# 브라우저: http://127.0.0.1:8765/  (모바일 390×844 권장)
```

## 수집 · 테스트

```bash
node --test collector/parsers.test.mjs        # 단위 테스트 28/28
node collector/collect.mjs                    # app/data/feed.json + prev_snapshot.json 갱신
node collector/collect.mjs --no-snapshot      # 스냅샷 파일은 쓰지 않음
node collector/collect.mjs --out=/tmp/f.json --snapshot=/tmp/s.json
```

E2E (Playwright · Chromium):

```bash
LD_LIBRARY_PATH=<chromium libs> PLAYWRIGHT_PATH=<playwright/index.mjs> node tools/e2e.mjs
# 검증: 390px 라이트/다크 · 한↔영 · 4탭 · 픽/꿀팁 프롬프트 복사 · 시트 관성 플릭·복귀/닫힘 인터럽트
#       와이드 780px · 200% 큰 글자 독 · 가로 넘침 0 · pageerror 0 · console error 0
# 스크린샷 → downloads/oneulai_v01_today_kr_390.png · _rankings_kr_390.png · _today_en_dark_390.png
```

## 자동 수집 & Vercel

- **워크플로 활성화(1분, 사람 1회)**: 워크플로 원본은 **`collector/collect.workflow.yml`** 에 있다.
  Pickle GitHub 연결 토큰에 `workflows` 권한이 없어 `.github/workflows/collect.yml` 로 직접 푸시할 수 없었다.
  → GitHub 저장소 → **Add file → Create new file** → 파일 이름 `.github/workflows/collect.yml` → `collector/collect.workflow.yml` 내용(맨 앞 주석 4줄 제외) 붙여넣기 → Commit changes.
  (로컬 clone 이 있다면 `mkdir -p .github/workflows && cp collector/collect.workflow.yml .github/workflows/collect.yml && git add .github && git commit -m "ci: 수집 워크플로" && git push`)
- 워크플로 `.github/workflows/collect.yml`: **6시간마다**(`17 */6 * * *`) + 수동 실행(`workflow_dispatch`).
  1) 단위 테스트 → 2) `feed` 브랜치에서 직전 `feed.json`·`prev_snapshot.json` 확보 → 3) 수집 → 4) **`feed` 브랜치에만** 커밋·푸시(`main` 커밋 없음).
- `app/vercel.json` 의 `"git": {"deploymentEnabled": {"feed": false}}` → `feed` 브랜치 푸시는 Vercel 자동 배포를 건너뛴다(Hobby 일일 배포 한도 0).
- 앱은 `raw.githubusercontent.com/seongjoocho/oneulai/feed/...`(데이터 전용 브랜치: `app/data/feed.json` · `prev_snapshot.json` · `app/vercel.json`)와 `main` raw 중 `generatedAtMs`가 최신인 쪽을 읽고, 실패하면 로컬 `./data/feed.json`.
- **Vercel 첫 연결(1클릭)**: Vercel → Add New… → Project → Import `seongjoocho/oneulai` → **Root Directory `app`** · Framework Preset `Other` → Deploy.
  (배포 주소 예: `https://oneulai.vercel.app`)

## 결정 기록 (2026-12-27)
- **이름**: 한국어 `오늘의AI` · 영문 **`OneulAI`** — `TodayAI` 는 싱가포르 앱(`Today AI PTE. LTD.`)과 충돌해 사용자 확정으로 변경. `오늘의탑`·`오늘의쇼핑`·`오늘의AI` 3형제 통일.
- **무료 모델 15개**(보고서의 `prompt==0` 18개 중 요청당 과금 Lyria 3종 제외).
- **추론 칩 → 글쓰기 칩**: 사용자 요청으로 칩을 `전체·글쓰기·코딩·가성비·공짜`(EN: `All·Writing·Coding·Best Value·Free`)로 재편. 글쓰기는 Artificial Analysis 다국어 지수 기준(출처 표기).
- **대중화**: 기본 화면의 `$/1M`·Elo·토큰 수를 숨기고 `글 1만 자 약 ○원`·`장편소설 약 ○권`·100점 점수로. 원시 수치는 「상세 스펙」.
- **AI 꿀팁 6장** 추가(원터치 복사, 한/영 분리) + 픽 프롬프트를 날짜별로 순환.
- **신모델 목록** = `created` 7일 이내 ∪ 직전 스냅샷 신규(첫 수집 뒤에도 "새로 나온 AI"가 비지 않게).

## 고지
- 이 앱은 OpenRouter·Artificial Analysis·Design Arena·Vercel AI Gateway·LMArena(Hugging Face)·Hacker News·Hugging Face·Lobsters 와 각 제공사의 공식 요금·지원국 페이지를 인용해 참고용으로 보여 줍니다. 각 수치·가격·조건·지원국의 최종 기준은 공식 사이트입니다.
- 가격은 같은 모델도 해상도·품질·출처에 따라 달라요. 1줄 단위(그림 1장 · 영상 5초 · 더빙 1분(약 300자) · 1,000자)는 기준을 함께 표기하며, 기준을 확인하지 못하면 `해상도 미표기`로 정직하게 표시합니다.
- 사용 가능 국가는 공식 지원국 페이지 기준이며 접속 위치 기준이 아닙니다. 30일이 지나거나 출처가 없으면 자동으로 `공식 확인 필요`로 바뀝니다. VPN 우회를 안내하지 않습니다.
- 상표·로고는 사용하지 않았고 아이콘은 자체 제작했습니다. 댓글·글쓰기(UGC) 없음 · 로그인 없음 · 개인정보 수집 없음(광고 SDK도 아직 없음).
