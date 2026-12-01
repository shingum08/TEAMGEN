# TEAMGEN

AI 팀 메신저. **실행 기록(Run/Step)과 산출물(Artifact)이 원본**이고, 채팅은 그 로그를 보는 화면입니다.

```
Run ──→ Step(계획된 호출) ──→ Artifact Rev ──→ Check ──→ Decision
         │                        │                │
         └ 사용량 회계              └ diff / 롤백     └ 배달 차단
```

## 바로 실행

```bat
1_check.bat      :: Node 22.5 이상 확인
2_install.bat          :: Claude SDK 설치 (선택)
START.bat          :: http://localhost:3940
```

자격증명이 없으면 **가짜 응답(stub) 모드**로 전 구간이 실제로 돌아갑니다. SDK 설치 + Claude 로그인이 되면 자동으로 실제 모델을 씁니다.

## 왜 이 구조인가

| 지금 흔한 구조 | TEAMGEN |
|---|---|
| 메시지가 원본, 파일은 경로 문자열 | Step 저널이 원본, 산출물은 내용주소 + 리비전 |
| 서버 재시작 시 진행 중 작업 소실 | `steps.status` 로 재개 지점 복구 (`orphaned` 표시) |
| 호출 **횟수**로 비용 통제 | **토큰** 예산 + 단계적 강등(effort → model → skip) |
| 품질은 프롬프트 규칙 | 품질은 `checks` 계약 (실패하면 배달 차단) |
| 검토는 대화를 다시 읽기 | 검토는 `checks` + `decisions` 조회 |
| 같은 브리프 재실행 = 전액 재지출 | `input_hash` 같은 Step 은 재사용 |

## 구성

```
server/core/          runStore · stepRunner · contextPack · budget · artifactStore · fsGuard · checks/ · plan
server/providers/     claude (실제 SDK) · stub (가짜, 결정적)
server/workflows/     chat · designRelay (5단계) · report
server/views/         steps → 메시지 투영
web/                  바닐라 JS 단일 페이지 + SSE
eval/                 골든 셋 (체크 통과율·토큰 비교)
tests/smoke.mjs       21개 검사 (자격증명 불필요)
```

### ContextPack 3구역

```
[[STABLE]]  규칙·페르소나·사실규칙   ← 실행 내내 불변 (캐시 대상)
[[RUN]]     목표·계획·예산           ← Run 시작 시 고정
[[TAIL]]    오늘 날짜·상황·참고       ← 호출마다 바뀌는 유일한 구역
```
날짜를 TAIL로 옮겨 prefix 안정성을 확보했습니다. `usage.cache_read` 로 히트율을 측정합니다.

## 검사(check) 목록

| id | 심각도 | 내용 |
|---|---|---|
| `html.viewport` | block | 모바일 메타 없으면 배달 차단 |
| `html.size` | block | 600KB 초과 차단 |
| `html.fonts` | warn | 웹폰트 로딩 |
| `html.anchors` | warn | data-sec 앵커 3개 이상 |
| `html.tokens` | warn | :root 밖 하드코딩 색 |
| `html.a11y-lang` | warn | lang 속성 |
| `report.citations` | warn | 숫자에 출처 링크 |
| `report.length` | warn | 120단어 이상 |
| `brief.contains` | block | 브리프 조건 포함 |

## 개발

```bat
node tests/smoke.mjs      :: 21개 검사
node eval/runner.mjs      :: 골든 셋 실행 + 표
node server/index.mjs --check
```

## 다음 단계 (아직 없음)

- 계획 JSON 을 팀장이 실제로 작성하게 하기 (지금은 `plan.mjs` 의 기본 계획)
- 체크 실패 시 자동 재수정 루프 (지금은 기록만)
- 리비전 diff 뷰어, 롤백 버튼
- `.pptx` / PNG 내보내기
