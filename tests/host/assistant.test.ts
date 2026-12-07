// An Assistant (Shepherdr's coordinator tab opens a chat with role, space and slot props, and its settings): the mod
// labels the host terminal from them (herdr.role, herdr.coordinator.space, herdr.chat.slot) once the host is hidden,
// and the host keeps them in its registry, so a reopened chat is the same Assistant. The mod's rules are assistant.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { startHost, Host, idle } from "./harness.ts";
import { readRegistry } from "../../host/registry.ts";
import { assistantLabels, assistantOf, missingLabels, openingOf } from "../../herdr-app/mods/chat/assistant.js";

const PROVIDERS = ["pi", "claude", "codex", "agy", "devin"];

test("assistant: its props make it one; a reopened chat keeps what its registry says; a plain chat is none", () => {
  // A new Assistant tab (tasks/coordinator.js openCoordinator): the space's id is labeled bare, as Shepherdr does.
  assert.deepEqual(assistantOf({ role: "coordinator", template: "assistant", space: "vm-demo/sp1", slot: "coord-sp1-ab" }),
    { role: "coordinator", space: "sp1", slot: "coord-sp1-ab" });
  // Reopened from the registry (no props): the registry's role, space and slot.
  assert.deepEqual(assistantOf({ chat: "c-1" }, { chat: "c-1", role: "coordinator", space: "sp1", slot: "coord-sp1-ab" }),
    { role: "coordinator", space: "sp1", slot: "coord-sp1-ab" });
  // A chat's own props win over the registry's.
  assert.equal(assistantOf({ role: "worker" }, { role: "coordinator" })?.role, "worker");
  // A chat with no role is no Assistant, whatever else it has.
  assert.equal(assistantOf({ chat: "c-2", provider: "pi" }, { chat: "c-2", goal: "x" }), null);
});

test("assistant: the host's labels are the ones Shepherdr's coordinator lookup reads", () => {
  const want = assistantLabels({ role: "coordinator", space: "sp1", slot: "coord-sp1-ab" });
  assert.deepEqual(want, [
    ["herdr.role", "coordinator"], ["herdr.coordinator.space", "sp1"],
    ["herdr.chat.slot", "coord-sp1-ab"], ["herdr.chat.origin", "slot:coord-sp1-ab"],
  ]);
  assert.deepEqual(assistantLabels(null), [], "no Assistant, no labels");
  // Only what is missing or wrong is written.
  const have = { "herdr.role": "coordinator", "herdr.coordinator.space": "other" };
  assert.deepEqual(missingLabels(have, want).map(([k]) => k), ["herdr.coordinator.space", "herdr.chat.slot", "herdr.chat.origin"]);
  assert.deepEqual(missingLabels({ "herdr.role": "coordinator", "herdr.coordinator.space": "sp1", "herdr.chat.slot": "coord-sp1-ab", "herdr.chat.origin": "slot:coord-sp1-ab" }, want), []);
});

test("assistant: the opening settings (agent, model, folder) come from the props, else the Assistant's settings", () => {
  // Shepherdr's settings: { agent, model, effort, … } (core/agents.js argvFor).
  assert.deepEqual(openingOf({ role: "coordinator", folder: "/src/shop", settings: { agent: "codex", model: "gpt-5.6", effort: "high" } }, PROVIDERS),
    { provider: "codex", model: "gpt-5.6", cwd: "/src/shop" });
  // The chat's own props win.
  assert.deepEqual(openingOf({ provider: "pi", model: "m1", cwd: "/a", settings: { agent: "claude", model: "m2" } }, PROVIDERS),
    { provider: "pi", model: "m1", cwd: "/a" });
  // An agent we don't know is no provider: the registry's, else the default.
  assert.equal(openingOf({ settings: { agent: "unknown-cli" } }, PROVIDERS).provider, null);
  assert.deepEqual(openingOf({ chat: "c-3" }, PROVIDERS), { provider: null, model: null, cwd: null });
  // Another agent's model isn't passed to the agent that opens: the settings' model goes with its agent only.
  assert.deepEqual(openingOf({ provider: "pi", settings: { agent: "claude", model: "claude-opus" } }, PROVIDERS),
    { provider: "pi", model: null, cwd: null });
});

test("assistant: the host keeps role, space and slot in its registry, and a restart without them keeps them", async () => {
  const a = await startHost({ name: "asst-new", hostArgs: ["--role", "coordinator", "--space", "sp1", "--slot", "coord-sp1-ab"], scenario: "accounts.json" });
  try {
    await a.client.waitFor(idle, 10_000);
    const e = readRegistry(a.stateDir, a.chat)!;
    assert.equal(e.role, "coordinator");
    assert.equal(e.space, "sp1");
    assert.equal(e.slot, "coord-sp1-ab");
  } finally {
    await a.stop();
  }
  // A reopened chat (its mod passes what the registry says, or nothing): the same Assistant.
  const b = await new Host({ name: "asst-again", dir: a.dir, scenario: "accounts.json", hostArgs: [] }).start();
  try {
    await b.client.waitFor(idle, 10_000);
    const e = readRegistry(b.stateDir, b.chat)!;
    assert.equal(e.role, "coordinator", "kept without --role");
    assert.equal(e.space, "sp1");
    assert.equal(e.slot, "coord-sp1-ab");
  } finally {
    await b.stop();
  }
});
