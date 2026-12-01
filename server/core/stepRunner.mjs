// Step 하나 = 모델 호출 하나. 시작/끝을 DB에 확정하고 usage 를 회계한다.
// 상위 워크플로는 이 함수만 호출한다. 프로바이더(진짜/가짜)는 여기서 결정된다.
import { buildPack } from './contextPack.mjs';
import { reserveStep, finishStep, nextSeq, addSpent, findReusable, getRun } from './runStore.mjs';
import { makeBudget, estimate } from './budget.mjs';
import { getProvider } from '../providers/index.mjs';
import { settings } from '../paths.mjs';

const REUSABLE = ['check', 'critique'];

export async function runStep({
  runId, kind, member, prompt, situation = '', refs = '',
  effort = 'medium', model = null, maxTurns = 4, meta = {},
  allowReuse = false, onEvent = () => {},
}) {
  const run = getRun(runId);
  if (!run) throw new Error(`run 없음: ${runId}`);
  const provider = await getProvider();
  const cfg = settings().budget || {};
  const budget = makeBudget(cfg, run);

  const pack = buildPack({ member, run, planText: run.plan?.summary || '', tail: prompt });
  const reuse = allowReuse && REUSABLE.includes(kind) ? findReusable(pack.hash, REUSABLE) : null;
  const seq = nextSeq(runId);

  if (reuse && !budget.exhausted) {
    const id = reserveStep({ runId, seq, kind, memberId: member.id, model: 'reuse', effort, inputHash: pack.hash });
    finishStep(id, { output: reuse.output, usage: { calls: 0, reused: true, tokens_in: 0, tokens_out: 0 } });
    onEvent({ t: 'step', runId, stepId: id, kind, status: 'reused', seq });
    return { stepId: id, text: reuse.output, usage: { calls: 0 }, reused: true };
  }

  const deg = budget.degrade(effort, model || run.model || 'sonnet');
  const useEffort = deg.effort;
  const useModel = model || deg.model;

  const stepId = reserveStep({ runId, seq, kind, memberId: member.id, model: useModel, effort: useEffort, inputHash: pack.hash });
  onEvent({ t: 'step', runId, stepId, kind, status: 'running', seq, member: member.name, model: useModel });

  const started = Date.now();
  try {
    const res = await provider.call({
      system: pack.system,
      prompt: pack.prompt,
      model: useModel,
      effort: useEffort,
      maxTurns,
      meta: { kind, runId, memberId: member.id, ...meta },
    });
    const ms = Date.now() - started;
    const usage = {
      calls: 1,
      tokens_in: res.usage?.tokens_in ?? estimate(pack.system + pack.prompt),
      tokens_out: res.usage?.tokens_out ?? estimate(res.text),
      cache_read: res.usage?.cache_read || 0,
      ms,
    };
    finishStep(stepId, { output: res.text, usage });
    addSpent(runId, usage);
    onEvent({ t: 'step', runId, stepId, kind, status: 'done', seq, usage });
    return { stepId, text: res.text, usage, reused: false };
  } catch (err) {
    finishStep(stepId, { output: '', usage: { calls: 1, ms: Date.now() - started }, error: err.message });
    addSpent(runId, { calls: 1 });
    onEvent({ t: 'step', runId, stepId, kind, status: 'failed', seq, error: err.message });
    throw err;
  }
}
