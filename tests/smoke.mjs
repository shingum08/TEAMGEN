// 자격증명 없이 전 구간을 실제로 돌린다. 실패하면 exit 1.
process.env.TEAMGEN_DB = 'test.db';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
for (const f of ['test.db', 'test.db-wal', 'test.db-shm']) {
  const p = path.join(root, 'data', f);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

const { db, r, q, g, nowISO, uuid } = await import('../server/db.mjs');
const { validatePlan, topoSort, defaultPlan } = await import('../server/core/plan.mjs');
const { makeBudget } = await import('../server/core/budget.mjs');
const { runDesignRelay } = await import('../server/workflows/designRelay.mjs');
const { runReport } = await import('../server/workflows/report.mjs');
const { createRun, getRun, stepsOf } = await import('../server/core/runStore.mjs');
const { listArtifacts, revsOf } = await import('../server/core/artifactStore.mjs');
const { checksOf } = await import('../server/core/checks/registry.mjs');
const guard = await import('../server/core/fsGuard.mjs');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`); }
};

console.log('\n[1] 계획 스키마');
ok('정상 계획 통과', validatePlan(defaultPlan('design', 'x')).ok);
ok('kind 오류 거부', !validatePlan({ summary: 's', steps: [{ id: 'a', kind: 'nope' }] }).ok);
ok('순환 의존 거부', !validatePlan({ summary: 's', steps: [
  { id: 'a', kind: 'chat', dependsOn: ['b'] }, { id: 'b', kind: 'chat', dependsOn: ['a'] }] }).ok);
ok('위상정렬 길이', topoSort(defaultPlan('design', 'x')).length === 6);

console.log('\n[2] 예산 강등');
const b = makeBudget({ tokensPerRun: 1000 }, { spent: { tokens_in: 900, tokens_out: 0 } });
ok('80% 초과 시 강등', b.degrade('medium', 'sonnet').effort === 'low');
ok('100% 초과 시 skip', makeBudget({ tokensPerRun: 100 }, { spent: { tokens_in: 200 } }).degrade().skip === true);

console.log('\n[3] 파일 가드');
const tmp = path.join(root, 'workspace', '_guardtest');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
fs.writeFileSync(path.join(tmp, 'keep.txt'), 'v1');
fs.writeFileSync(path.join(tmp, 'other.txt'), 'safe');
const gres = await guard.guardTask(tmp, { allow: ['keep.txt'], tag: 't1', run: async () => {
  fs.writeFileSync(path.join(tmp, 'keep.txt'), 'v2');
  fs.writeFileSync(path.join(tmp, 'other.txt'), 'HACKED');
  return 'done';
} });
ok('허용 파일은 유지', fs.readFileSync(path.join(tmp, 'keep.txt'), 'utf8') === 'v2');
ok('허용 밖 파일은 복구', fs.readFileSync(path.join(tmp, 'other.txt'), 'utf8') === 'safe');
ok('위반 1건 보고', gres.violations.length === 1, JSON.stringify(gres.violations));

console.log('\n[4] 디자인 릴레이 (stub)');
const roomId = uuid();
r('INSERT INTO rooms(id,name,kind,created_at) VALUES(?,?,?,?)', roomId, '테스트', 'group', nowISO());
const run = createRun({ roomId, goal: '구독형 독서 서비스 랜딩 첫 화면 시안', mode: 'design' });
const res = await runDesignRelay({ room: g('SELECT * FROM rooms WHERE id = ?', roomId), run, emit: () => {} });
ok('실행 완료', getRun(run.id).status === 'done', getRun(run.id).error || '');
ok('Step 6개 이상', stepsOf(run.id).length >= 6, `${stepsOf(run.id).length}개`);
const arts = listArtifacts(roomId);
const names = arts.map((a) => a.name);
ok('방향 스펙 산출물', names.includes('방향 스펙'));
ok('캔버스 리비전 2개 이상', revsOf(arts.find((a) => a.name === '캔버스').id).length >= 2);
ok('최종 디자인 산출물', names.includes('최종 디자인'));
const fin = arts.find((a) => a.name === '최종 디자인');
const fchecks = checksOf(fin.id);
ok('최종 검사 기록', fchecks.length >= 5, `${fchecks.length}건`);
ok('최종 block 실패 없음', fchecks.filter((c) => c.severity === 'block' && !c.ok).length === 0,
  fchecks.filter((c) => c.severity === 'block' && !c.ok).map((c) => c.check_id).join(','));
const decs = q('SELECT * FROM decisions WHERE artifact_id = ?', arts.find((a) => a.name === '캔버스').id);
ok('코멘트 기록', decs.length >= 1);
ok('must-fix 반영 표시', decs.some((d) => d.must_fix && d.resolved_rev));
ok('사용량 회계', (getRun(run.id).spent.calls || 0) >= 6);

console.log('\n[5] 보고서 워크플로');
const run2 = createRun({ roomId, goal: '국내 독서 구독 시장 조사 보고서', mode: 'report' });
await runReport({ room: g('SELECT * FROM rooms WHERE id = ?', roomId), run: run2, emit: () => {} });
ok('보고서 완료', getRun(run2.id).status === 'done');
ok('보고서 산출물', listArtifacts(roomId).some((a) => a.name === '보고서'));

console.log('\n[6] 팀장 주도 오케스트레이션');
const { runLeader } = await import('../server/workflows/leader.mjs');
const run3 = createRun({ roomId, goal: '구독형 독서 서비스 진입 전략을 정리해 주세요', mode: 'auto' });
const res3 = await runLeader({ room: g('SELECT * FROM rooms WHERE id = ?', roomId), run: run3, emit: () => {} });
const steps3 = stepsOf(run3.id);
ok('팀장 실행 완료', getRun(run3.id).status === 'done', getRun(run3.id).error || '');
ok('팀장 step 존재', steps3.filter((x) => x.kind === 'leader').length >= 1);
ok('팀원 호출 step 존재', steps3.filter((x) => x.kind === 'delegate').length >= 1, `${steps3.filter((x) => x.kind === 'delegate').length}건`);
ok('최종 답 반환', typeof res3.final === 'string' && res3.final.length > 0);
ok('라운드 1회 이상', res3.rounds >= 1);

console.log(`\n결과: ${pass} 통과 · ${fail} 실패\n`);
process.exit(fail ? 1 : 0);
