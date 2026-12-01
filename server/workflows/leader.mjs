// 팀장이 메인 LLM. 요청을 받아 스스로 판단하고, 필요할 때만 팀원을 부른다.
// 팀장은 매 턴 JSON 하나만 낸다: {"say","calls":[{"to","task"}],"final"}
import { runStep } from '../core/stepRunner.mjs';
import { setRunStatus, getRun } from '../core/runStore.mjs';
import { makeBudget } from '../core/budget.mjs';
import { postMessage } from '../views/messages.mjs';
import { members, byId } from './roster.mjs';
import { settings } from '../paths.mjs';

const MAX_ROUNDS = 3;
const MAX_CALLS = 3;

const PROTOCOL = `[출력 형식 — 반드시 JSON 하나만]
{"say":"사용자에게 보여줄 1~2줄","calls":[{"to":"팀원id","task":"그 팀원에게 줄 구체적 지시"}],"final":true}
- 더 조사/작업이 필요하면 calls 를 채우고 final 은 false.
- 끝낼 수 있으면 calls 는 빈 배열, final 은 true.
- say 에는 최종 답이나 진행 상황을 쓴다. 코드블록·설명문 금지.`;

const ROSTER = () => members.map((m) => `- ${m.id} (${m.name}) : ${m.role}`).join('\n');

function parseJson(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a === -1 || b === -1 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

const resolveMember = (to) => byId(to) || members.find((m) => m.name === to) || members.find((m) => m.id === String(to).toLowerCase());

export async function runLeader({ room, run, emit = () => {} }) {
  const runId = run.id;
  setRunStatus(runId, 'running');
  const done = [];
  const transcript = [];

  try {
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      const budget = makeBudget(settings().budget || {}, getRun(runId));
      const history = transcript.length
        ? `[지금까지 결과]\n${transcript.map((t) => `### ${t.name}\n${t.text.slice(0, 1200)}`).join('\n\n')}`
        : '';

      const leader = await runStep({
        runId, kind: 'leader', member: byId('leader'),
        prompt: [
          '[사용자 요청]', run.goal, '',
          `[라운드] ${round}/${MAX_ROUNDS}`,
          history || '[지금까지 결과] 없음', '',
          '[팀원]', ROSTER(), '',
          '[판단 기준] 혼자 답할 수 있으면 아무도 부르지 않는다. 조사·디자인·검증이 실제로 필요할 때만 부른다. 한 라운드에 최대 3명.',
          budget.pct > 0.7 ? '[주의] 예산을 많이 썼다. 지금 바로 마무리해라.' : '',
          '', PROTOCOL,
        ].filter(Boolean).join('\n'),
        situation: `${room.name} · 라운드 ${round}`,
        effort: 'medium', maxTurns: 1, onEvent: emit,
      });

      const plan = parseJson(leader.text);
      if (!plan) {
        // JSON 이 아니면 그 문장을 최종 답으로 인정한다 (모델이 형식을 어긴 경우)
        postMessage({ roomId: room.id, authorId: 'leader', text: leader.text, runId, stepId: leader.stepId, meta: { stage: 'final', fallback: true } });
        setRunStatus(runId, 'done');
        return { ok: true, rounds: round, final: leader.text, delegates: done.length, spent: getRun(runId).spent };
      }

      const calls = Array.isArray(plan.calls) ? plan.calls.slice(0, MAX_CALLS) : [];
      if (plan.say) {
        postMessage({
          roomId: room.id, authorId: 'leader', text: String(plan.say), runId, stepId: leader.stepId,
          meta: { stage: calls.length ? 'delegate' : 'final', round },
        });
      }

      if (plan.final || calls.length === 0 || budget.pct > 0.85) {
        setRunStatus(runId, 'done');
        return { ok: true, rounds: round, final: String(plan.say || ''), delegates: done.length, spent: getRun(runId).spent };
      }

      // 팀원 호출 — 같은 라운드는 동시에
      const targets = calls.map((c) => ({ c, m: resolveMember(c.to) })).filter((x) => x.m);
      const results = await Promise.all(targets.map(async ({ c, m }) => {
        const r = await runStep({
          runId, kind: 'delegate', member: m,
          prompt: [
            '[원래 요청]', run.goal, '',
            '[팀장 지시]', String(c.task || ''), '',
            history ? `[앞선 결과]\n${history.slice(0, 2000)}` : '',
            '', '[지시] 맡은 부분만 8줄 이내로. 모르면 "확인 필요"라고 쓴다.',
          ].filter(Boolean).join('\n'),
          situation: `팀장 지시 ${round}라운드`,
          effort: 'low', maxTurns: 1, onEvent: emit,
        });
        return { m, text: r.text, stepId: r.stepId };
      }));

      for (const r of results) {
        transcript.push({ name: r.m.name, text: r.text });
        done.push(r.m.id);
        postMessage({ roomId: room.id, authorId: r.m.id, text: r.text, runId, stepId: r.stepId, meta: { stage: 'delegate', round } });
      }
    }

    // 라운드를 다 써도 끝나지 않은 경우 — 팀장에게 마무리만 시킨다
    const fin = await runStep({
      runId, kind: 'leader', member: byId('leader'),
      prompt: `[요청]\n${run.goal}\n\n[결과]\n${transcript.map((t) => `### ${t.name}\n${t.text.slice(0, 900)}`).join('\n\n')}\n\n[지시] 더 부르지 말고 지금까지 결과로 최종 답을 쓴다. 8줄 이내.`,
      effort: 'low', maxTurns: 1, onEvent: emit,
    });
    postMessage({ roomId: room.id, authorId: 'leader', text: fin.text, runId, stepId: fin.stepId, meta: { stage: 'final', round: MAX_ROUNDS } });
    setRunStatus(runId, 'done');
    return { ok: true, rounds: MAX_ROUNDS, final: fin.text, delegates: done.length, spent: getRun(runId).spent };
  } catch (e) {
    setRunStatus(runId, 'failed', e.message);
    postMessage({ roomId: room.id, kind: 'system', text: `실행 실패: ${e.message}`, runId });
    throw e;
  }
}
