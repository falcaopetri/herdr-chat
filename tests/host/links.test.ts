// Links in message text: what a URL points at (web, ignored, or a file and its folder).
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLink } from "../../herdr-app/mods/chat/links.js";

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
test("absolute path outside cwd opens in its own folder", () => {
  const r = R("/etc/hosts");
  assert.equal(r.folder, "/etc");
  assert.equal(r.file, "hosts");
});
test("file:// URL, ~/ and percent-encoding", () => {
  assert.equal(R("file:///w/proj/a%20b.md").abs, "/w/proj/a b.md");
  assert.equal(R("~/n.md").abs, "/home/me/n.md");
});

import { liveOpenTab, withoutStale } from "../../herdr-app/mods/chat/links.js";
test("an open file's tab is reused only while that tab is live", () => {
  const spaces = [{ id: "s1", tabs: [{ id: "t-a", name: "a.md" }] }];
  const open = { "/w/a.md": { tabId: "t-a" }, "/w/b.md": { tabId: "t-gone" } };
  assert.equal(liveOpenTab(open, "/w/a.md", spaces), "t-a");
  assert.equal(liveOpenTab(open, "/w/b.md", spaces), null, "stale record: its tab was closed");
  assert.equal(liveOpenTab(open, "/w/c.md", spaces), null, "no record");
  assert.equal(liveOpenTab(undefined, "/w/a.md", spaces), null);
});
test("withoutStale drops only that file's record", () => {
  const open = { "/w/a.md": { tabId: "t-a" }, "/w/b.md": { tabId: "t-gone" } };
  assert.deepEqual(withoutStale(open, "/w/b.md"), { "/w/a.md": { tabId: "t-a" } });
  assert.deepEqual(open["/w/b.md"], { tabId: "t-gone" }, "input not mutated");
});
