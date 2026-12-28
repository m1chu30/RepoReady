import assert from "node:assert/strict";
import { test } from "node:test";
import { desktopBuild, isDesktopUpdate } from "../build-version.ts";

test("desktop updates compare numbered betas numerically and respect channels", () => {
  const installed = "0.2.0-beta.1";
  assert.ok(isDesktopUpdate(installed, "desktop-v0.2.0-beta.2", true));
  assert.ok(isDesktopUpdate("0.2.0-beta.2", "desktop-v0.2.0-beta.10", true));
  assert.ok(isDesktopUpdate(installed, "desktop-v0.2.0"));
  assert.ok(!isDesktopUpdate(installed, "desktop-v0.2.0-beta.2"));
  assert.ok(!isDesktopUpdate("0.2.0", "desktop-v0.3.0-beta.1"));
  assert.ok(!isDesktopUpdate("0.2.0", "desktop-v0.2.0-beta.2", true));
  for (const tag of ["v0.3.0", "action-v0.3.0", "desktop-v0.1.0", "desktop-v0.2.0-beta.1",
    "desktop-v0.2.0-beta.02", "desktop-v0.2.0-beta.2-extra", "desktop-v0.2.0-beta.2\n"]) {
    assert.ok(!isDesktopUpdate(installed, tag, true), tag);
  }
});

test("desktop tag and Windows artifact use the full package version", () => {
  const { version, tag, name, engineVersion } = desktopBuild();
  assert.equal(tag, "desktop-v" + version);
  assert.equal(name, "RepoReady-Setup-" + version + "-x64.exe");
  assert.match(engineVersion, /^\d+\.\d+\.\d+$/);
});
