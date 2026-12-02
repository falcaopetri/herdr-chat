import { test } from "node:test";
import assert from "node:assert/strict";
import { countUse, mergeUses, rankModels } from "../../herdr-app/mods/chat/model-usage.js";

const m = (provider: string, id: string, enabled = true) => ({ provider, id, enabled });
const ids = (list: { provider: string; id: string }[]) => list.map((x) => `${x.provider}/${x.id}`);

test("the agent's order when nothing was picked yet", () => {
  const list = [m("claude", "opus"), m("claude", "sonnet"), m("devin", "swe")];
  assert.deepEqual(ids(rankModels(list)), ["claude/opus", "claude/sonnet", "devin/swe"]);
  assert.deepEqual(ids(rankModels(list, {})), ids(list));
});

test("the most picked model goes first, ties keep the agent's order", () => {
  const list = [m("claude", "opus"), m("claude", "sonnet"), m("devin", "swe"), m("claude", "haiku")];
  const uses = { "claude/haiku": 3, "devin/swe": 1, "claude/sonnet": 1 };
  assert.deepEqual(ids(rankModels(list, uses)), ["claude/haiku", "claude/sonnet", "devin/swe", "claude/opus"]);
});

test("enabled models stay before disabled ones, however often a disabled one was picked", () => {
  const list = [m("claude", "opus", false), m("claude", "sonnet")];
  assert.deepEqual(ids(rankModels(list, { "claude/opus": 9 })), ["claude/sonnet", "claude/opus"]);
});

test("countUse adds one and leaves the given object alone", () => {
  const before = { "a/b": 2 };
  const after = countUse(before, "a/b");
  assert.deepEqual(after, { "a/b": 3 });
  assert.deepEqual(before, { "a/b": 2 });
  assert.deepEqual(countUse(after, "c/d"), { "a/b": 3, "c/d": 1 });
});

test("mergeUses keeps the larger count of each model, so a stale copy cannot lower one", () => {
  assert.deepEqual(mergeUses({ "a/b": 5, "c/d": 1 }, { "a/b": 3, "e/f": 2 }), { "a/b": 5, "c/d": 1, "e/f": 2 });
  assert.deepEqual(mergeUses(undefined, { "a/b": 1 }), { "a/b": 1 });
});
