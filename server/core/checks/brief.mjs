// 브리프에 적힌 조건이 산출물에 실제로 있는가 — 가장 "실패할 수 있는" 검사.
export function briefCheck(terms = []) {
  return {
    id: 'brief.contains', severity: 'block',
    run: (text) => {
      const lower = String(text).toLowerCase();
      const missing = terms.filter((t) => !lower.includes(String(t).toLowerCase()));
      return { ok: missing.length === 0, detail: missing.length ? `브리프 조건 누락: ${missing.join(', ')}` : `브리프 조건 ${terms.length}개 모두 포함` };
    },
  };
}
