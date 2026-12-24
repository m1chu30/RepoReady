import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isAbsolute } from "node:path";
import type { Scan } from "./engine.ts";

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

async function readPath(request: IncomingMessage): Promise<string> {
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

  const path = (body as { path?: unknown } | null)?.path;
  if (typeof path !== "string" || !isAbsolute(path) || path.includes("\0")) {
    throw new HttpError(400, "'path' must be an absolute directory path");
  }
  // Network (UNC) paths could make Windows send credentials to a remote host.
  if (path.startsWith("\\\\") || path.startsWith("//")) {
    throw new HttpError(400, "Network paths are not supported");
  }
  return path;
}

export function createApp(scan: Scan): Server {
  return createServer(async (request, response) => {
    try {
      // Rejecting other Host names protects against DNS rebinding.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(request.headers.host ?? "")) {
        throw new HttpError(403, "Forbidden host");
      }

      if (request.method === "GET" && request.url === "/api/health") {
        send(response, 200, { status: "ok" });
      } else if (request.method === "POST" && request.url === "/api/scan") {
        const path = await readPath(request);
        try {
          send(response, 200, await scan(path));
        } catch (error) {
          console.error("Scan failed:", error instanceof Error ? error.message : error);
          throw new HttpError(422, "The directory could not be scanned");
        }
      } else {
        throw new HttpError(404, "Not found");
      }
    } catch (error) {
      if (error instanceof HttpError) {
        send(response, error.status, { error: error.message });
      } else {
        console.error(error);
        send(response, 500, { error: "Internal server error" });
      }
    }
  });
}
