import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from '../paths.mjs';

const file = path.join(PATHS.logs, 'server.log');
export function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  try { fs.appendFileSync(file, line + '\n'); } catch {}
  if (process.env.TEAMGEN_VERBOSE) console.log(line);
}
