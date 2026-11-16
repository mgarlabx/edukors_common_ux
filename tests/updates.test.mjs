import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { installerKind, installerOf, isNewer, parseVersion, startAutoUpdates, startUpdateChecks, updatesOf } from "../desktop/updates.mjs";

test("versions are release dates", () => {
  assert.deepEqual(parseVersion("v.26.11.01"), [26, 11, 1]);
  assert.deepEqual(parseVersion("v26.11.1"), [26, 11, 1]);
  assert.equal(parseVersion("26.11.1-rc.1"), null);
  assert.equal(parseVersion("latest"), null);
  assert.equal(isNewer("v26.11.10", "26.11.9"), true);
  assert.equal(isNewer("v26.12.1", "26.11.30"), true);
  assert.equal(isNewer("v.26.11.01", "26.11.1"), false);
  assert.equal(isNewer("v26.10.31", "26.11.1"), false);
  assert.equal(isNewer("nonsense", "26.11.1"), false);
});

test("the repository to check comes only from the app's own field", () => {
  assert.deepEqual(updatesOf({ edukors: { updates: "mgarlabx/edukors_slides_editor" } }), { owner: "mgarlabx", repo: "edukors_slides_editor" });
  assert.equal(updatesOf({ repository: { url: "https://github.com/mgarlabx/edukors_common_ux.git" } }), null);
  assert.equal(updatesOf({ edukors: { updates: "https://github.com/a/b" } }), null);
  assert.equal(updatesOf({ edukors: { updates: "a/b/c" } }), null);
  assert.equal(updatesOf({}), null);
});

test("update check: newer, older, drafts, foreign links, failures, and only once per version", async () => {
  const replies = [];
  const fetch = async (url) => { assert.equal(url, "https://api.github.com/repos/o/r/releases/latest"); const next = replies.shift(); if (next instanceof Error) throw next; return next; };
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  const told = [], logs = [];
  const checks = startUpdateChecks({ current: "26.11.1", owner: "o", repo: "r", fetch, notify: (u) => told.push(u), log: (m) => logs.push(m), kind: "mac", delayMs: 1e9, everyMs: 1e9 });
  try {
    replies.push(ok({ tag_name: "v26.11.1", html_url: "https://github.com/o/r/releases/tag/v26.11.1" })); await checks.check();
    replies.push(ok({ tag_name: "v26.12.1", html_url: "https://github.com/o/r/releases/tag/v26.12.1", draft: true })); await checks.check();
    replies.push(ok({ tag_name: "v26.12.1", html_url: "https://evil.example/r" })); await checks.check();
    replies.push({ ok: false, status: 404 }); await checks.check();
    replies.push(new Error("offline")); await checks.check();
    assert.deepEqual(told, []);
    replies.push(ok({ tag_name: "v26.12.1", html_url: "https://github.com/o/r/releases/tag/v26.12.1" })); await checks.check();
    replies.push(ok({ tag_name: "v26.12.1", html_url: "https://github.com/o/r/releases/tag/v26.12.1" })); await checks.check();
    assert.deepEqual(told, [{ version: "26.12.1", url: "https://github.com/o/r/releases/tag/v26.12.1" }]);
    assert.equal(logs.length, 2);
  } finally { checks.stop(); }
});

test("the installer for this system, straight from the release", async () => {
  assert.equal(installerKind("darwin", {}), "mac");
  assert.equal(installerKind("win32", {}), "win");
  assert.equal(installerKind("linux", { APPIMAGE: "/x/App.AppImage" }), "appimage");
  assert.equal(installerKind("linux", {}), "deb");
  const d = "https://github.com/o/r/releases/download/v26.12.1/";
  const release = {
    tag_name: "v26.12.1", html_url: "https://github.com/o/r/releases/tag/v26.12.1",
    assets: ["X-26.12.1-mac-universal.zip", "X-26.12.1-mac-universal.dmg", "X-26.12.1-setup.exe", "X-26.12.1-x64.appx", "X-linux.AppImage", "X-linux.deb", "SHA256SUMS.txt"]
      .map((name) => ({ name, browser_download_url: d + name })),
  };
  const where = { owner: "o", repo: "r" };
  assert.equal(installerOf(release, { ...where, kind: "mac" }), d + "X-26.12.1-mac-universal.dmg");
  assert.equal(installerOf(release, { ...where, kind: "win" }), d + "X-26.12.1-setup.exe");
  assert.equal(installerOf(release, { ...where, kind: "appimage" }), d + "X-linux.AppImage");
  assert.equal(installerOf(release, { ...where, kind: "deb" }), d + "X-linux.deb");
  assert.equal(installerOf(release, { ...where, kind: null }), null);
  assert.equal(installerOf({ assets: [{ name: "a.dmg", browser_download_url: "https://evil.example/a.dmg" }] }, { ...where, kind: "mac" }), null);

  const told = [];
  const ok = { ok: true, status: 200, json: async () => release };
  const checks = startUpdateChecks({ current: "26.11.1", ...where, kind: "win", fetch: async () => ok, notify: (u) => told.push(u), delayMs: 1e9, everyMs: 1e9 });
  try { await checks.check(); } finally { checks.stop(); }
  assert.deepEqual(told, [{ version: "26.12.1", url: d + "X-26.12.1-setup.exe" }]);
});

test("updates inside the app: told once per downloaded version, restart only after one, errors fall back", async () => {
  const updater = Object.assign(new EventEmitter(), {
    feed: null, checks: 0, installs: [],
    setFeedURL(feed) { this.feed = feed; },
    async checkForUpdates() { this.checks++; this.emit("error", new Error("404 latest-mac.yml")); throw new Error("404 latest-mac.yml"); },
    quitAndInstall(...args) { this.installs.push(args); },
  });
  const told = [], logs = [];
  let fallbacks = 0;
  const auto = startAutoUpdates({ updater, owner: "o", repo: "r", notify: (u) => told.push(u), fallback: () => fallbacks++, log: (m) => logs.push(m), delayMs: 1e9, everyMs: 1e9 });
  try {
    assert.deepEqual(updater.feed, { provider: "github", owner: "o", repo: "r" });
    assert.equal(updater.autoDownload, true);
    assert.equal(updater.autoInstallOnAppQuit, true);
    await auto.check();
    assert.equal(fallbacks, 1);
    auto.install();
    assert.deepEqual(updater.installs, []);
    updater.emit("update-downloaded", { version: "26.12.1" });
    updater.emit("update-downloaded", { version: "26.12.1" });
    updater.emit("update-downloaded", { version: "nonsense" });
    assert.deepEqual(told, [{ version: "26.12.1", ready: true }]);
    auto.install();
    assert.deepEqual(updater.installs, [[true, true]]);
  } finally { auto.stop(); }
});
