// 가짜 응답 모드. 자격증명 없이도 전 단계가 실제로 돌아가게 한다.
// 규칙: 결정적(같은 입력 → 같은 출력). HTML 산출물은 검사(check)를 실제로 통과해야 한다.
import crypto from 'node:crypto';

const seedOf = (s) => parseInt(crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 8), 16) >>> 0;
function rng(seed) { let x = seed || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];

const PALETTES = [
  { bg: '#FFFFFF', fg: '#111214', accent: '#C4452B', soft: '#F5F4F0' },
  { bg: '#0E1512', fg: '#EDE9DF', accent: '#E8B33C', soft: '#18211D' },
  { bg: '#FBF7F0', fg: '#1B1A17', accent: '#1F6F5C', soft: '#F1EAE0' },
];
const FONTS = [
  ['Black Han Sans', 'Pretendard'],
  ['Gothic A1', 'Pretendard'],
  ['Gowun Batang', 'Pretendard'],
];

export function designHtml({ goal, variant = 0, prev = '' }) {
  const r = rng(seedOf(goal + variant));
  const p = PALETTES[variant % PALETTES.length];
  const [fTitle, fBody] = pick(FONTS, r);
  const title = String(goal).slice(0, 48) || '새 프로젝트';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(fTitle).replace(/%20/g, '+')}:wght@400;700&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
:root{--bg:${p.bg};--fg:${p.fg};--accent:${p.accent};--soft:${p.soft};--line:color-mix(in srgb,var(--fg) 14%,transparent);--s4:32px;--s6:96px;--r:2px}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:"${fBody}",Pretendard,sans-serif;line-height:1.7}
a{color:inherit}.w{max-width:1120px;margin:0 auto;padding:0 24px}
h1{font-family:"${fTitle}",sans-serif;font-size:clamp(30px,5vw,58px);line-height:1.1;margin:0 0 20px}
h2{font-size:22px;margin:0 0 14px}p{margin:0 0 14px;opacity:.86}
header{border-bottom:1px solid var(--line)}header .w{display:flex;justify-content:space-between;align-items:center;height:64px;font-size:13px}
.hero{padding:var(--s6) 0}.hero .grid{display:grid;grid-template-columns:1.1fr .9fr;gap:48px;align-items:center}
.btn{display:inline-block;background:var(--fg);color:var(--bg);padding:14px 22px;border-radius:var(--r);font-weight:700;text-decoration:none}
.card{border:1px solid var(--line);border-radius:var(--r);padding:28px;background:var(--soft)}
.row{border-top:1px solid var(--line);padding:22px 0;display:grid;grid-template-columns:180px 1fr;gap:24px}
.note{font-size:12px;opacity:.6}
section{border-top:1px solid var(--line);padding:var(--s6) 0}
@media(max-width:860px){.hero .grid{grid-template-columns:1fr;gap:28px}.row{grid-template-columns:1fr;gap:6px}}
</style>
</head>
<body>
<header><div class="w"><strong>${title}</strong><span class="note">rev ${variant + 1}</span></div></header>

<section class="hero" data-sec="hero"><div class="w"><div class="grid">
  <div>
    <h1>${title}</h1>
    <p>이 화면은 ${goal}에 대한 시안입니다. 첫 화면에서 무엇을 하는 서비스인지 3초 안에 전달하는 것을 목표로 했습니다.</p>
    <a class="btn" href="#proof">자세히 보기</a>
    <p class="note" style="margin-top:18px">숫자·출처·기간은 실제 값으로 바꿔야 합니다.</p>
  </div>
  <div class="card" data-sec="proof">
    <strong>핵심 한 가지</strong>
    <p>이 카드는 "무엇을 약속하는가"를 한 문장으로 보여 주는 자리입니다. 그림이 아니라 문장이 먼저입니다.</p>
  </div>
</div></div></section>

<section><div class="w">
  <h2>어떻게 동작하나</h2>
  <div class="row" data-sec="detail"><div class="note">01 · 시작</div><div><p>사용자가 하는 일은 하나입니다. 나머지는 화면이 처리합니다.</p></div></div>
  <div class="row"><div class="note">02 · 확인</div><div><p>결과는 바로 보이고, 마음에 들지 않으면 그 자리에서 다시 만듭니다.</p></div></div>
  <div class="row" data-sec="cta"><div class="note">03 · 남기기</div><div><p>좋은 것만 남기고 나머지를 새로 만듭니다. 저장과 내보내기는 한 번에 됩니다.</p></div></div>
</div></section>
</body>
</html>`;
}

function specMd({ goal, member, variant }) {
  const axes = ['흰 배경 미니멀', '입체·광택', '브리프 최적화'];
  const pal = PALETTES[variant % PALETTES.length];
  return `## ${member.name} — 방향 스펙

- 방향 이름: ${axes[variant % axes.length]}
- 한 줄 컨셉: ${goal}를 처음 보는 사람이 3초 안에 이해하는 화면
- 팔레트: ${pal.bg} 배경 / ${pal.fg} 본문 / ${pal.accent} 강조 / ${pal.soft} 보조
- 글꼴: 제목 Black Han Sans 700 + 본문 Pretendard 400
- 레이아웃: 비대칭 2단 히어로, 오른쪽에 핵심 카드
- 도메인 개체를 진짜처럼 만드는 방법: 이미지 대신 코드로 생성되는 도형·데이터
- 실패 위험: 색 대비가 약하면 첫인상이 흐려짐
`;
}

export async function call({ prompt, meta = {}, model = 'stub' }) {
  const kind = meta.kind || 'chat';
  const goal = meta.goal || String(prompt).slice(0, 80);
  const text = (() => {
    switch (kind) {
      case 'leader': {
        const second = prompt.includes('[지금까지 결과]') && !prompt.includes('[지금까지 결과] 없음');
        if (!second) {
          return JSON.stringify({
            say: '먼저 필요한 자료를 확인하겠습니다.',
            calls: [{ to: 'researcher', task: '이 주제의 핵심 수치와 경쟁 사례를 3개 이내로 정리해 주세요' }],
            final: false,
          });
        }
        return JSON.stringify({
          say: '조사 결과를 반영해 정리했습니다. 핵심은 세 가지이고, 세부 수치는 원자료로 다시 확인해야 합니다.',
          calls: [],
          final: true,
        });
      }
      case 'delegate':
        return '- 핵심 수치 1: 1조 2,000억 원 (2025, https://example.com/a)\n- 사례 2: 구독형 모델이 전체의 38%\n- 확인 필요: 국내 세부 수치';
      case 'align':
        return '1. 양보 못 하는 것: 첫 화면에서 서비스가 무엇인지 즉시 보여야 한다.\n2. 버릴 수 있는 것: 긴 회사 소개.\n3. 첫 화면 3초 정보: 무엇을 만들어 주는가.';
      case 'spec':
        return specMd({ goal, member: meta.member || { name: '디자이너' }, variant: meta.variant || 0 });
      case 'canvas':
      case 'patch':
      case 'finish':
        return designHtml({ goal, variant: meta.variant || 0, prev: meta.prev || '' });
      case 'advise':
        return '- must-fix (1개): data-sec="hero" 의 본문 대비 — 4.5:1 미만 — 글자색을 --fg 로 올린다\n- should-try (1개): data-sec="cta" 에 실행 버튼을 하나 더\n- keep (1개): 히어로의 2단 구성\n- 모바일(390px)에서 깨질 지점: 카드 안 텍스트가 좁아짐';
      case 'research':
        return '## 조사 요약\n\n- 시장 규모: 1조 2,000억 원 (2025, [출처](https://example.com/report))\n- 성장률: 연 8.4% ([출처](https://example.com/growth))\n- 확인 필요: 국내 세부 수치는 원자료 재확인 필요';
      case 'section':
        return '## 본문\n\n조사 결과를 바탕으로 정리했습니다. 숫자는 출처와 함께 표기했습니다. 확인 필요 항목은 별도로 표시했습니다.';
      case 'review':
        return '체크리스트: ① 브리프 조건 포함 — 있음 ② 미해결 must-fix — 없음 ③ 모바일 확인 — 있음 ④ 확인 필요 항목 — 1건';
      default:
        return `${goal}\n\n요약하면 이렇게 진행하면 됩니다. 세부 수치는 실제 자료로 확인해야 합니다.`;
    }
  })();
  const usage = {
    tokens_in: Math.ceil((prompt.length + 600) / 3.2),
    tokens_out: Math.ceil(text.length / 3.2),
    cache_read: 0,
  };
  return { text, usage, model, stub: true };
}
