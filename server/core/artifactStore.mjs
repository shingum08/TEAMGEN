// 산출물은 "경로 문자열"이 아니라 내용 주소(blob) + 리비전으로 저장한다.
// 협업은 같은 artifact의 다음 rev를 만드는 일이 된다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PATHS } from '../paths.mjs';
import { q, g, r, nowISO, uuid } from '../db.mjs';

export function putBlob(content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
  const hash = crypto.createHash('sha1').update(buf).digest('hex');
  const file = path.join(PATHS.blobs, hash.slice(0, 2), hash);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
  }
  return { hash, bytes: buf.length };
}

export function getBlob(hash) {
  const file = path.join(PATHS.blobs, hash.slice(0, 2), hash);
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
}

export function getArtifact(id) {
  return g('SELECT * FROM artifacts WHERE id = ?', id) || null;
}

export function findArtifact(roomId, name) {
  return g('SELECT * FROM artifacts WHERE room_id = ? AND name = ?', roomId, name) || null;
}

/** 이름이 같으면 새 리비전을 만들고, 없으면 새 산출물을 만든다. */
export function putArtifact({ roomId, kind, name, content, byStep = null, note = '' }) {
  const { hash, bytes } = putBlob(content);
  let art = findArtifact(roomId, name);
  if (!art) {
    art = { id: uuid(), cur_rev: 0 };
    r('INSERT INTO artifacts(id,room_id,kind,name,status,cur_rev,created_at) VALUES(?,?,?,?,?,?,?)',
      art.id, roomId, kind, name, 'draft', 0, nowISO());
  }
  const cur = getArtifact(art.id);
  if (cur.cur_rev > 0) {
    const last = g('SELECT blob_hash FROM artifact_revs WHERE artifact_id = ? AND rev = ?', art.id, cur.cur_rev);
    if (last?.blob_hash === hash) {
      return { artifact: cur, rev: cur.cur_rev, unchanged: true };
    }
  }
  const rev = cur.cur_rev + 1;
  r('INSERT INTO artifact_revs(artifact_id,rev,blob_hash,by_step,note,bytes,created_at) VALUES(?,?,?,?,?,?,?)',
    art.id, rev, hash, byStep, note, bytes, nowISO());
  r('UPDATE artifacts SET cur_rev = ? WHERE id = ?', rev, art.id);
  return { artifact: getArtifact(art.id), rev, unchanged: false };
}

export function readArtifact(id, rev = null) {
  const art = getArtifact(id);
  if (!art) return null;
  const useRev = rev ?? art.cur_rev;
  const row = g('SELECT * FROM artifact_revs WHERE artifact_id = ? AND rev = ?', id, useRev);
  if (!row) return null;
  const buf = getBlob(row.blob_hash);
  return { artifact: art, rev: useRev, note: row.note, bytes: row.bytes, content: buf ? buf.toString('utf8') : '' };
}

export function revsOf(id) {
  return q('SELECT * FROM artifact_revs WHERE artifact_id = ? ORDER BY rev DESC', id);
}

export function listArtifacts(roomId) {
  return q('SELECT * FROM artifacts WHERE room_id = ? ORDER BY created_at DESC', roomId);
}

export function setArtifactStatus(id, status) {
  r('UPDATE artifacts SET status = ? WHERE id = ?', status, id);
}

/** 두 리비전의 줄 단위 차이 요약 (전체 diff는 아니고 "몇 줄 늘고 줄었나") */
export function diffStat(id, revA, revB) {
  const a = readArtifact(id, revA), b = readArtifact(id, revB);
  if (!a || !b) return null;
  const al = a.content.split('\n'), bl = b.content.split('\n');
  let same = 0;
  const setB = new Map();
  for (const line of bl) setB.set(line, (setB.get(line) || 0) + 1);
  for (const line of al) {
    const c = setB.get(line) || 0;
    if (c > 0) { same += 1; setB.set(line, c - 1); }
  }
  return { from: revA, to: revB, added: bl.length - same, removed: al.length - same, lines: bl.length };
}
