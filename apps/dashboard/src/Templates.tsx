import { useState } from "react";
import type { Applied, Preview, Selection } from "../../server/src/templates.ts";
import { Icon } from "./Icon.tsx";

export async function templates(path: string): Promise<Preview>;
export async function templates(path: string, input: Selection): Promise<Applied>;
export async function templates(path: string, input?: Selection) {
  const desktop = window.electronAPI;
  if (desktop) return input ? desktop.applyTemplates(input) : desktop.previewTemplates();
  const response = await fetch("/api/templates/" + (input ? "apply" : "preview"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, ...input }),
  });
  const result = await response.json().catch(() => {
    throw new Error("Check the local API and refresh the preview.");
  });
  if (!response.ok) throw new Error(result.error ?? "Template operation failed.");
  return result;
}

type Props = {
  path: string;
  preview: Preview;
  busy: boolean;
  onApply: (input: Selection) => void;
};

export function Templates({ path, preview, busy, onApply }: Props) {
  const missing = preview.files.filter(f => f.diff !== null);
  const existing = preview.files.filter(f => f.diff === null);
  const [active, setActive] = useState(missing[0]);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  return <section className="templates">
    <p className="target"><Icon name="folder" size={16} /> {path}</p>
    {confirming ? <>
      <h3>Create the following files in this folder?</h3>
      <ul>{selected.map(name => <li key={name}>{name}</li>)}</ul>
      <p>Existing files will be preserved. Review the contact details before committing.</p>
    </> : missing.length ? <>
      <p>Choose files to create. Click a file name to inspect its diff.</p>
      <div className="changes">
        <div className="choices">
          {missing.map(file => <div key={file.path}>
            <input type="checkbox" aria-label={"Create " + file.path}
              checked={selected.includes(file.path)}
              onChange={e => {
                setActive(file);
                setSelected(e.target.checked ? [...selected, file.path] : selected.filter(p => p !== file.path));
              }} />
            <button aria-pressed={file === active} onClick={() => setActive(file)}>{file.path}</button>
          </div>)}
        </div>
        <pre tabIndex={0} aria-label="Unified diff">{active.diff!.trimEnd().split("\n").map((line, i) =>
          <span key={i} className={i < 2 ? "diffPath" : i === 2 ? "hunk" : "addition"}>{line}{"\n"}</span>
        )}</pre>
      </div>
    </> : <h3>All templates are present. Nothing to create.</h3>}
    {!confirming && existing.length > 0 && <details>
      <summary>Skipped · {existing.length} already present</summary>
      <ul>{existing.map(file => <li key={file.path}>{file.path}</li>)}</ul>
    </details>}
    {missing.length > 0 && <footer>
      {confirming ? <>
        <button className="secondary" disabled={busy} onClick={() => setConfirming(false)}>Back</button>
        <button className="primary" disabled={busy}
          onClick={() => onApply({ token: preview.token, selected, confirm: true })}>
          {busy ? "Applying…" : "Apply"}
        </button>
      </> : <>
        <small>{selected.length} of {missing.length} selected</small>
        <button className="primary" disabled={!selected.length} onClick={() => setConfirming(true)}>
          Review changes
        </button>
      </>}
    </footer>}
  </section>;
}
