// Links in message text: what a URL points at (web, ignored, or a file and its folder).
import { test } from "node:test";
import assert from "node:assert/strict";
import { autolinkPaths, linkSelect, resolveLink, unlinkPaths } from "../../herdr-app/mods/chat/links.js";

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

// A bare file path in a reply is a link when the file exists (autolinkPaths, the chat's autolink).
const HAVE = new Set(["/tmp/hd19-teste/longo.ts", "/w/proj/src/foo.ts", "/w/proj/a b.md", "/home/me/n.md"]);
const AL = (text: string, wanted: string[] = []) =>
  autolinkPaths(text, { cwd: "/w/proj", home: "/home/me", exists: (abs: string) => (HAVE.has(abs) ? true : undefined), want: (abs: string) => wanted.push(abs) });
test("an absolute path with :line becomes a link to the same path (openLink opens it on the line)", () => {
  assert.equal(AL("Veja /tmp/hd19-teste/longo.ts:60 agora."), "Veja [/tmp/hd19-teste/longo.ts:60](</tmp/hd19-teste/longo.ts:60>) agora.");
  assert.equal(resolveLink("/tmp/hd19-teste/longo.ts:60", "/w/proj", "/home/me").line, 60);
});
test("relative paths, ~/ and :line:col; the punctuation around them stays outside the link", () => {
  assert.equal(AL("em src/foo.ts:12:3, ok"), "em [src/foo.ts:12:3](<src/foo.ts:12:3>), ok");
  assert.equal(AL("(src/foo.ts)."), "([src/foo.ts](<src/foo.ts>)).");
  assert.equal(AL("**src/foo.ts**"), "**[src/foo.ts](<src/foo.ts>)**");
  assert.equal(AL("~/n.md"), "[~/n.md](<~/n.md>)");
});
test("an absolute path with a space is a link when the file exists; a relative one with a space is not", () => {
  assert.equal(AL("/w/proj/a b.md"), "[/w/proj/a b.md](</w/proj/a b.md>)");
  assert.equal(AL("veja /w/proj/a b.md:7, ok"), "veja [/w/proj/a b.md:7](</w/proj/a b.md:7>), ok");
  assert.equal(AL("veja `/w/proj/a b.md`"), "veja [`/w/proj/a b.md`](</w/proj/a b.md>)");
  assert.equal(AL("(/w/proj/a b.md)."), "([/w/proj/a b.md](</w/proj/a b.md>)).");
  assert.equal(AL("src/a b.md"), "src/a b.md");
});
const SP = new Set(["/w/proj/x y.md", "/w/proj/x y.md z.md", "/home/me/Not Synced/herdr-dotfiles/x.md", "/w/proj/src/my file.ts"]);
const ALS = (text: string, wanted: string[] = []) =>
  autolinkPaths(text, { cwd: "/w/proj", home: "/home/me", exists: (abs: string) => SP.has(abs), want: (abs: string) => wanted.push(abs) });
test("a spaced path takes the longest run of words that is an existing file", () => {
  assert.equal(ALS("/w/proj/x y.md z.md e fim"), "[/w/proj/x y.md z.md](</w/proj/x y.md z.md>) e fim");
  assert.equal(ALS("/w/proj/x y.md e fim"), "[/w/proj/x y.md](</w/proj/x y.md>) e fim");
});
test("a ~/ path with spaces and :line, in a sentence", () => {
  assert.equal(ALS("~/Not Synced/herdr-dotfiles/x.md:12 ok"), "[~/Not Synced/herdr-dotfiles/x.md:12](<~/Not Synced/herdr-dotfiles/x.md:12>) ok");
  assert.equal(resolveLink("~/Not Synced/herdr-dotfiles/x.md:12", "/w/proj", "/home/me").line, 12);
});
test("prose is not a path: a spaced path needs its file; words after it stay plain", () => {
  const plain = "Veja /w/proj/nota de estudo.md agora, e /w/proj/sem arquivo.md depois";
  assert.equal(ALS(plain), plain);
  assert.equal(ALS("ver /w/proj/x y.md/ e /w/proj/x"), "ver /w/proj/x y.md/ e /w/proj/x");
});
test("a spaced path whose longest run is not checked yet stays plain, and the longest run is what is asked for", () => {
  const wanted: string[] = [];
  const pending = autolinkPaths("/w/proj/q r.md s t.md", { cwd: "/w/proj", home: "/home/me", exists: () => undefined, want: (abs: string) => wanted.push(abs) });
  assert.equal(pending, "/w/proj/q r.md s t.md");
  assert.deepEqual(wanted, ["/w/proj/q r.md s t.md"]);
});
test("a spaced path is not linked inside Markdown, code or fences", () => {
  assert.equal(ALS("[/w/proj/x y.md](</w/proj/x y.md>)"), "[/w/proj/x y.md](</w/proj/x y.md>)");
  assert.equal(ALS("```\n/w/proj/x y.md\n```"), "```\n/w/proj/x y.md\n```");
  assert.equal(ALS("    /w/proj/x y.md"), "    /w/proj/x y.md");
  assert.equal(ALS("``/w/proj/x y.md``"), "``/w/proj/x y.md``");
});
test("inline code: `path:12` is the same link, its code kept", () => {
  assert.equal(AL("veja `src/foo.ts:12`"), "veja [`src/foo.ts:12`](<src/foo.ts:12>)");
  assert.equal(AL("`npm test`"), "`npm test`");
});
test("no false links: URLs, schemes, localhost, times, versions, dates, words", () => {
  const plain = "https://x.dev/tmp/hd19-teste/longo.ts:60 localhost:3000 10:30 v1.2.3 1.5/2.0 2026/12/11 and/or tel:+5511 mailto:a@b.c C:/x/y.ts";
  assert.equal(AL(plain), plain);
  assert.equal(AL("localhost:3000/a.ts"), "localhost:3000/a.ts");
});
test("a file that does not exist is not a link (its check is asked for)", () => {
  const wanted: string[] = [];
  assert.equal(AL("/nope/x.ts:3", wanted), "/nope/x.ts:3");
  assert.deepEqual(wanted, ["/nope/x.ts"]);
});
test("a path not checked yet stays plain; the check is asked once per path", () => {
  const wanted: string[] = [];
  const pending = (text: string) => autolinkPaths(text, { cwd: "/w/proj", home: "/home/me", exists: () => undefined, want: (abs: string) => wanted.push(abs) });
  assert.equal(pending("/tmp/hd19-teste/longo.ts"), "/tmp/hd19-teste/longo.ts");
  assert.deepEqual(wanted, ["/tmp/hd19-teste/longo.ts"]);
});
test("fenced code blocks are left as they are; the text after them is linked", () => {
  const text = "```\n/tmp/hd19-teste/longo.ts:60\n```\nfora /tmp/hd19-teste/longo.ts:60";
  assert.equal(AL(text), "```\n/tmp/hd19-teste/longo.ts:60\n```\nfora [/tmp/hd19-teste/longo.ts:60](</tmp/hd19-teste/longo.ts:60>)");
});
test("an existing Markdown link, an image and an autolink are not touched", () => {
  const text = "[a](/tmp/hd19-teste/longo.ts:60) ![i](/tmp/hd19-teste/longo.ts) <https://x.dev/a.md>";
  assert.equal(AL(text), text);
});
test("indented code (4 spaces or a tab after a blank line) is left alone; a path in the text is linked", () => {
  assert.equal(AL("texto\n\n    cat src/foo.ts\n\tsrc/foo.ts\n\nfora src/foo.ts"), "texto\n\n    cat src/foo.ts\n\tsrc/foo.ts\n\nfora [src/foo.ts](<src/foo.ts>)");
});
test("a fence inside a > quote is code too", () => {
  assert.equal(AL("> ```\n> src/foo.ts\n> ```\nsrc/foo.ts"), "> ```\n> src/foo.ts\n> ```\n[src/foo.ts](<src/foo.ts>)");
});
test("a code span of two backticks is left alone", () => {
  assert.equal(AL("``a src/foo.ts b`` e `src/foo.ts`"), "``a src/foo.ts b`` e [`src/foo.ts`](<src/foo.ts>)");
});
test("a path that is not there stays plain and is not asked for again in the same pass", () => {
  const wanted: string[] = [];
  const text = autolinkPaths("veja /tmp/hd19-teste/longo.ts:60", { cwd: "/w/proj", home: "/home/me", exists: () => false, want: (abs: string) => wanted.push(abs) });
  assert.equal(text, "veja /tmp/hd19-teste/longo.ts:60");
  assert.deepEqual(wanted, []);
});
test("bold inline code is a link; a quote that ends before a fence's close ends it", () => {
  assert.equal(AL("**`src/foo.ts`**"), "**[`src/foo.ts`](<src/foo.ts>)**");
  assert.equal(AL("> ```\n> src/foo.ts\n\nsrc/foo.ts"), "> ```\n> src/foo.ts\n\n[src/foo.ts](<src/foo.ts>)");
});
test("unlinkPaths gives back the text a quote was made from", () => {
  assert.equal(unlinkPaths("see [src/foo.ts:12](<src/foo.ts:12>) and [`src/foo.ts`](<src/foo.ts>) and [a](<b>)"), "see src/foo.ts:12 and `src/foo.ts` and [a](<b>)");
  assert.equal(unlinkPaths(AL("veja src/foo.ts:12 e `src/foo.ts`")), "veja src/foo.ts:12 e `src/foo.ts`");
});
