import { test } from "node:test";
import assert from "node:assert/strict";
import { addQuote, formatQuotes, oneLine, pickQuote } from "../../herdr-app/mods/chat/quote.js";

test("quote is the markdown slice of range, trimmed", () => {
  const src = "Hello **big** world";
  assert.equal(pickQuote(src, { text: "big", range: { start: 6, end: 13 } }), "**big**");
});
test("no range, or one that does not fit the source: the rendered text", () => {
  assert.equal(pickQuote("abc", { text: " b " }), "b");
  assert.equal(pickQuote("abc", { text: "x", range: { start: 2, end: 99 } }), "x");
  assert.equal(pickQuote("abc", { text: "x", range: { start: 2, end: 2 } }), "x");
  assert.equal(pickQuote("abc", null), "");
});
test("addQuote skips empty and duplicate text", () => {
  const a = { text: "a", field: 1 };
  assert.deepEqual(addQuote([a], { text: "a", field: 2 }), [a]);
  assert.deepEqual(addQuote([a], { text: "" }), [a]);
  assert.deepEqual(addQuote([a], { text: "b" }), [a, { text: "b" }]);
});
test("two numbered quotes, one with a comment, plus a general comment", () => {
  assert.equal(
    formatQuotes([{ text: "one\ntwo", comment: "why this?" }, { text: "three", comment: "" }], "overall"),
    "Quote 1:\n> one\n> two\n\nwhy this?\n\nQuote 2:\n> three\n\nGeneral comment:\noverall",
  );
});
test("a quote without a comment is the quote only; whitespace comments count as none", () => {
  assert.equal(formatQuotes([{ text: "a", comment: "  \n" }], ""), "Quote 1:\n> a");
  assert.equal(formatQuotes([{ text: "a" }], "  "), "Quote 1:\n> a");
});
test("blank line inside a quote stays a quote line; no quotes: text as is", () => {
  assert.equal(formatQuotes([{ text: "a\n\nb" }], ""), "Quote 1:\n> a\n>\n> b");
  assert.equal(formatQuotes([], "x"), "x");
  assert.equal(formatQuotes(undefined, "x"), "x");
});
test("oneLine", () => assert.equal(oneLine(" a\n b  c "), "a b c"));
