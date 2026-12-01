// Run = 요청 1건, Step = 모델 호출 1회.
// 이 두 테이블이 원본이고, 채팅(messages)은 여기서 파생된 화면이다.
import { db, q, g, r, n, nowISO, uuid } from '../db.mjs';

export function createRun({ roomId, goal, mode = 'chat', plan = null, budget = null }) {
  const id = uuid();
  r(`INSERT INTO runs(id,room_id,goal,mode,plan,budget,spent,status,created_at)
     VALUES(?,?,?,?,?,?,?,?,?)`,
    id, roomId, goal, mode,
    plan ? JSON.stringify(plan) : null,
    budget ? JSON.stringify(budget) : '{}',
    '{}', 'planned', nowISO());
  return getRun(id);
}

export function getRun(id) {
  const row = g('SELECT * FROM runs WHERE id = ?', id);
  if (!row) return null;
  return { ...row, plan: row.plan ? JSON.parse(row.plan) : null, budget: row.budget ? JSON.parse(row.budget) : {}, spent: row.spent ? JSON.parse(row.spent) : {} };
}

export function listRuns(roomId, limit = 30) {
  return q('SELECT * FROM runs WHERE room_id = ? ORDER BY created_at DESC LIMIT ?', roomId, limit)
    .map((x) => ({ ...x, spent: x.spent ? JSON.parse(x.spent) : {} }));
}

export function setRunStatus(id, status, error = null) {
  r('UPDATE runs SET status = ?, error = ?, finished_at = ? WHERE id = ?',
    status, error, status === 'done' || status === 'failed' ? nowISO() : null, id);
}

export function reserveStep({ runId, seq, kind, memberId, model, effort, inputHash }) {
  const id = uuid();
  r(`INSERT INTO steps(id,run_id,seq,kind,member_id,model,effort,input_hash,status,started_at)
     VALUES(?,?,?,?,?,?,?,?,?,?)`,
    id, runId, seq, kind, memberId, model, effort, inputHash, 'running', nowISO());
  return id;
}

export function finishStep(id, { output = '', usage = {}, error = null }) {
  r('UPDATE steps SET output = ?, usage = ?, status = ?, error = ?, ended_at = ? WHERE id = ?',
    output, JSON.stringify(usage), error ? 'failed' : 'done', error, nowISO(), id);
}

export function stepsOf(runId) {
  return q('SELECT * FROM steps WHERE run_id = ? ORDER BY seq', runId)
    .map((s) => ({ ...s, usage: s.usage ? JSON.parse(s.usage) : {} }));
}

export function nextSeq(runId) {
  const row = g('SELECT COALESCE(MAX(seq),0) AS m FROM steps WHERE run_id = ?', runId);
  return (row?.m || 0) + 1;
}

/** 재시작 뒤 남은 'running' 상태를 정리한다. 산출물은 이미 디스크에 있을 수 있으므로 보존. */
export function sweepOrphans() {
  const rows = q("SELECT id, run_id FROM steps WHERE status = 'running'");
  for (const s of rows) {
    r("UPDATE steps SET status = 'orphaned', error = '서버가 중단되어 결과를 확정하지 못했습니다.', ended_at = ? WHERE id = ?", nowISO(), s.id);
  }
  for (const run of q("SELECT id FROM runs WHERE status = 'running'")) {
    setRunStatus(run.id, 'paused', '서버 재시작으로 멈췄습니다. 이어서 실행할 수 있습니다.');
  }
  return rows.length;
}

/** 같은 입력(해시)으로 이미 성공한 Step이 있으면 재사용한다. */
export function findReusable(inputHash, kinds) {
  if (!inputHash || !kinds?.length) return null;
  const marks = kinds.map(() => '?').join(',');
  const row = g(
    `SELECT id, output, usage FROM steps
     WHERE input_hash = ? AND status = 'done' AND kind IN (${marks})
     ORDER BY ended_at DESC LIMIT 1`, inputHash, ...kinds);
  return row ? { ...row, usage: row.usage ? JSON.parse(row.usage) : {} } : null;
}

export function addSpent(runId, usage = {}) {
  const run = getRun(runId);
  const s = run.spent || {};
  const next = {
    calls: (s.calls || 0) + (usage.calls ?? 1),
    tokens_in: (s.tokens_in || 0) + (usage.tokens_in || 0),
    tokens_out: (s.tokens_out || 0) + (usage.tokens_out || 0),
    cache_read: (s.cache_read || 0) + (usage.cache_read || 0),
    ms: (s.ms || 0) + (usage.ms || 0),
  };
  r('UPDATE runs SET spent = ? WHERE id = ?', JSON.stringify(next), runId);
  return next;
}
