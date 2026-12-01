// 채팅은 Step 로그의 "화면"이다. 여기서 만들어지는 메시지는 steps 를 가리킨다.
import { r, nowISO } from '../db.mjs';
import { broadcast } from '../events.mjs';

export function postMessage({ roomId, kind = 'agent', authorId = null, text, runId = null, stepId = null, meta = {} }) {
  r('INSERT INTO messages(room_id,author_kind,author_id,text,run_id,step_id,meta,created_at) VALUES(?,?,?,?,?,?,?,?)',
    roomId, kind, authorId, text, runId, stepId, JSON.stringify(meta), nowISO());
  const id = r.lastInsertRowid;
  broadcast({ t: 'message', roomId, message: { id: Number(id), roomId, kind, authorId, text, runId, stepId, meta, createdAt: nowISO() } });
  return Number(id);
}
