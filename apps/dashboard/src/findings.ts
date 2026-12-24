export interface Finding {
  ruleId: string;
  severity: string;
  description: string;
  path: string;
  resolution: string;
  explanation: string;
}

export function filterFindings(findings: Finding[], severity: string, query: string): Finding[] {
  const needle = query.trim().toLowerCase();
  return findings.filter(
    (finding) =>
      (severity === "all" || finding.severity === severity) &&
      [finding.ruleId, finding.description, finding.path].some((text) => text.toLowerCase().includes(needle)),
  );
}
