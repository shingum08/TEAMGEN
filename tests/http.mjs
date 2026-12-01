// 실제 서버를 띄워 HTTP 경로를 확인한다.
process.env.TEAMGEN_PORT = '3957';
process.env.TEAMGEN_DB = 'http.db';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
for (const f of ['http.db', 'http.db-wal', 'http.db-shm']) fs.rmSync(path.join(root, 'data', f), { force: true });

const srv = spawn(process.execPath, ['--no-warnings', 'server/index.mjs'], {
  cwd: root, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'],
});
srv.stdout.on('data', (d) => process.stdout.write(String(d).split('\n').map((l) => '  | ' + l).join('\n') + '\n'));
srv.stderr.on('data', (d) => process.stdout.write('  ! ' + d));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let out = 0, bad = 0;
const ok = (n, c, e = '') => { if (c) { out++; console.log(`  ✓ ${n}`); } else { bad++; console.log(`  ✗ ${n} ${e}`); } };

try {
  await wait(900);
  const health = await (await fetch('http://127.0.0.1:3957/api/health')).json();
  ok('health', health.ok === true);
  ok('provider 보고', ['stub', 'claude'].includes(health.provider), health.provider);

  const state = await (await fetch('http://127.0.0.1:3957/api/state')).json();
  ok('기본 방 생성', state.rooms.length >= 1);
  const roomId = state.rooms[0].id;

  const html = await (await fetch('http://127.0.0.1:3957/')).text();
  ok('웹 페이지', html.includes('TEAMGEN'));

  const r1 = await (await fetch(`http://127.0.0.1:3957/api/rooms/${roomId}/send`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '구독형 독서 서비스 랜딩 첫 화면 시안', mode: 'design' }),
  })).json();
  ok('실행 생성', !!r1.run?.id);

  for (let i = 0; i < 30; i++) {
    await wait(200);
    const run = await (await fetch(`http://127.0.0.1:3957/api/runs/${r1.run.id}`)).json();
    if (run.run.status === 'done' || run.run.status === 'failed') break;
  }
  const run = await (await fetch(`http://127.0.0.1:3957/api/runs/${r1.run.id}`)).json();
  ok('디자인 실행 완료', run.run.status === 'done', run.run.error || '');
  ok('step 기록', run.steps.length >= 6, `${run.steps.length}`);

  const arts = await (await fetch(`http://127.0.0.1:3957/api/artifacts?room=${roomId}`)).json();
  const fin = arts.artifacts.find((a) => a.name === '최종 디자인');
  ok('최종 산출물', !!fin);

  const raw = await fetch(`http://127.0.0.1:3957/artifact/${fin.id}/${fin.cur_rev}`);
  const body = await raw.text();
  ok('산출물 서빙', raw.status === 200 && body.includes('<!doctype html'));
  ok('sandbox CSP', (raw.headers.get('content-security-policy') || '').includes('sandbox'));

  const det = await (await fetch(`http://127.0.0.1:3957/api/artifacts/${fin.id}`)).json();
  ok('검사 조회', det.checks.length >= 5, `${det.checks.length}`);
} catch (e) {
  bad++; console.log('  ✗ 예외', e.message);
} finally {
  srv.kill();
}
console.log(`\nHTTP: ${out} 통과 · ${bad} 실패`);
process.exit(bad ? 1 : 0);
