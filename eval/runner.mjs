// 골든 셋: 같은 브리프를 여러 번 돌려 체크 통과율·토큰·시간을 비교한다.
import fs from 'node:fs';
import path from 'node:path';
process.env.TEAMGEN_DB = 'eval.db';
const root = path.resolve(import.meta.dirname, '..');
for (const f of ['eval.db', 'eval.db-wal', 'eval.db-shm']) fs.rmSync(path.join(root, 'data', f), { force: true });

const { r, g, nowISO, uuid } = await import('../server/db.mjs');
const { createRun, getRun } = await import('../server/core/runStore.mjs');
const { listArtifacts } = await import('../server/core/artifactStore.mjs');
const { checksOf } = await import('../server/core/checks/registry.mjs');
const { runDesignRelay } = await import('../server/workflows/designRelay.mjs');
const { runReport } = await import('../server/workflows/report.mjs');

const golden = JSON.parse(fs.readFileSync(path.join(root, 'eval', 'golden', 'cases.json'), 'utf8'));
const rows = [];
for (const c of golden.cases) {
  const roomId = uuid();
  r('INSERT INTO rooms(id,name,kind,created_at) VALUES(?,?,?,?)', roomId, c.id, 'group', nowISO());
  const run = createRun({ roomId, goal: c.goal, mode: c.mode });
  const t0 = Date.now();
  await (c.mode === 'design' ? runDesignRelay : runReport)({ room: g('SELECT * FROM rooms WHERE id = ?', roomId), run, emit: () => {} });
  const done = getRun(run.id);
  const art = listArtifacts(roomId).find((a) => a.name === (c.mode === 'design' ? '최종 디자인' : '보고서'));
  const cks = art ? checksOf(art.id) : [];
  rows.push({
    id: c.id, mode: c.mode, status: done.status,
    pass: cks.filter((x) => x.ok).length, total: cks.length,
    tokens: (done.spent.tokens_in || 0) + (done.spent.tokens_out || 0),
    ms: Date.now() - t0,
  });
}
console.table(rows);
const rate = rows.reduce((s, x) => s + (x.total ? x.pass / x.total : 0), 0) / rows.length;
console.log(`평균 체크 통과율 ${(rate * 100).toFixed(1)}% · 총 토큰 ${rows.reduce((s, x) => s + x.tokens, 0).toLocaleString()}`);
