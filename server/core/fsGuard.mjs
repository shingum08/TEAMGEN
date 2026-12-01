// 지시 위반을 프롬프트가 아니라 코드로 잡는다. 허용 목록 밖 파일이 바뀌면 되돌린다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const IGNORE = /(^|\/)(\.snap|node_modules|\.git)(\/|$)/;

function walk(dir, base = dir, out = {}) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (IGNORE.test(rel)) continue;
    if (e.isDirectory()) walk(full, base, out);
    else if (e.isFile()) {
      out[rel] = crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex');
    }
  }
  return out;
}

export function snapshot(root) {
  return { root, at: new Date().toISOString(), files: walk(root) };
}

export function diff(before, after) {
  const a = before.files || before;
  const b = after.files || after;
  const added = [], changed = [], removed = [];
  for (const k of Object.keys(b)) {
    if (!(k in a)) added.push(k);
    else if (a[k] !== b[k]) changed.push(k);
  }
  for (const k of Object.keys(a)) if (!(k in b)) removed.push(k);
  return { added, changed, removed };
}

export function saveSnap(root, tag) {
  const snap = snapshot(root);
  const dir = path.join(root, '.snap', tag);
  for (const rel of Object.keys(snap.files)) {
    const src = path.join(root, rel);
    const dst = path.join(dir, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  fs.writeFileSync(path.join(dir, '_index.json'), JSON.stringify(snap.files, null, 2));
  return snap;
}

export function restore(root, tag, rels) {
  const restored = [];
  for (const rel of rels) {
    const src = path.join(root, '.snap', tag, rel);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(root, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    restored.push(rel);
  }
  return restored;
}

/** run() 실행 전후를 비교해, allow(접두사) 밖 변경을 되돌린다. */
export async function guardTask(root, { allow = [], tag, run }) {
  saveSnap(root, tag);
  const before = snapshot(root);
  const res = await run();
  const after = snapshot(root);
  const d = diff(before, after);
  const violations = [...d.added, ...d.changed, ...d.removed]
    .filter((rel) => !allow.some((p) => rel === p || rel.startsWith(p)));
  if (violations.length) restore(root, tag, violations);
  return { res, violations: violations.map((rel) => ({ rel, action: 'restored' })), diff: d };
}
