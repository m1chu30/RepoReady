import type { Snapshot } from "./overview.ts";

export const projectName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) || path;

type Open = (item: Snapshot) => void;
type ListProps = { items: Snapshot[]; busy: boolean; onOpen: Open; onRemove?: (id: number | "all") => void };

function Scans({ items, busy, onOpen, onRemove }: ListProps) {
  return (
    <div className="panel">
      {items.map((s) => (
        <div key={s.id} className="historyEntry">
          <button className="scanRow" disabled={busy} onClick={() => onOpen(s)}>
            <span>
              <b>{projectName(s.path)}</b>
              <code>{s.path}</code>
            </span>
            <time>{new Date(s.scannedAt).toLocaleString()}</time>
            <b className="pct">{s.truncated ? "Partial" : s.score + "%"}</b>
          </button>
          {onRemove && (
            <button
              className="delete"
              disabled={busy}
              aria-label={"Delete scan of " + projectName(s.path) + " from " + s.scannedAt}
              onClick={() => onRemove(s.id)}
            >
              Delete
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

const unavailable = (
  <p className="blank" role="alert">
    History is unavailable. Scans are not being saved.
  </p>
);

export function Home(props: ListProps & { enabled: boolean; action: string; onScan: () => void }) {
  const recent = [...new Map([...props.items].reverse().map((s) => [s.path, s])).values()]
    .sort((a, b) => b.id - a.id)
    .slice(0, 6);
  return (
    <>
      <button className="picker" disabled={props.busy} onClick={props.onScan}>
        <b>{props.action}</b>
        <span>Check a local folder for quality and release readiness</span>
      </button>
      <h2 className="section">Recent projects</h2>
      {!props.enabled ? (
        unavailable
      ) : recent.length ? (
        <Scans {...props} items={recent} />
      ) : (
        <p className="blank">No projects yet. Your first saved scan will appear here.</p>
      )}
    </>
  );
}

export function HistoryPage(props: ListProps & { enabled: boolean }) {
  if (!props.enabled) return unavailable;
  if (!props.items.length) return <p className="blank">No saved scans yet.</p>;
  const paths = [...new Set(props.items.map((s) => s.path))];
  return (
    <>
      <div className="historyActions">
        <p>Saved locally on this device. Deleting reports leaves repository files untouched.</p>
        <button className="secondary delete" disabled={props.busy} onClick={() => props.onRemove?.("all")}>
          Clear all history
        </button>
      </div>
      {paths.map((path) => {
        const scans = props.items.filter((s) => s.path === path);
        const complete = scans
          .filter((s) => !s.truncated)
          .slice(0, 20)
          .reverse();
        return (
          <section key={path} className="project">
            <div className="trendHead">
              <h2>{projectName(path)}</h2>
              <div
                className="bars"
                role="img"
                aria-label={"Scores, oldest first: " + complete.map((s) => s.score + "%").join(", ")}
              >
                {complete.map((s) => (
                  <span key={s.id} title={s.score + "%"} style={{ height: Math.max(s.score, 3) + "%" }} />
                ))}
              </div>
            </div>
            <Scans {...props} items={scans} />
          </section>
        );
      })}
    </>
  );
}
