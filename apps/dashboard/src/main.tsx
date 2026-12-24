import { StrictMode, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import { scanRepository, type Report } from "./api.ts";
import { filterFindings } from "./findings.ts";
import { toJson, toMarkdown } from "./export.ts";
import "./styles.css";

function App() {
  const [path, setPath] = useState("");
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setReport(undefined);
    try {
      // Windows "Copy as path" wraps the path in quotes.
      setReport(await scanRepository(path.trim().replace(/^"(.*)"$/, "$1")));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>RepoReady</h1>
      <p>Make every repository ready for its next contributor.</p>

      <form onSubmit={submit}>
        <label htmlFor="path">Repository folder (full path)</label>
        <div>
          <input id="path" value={path} onChange={(e) => setPath(e.target.value)} required />
          <button disabled={busy}>{busy ? "Scanning..." : "Scan"}</button>
        </div>
      </form>

      {error && <p role="alert">{error}</p>}
      {report && <Results report={report} />}
    </main>
  );
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function Results({ report }: { report: Report }) {
  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");
  const shown = filterFindings(report.findings, severity, query);
  const severities = [...new Set(report.findings.map((finding) => finding.severity))].sort();
  const languages = Object.entries(report.languages).map(([name, count]) => `${name} (${count})`);

  return (
    <section aria-live="polite">
      <h2>{report.findings.length === 0 ? "No findings" : `Findings: ${report.findings.length}`}</h2>
      <div className="exports">
        <button type="button" onClick={() => download("repoready-report.json", "application/json", toJson(report))}>
          Export JSON
        </button>
        <button type="button" onClick={() => download("repoready-report.md", "text/markdown", toMarkdown(report))}>
          Export Markdown
        </button>
      </div>
      {report.score !== undefined && <p><strong>Quality score: {report.score}/100</strong></p>}
      {report.truncated && <p role="alert">The scan hit its entry limit. Results are incomplete.</p>}
      {report.findings.length > 0 && (
        <div className="filters">
          <label>
            Severity
            <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="all">All</option>
              {severities.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Search
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
      )}
      {report.findings.length > 0 && shown.length === 0 && <p>No findings match the filters.</p>}
      <ul>
        {shown.map((finding) => (
          <li key={`${finding.ruleId}:${finding.path}`}>
            <h3>
              <span className={`badge ${finding.severity}`}>{finding.severity}</span> {finding.description}
            </h3>
            <p><code>{finding.ruleId}</code> in <code>{finding.path}</code></p>
            <p><strong>Fix:</strong> {finding.resolution}</p>
            <p>{finding.explanation}</p>
          </li>
        ))}
      </ul>

      <h2>Repository</h2>
      <dl>
        <div><dt>Files</dt><dd>{report.files}</dd></div>
        <div><dt>Directories</dt><dd>{report.directories}</dd></div>
        <div><dt>Languages</dt><dd>{languages.join(", ") || "None detected"}</dd></div>
        <div><dt>Build systems</dt><dd>{report.buildSystems.join(", ") || "None detected"}</dd></div>
      </dl>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
