// 계획은 자연어가 아니라 데이터다. 스키마 검증 + 위상정렬을 통과해야 실행된다.
export const KINDS = ['leader', 'delegate', 'align', 'spec', 'canvas', 'advise', 'patch', 'finish', 'research', 'section', 'review', 'chat'];

export function validatePlan(plan) {
  const errors = [];
  if (!plan || typeof plan !== 'object') return { ok: false, errors: ['계획이 객체가 아님'] };
  if (!plan.summary) errors.push('summary 없음');
  if (!Array.isArray(plan.steps) || plan.steps.length === 0) errors.push('steps 없음');
  const ids = new Set();
  for (const [i, s] of (plan.steps || []).entries()) {
    if (!s.id) errors.push(`steps[${i}].id 없음`);
    if (ids.has(s.id)) errors.push(`steps[${i}].id 중복: ${s.id}`);
    ids.add(s.id);
    if (!KINDS.includes(s.kind)) errors.push(`steps[${i}].kind 알 수 없음: ${s.kind}`);
    if (s.dependsOn && !Array.isArray(s.dependsOn)) errors.push(`steps[${i}].dependsOn 배열 아님`);
  }
  for (const s of plan.steps || []) {
    for (const d of s.dependsOn || []) if (!ids.has(d)) errors.push(`${s.id} 이 없는 step 에 의존: ${d}`);
  }
  if (errors.length) return { ok: false, errors };
  // 사이클 검사
  const byId = new Map(plan.steps.map((s) => [s.id, s]));
  const state = new Map();
  const cyc = (id) => {
    if (state.get(id) === 1) return true;
    if (state.get(id) === 2) return false;
    state.set(id, 1);
    for (const d of byId.get(id)?.dependsOn || []) if (cyc(d)) return true;
    state.set(id, 2);
    return false;
  };
  for (const s of plan.steps) if (cyc(s.id)) { errors.push('순환 의존'); break; }
  return errors.length ? { ok: false, errors } : { ok: true, errors: [] };
}

export function topoSort(plan) {
  const byId = new Map(plan.steps.map((s) => [s.id, s]));
  const done = new Set(); const out = [];
  let guard = 0;
  while (out.length < plan.steps.length && guard++ < 1000) {
    for (const s of plan.steps) {
      if (done.has(s.id)) continue;
      if ((s.dependsOn || []).every((d) => done.has(d))) { out.push(byId.get(s.id)); done.add(s.id); }
    }
  }
  return out;
}

export function defaultPlan(mode, goal) {
  if (mode === 'design') {
    return {
      summary: `디자인 릴레이: ${goal}`,
      steps: [
        { id: 'align', kind: 'align', owner: 'leader', dependsOn: [] },
        { id: 'spec', kind: 'spec', owner: 'designers', dependsOn: ['align'] },
        { id: 'canvas', kind: 'canvas', owner: 'designer', dependsOn: ['spec'] },
        { id: 'round', kind: 'advise', owner: 'designers', dependsOn: ['canvas'] },
        { id: 'patch', kind: 'patch', owner: 'designer', dependsOn: ['round'] },
        { id: 'finish', kind: 'finish', owner: 'designer', dependsOn: ['patch'] },
      ],
    };
  }
  if (mode === 'report') {
    return {
      summary: `보고서: ${goal}`,
      steps: [
        { id: 'research', kind: 'research', owner: 'researcher', dependsOn: [] },
        { id: 'section', kind: 'section', owner: 'leader', dependsOn: ['research'] },
        { id: 'review', kind: 'review', owner: 'leader', dependsOn: ['section'] },
      ],
    };
  }
  return { summary: goal, steps: [{ id: 'chat', kind: 'chat', owner: 'leader', dependsOn: [] }] };
}
