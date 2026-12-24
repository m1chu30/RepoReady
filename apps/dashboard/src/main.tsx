import { StrictMode, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import { scanRepository, type Report } from "./api.ts";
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

function Results({ report }: { report: Report }) {
  const languages = Object.entries(report.languages).map(([name, count]) => `${name} (${count})`);

  return (
    <section aria-live="polite">
      <h2>{report.findings.length === 0 ? "No findings" : `Findings: ${report.findings.length}`}</h2>
      {report.truncated && <p role="alert">The scan hit its entry limit. Results are incomplete.</p>}
      <ul>
        {report.findings.map((finding, index) => (
          <li key={index}>
            <dl>
              {Object.entries(finding).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ))}
            </dl>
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
