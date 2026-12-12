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
// opens it (openLink). A path is a token with a slash (absolute, ~/, ./, ../ or folder/file.ext) and an optional :line or
// :line:col; it is checked on the file system only when that shape passes (a cheap test, no regex that backtracks).
// Linked when the file exists: a path with a file extension, or one word with no extension (`bin/install-check`). An
// absolute or ~/ path may have spaces (`/Users/me/Not Synced/x.md`), and so may any path inside inline code: then the
// longest run of words that is an existing file wins, and the path needs an extension. Not linked: a URL or any scheme,
// a path with other characters, a file that is not there, and a line with more than MAX_CHECKS file checks.
// `exists(abs)` answers true, false, or undefined when not checked yet (then `want(abs)` asks for a check, and the path
// stays plain until a later render; a shorter path that does exist is linked at once).
// Left alone: fenced code blocks (also inside a > quote), indented code (4 spaces or a tab after a blank line, so a
// list's own indented lines are left alone too), existing Markdown links and autolinks, and code spans of two or more backticks.
const FENCE = /^\s*(`{3,}|~{3,})/;
const TOKEN = /(`+)[^\n]*?\1|\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]*>|[a-z][a-z0-9+.-]*:\/\/\S*|\S+/gi;
const CORE = /^([(\["'*_{]*)(.*?)([)\]"'*_}.,;:!?]*)$/s;
const PATH = /^[\p{L}\p{N}_.@+~%\/-]+$/u;
const EXT = /\/[^/]*\.\p{L}[\p{L}\p{N}]{0,9}$/u;
// Whether a path has a file extension (a letter after the last dot of its last name): the chat's file check reads it too.
export const hasExt = (abs) => EXT.test(abs);
// An absolute or ~/ path may have spaces: at most this many words after its first token.
const MAX_WORDS = 12;
// Longer tokens and candidates are not paths: this keeps every regex and slice on a line short.
const MAX_TOKEN = 300;
// File checks (exists/want) per line: a long line of prose with many slashes asks for at most this many.
const MAX_CHECKS = 48;

// The path part of a candidate, when it is one: {p, line} (line: null when none), else null. A path has a slash and a
// letter; a space is in it only when it is a path with an extension (an absolute or ~/ path, or any one inside code), and
// every word between the spaces is a path word. Without an extension it is one word.
function pathPart(s, inCode) {
  const m = /^(.*?)(?::(\d+)(?::\d+)?)?$/s.exec(s);
  const p = m[1];
  if (!p || p.length > MAX_TOKEN || p.includes("://") || !p.includes("/") || !/\p{L}/u.test(p)) return null;
  if (!p.split(" ").every((w) => PATH.test(w))) return null;
  const spaced = p.includes(" "), ext = EXT.test(p);
  if (spaced && (!ext || (!inCode && !/^(~\/|\/)/.test(p)))) return null;
  return { p, line: m[2] ? Number(m[2]) : null };
}

// A candidate's check: {abs, state} (state: true, false, null in flight, or undefined not asked yet), or null when it is
// not a file path. `ctx.probe` is the line's exists, within its MAX_CHECKS budget (null once it is spent).
function checkPath(c, inCode, ctx) {
  if (!pathPart(c, inCode)) return null;
  const r = resolveLink(c, ctx.cwd, ctx.home);
  if (r.kind !== "file") return null;
  return { abs: r.abs, state: ctx.probe(r.abs) };
}

// The Markdown links autolinkPaths made, back to the text they were made from (a quote is cut from the linked text).
export function unlinkPaths(text) {
  return text.replace(/\[(`?)([^\]\n`]+)\1\]\(<([^>\n]*)>\)/g, (m, tick, inner, dest) => (dest === inner ? `${tick}${inner}${tick}` : m));
}

// One token's link: {text, end} (end: where the replaced text stops in the line, past its words when a spaced path took
// them), or null to keep the token as it is. The candidates are the token and, for an absolute or ~/ path, the runs of
// words after it: the longest run that is an existing file is the link. A candidate not checked yet is asked for (want),
// and a shorter one that exists is linked meanwhile: the next render has the longer answer.
function linkToken(tok, at, line, ctx) {
  const end = at + tok.length;
  if (tok.length > MAX_TOKEN) return null;
  if (tok[0] === "`") {
    if (/^`+/.exec(tok)[0].length !== 1) return null;
    const inner = tok.slice(1, -1);
    const t = checkPath(inner, true, ctx);
    if (t && t.state === undefined) ctx.want(t.abs);
    return t?.state ? { text: `[\`${inner}\`](<${inner}>)`, end } : null;
  }
  const [, pre, core, post] = CORE.exec(tok);
  // **`path`** (a marker around inline code): the code span is the link
  const span = /^`([^`]+)`$/.exec(core);
  if (span) {
    const t = checkPath(span[1], true, ctx);
    if (t && t.state === undefined) ctx.want(t.abs);
    return t?.state ? { text: `${pre}[\`${span[1]}\`](<${span[1]}>)${post}`, end } : null;
  }
  if (!core) return null;
  const start = at + pre.length;
  const ends = [end];
  if (/^(~\/|\/)/.test(core)) {
    for (let k = 0; k < MAX_WORDS; k++) {
      const m = /^ \S+/.exec(line.slice(ends[ends.length - 1]));
      // a run stops where the next absolute or ~/ path starts: that one is its own candidate
      if (!m || /^ (~\/|\/)/.test(m[0]) || ends[ends.length - 1] + m[0].length - start > MAX_TOKEN) break;
      ends.push(ends[ends.length - 1] + m[0].length);
    }
  }
  for (let i = ends.length - 1; i >= 0; i--) {
    const c = CORE.exec(line.slice(start, ends[i]))[2];
    const t = checkPath(c, false, ctx);
    if (!t) continue;
    if (t.state === undefined) ctx.want(t.abs);
    if (t.state) return { text: `${pre}[${c}](<${c}>)${line.slice(start + c.length, ends[i])}`, end: ends[i] };
  }
  return null;
}

// A line with its file paths linked (linkToken for each token, left to right; a spaced path's words are not tokens again).
function linkLine(line, { cwd, home, exists, want }) {
  // MAX_CHECKS counts the asks (unknown answers, which cost a read); a cached answer is free.
  let budget = MAX_CHECKS;
  const ctx = {
    cwd, home,
    want: (abs) => { if (budget > 0) { budget -= 1; want(abs); } },
    probe: (abs) => {
      const state = exists(abs);
      if (state === undefined && budget <= 0) return null; // spent: not asked, stays plain
      return state;
    },
  };
  let out = "", last = 0, skip = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index < skip) continue;
    const hit = linkToken(m[0], m.index, line, ctx);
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
