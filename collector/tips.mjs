// 오늘의AI — 생활형 AI 꿀팁 카드 (원터치 복사용, 한/영 필드 분리)
// 어려운 용어 없이 "오늘 바로 복붙" 할 수 있는 프롬프트만 모았다.

export const AI_TIPS = [
  {
    id: 'email',
    ico: 'mail',
    title: { ko: '업무 메일 다듬기', en: 'Polish a work email' },
    desc: { ko: '초안을 정중하고 짧게 — 요청은 첫 문단에, 다음 행동은 마지막 줄에', en: 'Make a draft polite and short — ask first, next step last' },
    prompt: {
      ko: '아래 이메일 초안을 정중하고 짧게 다듬어 줘. 부탁할 일은 첫 문단에 먼저 쓰고, 마지막 줄에는 받는 사람이 해 줄 다음 행동을 한 줄로 적어 줘. 원래 의미는 바꾸지 마.\n\n[이메일 초안 붙여넣기]',
      en: 'Polish the email draft below so it is polite and short. Put the request in the first paragraph and end with one line saying what the reader should do next. Do not change the meaning.\n\n[Paste your draft]',
    },
  },
  {
    id: 'meeting',
    ico: 'note',
    title: { ko: '회의 3줄 요약', en: '3-line meeting summary' },
    desc: { ko: '메모를 3줄로 줄이고, 결정할 일 3가지를 "할 일 — 기한 — 담당"으로', en: 'Cut notes to 3 lines plus 3 decisions as "task — due — owner"' },
    prompt: {
      ko: '아래 회의 메모를 3줄로 요약하고, 바로 정할 일 3가지만 "할 일 — 기한 — 담당" 형식으로 뽑아 줘. 모르는 건 지어내지 말고 확인이 필요하다고 적어 줘.\n\n[회의 메모 붙여넣기]',
      en: 'Summarize the meeting notes below in 3 lines, then list only the 3 decisions to make as "task — due — owner". Do not invent anything; flag what needs to be confirmed.\n\n[Paste meeting notes]',
    },
  },
  {
    id: 'travel',
    ico: 'map',
    title: { ko: '여행 일정표 짜기', en: 'Plan a trip itinerary' },
    desc: { ko: '도시·날짜만 넣으면 오전·점심·오후·저녁 일정과 예약할 곳까지', en: 'City and dates in — a day-by-day plan and what to book out' },
    prompt: {
      ko: '아래 도시로 2박 3일 여행 일정을 짜 줘. 날짜별로 오전·점심·오후·저녁으로 나누고, 이동에 걸리는 시간과 미리 예약해야 하는 곳을 꼭 표시해 줘. 너무 빡빡하지 않게 하루 3~4곳만 넣어 줘.\n\n[도시 · 날짜 · 예산]',
      en: 'Plan a 3-day, 2-night trip for the city below. Split each day into morning, lunch, afternoon and evening, and mark travel time and anything that must be booked ahead. Keep it light: 3–4 stops a day.\n\n[City · dates · budget]',
    },
  },
  {
    id: 'translate',
    ico: 'globe',
    title: { ko: '자연스럽게 번역', en: 'Translate naturally' },
    desc: { ko: '직역투 대신 일상에서 쓰는 말투로, 고유명사는 원어를 괄호에', en: 'Everyday wording instead of literal translation; keep names in brackets' },
    prompt: {
      ko: '아래 글을 자연스러운 한국어로 번역해 줘. 직역투 대신 일상에서 쓰는 말투로 쓰고, 사람·회사 이름 같은 고유명사는 원어를 괄호에 남겨 줘.\n\n[번역할 글 붙여넣기]',
      en: 'Translate the text below into natural English. Use everyday wording rather than a literal translation, and keep proper names in their original form in brackets.\n\n[Paste the text]',
    },
  },
  {
    id: 'digest',
    ico: 'doc',
    title: { ko: '긴 문서 핵심 3가지', en: 'Key points from a long document' },
    desc: { ko: '계약서·보고서도 3가지만 한 문장씩, 내가 할 일은 맨 마지막 줄에', en: '3 one-line takeaways from any report — and one next step at the end' },
    prompt: {
      ko: '아래 긴 문서에서 꼭 알아야 할 3가지만 뽑아 줘. 각각 한 문장으로 쓰고, 내가 해야 할 일이 있으면 맨 마지막 줄에 한 줄로 적어 줘.\n\n[문서 붙여넣기]',
      en: 'Pull out only the 3 things I must know from the long document below. One sentence each, and if there is anything I should do, add one line at the end.\n\n[Paste the document]',
    },
  },
  {
    id: 'explain',
    ico: 'bulb',
    title: { ko: '어려운 내용 쉽게 설명', en: 'Explain it simply' },
    desc: { ko: '중학생도 알아듣게 비유 하나 들어 5문장으로', en: 'Five sentences a middle-schooler would get, with one analogy' },
    prompt: {
      ko: '아래 내용을 중학생도 알아들을 수 있게 비유를 하나 들어 5문장으로 설명해 줘. 어려운 말은 쉬운 말로 바꿔 줘.\n\n[설명이 필요한 내용 붙여넣기]',
      en: 'Explain the topic below in 5 sentences a middle-schooler would understand, using one analogy. Replace jargon with plain words.\n\n[Paste the topic]',
    },
  },
];

/** KST 날짜 기준으로 오늘의 꿀팁 하나를 고른다 (UTC 일수 % 개수 — 날마다 하나씩 돌아감) */
export function pickDailyTip(dateKst) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateKst || ''));
  let day = 0;
  if (m) day = Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
  const idx = ((day % AI_TIPS.length) + AI_TIPS.length) % AI_TIPS.length;
  return { tip: AI_TIPS[idx], idx };
}
