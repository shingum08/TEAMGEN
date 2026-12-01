// 모든 경로는 여기서만 만든다. 결과물 저장 위치를 바꿀 때 한 곳만 고치면 된다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PATHS = {
  root: ROOT,
  data: path.join(ROOT, 'data'),
  blobs: path.join(ROOT, 'data', 'blobs'),
  db: path.join(ROOT, 'data', process.env.TEAMGEN_DB || 'teamgen.db'),
  prefs: path.join(ROOT, 'data', 'prefs.json'),
  logs: path.join(ROOT, 'logs'),
  workspace: path.join(ROOT, 'workspace'),
  personas: path.join(ROOT, 'personas'),
  config: path.join(ROOT, 'config', 'settings.json'),
  web: path.join(ROOT, 'web'),
};

export function ensureFolders() {
  for (const p of [PATHS.data, PATHS.blobs, PATHS.logs, PATHS.workspace]) {
    fs.mkdirSync(p, { recursive: true });
  }
}

export function settings() {
  try {
    return JSON.parse(fs.readFileSync(PATHS.config, 'utf8'));
  } catch {
    return { port: 3940, budget: { tokensPerRun: 180000, fiveHourFloor: 84 } };
  }
}

export function roomDir(roomId) {
  const dir = path.join(PATHS.workspace, roomId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
