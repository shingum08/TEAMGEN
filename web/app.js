const $ = (s) => document.querySelector(s);
const api = async (path, opt) => (await fetch(path, opt)).json();
let state = { rooms: [], members: [], provider: '' };
let roomId = null, mode = 'auto', openArt = null, runs = [], arts = [], prov = null;

function esc(s) {
  return String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

async function boot() {
  state = await api('/api/state');
  roomId = state.rooms[0]?.id || null;
  prov = await api('/api/provider');
  const b = $('#prov');
  b.textContent = prov.active === 'claude' ? 'claude' : 'stub';
  b.style.color = prov.active === 'claude' ? 'var(--ok)' : 'var(--muted)';
  b.title = prov.active === 'claude' ? 'Claude 계정으로 실행 중' : '가짜 응답 모드 — Claude 미연결';
  renderRooms(); renderMembers();
  await loadRoom();
  connect();
}

function renderRooms() {
  $('#rooms').innerHTML = state.rooms.map((r) =>
    `<div class="room ${r.id === roomId ? 'on' : ''}" data-id="${r.id}"><span>${esc(r.name)}</span></div>`).join('');
  document.querySelectorAll('.room').forEach((el) => el.addEventListener('click', async () => {
    roomId = el.dataset.id; renderRooms(); await loadRoom();
  }));
}

function renderMembers() {
  $('#members').innerHTML = state.members.map((m) =>
    `<div class="mem ${m.tags.includes('design') ? 'd' : ''}"><i></i>${esc(m.name)}<small>${m.model}</small></div>`).join('');
}

async function loadRoom() {
  if (!roomId) return;
  $('#roomName').textContent = state.rooms.find((r) => r.id === roomId)?.name || '';
  const { messages } = await api(`/api/rooms/${roomId}/messages`);
  $('#thread').innerHTML = '';
  for (const m of messages) addMessage(m, false);
  await loadRuns(); await loadArts();
  scrollBottom();
}

function addMessage(m, scroll = true) {
  const who = m.author_id ? (state.members.find((x) => x.id === m.author_id)?.name || m.author_id) : (m.kind === 'user' ? '나' : '시스템');
  const meta = m.meta || {};
  const chips = [];
  if (meta.artifactId) chips.push(`<span class="chip" data-art="${meta.artifactId}">rev ${meta.rev} 보기</span>`);
  const el = document.createElement('div');
  el.className = `msg ${m.kind === 'user' ? 'user' : m.kind === 'system' ? 'system' : ''}`;
  el.innerHTML = `<div class="who"><b>${esc(who)}</b><span>${esc(meta.stage || m.kind)}</span></div>
    <div class="bubble">${esc(m.text)}</div>${chips.length ? `<div class="art">${chips.join('')}</div>` : ''}`;
  el.querySelectorAll('[data-art]').forEach((c) => c.addEventListener('click', () => openArtifact(c.dataset.art)));
  $('#thread').appendChild(el);
  if (scroll) scrollBottom();
}
const scrollBottom = () => { const t = $('#thread'); t.scrollTop = t.scrollHeight; };

async function showProvider() {
  const lines = [
    prov.active === 'claude' ? '현재: Claude 계정으로 실행 중' : '현재: 가짜 응답(stub) 모드',
    '',
    `SDK 설치: ${prov.sdk ? '예' : '아니오'}${prov.sdkError ? ` (${prov.sdkError.slice(0, 60)})` : ''}`,
    `Claude Code CLI: ${prov.cli ? '있음' : '없음'}`,
    `로그인 자격증명: ${prov.loggedIn ? `있음 (${prov.credentials.length}개 파일)` : '없음'}`,
    `ANTHROPIC_API_KEY: ${prov.envKey ? '설정됨' : '없음'}`,
    '',
    prov.active === 'claude' ? '실제 모델로 동작합니다.' : '2_install.bat 실행 → Claude 로그인 후 START.bat 재시작',
  ];
  $('#detail').innerHTML = `<h3>Claude 연결</h3><pre style="white-space:pre-wrap;font-family:var(--mono);font-size:11px;line-height:1.9;color:var(--ink2)">${esc(lines.join('\n'))}</pre>`;
}

async function loadRuns() {
  const data = await api(`/api/runs?room=${roomId}`);
  runs = data.runs || [];
  $('#runCount').textContent = runs.length;
  $('#runs').innerHTML = runs.map((r) => `
    <div class="run" data-id="${r.id}">
      <div class="h"><span>${esc(r.mode)}</span><span class="st ${r.status}">${r.status}</span></div>
      <div class="g">${esc(r.goal)}</div>
      <div class="m"><span>호출 ${r.spent?.calls || 0}</span><span>토큰 ${((r.spent?.tokens_in || 0) + (r.spent?.tokens_out || 0)).toLocaleString()}</span></div>
    </div>`).join('') || '<div class="empty">아직 실행이 없습니다.</div>';
  document.querySelectorAll('.run').forEach((el) => el.addEventListener('click', () => showRun(el.dataset.id)));
}

async function loadArts() {
  const data = await api(`/api/artifacts?room=${roomId}`);
  arts = data.artifacts || [];
  $('#arts').innerHTML = arts.map((a) => `
    <div class="art" data-id="${a.id}">
      <div class="h"><span>${esc(a.name)}</span><span class="st ${a.status}">${a.status}</span></div>
      <div class="r">rev ${a.cur_rev} · ${a.kind}</div>
    </div>`).join('') || '<div class="empty">산출물 없음</div>';
  document.querySelectorAll('.art').forEach((el) => el.addEventListener('click', () => openArtifact(el.dataset.id)));
}

async function showRun(id) {
  const { run, steps } = await api(`/api/runs/${id}`);
  $('#detail').innerHTML = `<h3>실행 ${esc(run.mode)} · ${esc(run.status)}</h3>
    <div class="mono" style="color:var(--muted)">호출 ${run.spent.calls || 0} · 토큰 ${((run.spent.tokens_in || 0) + (run.spent.tokens_out || 0)).toLocaleString()} · 캐시 ${(run.spent.cache_read || 0).toLocaleString()}</div>
    ${steps.map((s) => `<div class="chk ${s.status === 'done' ? 'pass' : 'fail'}"><i>${s.seq}</i><span>${esc(s.kind)} · ${esc(s.member_id || '')} · ${esc(s.model || '')} · ${esc(s.status)}${s.usage ? ` · ${s.usage.tokens_out || 0}tok` : ''}</span></div>`).join('')}`;
}

async function openArtifact(id) {
  openArt = id;
  const d = await api(`/api/artifacts/${id}`);
  const a = d.artifact;
  const pass = d.checks.filter((c) => c.ok).length;
  $('#detail').innerHTML = `
    <h3>${esc(a.name)} <span class="mono" style="color:var(--muted)">rev ${a.cur_rev}</span></h3>
    <div class="mono" style="color:var(--muted)">검사 ${pass}/${d.checks.length} 통과 · 리비전 ${d.revs.length}개</div>
    ${d.checks.map((c) => `<div class="chk ${c.ok ? 'pass' : 'fail'}"><i>${c.ok ? '✓' : '✕'}</i><span>${esc(c.check_id)} — ${esc(c.detail)}</span></div>`).join('')}
    ${a.kind === 'html' ? `<iframe class="frame" src="/artifact/${a.id}/${a.cur_rev}" sandbox="allow-scripts"></iframe>` : ''}
    <div style="margin-top:10px">${d.revs.map((r) => `<span class="chip" data-rev="${r.rev}">rev ${r.rev}</span>`).join(' ')}</div>
    <h3 style="margin-top:14px">코멘트</h3>
    ${d.decisions.map((x) => `<div class="dec"><b>${esc(x.from_member || '')}${x.must_fix ? ' · must-fix' : ''}${x.resolved_rev ? ` → rev ${x.resolved_rev} 반영` : ''}</b>${esc(x.body).slice(0, 160)}</div>`).join('') || '<div class="empty">없음</div>'}`;
  document.querySelectorAll('[data-rev]').forEach((c) => c.addEventListener('click', () => {
    const f = document.querySelector('.frame');
    if (f) f.src = `/artifact/${id}/${c.dataset.rev}`;
  }));
}

function connect() {
  const es = new EventSource('/api/events');
  es.onopen = () => { $('#conn').textContent = '실시간 연결'; };
  es.onerror = () => { $('#conn').textContent = '재연결 중'; };
  es.onmessage = async (ev) => {
    const e = JSON.parse(ev.data);
    if (e.t === 'message' && e.roomId === roomId) { addMessage(e.message); }
    if (e.t === 'step') { $('#conn').textContent = e.status === 'running' ? `${e.member || ''} 작업 중` : '실시간 연결'; }
    if (e.t === 'step' && (e.status === 'done' || e.status === 'reused')) { loadRuns(); }
  };
}

$('#prov').addEventListener('click', showProvider);

$('#send').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const text = $('#input').value.trim();
  if (!text || !roomId) return;
  $('#input').value = ''; $('#go').disabled = true;
  await api(`/api/rooms/${roomId}/send`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, mode }),
  });
  setTimeout(async () => { await loadRuns(); await loadArts(); $('#go').disabled = false; }, 400);
});

document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', () => {
  mode = b.dataset.mode;
  document.querySelectorAll('.mode').forEach((x) => x.classList.toggle('on', x === b));
}));

$('#newRoom').addEventListener('click', async () => {
  const name = prompt('방 이름');
  if (!name) return;
  const { room } = await api('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
  state.rooms.push(room); roomId = room.id; renderRooms(); await loadRoom();
});

$('#input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#send').requestSubmit(); }
});
boot();
