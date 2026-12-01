// 디자인 릴레이: 발산은 텍스트로 싸게, 수렴은 한 파일에서 비싸게.
import { runStep } from '../core/stepRunner.mjs';
import { putArtifact, readArtifact } from '../core/artifactStore.mjs';
import { runChecks, persist, blocked } from '../core/checks/registry.mjs';
import { setRunStatus, getRun } from '../core/runStore.mjs';
import { postMessage } from '../views/messages.mjs';
import { r, nowISO } from '../db.mjs';
import { designers, byId } from './roster.mjs';
import { log } from '../util/log.mjs';

const AXES = [
  { id: 'designer_minimal', label: '흰 배경 미니멀', forbid: '다크 배경, 세리프 제목, 그라디언트' },
  { id: 'designer_graphic', label: '입체·광택', forbid: '평면 카드만, 흰 배경 단독' },
  { id: 'designer', label: '브리프 최적화', forbid: '경쟁 서비스 구성을 그대로 옮기기' },
];

function saveArtifact({ roomId, name, kind, content, stepId, note, briefTerms }) {
  const { artifact, rev } = putArtifact({ roomId, kind, name, content, byStep: stepId, note });
  const rows = runChecks({ content, kind, briefTerms });
  persist(artifact.id, rev, rows);
  const bad = blocked(artifact.id, rev);
  return { artifact, rev, rows, blocked: bad };
}

export async function runDesignRelay({ room, run, emit }) {
  const runId = run.id;
  setRunStatus(runId, 'running');
  const team = designers().slice(0, 3);
  const briefTerms = run.budget?.briefTerms || [];
  const timeline = [];

  try {
    // ① 정렬
    const positions = [];
    for (const m of team) {
      const a = await runStep({
        runId, kind: 'align', member: m,
        prompt: `[브리프]\n${run.goal}\n\n[지시] 3가지만 6줄 이내: 1) 양보 못 하는 것 2) 버릴 수 있는 것 3) 첫 화면 3초 정보`,
        effort: 'low', maxTurns: 1, onEvent: emit,
      });
      positions.push(`${m.name}: ${a.text.replace(/\n+/g, ' ')}`);
    }
    const consensus = await runStep({
      runId, kind: 'align', member: byId('leader'),
      prompt: `[브리프]\n${run.goal}\n\n[팀원 입장]\n${positions.join('\n')}\n\n[지시] 합의 3줄 + 충돌 1줄로 정리한다.`,
      effort: 'low', maxTurns: 1, onEvent: emit,
    });
    postMessage({ roomId: room.id, kind: 'system', text: `브리프 합의\n${consensus.text}`, runId, stepId: consensus.stepId, meta: { stage: 'align' } });

    // ② 발산 (HTML 금지)
    const specs = [];
    for (const [i, m] of team.entries()) {
      const axis = AXES.find((a) => a.id === m.id) || AXES[i % AXES.length];
      const s = await runStep({
        runId, kind: 'spec', member: m,
        prompt: `[브리프]\n${run.goal}\n\n[합의]\n${consensus.text}\n\n[강제 축] ${axis.label} — 금지: ${axis.forbid}\n\n[지시] 파일을 만들지 않는다. 방향 이름/팔레트 HEX/글꼴/문자 배치도/실패 위험을 12줄 이내로.`,
        effort: 'low', maxTurns: 1, onEvent: emit,
        meta: { member: m, variant: i },
      });
      specs.push({ m, axis, text: s.text, stepId: s.stepId });
    }
    const specDoc = specs.map((s) => `### ${s.m.name} — ${s.axis.label}\n${s.text}`).join('\n\n---\n\n');
    saveArtifact({ roomId: room.id, name: '방향 스펙', kind: 'md', content: specDoc, stepId: specs[0].stepId, note: '발산 스펙 3장' });
    postMessage({ roomId: room.id, authorId: 'leader', text: `방향 스펙 3장을 만들었습니다. 1번(${specs[0].axis.label})을 골격으로 갑니다.`, runId, meta: { stage: 'spec' } });

    // ③ 골격
    const builder = specs[0].m;
    const canvas = await runStep({
      runId, kind: 'canvas', member: builder,
      prompt: `[브리프]\n${run.goal}\n\n[선택된 방향]\n${specs[0].text}\n\n[지시] 단일 HTML 파일을 만든다. 색·간격은 :root 토큰으로만. 섹션마다 data-sec 앵커(hero, proof, detail, cta). 파일 하나만.`,
      effort: 'medium', maxTurns: 2, onEvent: emit, meta: { variant: 0 },
    });
    const c1 = saveArtifact({ roomId: room.id, name: '캔버스', kind: 'html', content: canvas.text, stepId: canvas.stepId, note: `${builder.name} 골격`, briefTerms });
    postMessage({ roomId: room.id, authorId: builder.id, text: `골격을 만들었습니다. 섹션: hero / proof / detail / cta.`, runId, stepId: canvas.stepId, meta: { stage: 'canvas', artifactId: c1.artifact.id, rev: c1.rev } });
    timeline.push({ stage: 'canvas', ...c1 });

    // ④ 라운드: 조언 → 패치
    const advisers = team.filter((m) => m.id !== builder.id);
    const writer = advisers[0] || builder;
    const advices = [];
    for (const m of advisers) {
      const a = await runStep({
        runId, kind: 'advise', member: m,
        prompt: `[브리프]\n${run.goal}\n\n[지시] 고칠 점 1개를 data-sec 앵커와 수치로. 형식: - must-fix / - should-try / - keep / - 모바일`,
        refs: canvas.text.slice(0, 2500),
        effort: 'low', maxTurns: 1, allowReuse: true, onEvent: emit,
      });
      advices.push({ m, text: a.text, stepId: a.stepId });
      const must = /must-fix/i.test(a.text);
      r('INSERT INTO decisions(artifact_id,rev,from_member,anchor,body,must_fix,created_at) VALUES(?,?,?,?,?,?,?)',
        c1.artifact.id, c1.rev, m.name, (a.text.match(/data-sec="([^"]+)"/) || [])[1] || null, a.text, must ? 1 : 0, nowISO());
      postMessage({ roomId: room.id, authorId: m.id, text: a.text, runId, stepId: a.stepId, meta: { stage: 'advise' } });
    }

    const patch = await runStep({
      runId, kind: 'patch', member: writer,
      prompt: `[브리프]\n${run.goal}\n\n[받은 코멘트]\n${advices.map((a) => `${a.m.name}:\n${a.text}`).join('\n\n')}\n\n[지시] must-fix 를 반영해 전체 HTML 을 다시 낸다. 구조는 유지한다.`,
      refs: canvas.text.slice(0, 4000),
      effort: 'medium', maxTurns: 2, onEvent: emit, meta: { variant: 1, prev: canvas.text },
    });
    const c2 = saveArtifact({ roomId: room.id, name: '캔버스', kind: 'html', content: patch.text, stepId: patch.stepId, note: `${writer.name} 패치`, briefTerms });
    r('UPDATE decisions SET resolved_rev = ? WHERE artifact_id = ? AND rev = ? AND must_fix = 1', c2.rev, c1.artifact.id, c1.rev);
    timeline.push({ stage: 'patch', ...c2, diff: { rev: c2.rev } });
    postMessage({ roomId: room.id, authorId: writer.id, text: `코멘트 반영해 ${c2.rev}번 리비전을 만들었습니다.`, runId, stepId: patch.stepId, meta: { stage: 'patch', artifactId: c2.artifact.id, rev: c2.rev } });

    // ⑤ 마감
    const fin = await runStep({
      runId, kind: 'finish', member: builder,
      prompt: `[브리프]\n${run.goal}\n\n[지시] 미해결 must-fix 를 반영해 최종 HTML 을 낸다. 모바일 폭 390에서도 읽혀야 한다.`,
      refs: patch.text.slice(0, 4000),
      effort: 'high', maxTurns: 2, onEvent: emit, meta: { variant: 2, prev: patch.text },
    });
    const finalArt = saveArtifact({ roomId: room.id, name: '최종 디자인', kind: 'html', content: fin.text, stepId: fin.stepId, note: '마감', briefTerms });
    timeline.push({ stage: 'finish', ...finalArt });

    // 팀장 검토 — 디자인 재평가가 아니라 체크리스트
    const review = await runStep({
      runId, kind: 'review', member: byId('leader'),
      prompt: `[브리프]\n${run.goal}\n\n[검사 결과]\n${finalArt.rows.map((x) => `${x.check_id}: ${x.ok ? '통과' : '실패'} — ${x.detail}`).join('\n')}\n\n[지시] 4가지만 5줄 이내로: 브리프 조건 포함/미해결 must-fix/모바일 확인/가짜로 보이는 곳. 디자인 평가 금지.`,
      effort: 'low', maxTurns: 1, onEvent: emit,
    });

    const spent = getRun(runId).spent;
    const summary = [
      `최종 산출물: ${finalArt.artifact.name} rev ${finalArt.rev}`,
      `검사: ${finalArt.rows.filter((x) => x.ok).length}/${finalArt.rows.length} 통과`,
      `호출 ${spent.calls}회 · 토큰 ${(spent.tokens_in + spent.tokens_out).toLocaleString()} · 캐시읽기 ${spent.cache_read.toLocaleString()}`,
      '',
      review.text,
    ].join('\n');
    postMessage({ roomId: room.id, authorId: 'leader', text: summary, runId, stepId: review.stepId, meta: { stage: 'final', artifactId: finalArt.artifact.id, rev: finalArt.rev } });

    setRunStatus(runId, 'done');
    return { ok: true, artifacts: timeline, final: finalArt, spent };
  } catch (e) {
    log(`designRelay 실패: ${e.message}`);
    setRunStatus(runId, 'failed', e.message);
    postMessage({ roomId: room.id, kind: 'system', text: `디자인 실행 실패: ${e.message}`, runId });
    throw e;
  }
}
