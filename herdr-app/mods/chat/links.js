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
// an optional :line or :line:col. Not linked: a URL or any scheme, a path with other characters, and a file that is not
// there. Left alone: fenced code blocks (also inside a > quote), indented code (4 spaces or a tab after a blank line, so a
// list's own indented lines are left alone too), existing Markdown links and autolinks, and code spans of two or more backticks.
// `exists(abs)` answers true, false, or undefined when not checked yet (then `want(abs)` asks for a check, and the path
// stays plain until a later render).
const FENCE = /^\s*(`{3,}|~{3,})/;
const TOKEN = /(`+)[^\n]*?\1|\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]*>|[a-z][a-z0-9+.-]*:\/\/\S*|\S+/gi;
const CORE = /^([(\["'*_{]*)(.*?)([)\]"'*_}.,;:!?]*)$/s;
const PATH = /^[\p{L}\p{N}_.@+~%\/-]+$/u;
const EXT = /\/[^/]*\.\p{L}[\p{L}\p{N}]{0,9}$/u;

// The path part of a candidate, when it is one: {p, line} (line: null when none), else null.
function pathPart(s) {
  const m = /^(.*?)(?::(\d+)(?::\d+)?)?$/s.exec(s);
  const p = m[1];
  if (!p || p.includes("://") || !PATH.test(p) || !p.includes("/") || !EXT.test(p)) return null;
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
    return line.replace(TOKEN, (tok) => {
      if (tok[0] === "`") {
        if (/^`+/.exec(tok)[0].length !== 1) return tok;
        const inner = tok.slice(1, -1);
        return fileTarget(inner, cwd, home, exists, want) ? `[\`${inner}\`](<${inner}>)` : tok;
      }
      const [, pre, core, post] = CORE.exec(tok);
      // **`path`** (a marker around inline code): the code span is the link
      const span = /^`([^`]+)`$/.exec(core);
      if (span && fileTarget(span[1], cwd, home, exists, want)) return `${pre}[\`${span[1]}\`](<${span[1]}>)${post}`;
      if (!core || !fileTarget(core, cwd, home, exists, want)) return tok;
      return `${pre}[${core}](<${core}>)${post}`;
    });
  }).join("\n");
}
