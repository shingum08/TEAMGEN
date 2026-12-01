// 보고서 계약: 숫자를 쓰면 출처가 있어야 하고, "확인 필요"는 표시되어야 한다.
export const reportChecks = [
  {
    id: 'report.citations', severity: 'warn',
    run: (md) => {
      const numbers = (md.match(/\d[\d,.]*\s*(원|%|명|개|억|만)/g) || []).length;
      const links = (md.match(/\]\((https?:[^)]+)\)/g) || []).length;
      return { ok: numbers === 0 || links > 0, detail: `수치 ${numbers}개 · 출처 링크 ${links}개` };
    },
  },
  {
    id: 'report.unverified', severity: 'info',
    run: (md) => ({ ok: true, detail: `"확인 필요" ${(md.match(/확인 필요/g) || []).length}건` }),
  },
  {
    id: 'report.length', severity: 'warn',
    run: (md) => {
      const words = md.replace(/\s+/g, ' ').trim().split(' ').length;
      return { ok: words >= 120, detail: `${words}단어` };
    },
  },
];
