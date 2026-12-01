import { runStep } from '../core/stepRunner.mjs';
import { setRunStatus } from '../core/runStore.mjs';
import { postMessage } from '../views/messages.mjs';
import { byId, members } from './roster.mjs';

const mentions = (text) => members.filter((m) => text.includes(`@${m.name}`) || text.includes(`@${m.id}`));

export async function runChat({ room, run, emit }) {
  const runId = run.id;
  setRunStatus(runId, 'running');
  const targets = mentions(run.goal);
  const who = targets.length ? targets : [byId('leader')];
  try {
    const replies = [];
    for (const m of who) {
      const { text, stepId } = await runStep({
        runId, kind: 'chat', member: m,
        prompt: `[요청]\n${run.goal}\n\n[지시] 5줄 이내로 답한다. 필요한 사람이 있으면 @이름으로 부른다.`,
        situation: `단체방 · 참여자 ${members.length}명`,
        effort: 'low', maxTurns: 2, onEvent: emit,
      });
      replies.push({ m, text, stepId });
      postMessage({ roomId: room.id, authorId: m.id, text, runId, stepId, meta: { member: m.name } });
    }
    setRunStatus(runId, 'done');
    return { ok: true, replies };
  } catch (e) {
    setRunStatus(runId, 'failed', e.message);
    postMessage({ roomId: room.id, kind: 'system', text: `실행 실패: ${e.message}`, runId });
    throw e;
  }
}
