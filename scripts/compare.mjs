import { readFileSync } from "node:fs";
import { parseReport } from "../apps/server/src/engine.ts";

function read(path) {
  try {
    const report = parseReport(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    if (report.truncated || report.unreadableEntries) throw new Error("Incomplete scan");
    return report;
  } catch (error) {
    throw new Error(JSON.stringify(path) + ": " + error.message);
  }
}

// The report contract identifies each finding by rule and relative path.
function index(report) {
  const entries = new Map();
  for (const finding of report.findings) {
    const key = JSON.stringify([finding.ruleId, finding.path]);
    if (entries.has(key)) throw new Error("Duplicate finding " + key);
    entries.set(key, finding);
  }
  return entries;
}

function describe(finding) {
  return [finding.severity, finding.ruleId, finding.path, finding.description]
    .map(value => JSON.stringify(value).slice(1, -1)).join(" | ");
}

function compare(before, after, failOnNew) {
  if (before.engineVersion !== after.engineVersion ||
      JSON.stringify(before.disabledRules) !== JSON.stringify(after.disabledRules)) {
    throw new Error("Use the same engine version and disabled rules for both scans");
  }
  const previous = index(before);
  const added = [];
  const changed = [];
  const rank = { info: 0, warning: 1, error: 2 };
  let escalated = false;
  for (const [key, finding] of index(after)) {
    const old = previous.get(key);
    if (!old) {
      added.push(describe(finding));
      continue;
    }
    previous.delete(key);
    if (old.severity !== finding.severity || old.description !== finding.description) {
      changed.push(describe(old) + "\n    -> " + describe(finding));
      if (rank[finding.severity] > rank[old.severity]) escalated = true;
    }
  }
  const delta = after.score - before.score;
  console.log(`Score: ${before.score} -> ${after.score} (${delta > 0 ? "+" : ""}${delta})`);
  for (const [label, rows] of [["New", added], ["Resolved", Array.from(previous.values(), describe)], ["Changed", changed]]) {
    console.log(`${label}: ${rows.length}`);
    for (const row of rows) console.log("  " + row);
  }
  return failOnNew && (added.length || escalated) ? 1 : 0;
}

const [baseline, current, flag, ...extra] = process.argv.slice(2);
const usage = "Usage: npm run compare -- before.json after.json [--fail-on-new]";
try {
  if (baseline === "--help") {
    console.log(usage);
  } else {
    if (!baseline || !current || extra.length || (flag !== undefined && flag !== "--fail-on-new")) {
      throw new Error(usage);
    }
    process.exitCode = compare(read(baseline), read(current), flag === "--fail-on-new");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
