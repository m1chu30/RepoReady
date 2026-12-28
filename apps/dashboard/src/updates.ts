import { isDesktopUpdate } from "./version.ts";
import type { Release } from "../../server/src/updates.ts";

export function newest(items: Release[], installed: string, beta: boolean) {
  if (!Array.isArray(items)) return;
  let best: Release | undefined;
  for (const item of items) {
    if (!item || typeof item.version !== "string" || typeof item.notes !== "string" ||
        typeof item.beta !== "boolean" || (item.beta && !beta)) continue;
    const tag = "desktop-v" + item.version;
    const base = "https://github.com/m1chu30/RepoReady/releases/tag/";
    if ((item.url === base + tag || item.url === base + "desktop-linux-v" + item.version) &&
        isDesktopUpdate(best?.version ?? installed, tag, beta)) best = item;
  }
  return best;
}

export function schedule(enabled: boolean, check: () => void) {
  if (!enabled) return;
  check();
  const timer = setInterval(check, 6 * 3600000);
  return () => clearInterval(timer);
}
