// Pure helpers for links in message text (tested by tests/host/links.test.ts; no Herdr API in here).

// The file-editor tab already showing `abs`, or null. file-editor keeps a record per open file (`openTabs[abs].tabId`) that it
// prunes only when that view closes, so a record whose tab is no longer in the live tab list is stale: null, and the caller
// opens a new tab (the record is dropped by `withoutStale`).
export function liveOpenTab(openTabs, abs, spaces) {
  const id = openTabs?.[abs]?.tabId;
  if (!id) return null;
  return (spaces || []).some((sp) => (sp.tabs || []).some((t) => t.id === id)) ? id : null;
}

// `openTabs` without the record of `abs` (a stale one), as the new value for file-editor.openTabs.
export function withoutStale(openTabs, abs) {
  const next = { ...openTabs };
  delete next[abs];
  return next;
}

// A link's URL, read as: {kind: "web", url} | {kind: "ignore"} | {kind: "file", path, abs, folder, file}.
// A file is a file:// URL, ~/..., an absolute path or one relative to cwd; a #fragment, ?query or :line is dropped.
// `folder` is cwd when the file is under it (then `file` is relative), else the file's own directory.
export function resolveLink(url, cwd, home) {
  if (/^https?:\/\//i.test(url)) return { kind: "web", url };
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^file:/i.test(url)) return { kind: "ignore" }; // mailto:, custom schemes
  let path = url.replace(/^file:\/\//i, "").replace(/[?#].*$/, "");
  try { path = decodeURIComponent(path); } catch {}
  path = path.replace(/:\d+(?::\d+)?$/, "");
  if (path.startsWith("~/")) path = `${home}/${path.slice(2)}`;
  const base = cwd.replace(/\/+$/, "");
  const abs = path.startsWith("/") ? path : `${base}/${path.replace(/^\.\//, "")}`;
  const folder = abs.startsWith(base + "/") ? base : abs.slice(0, abs.lastIndexOf("/")) || "/";
  return { kind: "file", path, abs, folder, file: abs.slice(folder.length).replace(/^\//, "") };
}
