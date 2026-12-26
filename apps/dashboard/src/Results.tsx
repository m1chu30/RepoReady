import { useState } from "react";
import { Icon } from "./Icon.tsx";
import { filterFindings } from "./findings.ts";
import type { Report } from "./api.ts";
import type { Point } from "./overview.ts";

const labels = { error: "Error", warning: "Warning", info: "Info" };
const levels = ["error", "warning", "info"] as const;

function Chart({ points }: { points: Point[] }) {
  const [hover, setHover] = useState<number>();
  const current = points.at(-1);
  const x = (i: number) => (points.length === 1 ? 250 : 10 + (i * 480) / (points.length - 1));
  const y = (score: number) => 117 - score;
  const line = points.map((p, i) => x(i) + "," + y(p.score)).join(" ");
  const active = hover === undefined ? current : (points[hover] ?? current);
  return (
    <div className="trend">
      <div className="chartTitle">
        <Icon name="trend" /> Score history
        {active && (
          <span>
            {active.label} · {active.score}%
          </span>
        )}
      </div>
      {!current ? (
        <p>No complete scores available</p>
      ) : (
        <div className="plot">
          <svg viewBox="0 0 500 124" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="area" x2="0" y2="1">
                <stop stopColor="#6268ff" stopOpacity=".45" />
                <stop offset="1" stopColor="#6268ff" stopOpacity=".02" />
              </linearGradient>
            </defs>
            {[17, 50, 84, 117].map((v) => (
              <path key={v} d={"M10 " + v + "H490"} stroke="var(--line)" strokeDasharray="4 5" />
            ))}
            {points.length > 1 && <polygon points={"10,117 " + line + " 490,117"} fill="url(#area)" />}
            <polyline
              points={line}
              fill="none"
              stroke="var(--purple)"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </svg>
          {points.map((p, i) => (
            <button
              key={i}
              className="point"
              aria-label={p.label + ", " + p.score + "%"}
              title={p.label + " · " + p.score + "%"}
              style={{ left: x(i) / 5 + "%", top: y(p.score) / 1.24 + "%" }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(undefined)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(undefined)}
              onClick={() => setHover(i)}
            />
          ))}
        </div>
      )}
      {current && (
        <div className="axis">
          {points.length === 1
            ? "First scan"
            : points.map((p, i) => <span key={i}>{p.label.split(",")[0]}</span>)}
        </div>
      )}
    </div>
  );
}

export function Results({ report, points }: { report: Report; points: Point[] }) {
  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);
  const shown = filterFindings(report.findings, severity, query);
  const score = report.score;
  const setFilter = (s: string) => {
    setSeverity(s);
    setLimit(20);
  };
  const counts = Object.fromEntries(
    levels.map((level) => [level, report.findings.filter((f) => f.severity === level).length]),
  );
  const names = [...new Set([...levels, ...report.findings.map((f) => f.severity)])];
  return (
    <>
      {report.truncated && <p role="alert">Entry limit reached. This report is incomplete.</p>}
      <section className="card overview" aria-label="Quality overview">
        <div className="gauge">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r="52"
              pathLength="100"
              stroke="var(--track)"
              strokeDasharray="75 100"
              transform="rotate(135 60 60)"
            />
            <circle
              cx="60"
              cy="60"
              r="52"
              pathLength="100"
              stroke="var(--green)"
              strokeLinecap={score ? "round" : "butt"}
              strokeDasharray={(score ?? 0) * 0.75 + " 100"}
              transform="rotate(135 60 60)"
            />
          </svg>
          <strong>{score === undefined ? "—" : score + "%"}</strong>
          <span>Quality Score</span>
        </div>
        <div className="totals">
          {levels.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(severity === s ? "all" : s)}
              aria-pressed={severity === s}
            >
              <Icon name={s} size={20} />
              <b>{counts[s]}</b>
              {s === "info" ? "Info" : labels[s] + (counts[s] === 1 ? "" : "s")}
            </button>
          ))}
        </div>
        <Chart points={points} />
      </section>
      <section className="card issues" aria-label="Detected issues">
        <div className="toolbar">
          <h2>
            <Icon name="error" />
            Detected Issues <small aria-live="polite">{shown.length}</small>
          </h2>
          <label className="field">
            <Icon name="search" size={16} />
            <input
              type="search"
              aria-label="Search issues"
              placeholder="Search issues..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(20);
              }}
            />
          </label>
          <label className="field select">
            <Icon name="filter" size={16} />
            <select
              aria-label="Filter by severity"
              value={severity}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">All severities</option>
              {names.map((s) => (
                <option key={s} value={s}>
                  {s[0]?.toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
            <Icon name="down" size={15} />
          </label>
        </div>
        {shown.slice(0, limit).map((f, i) => {
          const level = levels.find((s) => s === f.severity) ?? "info";
          return (
            <details key={f.ruleId + ":" + f.path + ":" + i}>
              <summary>
                <span className={"badge " + level}>
                  <Icon name={level} size={14} />
                  {labels[level]}
                </span>
                <div className="description">
                  <b>{f.description}</b>
                  <p>{f.resolution}</p>
                </div>
                <code title={f.path}>{f.path}</code>
                <Icon name="right" size={16} />
              </summary>
              <div className="detail">
                <strong>{f.ruleId}</strong> · {f.path}
                <p>{f.explanation}</p>
              </div>
            </details>
          );
        })}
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
        {shown.length > limit && (
          <button className="more" onClick={() => setLimit(limit + 20)}>
            Show more ({shown.length - limit} remaining)
          </button>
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
