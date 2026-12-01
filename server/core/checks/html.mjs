// HTML 산출물 계약. 프롬프트가 아니라 코드가 판정한다. 실패하면 "실패할 수 있는" 검사여야 한다.
const stripRoot = (html) => html.replace(/:root\s*\{[\s\S]*?\}/g, '');

export const htmlChecks = [
  {
    id: 'html.viewport', severity: 'block',
    run: (h) => ({ ok: /<meta[^>]+name=["']viewport["']/i.test(h), detail: 'viewport 메타 없음 → 모바일 확대/축소 불가' }),
  },
  {
    id: 'html.fonts', severity: 'warn',
    run: (h) => ({
      ok: /fonts\.(googleapis|gstatic)|cdn\.jsdelivr|@font-face/i.test(h),
      detail: '웹폰트 로딩 없음 → 시스템 글꼴로 퇴보',
    }),
  },
  {
    id: 'html.anchors', severity: 'warn',
    run: (h) => {
      const n = (h.match(/data-sec=/g) || []).length;
      return { ok: n >= 3, detail: `data-sec 앵커 ${n}개 (3개 이상 권장)` };
    },
  },
  {
    id: 'html.tokens', severity: 'warn',
    run: (h) => {
      const body = stripRoot(h);
      const hex = (body.match(/#[0-9a-fA-F]{3,8}\b/g) || []).filter((x) => !/^#[0-9a-fA-F]{0,2}$/.test(x));
      return { ok: hex.length === 0, detail: hex.length ? `:root 밖 하드코딩 색 ${hex.length}개 (${hex.slice(0, 3).join(' ')})` : '토큰만 사용' };
    },
  },
  {
    id: 'html.size', severity: 'block',
    run: (h) => ({ ok: Buffer.byteLength(h) < 600 * 1024, detail: `크기 ${(Buffer.byteLength(h) / 1024).toFixed(0)}KB` }),
  },
  {
    id: 'html.a11y-lang', severity: 'warn',
    run: (h) => ({ ok: /<html[^>]+lang=/i.test(h), detail: 'lang 속성 없음' }),
  },
];
