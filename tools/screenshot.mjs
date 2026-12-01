// Edge/Chrome headless 로 HTML 을 PNG 로. 추가 설치 없이 PC 브라우저를 쓴다.
// 사용: node tools/screenshot.mjs <html경로|URL> <출력.png> [가로] [세로]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const [target, out, w = '1440', h = '2400'] = process.argv.slice(2);
if (!target || !out) { console.error('사용법: node tools/screenshot.mjs <경로|URL> <출력.png> [가로] [세로]'); process.exit(2); }

const cands = [
  process.env.TEAMGEN_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
].filter(Boolean);
const bin = cands.find((c) => fs.existsSync(c));
if (!bin) { console.error('브라우저를 찾지 못했습니다. TEAMGEN_BROWSER 환경변수로 경로를 지정하세요.'); process.exit(2); }

const url = /^https?:/.test(target) ? target : pathToFileURL(path.resolve(target)).href;
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const args = [`--headless=new`, `--disable-gpu`, `--hide-scrollbars`, `--screenshot=${path.resolve(out)}`,
  `--window-size=${w},${h}`, `--virtual-time-budget=3000`, url];
const r = spawnSync(bin, args, { encoding: 'utf8' });
if (!fs.existsSync(out)) {
  const r2 = spawnSync(bin, [`--headless`, `--disable-gpu`, `--screenshot=${path.resolve(out)}`, `--window-size=${w},${h}`, url], { encoding: 'utf8' });
  if (!fs.existsSync(out)) { console.error('캡처 실패', r.stderr || r2.stderr); process.exit(1); }
}
console.log(`저장: ${out} (${w}x${h})`);
