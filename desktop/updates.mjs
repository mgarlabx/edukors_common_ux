// Updates (the shared default: on, nothing to enable), from the GitHub releases of the repository the app names in its
// package.json. Versions are the release dates: 26.11.1 for v.26.11.01 (year, month, day).
// - In the app (startAutoUpdates, with electron-updater): on macOS, Windows (the .exe), and Linux AppImages, the new
//   version downloads in the background and the page offers to restart into it; it is also installed on the next quit.
//   It needs the release's latest*.yml files, which the apps' release workflows publish.
// - Download link (startUpdateChecks): the .deb, and whenever the updater fails (a release without latest*.yml, an
//   ad hoc signed Mac build): the page offers this system's installer (installerOf) straight from the release, or the
//   release page when it has none, and the browser downloads it.
// Not checked: unpackaged runs, Microsoft Store installs (the Store updates them), and EDUKORS_NO_UPDATES=1.

/** [year, month, day] from "26.11.1", "v26.11.01", or "v.26.11.01"; null for anything else (pre-releases included). */
export function parseVersion(text) {
  const match = /^v?\.?(\d{1,4})\.(\d{1,2})\.(\d{1,3})$/.exec(String(text ?? "").trim());
  return match ? match.slice(1, 4).map(Number) : null;
}

export function isNewer(candidate, current) {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/**
 * { owner, repo } from the app's package.json field `"edukors": { "updates": "owner/repo" }`: the GitHub repository whose
 * releases the app checks. Each app names its own; Common names none (it is never installed by itself), so it never checks.
 */
export function updatesOf(pkg) {
  const match = /^([\w.-]+)\/([\w.-]+)$/.exec(typeof pkg?.edukors?.updates === "string" ? pkg.edukors.updates : "");
  return match ? { owner: match[1], repo: match[2] } : null;
}

/**
 * The kind of installer this copy of the app came from: "mac" (.dmg), "win" (.exe; not the Store's MSIX), "appimage"
 * (running from an AppImage, which sets APPIMAGE), or "deb" (other Linux installs); null elsewhere.
 */
export function installerKind(platform = process.platform, env = process.env) {
  if (platform === "darwin") return "mac";
  if (platform === "win32") return "win";
  if (platform === "linux") return env?.APPIMAGE ? "appimage" : "deb";
  return null;
}

const INSTALLER_SUFFIX = { mac: ".dmg", win: ".exe", appimage: ".AppImage", deb: ".deb" };

/**
 * The direct download link of the release's installer for `kind`, only from the repository's own release downloads;
 * null when the release has none. The versioned file (…-26.12.1-mac-universal.dmg) and the public name
 * (…-mac.dmg) are the same installer; the first found is taken.
 */
export function installerOf(release, { owner, repo, kind }) {
  const suffix = INSTALLER_SUFFIX[kind];
  if (!suffix || !Array.isArray(release?.assets)) return null;
  const prefix = `https://github.com/${owner}/${repo}/releases/download/`;
  const asset = release.assets.find((a) => typeof a?.name === "string" && a.name.endsWith(suffix)
    && typeof a.browser_download_url === "string" && a.browser_download_url.startsWith(prefix));
  return asset ? asset.browser_download_url : null;
}

/**
 * Checks now (after `delayMs`) and every `everyMs`; calls notify({ version, url }) once per newer version, `url` being the
 * installer for `kind` (installerKind) or, without one, the release page.
 * `fetch` is injected (Electron's net.fetch in the app, a fake in tests). Returns stop().
 */
export function startUpdateChecks({ current, owner, repo, kind = installerKind(), fetch, notify, log = () => {}, delayMs = 10_000, everyMs = 6 * 3600_000 }) {
  const told = new Set();
  async function check() {
    try {
      const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "Edukors" } });
      if (!response.ok) { log(`update check: HTTP ${response.status}`); return; }
      const release = await response.json();
      const version = parseVersion(release?.tag_name)?.join(".");
      const page = typeof release?.html_url === "string" && release.html_url.startsWith(`https://github.com/${owner}/${repo}/`) ? release.html_url : null;
      const url = installerOf(release, { owner, repo, kind }) ?? page;
      if (!version || !url || release.draft || release.prerelease || !isNewer(version, current) || told.has(version)) return;
      told.add(version);
      notify({ version, url });
    } catch (error) { log(`update check failed: ${error?.message ?? error}`); }
  }
  const first = setTimeout(check, delayMs), timer = setInterval(check, everyMs);
  first.unref?.(); timer.unref?.();
  return { check, stop: () => { clearTimeout(first); clearInterval(timer); } };
}

/**
 * Updates inside the app with `updater` (electron-updater's autoUpdater; a fake in tests): checks after `delayMs` and
 * every `everyMs`, downloads in the background, and calls notify({ version, ready: true }) once per downloaded version.
 * On an updater error, `fallback()` runs (the download-link check). Returns { check, install, stop }.
 */
export function startAutoUpdates({ updater, owner, repo, notify, fallback = () => {}, log = () => {}, delayMs = 10_000, everyMs = 6 * 3600_000 }) {
  const told = new Set();
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.logger = { info: () => {}, debug: () => {}, warn: (m) => log(`updater: ${m}`), error: (m) => log(`updater: ${m}`) };
  updater.setFeedURL({ provider: "github", owner, repo });
  updater.on("update-downloaded", (info) => {
    const version = parseVersion(info?.version)?.join(".");
    if (!version || told.has(version)) return;
    told.add(version);
    notify({ version, ready: true });
  });
  updater.on("error", (error) => { log(`update failed: ${error?.message ?? error}`); fallback(); });
  // checkForUpdates also reports its failures through "error"; the rejection is only kept from going unhandled.
  const check = async () => { try { await updater.checkForUpdates(); } catch {} };
  const first = setTimeout(check, delayMs), timer = setInterval(check, everyMs);
  first.unref?.(); timer.unref?.();
  return {
    check,
    // Windows: the installer runs silently and reopens the app; macOS and Linux ignore both flags.
    install: () => { if (told.size) updater.quitAndInstall(true, true); },
    stop: () => { clearTimeout(first); clearInterval(timer); },
  };
}
