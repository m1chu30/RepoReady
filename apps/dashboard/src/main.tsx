import { StrictMode, useEffect, useRef, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import { scanRepository, historyList, snapshot, type Report } from "./api.ts";
import { trend, type Snapshot } from "./overview.ts";
import { toJson, toMarkdown } from "./export.ts";
import { Icon } from "./Icon.tsx";
import { Templates, templates } from "./Templates.tsx";
import type { Applied, Preview, Selection } from "../../server/src/templates.ts";
import { Results } from "./Results.tsx";
import logo from "./logo.svg";
import "./styles.css";
import { version as webVersion } from "../package.json";

declare const DESKTOP_BUILD: { version: string; engineVersion: string } | null;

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

const desktop = window.electronAPI;
const version = DESKTOP_BUILD?.version ?? webVersion;
const message = (e: unknown) => e instanceof Error
  ? e.message.replace(/^Error invoking remote method .+?: Error: /, "")
  : "Operation failed.";

function ScanProgress({ folder }: { folder: string }) {
  const [seconds, setSeconds] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const start = performance.now();
    let closed = false;
    let timer: number;
    async function poll() {
      const entries = await desktop!.scanProgress().catch(() => null);
      if (closed) return;
      setCount(entries);
      setSeconds(Math.floor((performance.now() - start) / 1000));
      timer = window.setTimeout(poll, 250);
    }
    void poll();
    return () => { closed = true; clearTimeout(timer); };
  }, []);
  async function cancel() {
    setStopping(true);
    try {
      if (!await desktop!.cancelScan()) setStopping(false);
    } catch {
      setError("Could not cancel the scan. Try again.");
      setStopping(false);
    }
  }
  return <section className="scanProgress" aria-label="Scan progress">
    <div>
      <strong>{stopping ? "Cancelling…" : "Scanning repository"}</strong>
      <span> · {seconds}s{count !== null && " · " + count.toLocaleString("en-US") + " entries checked"}</span>
      <p>{folder}</p>
      <progress aria-label="Scanning repository" />
      {error && <p role="alert">{error}</p>}
    </div>
    <button className="secondary" disabled={stopping} onClick={cancel}>Cancel scan</button>
  </section>;
}

function App() {
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [view, setView] = useState<View>();
  const [path, setPath] = useState("");
  const [error, setError] = useState("");
  const [initializing, setInitializing] = useState(true);
  const [scanning, setScanning] = useState("");
  const [retry, setRetry] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [saveHistory, setSaveHistory] = useState(true);
  const [useConfig, setUseConfig] = useState(true);
  const [light, setLight] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [applied, setApplied] = useState<Applied>();
  const [panel, setPanel] = useState<"scan" | "history" | "settings" | "templates" | "export">("scan");
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const { items, enabled } = await historyList();
        if (!active) return;
        setEnabled(enabled);
        setHistory(items);
        if (!enabled && desktop) setNotice("History unavailable. Scans will not be saved.");
        if (items.length) {
          const first = items[0];
          const report = await snapshot(first.id);
          if (active) setView({ path: first.path, id: first.id, report });
        }
      } catch {
        if (active) setNotice("Could not load scan history.");
      } finally {
        if (active) {
          setBusy(false);
          setInitializing(false);
        }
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
    if (!modal.current?.open) modal.current?.showModal();
  }
  useEffect(() => {
    if (modal.current?.open && panel === "scan") modal.current.querySelector("input")?.focus();
  }, [panel]);

  async function load(folder: string, item?: Snapshot, result?: Applied) {
    setApplied(result);
    if (desktop && !item) setScanning(folder);
    setBusy(true);
    setNotice(desktop && !enabled ? "History unavailable. Scans will not be saved." : "");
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
      setScanning("");
      setRetry("");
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
      if (desktop && !item) setRetry(folder);
      if (modal.current?.open) setError(message(e));
      else setNotice(result ? "Files created, but the rescan failed. " + message(e) : message(e));
    } finally {
      setScanning("");
      setBusy(false);
    }
  }
  async function previewFiles() {
    if (!view || busy) return;
    setPreview(undefined);
    open("templates");
    setBusy(true);
    try {
      setPreview(await templates(view.path));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function applyFiles(input: Selection) {
    if (!view || busy) return;
    setBusy(true);
    try {
      const result = await templates(view.path, input);
      modal.current?.close();
      await load(view.path, undefined, result);
    } catch (e) {
      setPreview(undefined);
      setError(message(e));
      setBusy(false);
    }
  }
  function submit(e: SubmitEvent) {
    e.preventDefault();
    const clean = path.trim().replace(/^"(.*)"$/, "$1");
    if (!clean.trim()) return setError("Enter a repository folder.");
    if (!busy) void load(clean);
  }
  async function choose() {
    if (!desktop) return open("scan");
    setBusy(true);
    try {
      const folder = await desktop.selectRepository();
      if (folder) await load(folder);
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function exportView(json: boolean) {
    if (!view) return;
    setError("");
    try {
      if (desktop) {
        if (!(await desktop.exportReport(json ? "json" : "markdown"))) return;
      } else download(view.report, json);
      modal.current?.close();
    } catch (e) {
      setError(message(e));
    }
  }
  const title = view ? view.path.split(/[\\/]/).filter(Boolean).at(-1) || view.path : "Select a repository";
  return (
    <div className={light ? "shell light" : "shell"}>
      <header className="topbar">
        <div className="brand">
          <img src={logo} alt="" />
          RepoReady
          <small>{desktop ? "Desktop" : "Web"} &middot; v{version}</small>
        </div>
        <nav>
          <button disabled={busy} onClick={() => open("history")}>
            <Icon name="history" size={15} /> History
          </button>
          <button disabled={busy} onClick={() => open("settings")}>
            <Icon name="settings" size={15} /> Settings
          </button>
          <button
            onClick={() => setLight(!light)}
            aria-label={light ? "Use dark theme" : "Use light theme"}
          >
            <Icon name={light ? "moon" : "sun"} size={15} />
          </button>
        </nav>
      </header>
      <main id="dashboard">
        {initializing ? (
          <p role="status">Loading dashboard…</p>
        ) : (
          <>
            <div className="actions">
              <div className="repo">
                <h1>{title}</h1>
                <p title={view?.path}>{view ? view.path : "Scan a local folder to see its quality score and findings."}</p>
              </div>
              {desktop && view && !retry && <button className="secondary" disabled={busy}
                onClick={() => load(view.path)}>Rescan</button>}
              {view && <button className="secondary" onClick={previewFiles} disabled={busy}>
                <Icon name="file" size={15} /> Templates
              </button>}
              <button className="secondary" onClick={() => open("export")} disabled={busy || !view}>
                <Icon name="download" size={15} /> Export
              </button>
              <button className="primary" onClick={choose} disabled={busy}>
                <Icon name="scan" size={15} /> {desktop ? "Select Repository" : "New scan"}
              </button>
            </div>
            {applied && <details className="applied" open>
              <summary role="status">Created {applied.created.length} · Skipped {applied.skipped.length}</summary>
              <p>Created: {applied.created.join(", ")}</p>
              {!!applied.skipped.length && <p>Skipped: {applied.skipped.join(", ")}</p>}
              <p>Review the new files and add any missing contact details.</p>
            </details>}
            {notice && <p role="status">{notice}</p>}
            {scanning && <ScanProgress folder={scanning} />}
            {retry && !busy && <div className="scanProgress">
              <div><strong>Scan not completed</strong><p>{retry}</p></div>
              <button className="secondary" onClick={() => load(retry)}>Retry scan</button>
            </div>}
            {view && (
              <Results key={view.path + ":" + view.id} report={view.report}
                points={trend(history, view.path, view.id, view.report)} />
            )}
          </>
        )}
        <dialog
          className={panel === "templates" ? "templateDialog" : undefined}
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
                    : panel === "templates" ? "Repository templates" : "Export report"}
            </h2>
            <button aria-label="Close" disabled={busy} onClick={() => modal.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          {panel === "templates" && view && (preview
            ? <Templates key={preview.token} path={view.path} preview={preview} busy={busy} onApply={applyFiles} />
            : busy ? <p role="status">Preparing preview…</p>
              : <button className="secondary" onClick={previewFiles}>Refresh preview</button>
          )}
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
              {DESKTOP_BUILD && (
                <section aria-label="About RepoReady">
                  <h3>About RepoReady</h3>
                  <p>Desktop v{version}</p>
                  <p>Engine v{DESKTOP_BUILD.engineVersion}</p>
                </section>
              )}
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
              <p>History is unavailable.</p>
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
              <p>{title} · All findings</p>
              {[true, false].map((json) => (
                <button
                  className="saved"
                  key={String(json)}
                  onClick={() => exportView(json)}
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
