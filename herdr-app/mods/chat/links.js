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

// Bare file paths in a reply, as links (autolinkPaths below): the same links a Markdown link to the file is, so a click
// opens it (openLink). A path is a token with a slash (absolute, ~/, ./, ../ or folder/file.ext), a file extension, and
// an optional :line or :line:col. An absolute or ~/ path may have spaces (`/Users/me/Not Synced/x.md`): the longest run of
// words that is an existing file. Not linked: a URL or any scheme, a path with other characters, and a file that is not
// there. Left alone: fenced code blocks (also inside a > quote), indented code (4 spaces or a tab after a blank line, so a
// list's own indented lines are left alone too), existing Markdown links and autolinks, and code spans of two or more backticks.
// `exists(abs)` answers true, false, or undefined when not checked yet (then `want(abs)` asks for a check, and the path
// stays plain until a later render).
const FENCE = /^\s*(`{3,}|~{3,})/;
const TOKEN = /(`+)[^\n]*?\1|\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]*>|[a-z][a-z0-9+.-]*:\/\/\S*|\S+/gi;
const CORE = /^([(\["'*_{]*)(.*?)([)\]"'*_}.,;:!?]*)$/s;
const PATH = /^[\p{L}\p{N}_.@+~%\/-]+$/u;
const EXT = /\/[^/]*\.\p{L}[\p{L}\p{N}]{0,9}$/u;
// An absolute or ~/ path may have spaces (`/Users/me/Not Synced/x.md`): at most this many words after its first token.
const MAX_WORDS = 12;

// The path part of a candidate, when it is one: {p, line} (line: null when none), else null. A space is in it only when
// it is an absolute or ~/ path, and every word between the spaces is a path word.
function pathPart(s) {
  const m = /^(.*?)(?::(\d+)(?::\d+)?)?$/s.exec(s);
  const p = m[1];
  if (!p || p.includes("://") || !p.includes("/") || !EXT.test(p)) return null;
  if (!p.split(" ").every((w) => PATH.test(w)) || (p.includes(" ") && !/^(~\/|\/)/.test(p))) return null;
  return { p, line: m[2] ? Number(m[2]) : null };
}

// What a token links to: {core, abs} when it is a file path that exists, else null (`exists` is asked; `want` on the unknown).
function fileTarget(core, cwd, home, exists, want) {
  if (!pathPart(core)) return null;
  const r = resolveLink(core, cwd, home);
  if (r.kind !== "file") return null;
  const state = exists(r.abs);
  if (state === undefined) { want(r.abs); return null; }
  return state ? { core, abs: r.abs } : null;
}

// The Markdown links autolinkPaths made, back to the text they were made from (a quote is cut from the linked text).
export function unlinkPaths(text) {
  return text.replace(/\[(`?)([^\]\n`]+)\1\]\(<([^>\n]*)>\)/g, (m, tick, inner, dest) => (dest === inner ? `${tick}${inner}${tick}` : m));
}

// One token's link: {text, end} (end: where the replaced text stops in the line, past its words when a spaced path took
// them), or null to keep the token as it is. An absolute or ~/ path takes the longest run of words after it that is an
// existing file; a path whose longest run is not checked yet stays plain (want asks for the check).
function linkToken(tok, at, line, { cwd, home, exists, want }) {
  const end = at + tok.length;
  if (tok[0] === "`") {
    if (/^`+/.exec(tok)[0].length !== 1) return null;
    const inner = tok.slice(1, -1);
    return fileTarget(inner, cwd, home, exists, want) ? { text: `[\`${inner}\`](<${inner}>)`, end } : null;
  }
  const [, pre, core, post] = CORE.exec(tok);
  // **`path`** (a marker around inline code): the code span is the link
  const span = /^`([^`]+)`$/.exec(core);
  if (span) return fileTarget(span[1], cwd, home, exists, want) ? { text: `${pre}[\`${span[1]}\`](<${span[1]}>)${post}`, end } : null;
  if (!core) return null;
  const start = at + pre.length;
  const ends = [end];
  if (/^(~\/|\/)/.test(core)) {
    for (let k = 0; k < MAX_WORDS; k++) {
      const m = /^ \S+/.exec(line.slice(ends[ends.length - 1]));
      if (!m) break;
      ends.push(ends[ends.length - 1] + m[0].length);
    }
  }
  for (let i = ends.length - 1; i >= 0; i--) {
    const c = CORE.exec(line.slice(start, ends[i]))[2];
    const p = pathPart(c);
    if (!p) continue;
    const r = resolveLink(c, cwd, home);
    if (r.kind !== "file") continue;
    const state = exists(r.abs);
    if (state === undefined) { want(r.abs); return null; }
    if (state) return { text: `${pre}[${c}](<${c}>)${line.slice(start + c.length, ends[i])}`, end: ends[i] };
  }
  return null;
}

// A line with its file paths linked (linkToken for each token, left to right; a spaced path's words are not tokens again).
function linkLine(line, opts) {
  let out = "", last = 0, skip = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index < skip) continue;
    const hit = linkToken(m[0], m.index, line, opts);
    if (!hit) continue;
    out += line.slice(last, m.index) + hit.text;
    last = skip = hit.end;
  }
  return out + line.slice(last);
}

export function autolinkPaths(text, { cwd, home, exists, want }) {
  let fence = null, fenceQuoted = false, prevBlank = true, indented = false;
  return text.split("\n").map((line) => {
    const blank = !line.trim();
    const quoted = /^\s*>/.test(line);
    const body = line.replace(/^(\s*>)+ ?/, ""); // a quote's > markers
    const f = FENCE.exec(body);
    const code = !blank && /^( {4}|\t)/.test(line) && (prevBlank || indented);
    prevBlank = blank;
    indented = code;
    if (fence && fenceQuoted && !quoted) fence = null; // a quote ends at its first line without >
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !body.trim().slice(f[1].length).trim()) fence = null;
      return line;
    }
    if (f) { fence = f[1]; fenceQuoted = quoted; return line; }
    if (code) return line;
    return linkLine(line, { cwd, home, exists, want });
  }).join("\n");
}
