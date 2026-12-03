// A chat opened on a goal and a model (the pane's `goal` and `model` props, `serve --goal=` and `--model`): the model is
// set before the chat is first ready, and only while the chat has no session yet; the goal is kept in the chat's registry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Host, startHost, idle, sleep } from "./harness.ts";
import { codexHost } from "../fake-codex/host.ts";
import { readRegistry, writeRegistry } from "../../host/registry.ts";
import { matchModel } from "../../host/models.ts";

const model = (provider: string, id: string, name: string) => ({ provider, id, name, reasoning: false, enabled: true });

test("start model: a name is matched as written or loosely, never guessed between two", () => {
  const list = [model("a", "claude-opus-4-6", "Claude Opus 4.6"), model("b", "twin", "Twin"), model("c", "twin", "Twin"), model("r", "org/x", "X")];
  assert.deepEqual(matchModel(list, "claude-opus-4-6"), { provider: "a", id: "claude-opus-4-6" });
  assert.deepEqual(matchModel(list, "claude-opus-4.6"), { provider: "a", id: "claude-opus-4-6" });
  assert.deepEqual(matchModel(list, "Claude Opus 4.6"), { provider: "a", id: "claude-opus-4-6" });
  assert.deepEqual(matchModel(list, "c/twin"), { provider: "c", id: "twin" });
  assert.deepEqual(matchModel(list, "r/org/x"), { provider: "r", id: "org/x" });
  assert.deepEqual(matchModel(list, "twin"), { provider: "", id: "twin" }, "two models are it: the agent is asked as written");
  assert.deepEqual(matchModel(list, "opus"), { provider: "", id: "opus" }, "an alias the agent doesn't list");
  assert.deepEqual(matchModel([], "p/m"), { provider: "p", id: "m" });
});

test("start model: a new chat is on it when it is first ready; a restart of a chat with a session keeps its own", async () => {
  const a = await startHost({ name: "sm-new", hostArgs: ["--model", "GPT-5.6 Luna", "--goal=Review PR #12:  the --flags = ones"], scenario: "accounts.json" });
  try {
    await a.client.waitFor(idle, 10_000);
    assert.equal(a.client.state.model?.id, "gpt-5.6-luna", "set before the first idle");
    assert.equal(readRegistry(a.stateDir, a.chat)!.goal, "Review PR #12: the --flags = ones");
  } finally {
    await a.stop();
  }
  const b = await new Host({ name: "sm-again", dir: a.dir, scenario: "accounts.json", hostArgs: ["--model", "composer-2"] }).start();
  try {
    const c = b.client;
    await c.waitFor(idle, 10_000);
    await sleep(300);
    assert.notEqual(c.state.model?.id, "composer-2");
    assert.equal(b.piCommands().filter((r: any) => r.type === "set_model" && r.modelId === "composer-2").length, 0);
    assert.equal(readRegistry(b.stateDir, b.chat)!.goal, "Review PR #12: the --flags = ones", "kept without --goal");
  } finally {
    await b.stop();
  }
});

test("start model: a chat restarted before it ever had a session starts on it again", async () => {
  const a = await startHost({ name: "sm-fresh", hostArgs: ["--model", "composer-2"], scenario: "accounts.json" });
  try {
    await a.client.waitFor(idle, 10_000);
  } finally {
    await a.stop();
  }
  // As a provider leaves it that makes no session before the first message.
  writeRegistry(a.stateDir, { ...readRegistry(a.stateDir, a.chat)!, sessionFile: null });
  const b = await new Host({ name: "sm-fresh-again", dir: a.dir, scenario: "accounts.json", hostArgs: ["--model", "composer-2"] }).start();
  try {
    await b.client.waitFor(idle, 10_000);
    assert.equal(b.client.state.model?.id, "composer-2");
  } finally {
    await b.stop();
  }
});

test("start model: one the agent doesn't have leaves its own model, says so, and the chat works", async () => {
  const h = await codexHost({ name: "sm-nope", hostArgs: ["--model", "nope"] });
  try {
    const c = h.client;
    await c.waitFor(idle, 10_000);
    await c.waitFor((x) => x.items.some((i: any) => i.kind === "notice" && /Could not start on the model "nope": Codex has no model "nope"/.test(i.text)), 3000, "the warning");
    assert.notEqual(c.state.model?.id, "nope");
    assert.equal(readRegistry(h.stateDir, h.chat)!.goal, undefined);
  } finally {
    await h.stop();
  }
});
