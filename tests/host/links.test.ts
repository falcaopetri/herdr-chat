// Links in message text: what a URL points at (web, ignored, or a file and its folder).
import { test } from "node:test";
import assert from "node:assert/strict";
import { linkSelect, resolveLink } from "../../herdr-app/mods/chat/links.js";

const R = (u: string) => resolveLink(u, "/w/proj/", "/home/me");
test("web and custom schemes", () => {
  assert.deepEqual(R("https://x.dev/a"), { kind: "web", url: "https://x.dev/a" });
  assert.deepEqual(R("mailto:a@b.c"), { kind: "ignore" });
});
test("relative path resolves against cwd; fragment and :line are dropped", () => {
  const r = R("./docs/a.md#top");
  assert.equal(r.abs, "/w/proj/docs/a.md");
  assert.equal(r.folder, "/w/proj");
  assert.equal(r.file, "docs/a.md");
  assert.equal(R("src/b.js:12:3").abs, "/w/proj/src/b.js");
});
test("a :line (and :col) is kept: the file opens on that line, from 1", () => {
  assert.equal(R("/w/proj/exemplo.ts:5").line, 5);
  assert.equal(R("exemplo.ts:5").abs, "/w/proj/exemplo.ts");
  assert.equal(R("src/b.js:12:3").line, 12);
  assert.equal(R("file:///w/proj/exemplo.ts:5#L9").line, 5);
  assert.equal(R("./a.md").line, null);
  assert.equal(R("a.ts:0").line, null);
});
test("a link's line is what the file editor is told to select: the line's start, or nothing", () => {
  assert.deepEqual(linkSelect(R("/w/proj/exemplo.ts:5")), { line: 5, start: 0, end: 0 });
  assert.equal(linkSelect(R("/w/proj/exemplo.ts")), null);
  assert.equal(linkSelect(R("https://x.dev/a")), null);
});
test("absolute path outside cwd opens in its own folder", () => {
  const r = R("/etc/hosts");
  assert.equal(r.folder, "/etc");
  assert.equal(r.file, "hosts");
});
test("file:// URL, ~/ and percent-encoding", () => {
  assert.equal(R("file:///w/proj/a%20b.md").abs, "/w/proj/a b.md");
  assert.equal(R("~/n.md").abs, "/home/me/n.md");
});
