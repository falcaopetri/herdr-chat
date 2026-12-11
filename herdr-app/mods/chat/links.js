// Pure helpers for links in message text (tested by tests/host/links.test.ts; no Herdr API in here).

// A link's URL, read as: {kind: "web", url} | {kind: "ignore"} | {kind: "file", path, abs, folder, file, line}.
// A file is a file:// URL, ~/..., an absolute path or one relative to cwd; a #fragment, ?query or :line[:col] is dropped
// (its line, from 1, is kept as `line`: null when there is none).
// `folder` is cwd when the file is under it (then `file` is relative), else the file's own directory.
export function resolveLink(url, cwd, home) {
  if (/^https?:\/\//i.test(url)) return { kind: "web", url };
  // mailto:, custom schemes; but `name.ts:5` is a file with a line, not a scheme (a scheme is never followed by a digit).
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url) && !/^file:/i.test(url)) return { kind: "ignore" };
  let path = url.replace(/^file:\/\//i, "").replace(/[?#].*$/, "");
  try { path = decodeURIComponent(path); } catch {}
  const at = /:(\d+)(?::\d+)?$/.exec(path);
  const line = at && Number(at[1]) >= 1 ? Number(at[1]) : null;
  path = path.replace(/:\d+(?::\d+)?$/, "");
  if (path.startsWith("~/")) path = `${home}/${path.slice(2)}`;
  const base = cwd.replace(/\/+$/, "");
  const abs = path.startsWith("/") ? path : `${base}/${path.replace(/^\.\//, "")}`;
  const folder = abs.startsWith(base + "/") ? base : abs.slice(0, abs.lastIndexOf("/")) || "/";
  return { kind: "file", path, abs, folder, file: abs.slice(folder.length).replace(/^\//, ""), line };
}

// What the file editor is told to show for a file link (file-editor.open's `select`): the cursor on the link's line,
// at its start, and brought into sight. null for a link with no line: the file opens where it was.
export function linkSelect(r) {
  return r.kind === "file" && r.line ? { line: r.line, start: 0, end: 0 } : null;
}
