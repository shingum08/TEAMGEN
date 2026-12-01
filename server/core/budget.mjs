// 호출 "횟수"가 아니라 "토큰"으로 통제한다. 넘으면 비싼 것부터 강등한다.
export const estimate = (text) => Math.ceil(String(text || '').length / 3.2);

const EFFORT_LADDER = ['high', 'medium', 'low'];
const MODEL_LADDER = ['opus', 'sonnet', 'haiku'];

export function makeBudget(cfg = {}, run = {}) {
  const total = Number(run.budget?.tokens || cfg.tokensPerRun || 180000);
  const spent = run.spent || {};
  const used = (spent.tokens_in || 0) + (spent.tokens_out || 0);
  return {
    total,
    used,
    get remaining() { return Math.max(0, this.total - this.used); },
    get pct() { return this.total ? this.used / this.total : 0; },
    get exhausted() { return this.used >= this.total; },
    /** 남은 예산 비율에 따라 단계적으로 낮춘다 */
    degrade(effort = 'medium', model = 'sonnet') {
      const p = this.pct;
      let e = effort, m = model;
      if (p > 0.95) return { effort: 'low', model: 'haiku', skip: true };
      if (p > 0.8) { e = 'low'; m = MODEL_LADDER[Math.min(MODEL_LADDER.indexOf(model) + 1, 2)] || 'haiku'; }
      else if (p > 0.6) {
        const i = EFFORT_LADDER.indexOf(effort);
        e = EFFORT_LADDER[Math.min(i + 1, EFFORT_LADDER.length - 1)] || 'low';
      }
      return { effort: e, model: m, skip: false };
    },
  };
}
