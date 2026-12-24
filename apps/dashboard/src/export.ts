import type { Report } from "./api.ts";

// File names come from the scanned repository, so they must not break out of Markdown code spans.
const code = (text: string) => `\`${text.replace(/[`\r\n]/g, "?")}\``;

export function toJson(report: Report): string {
  return JSON.stringify(report, null, 2) + "\n";
}

export function toMarkdown(report: Report): string {
  const languages = Object.entries(report.languages).map(([name, count]) => `${name} (${count})`);
  const lines = [
    "# RepoReady report",
    "",
    `- Files: ${report.files}`,
    `- Directories: ${report.directories}`,
    ...(report.score === undefined ? [] : [`- Score: ${report.score}/100`]),
    `- Languages: ${languages.join(", ") || "None detected"}`,
    `- Build systems: ${report.buildSystems.join(", ") || "None detected"}`,
    "",
  ];
  if (report.truncated) {
    lines.push("> The scan hit its entry limit. Results are incomplete.", "");
  }
  lines.push(`## Findings (${report.findings.length})`, "");
  for (const finding of report.findings) {
    lines.push(
      `### ${finding.ruleId}: ${finding.description}`,
      "",
      `- Severity: ${finding.severity}`,
      `- Path: ${code(finding.path)}`,
      `- Fix: ${finding.resolution}`,
      `- Why: ${finding.explanation}`,
      "",
    );
  }
  return lines.join("\n");
}
