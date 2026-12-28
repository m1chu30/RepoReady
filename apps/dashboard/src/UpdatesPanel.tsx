import { useEffect, useState } from "react";
import type { Release } from "../../server/src/updates.ts";
import { version as webVersion } from "../package.json";
import { newest, schedule } from "./updates.ts";
import { usePreference } from "./preferences.ts";

declare const DESKTOP_BUILD: { version: string; engineVersion: string } | null;
export const build = DESKTOP_BUILD;
const desktop = window.electronAPI;
export const version = build?.version ?? webVersion;

async function request(manual: boolean): Promise<Release[]> {
  if (desktop) return desktop.updates(manual);
  const response = await fetch("/api/updates", {
    method: "POST",
    headers: { "X-RepoReady-Check": manual ? "manual" : "auto" },
  });
  if (!response.ok) throw new Error();
  return response.json();
}

function Details({ item }: { item: Release }) {
  return (
    <div className="release">
      <strong>Update available · Desktop {item.version}</strong> · {desktop ? "Installed" : "Web dashboard"}{" "}
      {version}
      {item.notes && (
        <details>
          <summary>Release notes</summary>
          <p>{item.notes}</p>
        </details>
      )}
      {desktop ? (
        <button className="secondary" onClick={() => void desktop.openRelease(item.version)}>
          View release
        </button>
      ) : (
        <a href={item.url} target="_blank" rel="noopener noreferrer">
          View release
        </a>
      )}
    </div>
  );
}

export function useUpdates() {
  const [auto, setAuto] = usePreference("automaticUpdates", "on");
  const [channel, setChannel] = usePreference("channel", "stable");
  const [dismissed, dismiss] = usePreference("dismissed", "");
  const [items, setItems] = useState<Release[]>([]);
  const [status, setStatus] = useState<"idle" | "checking" | "done" | "error">("idle");
  async function check(manual: boolean) {
    setStatus("checking");
    try {
      setItems(await request(manual));
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }
  useEffect(() => schedule(auto === "on", () => void check(false)), [auto]);
  const item = newest(items, version, channel === "beta");
  return {
    banner: item && item.version !== dismissed && (
      <section className="updateBanner" role="status">
        <Details item={item} />
        <button onClick={() => dismiss(item.version)}>Dismiss</button>
      </section>
    ),
    settings: (
      <section className="settings updates">
        <h3>
          Desktop updates · {desktop ? "Desktop" : "Web"} {version}
        </h3>
        <p>Checks public releases on GitHub. No scan data is sent.</p>
        <label>
          <input
            type="checkbox"
            checked={auto === "on"}
            onChange={(e) => setAuto(e.target.checked ? "on" : "off")}
          />{" "}
          Check automatically
        </label>
        <label>
          <input
            type="checkbox"
            checked={channel === "beta"}
            onChange={(e) => setChannel(e.target.checked ? "beta" : "stable")}
          />{" "}
          Include beta releases
        </label>
        <button className="secondary" disabled={status === "checking"} onClick={() => void check(true)}>
          {status === "checking" ? "Checking…" : "Check for updates"}
        </button>
        {status === "error" ? (
          <p role="status">Could not check GitHub. Try again later.</p>
        ) : item ? (
          <Details item={item} />
        ) : (
          status === "done" && <p role="status">No newer compatible desktop release found.</p>
        )}
      </section>
    ),
  };
}
