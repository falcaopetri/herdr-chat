// Devin's prompt-cache countdown, from its ACP updates through the real mapper and timeline: it starts at the last
// model request, however long a tool took before it, and with the thinking before the text counted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Timeline } from "../../host/timeline.ts";
import { DevinAdapter } from "../../host/providers/devin/adapter.ts";
import { DevinMapper } from "../../host/providers/devin/map.ts";
import { DEVIN_TOOLS } from "../../host/providers/devin/tools.ts";
import { cacheLeft } from "../../herdr-app/mods/chat/cache.js";

const MIN = 60_000;
const TTL = new DevinAdapter({ cwd: "/", command: "true", args: [], log: () => {} }).capabilities.promptCacheTtlMs;

const text = (t: string) => ({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: t } });
const think = (t: string) => ({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: t } });
const call = { sessionUpdate: "tool_call", toolCallId: "a", rawInput: { command: "sleep" }, _meta: { "cognition.ai/inferenceToolName": "exec" } };
const done = { sessionUpdate: "tool_call_update", toolCallId: "a", status: "completed" };

/** ms left of the cache at `end`, after a run of ACP updates, each [time, update]. */
function leftAfter(end: number, steps: [number, object][]) {
  const tl = new Timeline("/", null, DEVIN_TOOLS);
  const mapper = new DevinMapper({ model: () => "devin/fake" });
  tl.addUser("go", 0, "composer", undefined, 0);
  for (const [at, update] of steps) for (const ev of mapper.update(update)) tl.apply(ev, at);
  for (const ev of mapper.settle("end_turn")) tl.apply(ev, end);
  return cacheLeft(tl.items, TTL, end);
}

test("devin cache: five minutes", () => {
  assert.equal(TTL, 5 * MIN);
});

test("devin cache: a long tool call before the reply isn't added to the countdown", () => {
  assert.equal(leftAfter(30 * MIN, [[0, call], [30 * MIN, done], [30 * MIN, text("Done.")]]), 5 * MIN);
  assert.equal(leftAfter(30 * MIN, [[0, text("Running.")], [0, call], [30 * MIN, done], [30 * MIN, text("Done.")]]), 5 * MIN);
});

test("devin cache: thinking before the text counts from when the thinking began", () => {
  assert.equal(leftAfter(2 * MIN, [[0, think("Hmm.")], [2 * MIN, text("Done.")]]), 3 * MIN);
});

test("devin cache: after a long tool, from the thinking that opens the next request", () => {
  const steps: [number, object][] = [[0, think("Plan.")], [0, call], [30 * MIN, done], [30 * MIN, think("Hmm.")], [32 * MIN, text("Done.")]];
  assert.equal(leftAfter(32 * MIN, steps), 3 * MIN);
});
