const base = "https://github.com/m1chu30/RepoReady/releases";
export interface Release {
  version: string;
  beta: boolean;
  notes: string;
  url: string;
}

export function releaseUrl(version: string, platform = process.platform) {
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version))
    throw new Error("Invalid desktop version");
  return base + "/tag/" + (platform === "linux" ? "desktop-linux-v" : "desktop-v") + version;
}

export function releases(data: unknown, platform = process.platform, arch = process.arch): Release[] {
  if (!Array.isArray(data)) throw new Error("Invalid GitHub response");
  if (arch !== "x64" || (platform !== "win32" && platform !== "linux")) return [];
  const linux = platform === "linux";
  const prefix = linux ? "desktop-linux-v" : "desktop-v";
  const results: Release[] = [];
  for (const item of data) {
    if (
      typeof item?.tag_name !== "string" ||
      typeof item.draft !== "boolean" ||
      typeof item.prerelease !== "boolean"
    )
      throw new Error("Invalid release");
    if (!item.tag_name.startsWith(prefix) || item.draft) continue;
    const version = item.tag_name.slice(prefix.length);
    if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version)) continue;
    const url = releaseUrl(version, platform);
    const assetVersion = version === "0.2.0-beta.1" ? "0.2.0" : version;
    const names = linux
      ? ["AppImage", "deb"].map(ext => "RepoReady-" + version + "-linux-x64." + ext)
      : ["RepoReady-Setup-" + assetVersion + "-x64.exe"];
    if (
      item.html_url !== url ||
      !Array.isArray(item.assets) ||
      !item.assets.some(
        (a: any) =>
          names.includes(a?.name) &&
          a.state === "uploaded" &&
          a.browser_download_url === base + "/download/" + item.tag_name + "/" + a.name,
      )
    )
      continue;
    results.push({
      version,
      url,
      beta: item.prerelease || version.includes("-"),
      notes: typeof item.body === "string" ? item.body.slice(0, 4000) : "",
    });
  }
  return results;
}

// Share one request between windows, independent of scans and the history database.
export function updateService(send = fetch, now = Date.now) {
  let pending: Promise<Release[]> | undefined;
  let cache: Release[] | undefined;
  let until = 0;
  let retry = 0;
  async function load() {
    const response = await send("https://api.github.com/repos/m1chu30/RepoReady/releases?per_page=100", {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "RepoReady" },
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      if ([403, 429].includes(response.status)) retry = now() + 3600000;
      throw new Error("GitHub unavailable");
    }
    cache = releases(await response.json());
    until = now() + 6 * 3600000;
    return cache;
  }
  return (manual = false): Promise<Release[]> => {
    if (pending) return pending;
    if (cache && now() < until && (!manual || now() < retry)) return Promise.resolve(cache);
    if (now() < retry) return Promise.reject(new Error("Try again later"));
    retry = now() + 60000;
    pending = load().finally(() => {
      pending = undefined;
    });
    return pending;
  };
}
