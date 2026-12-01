import { runStep } from '../core/stepRunner.mjs';
import { putArtifact } from '../core/artifactStore.mjs';
import { runChecks, persist } from '../core/checks/registry.mjs';
import { setRunStatus, getRun } from '../core/runStore.mjs';
import { postMessage } from '../views/messages.mjs';
import { byId } from './roster.mjs';

export async function runReport({ room, run, emit }) {
  const runId = run.id;
  setRunStatus(runId, 'running');
  try {
    const research = await runStep({
      runId, kind: 'research', member: byId('researcher'),
      prompt: `[주제]\n${run.goal}\n\n[지시] 사실 5개 이내. 숫자마다 출처 링크와 날짜. 확인 못 한 것은 "확인 필요"로 표시.`,
      effort: 'medium', maxTurns: 2, onEvent: emit,
    });
    postMessage({ roomId: room.id, authorId: 'researcher', text: research.text, runId, stepId: research.stepId, meta: { stage: 'research' } });

    const body = await runStep({
      runId, kind: 'section', member: byId('leader'),
      prompt: `[주제]\n${run.goal}\n\n[조사]\n${research.text}\n\n[지시] 3개 섹션의 보고서를 markdown 으로. 각 섹션 120단어 이상. 출처는 각주 형태로.`,
      effort: 'medium', maxTurns: 2, onEvent: emit,
    });
    const { artifact, rev } = putArtifact({ roomId: room.id, kind: 'md', name: '보고서', content: `# ${run.goal}\n\n${body.text}`, byStep: body.stepId, note: '초안' });
    const rows = runChecks({ content: body.text, kind: 'md' });
    persist(artifact.id, rev, rows);

    const review = await runStep({
      runId, kind: 'review', member: byId('leader'),
      prompt: `[검사]\n${rows.map((x) => `${x.check_id}: ${x.ok ? '통과' : '미흡'} ${x.detail}`).join('\n')}\n\n[지시] 미흡 항목만 3줄로.`,
      effort: 'low', maxTurns: 1, onEvent: emit,
    });
    postMessage({ roomId: room.id, authorId: 'leader', text: `보고서 rev ${rev}\n${review.text}`, runId, stepId: review.stepId, meta: { stage: 'final', artifactId: artifact.id, rev } });
    setRunStatus(runId, 'done');
    return { ok: true, artifact, rev, rows, spent: getRun(runId).spent };
  } catch (e) {
    setRunStatus(runId, 'failed', e.message);
    postMessage({ roomId: room.id, kind: 'system', text: `실행 실패: ${e.message}`, runId });
    throw e;
  }
}
