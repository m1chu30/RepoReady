import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";
import { filterFindings } from "./findings.ts";
import type { Report } from "./api.ts";
import type { Point } from "./overview.ts";

const labels = { error: "Error", warning: "Warning", info: "Info" };
const levels = ["error", "warning", "info"] as const;

function History({ points }: { points: Point[] }) {
  const [hover, setHover] = useState<number>();
  const active = points[hover ?? points.length - 1];
  return (
    <div className="history">
      <p>{active ? `${active.label}: ${active.score}%` : "No complete scores available"}</p>
      <div className="bars" aria-label="Score history" role="group">
        {points.map((p, i) => (
          <button
            key={i}
            aria-label={p.label + ", " + p.score + "%"}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(undefined)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(undefined)}
          >
            <i style={{ height: Math.max(p.score, 3) + "%" }} />
          </button>
        ))}
      </div>
    </div>
  );
}

type Finding = Report["findings"][number];
const levelOf = (f: Finding) => levels.find((s) => s === f.severity) ?? "info";

function Detail({ finding: f, className }: { finding: Finding; className: string }) {
  const level = levelOf(f);
  return (
    <article className={"detail " + className}>
      <span className={"severity " + level}>
        <Icon name={level} size={14} /> {labels[level]}
      </span>
      <h3>{f.description}</h3>
      <code>{f.path}</code>
      <p>{f.explanation}</p>
      <h4>How to fix</h4>
      <p className="fix">{f.resolution}</p>
      <small>{f.ruleId}</small>
    </article>
  );
}

export function Results({ report, points }: { report: Report; points: Point[] }) {
  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const [selected, setSelected] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const shown = filterFindings(report.findings, severity, query);
  const score = report.score;
  const setFilter = (s: string) => {
    setSeverity(s);
    setLimit(20);
    setSelected(0);
  };
  const counts = Object.fromEntries(
    levels.map((level) => [level, report.findings.filter((f) => f.severity === level).length]),
  );
  const visible = shown.slice(0, limit);
  const current = visible[selected] ?? visible[0];
  const byPath = new Map<string, Finding[]>();
  for (const f of report.findings) byPath.set(f.path, [...(byPath.get(f.path) ?? []), f]);
  const hotspots = [...byPath].sort((a, b) => b[1].length - a[1].length).slice(0, 4);
  const languages = Object.entries(report.languages).sort((a, b) => b[1] - a[1]);
  return (
    <>
      {report.truncated && <p role="alert">Entry limit reached. This report is incomplete.</p>}
      <section className="overview" aria-label="Quality overview">
        <div className="score">
          <span>Quality Score</span>
          <strong>
            {score ?? "—"}
            {score !== undefined && <em>%</em>}
          </strong>
          <div className="meter" aria-hidden="true">
            {Array.from({ length: 40 }, (_, i) => (
              <i key={i} className={i < Math.round((score ?? 0) * 0.4) ? "on" : ""} />
            ))}
          </div>
        </div>
        <History points={points} />
      </section>
      <div className="insights">
        <section>
          <h2>Hotspots</h2>
          {hotspots.map(([path, list]) => (
            <button
              key={path}
              className="hotspot"
              onClick={() => {
                setFilter("all");
                setQuery(path);
              }}
            >
              <code>{path}</code>
              <span className="marks">
                {list.map((f, i) => (
                  <i key={i} className={levelOf(f)} />
                ))}
              </span>
            </button>
          ))}
          {!hotspots.length && <p>No files have findings.</p>}
        </section>
        <section>
          <h2>Languages</h2>
          <div className="langs" aria-hidden="true">
            {languages.map(([name, n]) => (
              <i key={name} style={{ flexGrow: n }} />
            ))}
          </div>
          <ul>
            {languages.map(([name, n]) => (
              <li key={name}>
                <i />
                {name} <small>{n}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="issues" aria-label="Detected issues">
        <div className="toolbar">
          <h2 className="sr">Detected Issues</h2>
          <div className="tabs">
            <button aria-pressed={severity === "all"} onClick={() => setFilter("all")}>
              All <b>{report.findings.length}</b>
            </button>
            {levels.map((s) => (
              <button key={s} aria-pressed={severity === s} onClick={() => setFilter(s)}>
                <span className={"severity " + s}>
                  <Icon name={s} size={14} />
                </span>
                {s === "info" ? "Info" : labels[s] + "s"} <b>{counts[s]}</b>
              </button>
            ))}
          </div>
          <input
            ref={search}
            type="search"
            aria-label="Search issues"
            placeholder="Search issues (Ctrl+K)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(20);
              setSelected(0);
            }}
          />
        </div>
        {current && (
          <div className="split">
            <div
              className="list"
              onKeyDown={(e) => {
                const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                const rows = e.currentTarget.querySelectorAll<HTMLButtonElement>(".row");
                const next = Math.min(Math.max(selected + step, 0), rows.length - 1);
                setSelected(next);
                rows[next]?.focus();
              }}
            >
              {visible.map((f, i) => (
                <div key={f.ruleId + ":" + f.path + ":" + i}>
                  <button className="row" aria-current={f === current} onClick={() => setSelected(i)}>
                    <span className={"severity " + levelOf(f)} title={labels[levelOf(f)]}>
                      <Icon name={levelOf(f)} size={15} />
                    </span>
                    <span>
                      {f.description}
                      <code>{f.path}</code>
                    </span>
                  </button>
                  {f === current && <Detail finding={f} className="inline" />}
                </div>
              ))}
              {shown.length > limit && (
                <button className="more" onClick={() => setLimit(limit + 20)}>
                  Show more ({shown.length - limit} remaining)
                </button>
              )}
            </div>
            <Detail finding={current} className="side" />
          </div>
        )}
        {!shown.length && (
          <div className="empty">
            {report.findings.length ? (
              <>
                No issues match your filters.{" "}
                <button
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : report.truncated ? (
              "No issues found in the scanned files."
            ) : (
              "No issues detected."
            )}
          </div>
        )}
      </section>
      <details className="meta">
        <summary>
          <Icon name="folder" />
          Repository details · {report.files} files · {report.directories} directories
          <Icon name="down" />
        </summary>
        <p>
          Languages:{" "}
          {Object.entries(report.languages)
            .map(([k, v]) => k + " (" + v + ")")
            .join(", ") || "None detected"}
        </p>
        <p>Build systems: {report.buildSystems.join(", ") || "None detected"}</p>
      </details>
    </>
  );
}
