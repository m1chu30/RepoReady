import { test } from "node:test";
import assert from "node:assert/strict";
import { newest, schedule } from "../src/updates.ts";
import { releases, releaseUrl, updateService } from "../../server/src/updates.ts";

function release(version: string) {
  const tag = "desktop-v" + version;
  const name = "RepoReady-Setup-" + version + "-x64.exe";
  return {
    tag_name: tag,
    draft: false,
    prerelease: version.includes("-"),
    html_url: releaseUrl(version, "win32"),
    assets: [
      {
        name,
        state: "uploaded",
        browser_download_url: "https://github.com/m1chu30/RepoReady/releases/download/" + tag + "/" + name,
      },
    ],
  };
}

test("stable channel and beta opt-in use semantic ordering", () => {
  const list = releases(["0.2.0-beta.10", "0.2.0-beta.2", "0.1.0"].map(release), "win32", "x64");
  assert.equal(newest(list, "0.2.0-beta.1", true)?.version, "0.2.0-beta.10");
  assert.equal(newest(list, "0.1.0", false), undefined);
  assert.equal(newest(list, "0.2.0", true), undefined);
  assert.equal(
    newest(releases([release("0.2.0")], "win32", "x64"), "0.2.0-beta.10", false)?.version,
    "0.2.0",
  );
});

test("reject other products, drafts, incompatible assets and untrusted links", () => {
  const r = release("0.3.0");
  assert.deepEqual(
    releases(
      [
        { ...r, tag_name: "action-v0.3.0" },
        { ...r, tag_name: "v0.3.0" },
        { ...r, draft: true },
        { ...r, html_url: "https://example.org" },
        { ...r, assets: [] },
        { ...r, assets: [{ ...r.assets[0], browser_download_url: "https://example.org" }] },
      ],
      "win32",
      "x64",
    ),
    [],
  );
  assert.deepEqual(releases([r], "linux", "x64"), []);
  assert.deepEqual(releases([r], "win32", "arm64"), []);
  assert.throws(() => releaseUrl("../bad"));
});

test("disabled checks, concurrent requests, cooldown, offline, timeout and rate limit", async () => {
  let calls = 0;
  schedule(false, () => calls++);
  assert.equal(calls, 0);
  const check = updateService(async () => {
    calls++;
    return Response.json([]);
  });
  await Promise.all([check(), check(true)]);
  await check();
  assert.equal(calls, 1);
  for (const send of [
    async () => {
      throw new Error("offline");
    },
    async () => {
      throw new DOMException("timeout", "TimeoutError");
    },
    async () => Response.json({}),
    async () => new Response(null, { status: 429 }),
  ]) {
    const fail = updateService(send);
    await assert.rejects(fail());
    await assert.rejects(fail(true), /later/);
  }
});

test("Linux desktop releases require a Linux tag and an uploaded x64 package", () => {
  const version = "0.2.0-beta.3";
  const tag = "desktop-linux-v" + version;
  const name = "RepoReady-" + version + "-linux-x64.AppImage";
  const entry = {
    ...release(version), tag_name: tag, html_url: releaseUrl(version, "linux"),
    assets: [{ name, state: "uploaded",
      browser_download_url: "https://github.com/m1chu30/RepoReady/releases/download/" + tag + "/" + name }],
  };
  assert.deepEqual(releases([entry], "win32", "x64"), []);
  assert.deepEqual(releases([entry], "linux", "arm64"), []);
  const list = releases([entry], "linux", "x64");
  assert.equal(newest(list, "0.2.0-beta.2", true)?.url, entry.html_url);
  assert.equal(newest(list, "0.2.0-beta.2", false), undefined);
});
