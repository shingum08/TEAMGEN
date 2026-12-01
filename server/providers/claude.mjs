// 실제 Claude(Agent SDK). 설치돼 있지 않으면 이 모듈은 조용히 실패하고 stub 으로 넘어간다.
let sdk = null;
let sdkErr = null;

export async function available() {
  if (sdk) return true;
  try { sdk = await import('@anthropic-ai/claude-agent-sdk'); return true; }
  catch (e) { sdkErr = e.message; return false; }
}
export const reason = () => sdkErr;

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
