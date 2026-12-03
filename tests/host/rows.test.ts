import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRows, groupCards } from "../../herdr-app/mods/chat/rows.js";

const user = { id: "u", kind: "user", text: "go" };
const said = { id: "a", kind: "assistant", text: "Done." };
const tool = (id: string, status: string) => ({ id, kind: "tool", status, name: "Bash" });

// The ids of the cards the closed group of these items shows, in `phase`.
function shown(items: object[], phase = "working") {
  const rows: any = buildRows(items, { phase });
  const group = rows.filter((r: any) => r.kind === "group").at(-1);
  return groupCards(group, false, rows.children).map((x: any) => x.id);
}

test("the working run's last group keeps its newest card between two steps", () => {
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "running")]), ["2"]);
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "done")]), ["2"]);
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "done"), tool("3", "running")]), ["3"]);
});

test("steps at work together: each one's card, and the newest", () => {
  assert.deepEqual(shown([user, tool("1", "running"), tool("2", "running"), tool("3", "done")]), ["1", "2", "3"]);
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "running"), tool("3", "done")]), ["2", "3"]);
});

test("once the reply follows the group, or the run is over, only the steps at work show", () => {
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "done"), said]), []);
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "done")], "idle"), []);
  assert.deepEqual(shown([user, tool("1", "running"), tool("2", "done"), said]), ["1"]);
});

test("a subagent's own items are no rows: its finished card stays the newest", () => {
  const agent = { ...tool("2", "done"), name: "Agent" };
  const inside = [{ ...tool("3", "done"), parent: "2" }, { ...said, id: "c", parent: "2" }];
  assert.deepEqual(shown([user, tool("1", "done"), agent, ...inside]), ["2"]);
});

test("a reply with no text yet is not drawn: the card stays", () => {
  assert.deepEqual(shown([user, tool("1", "done"), tool("2", "done"), { ...said, text: "" }]), ["2"]);
});
