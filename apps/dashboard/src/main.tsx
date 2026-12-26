import { StrictMode, useEffect, useRef, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import { scanRepository, historyList, snapshot, type Report } from "./api.ts";
import { sample, sampleTrend, trend, type Snapshot } from "./overview.ts";
import { toJson, toMarkdown } from "./export.ts";
import { Icon } from "./Icon.tsx";
import { Results } from "./Results.tsx";
import logo from "./logo.svg";
import "./styles.css";
import { version } from "../package.json";

type View = { path: string; report: Report; id?: number };

function download(report: Report, json: boolean) {
  const blob = new Blob([json ? toJson(report) : toMarkdown(report)], {
    type: json ? "application/json" : "text/markdown",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "repoready-report." + (json ? "json" : "md");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

function App() {
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [view, setView] = useState<View>();
  const [path, setPath] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [saveHistory, setSaveHistory] = useState(true);
  const [useConfig, setUseConfig] = useState(true);
  const [light, setLight] = useState(false);
  const [panel, setPanel] = useState<"scan" | "history" | "settings" | "export">("scan");
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const { items, enabled } = await historyList();
        if (!active) return;
        setEnabled(enabled);
        setHistory(items);
        if (items.length) {
          const first = items[0];
          const report = await snapshot(first.id);
          if (active) setView({ path: first.path, id: first.id, report });
        }
      } catch {
        if (active) setNotice("Could not load scan history. Showing sample data.");
      } finally {
        if (active) setBusy(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  function open(next: typeof panel) {
    setPanel(next);
    setError("");
    if (next === "scan") setPath(view?.path ?? "");
    modal.current?.showModal();
  }
  useEffect(() => {
    if (modal.current?.open && panel === "scan") modal.current.querySelector("input")?.focus();
  }, [panel]);

  async function load(folder: string, item?: Snapshot) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      let id = item?.id;
      const report = item
        ? await snapshot(item.id)
        : await scanRepository(
            folder,
            fetch,
            (value) => {
              id = value;
            },
            { saveHistory: enabled && saveHistory, useConfig },
          );
      if (!item && enabled && saveHistory && id === undefined)
        setNotice("Scan complete. This report was not saved.");
      if (!item && id !== undefined) {
        try {
          const { items: entries } = await historyList();
          setHistory(entries);
          if (!entries.some((s) => s.id === id)) id = undefined;
        } catch {
          id = undefined;
          setNotice("Scan complete. History unavailable.");
        }
      }
      setView({ path: folder, id, report });
      modal.current?.close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: SubmitEvent) {
    e.preventDefault();
    const clean = path.trim().replace(/^"(.*)"$/, "$1");
    if (!clean.trim()) return setError("Enter a repository folder.");
    if (!busy) void load(clean);
  }
  const report = view?.report ?? sample;
  const points = view ? trend(history, view.path, view.id, report) : sampleTrend;
  const title = view ? view.path.split(/[\\/]/).filter(Boolean).at(-1) || view.path : "example-app";
  return (
    <div className={light ? "shell light" : "shell"}>
      <aside>
        <div className="brand">
          <img src={logo} alt="" />
          RepoReady
        </div>
        <nav>
          <a href="#dashboard" aria-current="page">
            <Icon name="dashboard" /> Dashboard
          </a>
          <button disabled={busy} onClick={() => open("scan")}>
            <Icon name="scan" /> Scan
          </button>
          <button disabled={busy} onClick={() => open("history")}>
            <Icon name="history" /> History
          </button>
          <button disabled={busy} onClick={() => open("settings")}>
            <Icon name="settings" /> Settings
          </button>
        </nav>
        <span className="version">v{version}</span>
      </aside>
      <main id="dashboard">
        <header>
          <div>
            <h1>Dashboard</h1>
            <p>Analyze your repository and get detailed insights.</p>
          </div>
          <button
            className="theme"
            onClick={() => setLight(!light)}
            aria-label={light ? "Use dark theme" : "Use light theme"}
          >
            <Icon name={light ? "moon" : "sun"} size={22} />
          </button>
        </header>
        {busy && !view && !modal.current?.open ? (
          <p role="status">Loading dashboard…</p>
        ) : (
          <>
            <div className="actions">
              <div className="repo" title={view?.path}>
                <Icon name="folder" />
                <b>{title}</b>
                {!view && <small>Sample data</small>}
              </div>
              <button className="secondary" onClick={() => open("export")} disabled={busy}>
                <Icon name="download" size={16} /> Export
              </button>
              <button className="primary" onClick={() => open("scan")} disabled={busy}>
                <Icon name="scan" size={17} /> New scan
              </button>
            </div>
            {notice && <p role="status">{notice}</p>}
            <Results key={view ? view.path + ":" + view.id : "sample"} report={report} points={points} />
          </>
        )}
        <dialog
          ref={modal}
          aria-labelledby="modal-heading"
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
          onClose={() => {
            if (!busy) setError("");
          }}
        >
          <div className="dialogHead">
            <h2 id="modal-heading">
              {panel === "scan"
                ? "Scan repository"
                : panel === "history"
                  ? "Scan history"
                  : panel === "settings"
                    ? "Settings"
                    : "Export report"}
            </h2>
            <button aria-label="Close" disabled={busy} onClick={() => modal.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          {panel === "scan" && (
            <form onSubmit={submit}>
              <label htmlFor="path">Repository folder (full path)</label>
              <input
                id="path"
                autoFocus
                required
                value={path}
                placeholder={"C:\\projects\\my-app"}
                onChange={(e) => setPath(e.target.value)}
              />
              <button className="primary" disabled={busy || !path.trim()}>
                {busy ? "Scanning…" : "Scan repository"}
              </button>
            </form>
          )}
          {panel === "settings" && (
            <div className="settings">
              <p>Preferences for this session</p>
              <label>
                <input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> Light
                theme
              </label>
              <label>
                <input type="checkbox" checked={useConfig} onChange={(e) => setUseConfig(e.target.checked)} />{" "}
                Apply .repoready configuration
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={!enabled}
                  checked={enabled && saveHistory}
                  onChange={(e) => setSaveHistory(e.target.checked)}
                />{" "}
                Save scans to local history
              </label>
            </div>
          )}
          {panel === "history" &&
            (!enabled ? (
              <p>History is disabled on the server.</p>
            ) : history.length ? (
              history.map((item) => (
                <button key={item.id} className="saved" disabled={busy} onClick={() => load(item.path, item)}>
                  <span>
                    {item.path}
                    <br />
                    <time>{new Date(item.scannedAt).toLocaleString()}</time>
                  </span>
                  <b>{item.truncated ? "Partial" : item.score + "%"}</b>
                </button>
              ))
            ) : (
              <p>No saved scans available.</p>
            ))}
          {panel === "export" && (
            <>
              <p>{view ? title : "Sample report"} · All findings</p>
              {[true, false].map((json) => (
                <button
                  className="saved"
                  key={String(json)}
                  onClick={() => {
                    download(report, json);
                    modal.current?.close();
                  }}
                >
                  {json ? "Export JSON" : "Export Markdown"}
                  <Icon name="download" />
                </button>
              ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </dialog>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
