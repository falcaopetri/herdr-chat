import test from "node:test";
import assert from "node:assert/strict";
import { cardList, missingCard, splitCards } from "../../herdr-app/mods/chat/hcards.js";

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

// Devin's session/load replays a tool call as it stored it: without `_meta["cognition.ai/inferenceToolName"]` (seen on devin
// 3000.1.27), so after a reopen a post_card call is named by its ACP kind. The result text still says which card it was.
// The stored shape of an MCP call itself is assumed: both a direct rawInput and a wrapped one.
import { DevinMapper } from "../../host/providers/devin/map.ts";
import { DEVIN_TOOLS } from "../../host/providers/devin/tools.ts";
import { Timeline } from "../../host/timeline.ts";
import { buildRows } from "../../herdr-app/mods/chat/rows.js";

const card = { kind: "fact", title: "repro card 57", source: "repro" };
for (const [shape, rawInput] of [["direct", card], ["wrapped", { server_name: "cards", tool_name: "post_card", arguments: card }]] as const) {
  test(`a reopened Devin chat still shows its card (${shape} rawInput)`, () => {
    const m = new DevinMapper({ history: true, model: () => undefined });
    const events = [
      ...m.update({ sessionUpdate: "tool_call", toolCallId: "c1", title: "post_card", kind: "other", rawInput }),
      ...m.update({ sessionUpdate: "tool_call_update", toolCallId: "c1", status: "completed", content: [{ type: "content", content: { type: "text", text: shape === "wrapped" ? `{"text":"card C1 posted"}` : "card C1 posted" } }] }),
      ...m.settle(undefined),
    ];
    const t = new Timeline("/tmp", null, DEVIN_TOOLS);
    t.load(events);
    const item = t.items.find((i) => i.kind === "tool")!;
    assert.ok(isCardTool(item));
    assert.equal(cardOfTool(item)?.id, "C1");
    assert.equal(cardOfTool(item)?.title, "repro card 57");
    assert.equal(cardList(t.items).length, 1);
    assert.equal(buildRows(t.items, { phase: "idle" }).find((r: any) => r.item?.id === item.id)?.kind, "item");
  });
}
test("a command that only prints a card's result text is not a card", () => {
  assert.equal(isCardTool({ kind: "tool", name: "execute", args: JSON.stringify({ command: "echo card C1 posted" }), output: "card C1 posted" }), false);
});
