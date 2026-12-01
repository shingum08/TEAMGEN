// 컨텍스트를 "문자열로 이어붙이지" 않고 3구역으로 컴파일한다.
// STABLE  : 실행 내내 절대 바뀌지 않음 → 프롬프트 캐시의 대상
// RUN     : Run 시작 시 고정. Run 안에서 불변
// TAIL    : 호출마다 바뀌는 유일한 구역 (짧게 유지)
import crypto from 'node:crypto';
export const sha1 = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');

export function stableZone(member, commonRules = '') {
  return [
    '[[STABLE]]',
    commonRules,
    `[너는] ${member.name} · ${member.role || ''}`,
    member.perspective ? `[관점] ${member.perspective}` : '',
    member.rules || '',
    '[원칙] 추측하지 않는다. 모르면 모른다고 쓴다. 숫자에는 출처와 날짜를 붙인다.',
    '[출력] 요청한 형식만 쓴다. 형식이 없으면 짧게 쓴다.',
  ].filter(Boolean).join('\n');
}

export function runZone(run, planText = '') {
  return [
    '[[RUN]]',
    `[목표] ${run.goal}`,
    run.budget && Object.keys(run.budget).length ? `[예산] ${JSON.stringify(run.budget)}` : '',
    planText ? `[계획]\n${planText}` : '',
  ].filter(Boolean).join('\n');
}

export function tailZone({ today, situation = '', refs = '' }) {
  return ['[[TAIL]]', `[오늘] ${today}`, situation ? `[지금] ${situation}` : '', refs ? `[참고]\n${refs}` : '']
    .filter(Boolean).join('\n');
}

/** 캐시 안정성을 위해 system 은 Run 단위로 고정하고, 바뀌는 것은 prompt 로 보낸다. */
export function buildPack({ member, run, commonRules, planText, tail }) {
  const system = [stableZone(member, commonRules), runZone(run, planText)].join('\n\n');
  return { system, prompt: tail, hash: sha1(system + '\n--\n' + tail), systemHash: sha1(system) };
}
