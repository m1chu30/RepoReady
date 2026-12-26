import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isAbsolute } from "node:path";
import type { Scan, ScanReport } from "./engine.ts";
import type { History } from "./history.ts";

const MAX_BODY_BYTES = 16 * 1024;

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

async function readScan(request: IncomingMessage) {
  // Requiring JSON forces browsers to send a CORS preflight, which this server never approves.
  if (request.headers["content-type"]?.split(";")[0]?.trim() !== "application/json") {
    throw new HttpError(415, "Content-Type must be application/json");
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, "Request body is too large");
    }
    chunks.push(chunk as Buffer);
  }

  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request body is not valid JSON");
  }

  const { path, saveHistory = true } = (body ?? {}) as { path?: unknown; saveHistory?: unknown };
  if (typeof saveHistory !== "boolean") {
    throw new HttpError(400, "'saveHistory' must be a boolean");
  }
  if (typeof path !== "string" || !isAbsolute(path) || path.includes("\0")) {
    throw new HttpError(400, "'path' must be an absolute directory path");
  }
  // Network (UNC) paths could make Windows send credentials to a remote host.
  if (path.startsWith("\\\\") || path.startsWith("//")) {
    throw new HttpError(400, "Network paths are not supported");
  }
  return { path, saveHistory };
}

function saveReport(history: History, path: string, report: ScanReport, response: ServerResponse) {
  if (typeof history === "string") {
    response.setHeader("X-RepoReady-History", history);
    return;
  }
  try {
    const id = history.save(path, report);
    response.setHeader("X-RepoReady-History", "saved");
    response.setHeader("X-RepoReady-History-Id", id);
  } catch {
    // Saving history is optional. A storage error must not hide a successful scan.
    response.setHeader("X-RepoReady-History", "unavailable");
    console.warn("Could not save scan history.");
  }
}

function handleHistory(history: History, request: IncomingMessage, response: ServerResponse) {
  const match = /^\/api\/history(?:\/([1-9]\d*)(\/export)?)?$/.exec(request.url ?? "");
  const id = match?.[1] === undefined ? undefined : Number(match[1]);
  const download = Boolean(match?.[2]);
  const remove = request.method === "DELETE" && !download;
  if (!match || (id !== undefined && !Number.isSafeInteger(id)) || (!remove && request.method !== "GET")) {
    throw new HttpError(404, "Not found");
  }
  if (history === "unavailable") throw new HttpError(503, "History unavailable");
  if (history === "off") {
    if (!remove && id === undefined) return send(response, 200, { enabled: false, items: [] });
    throw new HttpError(404, "History disabled");
  }
  if (remove) {
    if (id === undefined) history.clear();
    else if (!history.remove(id)) throw new HttpError(404, "Scan not found");
    response.writeHead(204, { "Cache-Control": "no-store" });
    response.end();
    return;
  }
  if (id === undefined) return send(response, 200, { enabled: true, items: history.list() });
  const report = history.get(id);
  if (!report) throw new HttpError(404, "Scan not found");
  if (download) response.setHeader("Content-Disposition", `attachment; filename="repoready-${id}.json"`);
  send(response, 200, report);
}

export function createApp(scan: Scan, history: History = "off"): Server {
  return createServer(async (request, response) => {
    try {
      // Rejecting other Host names protects against DNS rebinding.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(request.headers.host ?? "")) {
        throw new HttpError(403, "Forbidden host");
      }

      if (request.method === "GET" && request.url === "/api/health") {
        send(response, 200, { status: "ok" });
      } else if (request.method === "POST" && request.url === "/api/scan") {
        const { path, saveHistory } = await readScan(request);
        let report: ScanReport;
        try {
          report = await scan(path);
        } catch {
          throw new HttpError(422, "The directory could not be scanned");
        }
        if (saveHistory) saveReport(history, path, report, response);
        else response.setHeader("X-RepoReady-History", "skipped");
        send(response, 200, report);
      } else if (request.url?.startsWith("/api/history")) {
        handleHistory(history, request, response);
      } else {
        throw new HttpError(404, "Not found");
      }
    } catch (error) {
      if (error instanceof HttpError) {
        send(response, error.status, { error: error.message });
      } else {
        console.error("Unexpected API error.");
        send(response, 500, { error: "Internal server error" });
      }
    }
  });
}
