import test from "node:test";
import assert from "node:assert/strict";
import { cardList, closedCards, missingCard, splitCards } from "../../herdr-app/mods/chat/hcards.js";

const A = `x\n<hc card="C1" kind="routine" title="t" from="t7">b</hc>\n<hc card="C4" kind="decision" title="Merge?">sim</hc>`;
test("splitCards finds cards in order", () => {
  const p = splitCards(A);
  assert.deepEqual(p.map((x: any) => x.type), ["text", "card", "card"]);
  assert.equal(p[2]?.kind, "decision");
});
test("cardList: a decision is open until a user message quotes it", () => {
  const items = [{ id: "a1", kind: "assistant", text: A }];
  assert.equal(cardList(items).find((c: any) => c.id === "C4")?.state, "open");
  assert.equal(cardList(items).find((c: any) => c.id === "C1")?.state, "info");
  const after = [...items, { id: "u1", kind: "user", text: "> [card C4] Merge?\n\nsim" }];
  assert.equal(cardList(after).find((c: any) => c.id === "C4")?.state, "answered");
});
test("missingCard flags a plain-text question, not a card or a statement", () => {
  assert.ok(missingCard("Terminei. Posso fazer o merge agora?"));
  assert.equal(missingCard(A + "\nQuer o C4?"), null);
  assert.equal(missingCard("Feito o merge."), null);
});

import { cardOfTool, isCardTool } from "../../herdr-app/mods/chat/hcards.js";
test("a post_card tool call is a card and counts in cardList", () => {
  const tool = { id: "tool-abcd", kind: "tool", name: "mcp__cards__post_card", args: JSON.stringify({ kind: "decision", title: "Merge?", source: "t5" }), output: "card C7 posted" };
  assert.ok(isCardTool(tool));
  assert.equal(cardOfTool(tool)?.id, "C7");
  const l = cardList([tool]);
  assert.deepEqual([l[0]?.kind, l[0]?.state, l[0]?.from], ["decision", "open", "t5"]);
  assert.equal(isCardTool({ kind: "tool", name: "Bash" }), false);
});

test("a reply that ends in ? keeps the card open; the title's own ? does not count", () => {
  const open = (text: string) => cardList([{ id: "a1", kind: "assistant", text: `<hc card="C4" kind="decision" title="Merge?">b</hc>` }, { id: "u1", kind: "user", text }]).find((c: any) => c.id === "C4")?.state;
  assert.equal(open("[card C4] Merge?"), "answered");
  assert.equal(open("> [card C4] Merge?\n\nsim"), "answered");
  assert.equal(open("[card C4] Merge?\n\nqual branch?"), "open");
  assert.equal(open("[card C4] Merge? qual branch?"), "open");
  assert.deepEqual(closedCards("[card C1] A?\n[card C2] B?\n\nsim", (id: string) => (id === "C1" ? "A?" : "B?")), ["C1", "C2"]);
  assert.deepEqual(closedCards("[card C1] A?\n[card C2] B?\n\nqual?", (id: string) => (id === "C1" ? "A?" : "B?")), []);
  assert.deepEqual(closedCards("[card C1] A\n\nsim\n\n[card C2] B\n\ncomo assim?"), ["C1"]);
});

test("the composer's numbered quotes: a question under one quote keeps only that card", () => {
  assert.deepEqual(closedCards("Quote 1:\n> [card C1] A\n\nqual?\n\nQuote 2:\n> [card C2] B\n\nsim"), ["C2"]);
});

test("the composer's general comment answers the quotes that have no comment of their own", () => {
  const titles: Record<string, string> = { C1: "Merge?", C2: "B" };
  const closed = (text: string) => closedCards(text, (id: string) => titles[id] ?? "");
  assert.deepEqual(closed("Quote 1:\n> [card C1] Merge?\n\nGeneral comment:\nqual branch?"), []);
  assert.deepEqual(closed("Quote 1:\n> [card C1] Merge?\n\nQuote 2:\n> [card C2] B\n\nsim\n\nGeneral comment:\nqual?"), ["C2"]);
  assert.deepEqual(closed("Quote 1:\n> [card C1] Merge?\n\nGeneral comment:\nsim"), ["C1"]);
});
