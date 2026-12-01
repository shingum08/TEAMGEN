// SQLite 한 파일. 마이그레이션은 "없으면 만든다" 방식이라 기존 DB도 그대로 쓴다.
import { DatabaseSync } from 'node:sqlite';
import { PATHS, ensureFolders } from './paths.mjs';

ensureFolders();
export const db = new DatabaseSync(PATHS.db);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

export const n = (v) => (v === undefined || v === null ? null : v);
export const nowISO = () => new Date().toISOString();
export const uuid = () => crypto.randomUUID();

export function q(sql, ...args) { return db.prepare(sql).all(...args.map(n)); }
export function g(sql, ...args) { return db.prepare(sql).get(...args.map(n)); }
export function r(sql, ...args) { return db.prepare(sql).run(...args.map(n)); }

db.exec(`
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'group',
  created_at TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  author_kind TEXT NOT NULL,            -- user | agent | system
  author_id TEXT, text TEXT NOT NULL DEFAULT '',
  run_id TEXT, step_id TEXT,
  meta TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room_id, id);

-- 실행 1건
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  goal TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'chat',    -- chat | design | report
  plan TEXT,
  budget TEXT,
  spent TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'planned',
  error TEXT,
  created_at TEXT NOT NULL, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_runs_room ON runs(room_id, created_at);

-- 모델 호출 1회 = Step. 출력 원문을 요약하지 않고 저장한다.
CREATE TABLE IF NOT EXISTS steps (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL,
  member_id TEXT, model TEXT, effort TEXT,
  input_hash TEXT,
  output TEXT,
  usage TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  error TEXT,
  started_at TEXT, ended_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_steps_run ON steps(run_id, seq);
CREATE INDEX IF NOT EXISTS idx_steps_hash ON steps(input_hash);

CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY, room_id TEXT NOT NULL,
  kind TEXT NOT NULL, name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  cur_rev INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_artifacts_room ON artifacts(room_id);

CREATE TABLE IF NOT EXISTS artifact_revs (
  artifact_id TEXT NOT NULL, rev INTEGER NOT NULL,
  blob_hash TEXT NOT NULL, by_step TEXT, note TEXT, bytes INTEGER,
  created_at TEXT NOT NULL,
  PRIMARY KEY (artifact_id, rev)
);

CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artifact_id TEXT NOT NULL, rev INTEGER NOT NULL,
  check_id TEXT NOT NULL, severity TEXT NOT NULL DEFAULT 'warn',
  ok INTEGER NOT NULL, detail TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_checks_artifact ON checks(artifact_id, rev);

CREATE TABLE IF NOT EXISTS decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artifact_id TEXT NOT NULL, rev INTEGER NOT NULL,
  from_member TEXT, anchor TEXT, body TEXT NOT NULL,
  must_fix INTEGER NOT NULL DEFAULT 0,
  resolved_rev INTEGER, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_decisions_artifact ON decisions(artifact_id);

CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
`);

// 기존 DB에 컬럼이 없을 때만 추가 (하위 호환)
function ensureColumn(table, col, decl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${decl}`);
}
ensureColumn('messages', 'run_id', 'TEXT');
ensureColumn('messages', 'step_id', 'TEXT');
ensureColumn('runs', 'mode', "TEXT NOT NULL DEFAULT 'chat'");
ensureColumn('steps', 'input_hash', 'TEXT');

export function kvGet(k, fallback = null) {
  const row = g('SELECT v FROM kv WHERE k = ?', k);
  if (!row) return fallback;
  try { return JSON.parse(row.v); } catch { return fallback; }
}
export function kvSet(k, v) { r('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }
