import { settings } from '../paths.mjs';
import * as stub from './stub.mjs';
import * as claude from './claude.mjs';
import { log } from '../util/log.mjs';

let resolved = null;

export async function getProvider() {
  if (resolved) return resolved;
  const want = settings().provider || 'auto';
  if (want === 'stub') { resolved = { name: 'stub', call: stub.call }; return resolved; }
  if (want === 'claude' || want === 'auto') {
    if (await claude.available()) { resolved = { name: 'claude', call: claude.call }; return resolved; }
    log(`Claude SDK 없음 → 가짜 응답 모드로 실행 (${claude.reason()})`);
  }
  resolved = { name: 'stub', call: stub.call };
  return resolved;
}

export function resetProvider() { resolved = null; }
export async function providerName() { return (await getProvider()).name; }
