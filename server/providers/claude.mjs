// 실제 Claude(Agent SDK). 설치돼 있지 않으면 이 모듈은 조용히 실패하고 stub 으로 넘어간다.
let sdk = null;
let sdkErr = null;

export async function available() {
  if (sdk) return true;
  try { sdk = await import('@anthropic-ai/claude-agent-sdk'); return true; }
  catch (e) { sdkErr = e.message; return false; }
}
export const reason = () => sdkErr;

/** Claude 연결 상태 진단 — UI 에 그대로 보여 준다. */
export async function status() {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const home = os.homedir();
  const credFiles = [
    path.join(home, '.claude', '.credentials.json'),
    path.join(home, '.claude.json'),
    path.join(home, '.config', 'claude', '.credentials.json'),
  ];
  const found = credFiles.filter((f) => { try { return fs.existsSync(f); } catch { return false; } });
  let cli = false;
  try {
    const { spawnSync } = await import('node:child_process');
    cli = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' }).status === 0;
  } catch {}
  return {
    sdk: await available(),
    sdkError: sdkErr,
    cli,
    credentials: found,
    envKey: Boolean(process.env.ANTHROPIC_API_KEY),
    loggedIn: found.length > 0 || Boolean(process.env.ANTHROPIC_API_KEY),
  };
}

export async function call({ system, prompt, model = 'sonnet', maxTurns = 4, effort, signal }) {
  if (!(await available())) throw new Error(`SDK 없음: ${sdkErr}`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1000 * 60 * 10);
  if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true });

  let text = '';
  let usage = { tokens_in: 0, tokens_out: 0, cache_read: 0 };
  let rate = null;
  try {
    for await (const m of sdk.query({
      prompt,
      options: {
        model,
        systemPrompt: system,
        maxTurns,
        settingSources: [],
        permissionMode: 'dontAsk',
        disallowedTools: ['*'],
        abortController: controller,
        ...(effort ? { effort } : {}),
      },
    })) {
      if (m.type === 'assistant') {
        for (const b of m.message?.content ?? []) if (b.type === 'text') text += b.text;
      } else if (m.type === 'result') {
        usage = {
          tokens_in: m.usage?.input_tokens ?? usage.tokens_in,
          tokens_out: m.usage?.output_tokens ?? usage.tokens_out,
          cache_read: m.usage?.cache_read_input_tokens ?? 0,
        };
      } else if (m.type === 'rate_limit_event') {
        rate = m.rate_limit_info ?? m;
      }
    }
  } finally { clearTimeout(timer); }
  return { text: text.trim(), usage, model, rate };
}
