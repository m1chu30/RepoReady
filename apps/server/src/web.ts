import { readFileSync, readdirSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { join } from "node:path";

// Serve only the build manifest assembled at startup, never request-derived paths.
export function loadWeb(root: string) {
  const files = new Map<string, { type: string; data: Buffer }>();
  files.set("/", { type: "text/html; charset=utf-8", data: readFileSync(join(root, "index.html")) });
  const types = new Map([
    ["js", "text/javascript"], ["css", "text/css"], ["svg", "image/svg+xml"],
    ["png", "image/png"], ["woff2", "font/woff2"], ["webp", "image/webp"],
  ]);
  for (const file of readdirSync(join(root, "assets"), { withFileTypes: true })) {
    const type = types.get(file.name.split(".").pop()!);
    if (type && file.isFile()) {
      files.set("/assets/" + file.name, { type, data: readFileSync(join(root, "assets", file.name)) });
    }
  }
  return (url: string, response: ServerResponse) => {
    const entry = files.get(url === "/index.html" ? "/" : url);
    if (!entry) return false;
    response.writeHead(200, {
      "Content-Type": entry.type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    });
    response.end(entry.data);
    return true;
  };
}
