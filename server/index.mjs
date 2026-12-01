import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { PATHS, settings, ensureFolders } from './paths.mjs';
import { db, q, g, r, nowISO, uuid } from './db.mjs';
import { createRun, getRun, listRuns, stepsOf, sweepOrphans } from './core/runStore.mjs';
import { getArtifact, listArtifacts, revsOf, readArtifact } from './core/artifactStore.mjs';
import { checksOf } from './core/checks/registry.mjs';
import { addClient, broadcast } from './events.mjs';
import { runChat } from './workflows/chat.mjs';
import { runLeader } from './workflows/leader.mjs';
import { runDesignRelay } from './workflows/designRelay.mjs';
import { runReport } from './workflows/report.mjs';
import { members } from './workflows/roster.mjs';
import { getProvider, providerName } from './providers/index.mjs';
import { status as claudeStatus } from './providers/claude.mjs';
import { log } from './util/log.mjs';

const cfg = settings();
const PORT = Number(process.env.TEAMGEN_PORT || cfg.port || 3940);

function openBrowser(port, conf) {
  if (conf.openBrowserOnStart === false || process.env.TEAMGEN_NO_OPEN) return;
  const url = `http://localhost:${port}`;
  const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  import('node:child_process').then(({ spawn }) => {
    try { spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref(); } catch {}
  });
}

function send(res, code, obj, type = 'application/json; charset=utf-8') {
  const body = type.startsWith('application/json') ? JSON.stringify(obj) : obj;
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function body(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 2e6) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { resolve({}); } });
  });
}

function ensureDefaultRoom() {
  const room = g("SELECT * FROM rooms ORDER BY created_at LIMIT 1");
  if (room) return room;
  const id = uuid();
  r('INSERT INTO rooms(id,name,kind,created_at) VALUES(?,?,?,?)', id, '전체 팀', 'group', nowISO());
  return g('SELECT * FROM rooms WHERE id = ?', id);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  try {
    if (p === '/api/health') return send(res, 200, { ok: true, provider: (await getProvider()).name, members: members.length });
    if (p === '/api/provider') {
      const st = await claudeStatus();
      return send(res, 200, { active: (await getProvider()).name, ...st });
    }
    if (p === '/api/state') {
      const rooms = q('SELECT * FROM rooms ORDER BY created_at');
      return send(res, 200, { rooms, members, provider: (await getProvider()).name, modes: ['auto', 'design', 'report', 'chat'] });
    }
    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 3000\n\n');
      addClient(res);
      return;
    }
    if (p === '/api/rooms' && req.method === 'POST') {
      const b = await body(req);
      const id = uuid();
      r('INSERT INTO rooms(id,name,kind,created_at) VALUES(?,?,?,?)', id, b.name || '새 방', 'group', nowISO());
      return send(res, 200, { room: g('SELECT * FROM rooms WHERE id = ?', id) });
    }
    if (p.match(/^\/api\/rooms\/([^/]+)\/messages$/)) {
      const roomId = p.split('/')[3];
      return send(res, 200, { messages: q('SELECT * FROM messages WHERE room_id = ? ORDER BY id LIMIT 300', roomId) });
    }
    if (p.match(/^\/api\/rooms\/([^/]+)\/send$/) && req.method === 'POST') {
      const roomId = p.split('/')[3];
      const room = g('SELECT * FROM rooms WHERE id = ?', roomId);
      if (!room) return send(res, 404, { error: '방 없음' });
      const b = await body(req);
      const text = String(b.text || '').trim();
      if (!text) return send(res, 400, { error: '내용 없음' });
      let mode = b.mode || 'auto';
      r('INSERT INTO messages(room_id,author_kind,author_id,text,meta,created_at) VALUES(?,?,?,?,?,?)',
        roomId, 'user', null, text, JSON.stringify({ mode }), nowISO());
      broadcast({ t: 'message', roomId, message: { id: Number(r.lastInsertRowid), roomId, kind: 'user', text, meta: { mode } } });

      const run = createRun({ roomId, goal: text, mode, budget: { briefTerms: [] } });
      send(res, 200, { run });
      const wf = mode === 'design' ? runDesignRelay : mode === 'report' ? runReport : runLeader;
      wf({ room, run, emit: (e) => broadcast({ ...e, roomId }) }).catch((e) => log(`wf 실패 ${mode}: ${e.stack}`));
      return;
    }
    if (p.match(/^\/api\/runs/)) {
      const id = p.split('/')[3];
      if (!id) return send(res, 200, { runs: listRuns(url.searchParams.get('room') || ensureDefaultRoom().id) });
      const run = getRun(id);
      if (!run) return send(res, 404, { error: 'run 없음' });
      return send(res, 200, { run, steps: stepsOf(id) });
    }
    if (p === '/api/artifacts') {
      const room = url.searchParams.get('room') || ensureDefaultRoom().id;
      return send(res, 200, { artifacts: listArtifacts(room) });
    }
    if (p.match(/^\/api\/artifacts\/([^/]+)$/)) {
      const id = p.split('/')[3];
      const art = getArtifact(id);
      if (!art) return send(res, 404, { error: '산출물 없음' });
      return send(res, 200, { artifact: art, revs: revsOf(id), checks: checksOf(id), decisions: q('SELECT * FROM decisions WHERE artifact_id = ? ORDER BY id', id) });
    }
    if (p.match(/^\/api\/artifacts\/([^/]+)\/decision$/) && req.method === 'POST') {
      const id = p.split('/')[3];
      const b = await body(req);
      const art = getArtifact(id);
      if (!art) return send(res, 404, { error: '산출물 없음' });
      r('INSERT INTO decisions(artifact_id,rev,from_member,anchor,body,must_fix,created_at) VALUES(?,?,?,?,?,?,?)',
        id, art.cur_rev, b.from || '사용자', b.anchor || null, String(b.body || ''), b.mustFix ? 1 : 0, nowISO());
      return send(res, 200, { ok: true });
    }
    // 산출물 원문 (리비전 지정 가능)
    if (p.match(/^\/artifact\/([^/]+)\/(\d+)$/)) {
      const [, , id, rev] = p.split('/');
      const a = readArtifact(id, Number(rev));
      if (!a) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      const kind = a.artifact.kind === 'html' ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8';
      res.writeHead(200, { 'Content-Type': kind, 'Content-Security-Policy': "sandbox allow-scripts", 'Cache-Control': 'no-store' });
      return res.end(a.content);
    }

    // 정적 파일
    const file = p === '/' ? 'index.html' : p.replace(/^\//, '');
    const full = path.join(PATHS.web, file);
    if (full.startsWith(PATHS.web) && fs.existsSync(full) && fs.statSync(full).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
      return res.end(fs.readFileSync(full));
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) {
    log(`HTTP 오류 ${p}: ${e.stack}`);
    return send(res, 500, { error: e.message });
  }
});

if (process.argv.includes('--check')) {
  (async () => {
    const pv = await getProvider();
    console.log(`provider : ${pv.name}`);
    console.log(`members  : ${members.length}`);
    console.log(`database : ${PATHS.db}`);
    const t = db.prepare('SELECT count(*) AS c FROM rooms').get();
    console.log(`rooms    : ${t.c}`);
    console.log('check OK');
    process.exit(0);
  })();
} else {
  ensureFolders();
  const orphan = sweepOrphans();
  if (orphan) log(`중단된 step ${orphan}건을 orphaned 로 정리`);
  ensureDefaultRoom();
  server.on('error', async (e) => {
    if (e.code !== 'EADDRINUSE') {
      console.error('');
      console.error(`  [X] 서버 시작 실패: ${e.message}`);
      process.exit(1);
    }
    // 이미 TEAMGEN 이 떠 있는지 확인한다. 맞으면 새로 띄우지 않고 브라우저만 연다.
    let mine = false;
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(1500) });
      const j = await r.json();
      mine = j && j.ok === true && typeof j.members === 'number';
    } catch {}
    console.log('');
    if (mine) {
      console.log(`  TEAMGEN 은 이미 실행 중입니다.  http://localhost:${PORT}`);
      console.log('  브라우저만 새로 열었습니다. (기존 창은 그대로 두세요)');
      openBrowser(PORT, cfg);
      console.log('');
      setTimeout(() => process.exit(0), 800);
      return;
    }
    console.log(`  [X] 포트 ${PORT} 를 다른 프로그램이 쓰고 있습니다.`);
    console.log('');
    console.log('  해결 방법 하나를 고르세요:');
    console.log('   1) 다른 포트로 실행:  set TEAMGEN_PORT=3950 && START.bat');
    console.log('   2) config\settings.json 의 "port" 값을 바꾸기');
    console.log('   3) 그 프로그램을 종료하기');
    console.log('');
    console.log('  포트를 쓰는 프로그램 찾기 (관리자 명령창):');
    console.log(`   netstat -ano ^| findstr :${PORT}`);
    console.log('   taskkill /PID <위에서 나온 PID> /F');
    console.log('');
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', async () => {
    const pv = await getProvider();
    console.log('');
    console.log(`  TEAMGEN  http://localhost:${PORT}`);
    console.log(`  provider : ${pv.name}${pv.name === 'stub' ? '  (stub mode - no credentials needed)' : ''}`);
    console.log(`  database : ${PATHS.db}`);
    console.log('');
    console.log('  Open the URL above in your browser. Ctrl+C to stop.');
    console.log('');
    log(`서버 시작 :${PORT} provider=${pv.name}`);
    openBrowser(PORT, cfg);
  });
}
