import { r, q, nowISO } from '../../db.mjs';
import { htmlChecks } from './html.mjs';
import { reportChecks } from './report.mjs';
import { briefCheck } from './brief.mjs';

const BY_KIND = { html: htmlChecks, md: reportChecks, report: reportChecks, text: [] };

export function runChecks({ content, kind = 'html', briefTerms = [] }) {
  const list = [...(BY_KIND[kind] || [])];
  if (briefTerms.length) list.push(briefCheck(briefTerms));
  return list.map((c) => {
    let out;
    try { out = c.run(content); } catch (e) { out = { ok: false, detail: `검사 오류: ${e.message}` }; }
    return { check_id: c.id, severity: c.severity, ok: out.ok ? 1 : 0, detail: out.detail };
  });
}

export function persist(artifactId, rev, rows) {
  for (const row of rows) {
    r('INSERT INTO checks(artifact_id,rev,check_id,severity,ok,detail,created_at) VALUES(?,?,?,?,?,?,?)',
      artifactId, rev, row.check_id, row.severity, row.ok, row.detail, nowISO());
  }
  return rows;
}

export function checksOf(artifactId, rev = null) {
  const art = q('SELECT * FROM artifacts WHERE id = ?', artifactId)[0];
  const useRev = rev ?? art?.cur_rev ?? 0;
  return q('SELECT * FROM checks WHERE artifact_id = ? AND rev = ? ORDER BY id', artifactId, useRev);
}

export function blocked(artifactId, rev) {
  return q("SELECT * FROM checks WHERE artifact_id = ? AND rev = ? AND severity = 'block' AND ok = 0", artifactId, rev);
}
