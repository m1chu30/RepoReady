import { randomUUID } from "node:crypto";
import { lstat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

export type Template = { path: string; diff: string | null };
export type Preview = { token: string; files: Template[] };
export type Selection = { token: string; selected: string[]; confirm: true };
export type Applied = { created: string[]; skipped: string[] };

const stale = "Preview expired or changed. Refresh the preview before applying.";

// Detect a directory replaced at the same path even when its plan looks identical.
// The CLI independently checks every ancestor and rejects symlinks and junctions.
async function identity(root: string) {
  if (/[\uD800-\uDFFF]/u.test(root) || root.includes("\0") || !isAbsolute(root) || root.startsWith("//") || root.startsWith("\\\\") ||
      (process.platform === "win32" && !/^[a-z]:[\\/]/i.test(root))) throw new Error("Local paths only.");
  const ids = [];
  for (const dir of [root, join(root, ".github"), join(root, ".github", "ISSUE_TEMPLATE")]) {
    const stat = await lstat(dir, { bigint: true }).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "ENOENT") throw e;
    });
    if (!stat && dir !== root) break;
    if (!stat?.isDirectory() || stat.isSymbolicLink()) throw new Error(stale);
    ids.push([stat.dev, stat.ino, stat.birthtimeNs, stat.mtimeNs].join(":"));
  }
  return ids.join("/");
}

export function createTemplates(invoke: (args: string[]) => Promise<string>) {
  const pending = new Map<string, {
    root: string; id: string; plan: string; files: Template[]; expires: number;
  }>();
  return {
    async preview(root: string): Promise<Preview> {
      try {
        const id = await identity(root);
        const plan = (await invoke(["init", root, "--dry-run", "--json"])).trim();
        const files: Template[] = JSON.parse(plan);
        if (!Array.isArray(files) || !files.length || !files.every(file =>
          typeof file?.path === "string" && (file.diff === null ||
            typeof file.diff === "string" && file.diff.startsWith("--- /dev/null\n+++ b/" + file.path + "\n@@ ")))) {
          throw new Error("Invalid plan");
        }
        if (await identity(root) !== id) throw new Error(stale);
        const token = randomUUID();
        if (pending.size >= 32) pending.delete(pending.keys().next().value!);
        pending.set(token, { root, id, plan, files, expires: Date.now() + 5 * 60_000 });
        return { token, files: structuredClone(files) };
      } catch {
        throw new Error("Cannot preview templates. Check the directory, permissions and installed CLI version.");
      }
    },
    async apply(root: string, input: Selection): Promise<Applied> {
      const session = pending.get(input?.token);
      if (!session || session.root !== root || session.expires <= Date.now()) throw new Error(stale);
      const { selected, confirm } = input;
      const { files, plan, id } = session;
      if (confirm !== true || !Array.isArray(selected) || !selected.length ||
          new Set(selected).size !== selected.length ||
          !selected.every(path => files.some(f => f.path === path && f.diff !== null))) {
        throw new Error("Confirm a valid selection of missing templates.");
      }
      pending.delete(input.token);
      if (await identity(root).catch(() => null) !== id) throw new Error(stale);
      const created = files.filter(f => selected.includes(f.path)).map(f => f.path);
      try {
        // Only the stored engine output is trusted. The CLI compares it again before writing.
        const output = await invoke(["init", root, "--apply", plan, ...created]);
        if (!created.every(path => output.split(/\r?\n/).includes("Created " + path))) throw new Error();
      } catch {
        throw new Error("The preview changed or a write failed. Check for partial changes and refresh the preview.");
      }
      return { created, skipped: files.filter(f => !selected.includes(f.path)).map(f => f.path) };
    },
  };
}
