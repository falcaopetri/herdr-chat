import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { leavePanel, surfaceId, syncPanel } from "../../bin/hc-cards-panel.mjs";
import { markAnswered } from "../../host/cards-answer.ts";

/** An app home, with or without the panel's mod, and a chat's cards file. */
function setup(installed = true) {
  const home = mkdtempSync(join(tmpdir(), "cards-panel-"));
  if (installed) { mkdirSync(join(home, "mods", "huddle"), { recursive: true }); writeFileSync(join(home, "mods", "huddle", "mod.json"), "{}"); }
  const file = join(home, "c-1.jsonl");
  const env = { PATH: process.env.PATH!, HC_CARDS_FILE: file, HC_CARDS_APP_HOME: home, HC_TERMINAL_ID: "tm1" };
  const inbox = (t = "tm1") => join(home, "data", "huddle", "terminals", t, "inbox");
  const post = (...cards: object[]) => {
    const calls = cards.map((a, i) => JSON.stringify({ jsonrpc: "2.0", id: i + 1, method: "tools/call", params: { name: "post_card", arguments: a } }));
    return spawnSync("node", ["bin/hc-cards-mcp.mjs"], { input: calls.join("\n") + "\n", env, encoding: "utf8" }).stdout;
  };
  return { home, file, env, inbox, post };
}

test("post_card puts an open decision in the panel's inbox, and nothing else", () => {
  const { file, inbox, post } = setup();
  post({ kind: "decision", title: "Merge?", body: "**Recomendo:** sim" }, { kind: "fact", title: "F" }, { kind: "decision", title: "D", state: "done" });
  assert.deepEqual(readdirSync(inbox()), [`${surfaceId(file, "C1")}.json`]);
  const e = JSON.parse(readFileSync(join(inbox(), `${surfaceId(file, "C1")}.json`), "utf8"));
  assert.equal(e.protocol, "herdr-huddle/1");
  assert.equal(e.terminal, "tm1");
  assert.equal(e.deliver, "terminal");
  assert.deepEqual(e.card, { id: "C1" });
  assert.equal(e.messages[0].createSurface.components[0].text, "**Recomendo:** sim");
});

test("without the panel nothing is written and the card is posted as before", () => {
  const { home, file, post } = setup(false);
  assert.match(post({ kind: "decision", title: "Merge?" }), /card C1 posted/);
  assert.equal(existsSync(join(home, "data")), false);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).state, "open");
});

test("answered in the chat: the card leaves the panel; a question back keeps it", () => {
  const { file, env, inbox, post } = setup();
  post({ kind: "decision", title: "Merge?" });
  Object.assign(process.env, { HC_CARDS_APP_HOME: env.HC_CARDS_APP_HOME });
  assert.deepEqual(markAnswered(file, "[card C1] Merge?\n\nqual branch?"), []);
  assert.equal(readdirSync(inbox()).length, 1);
  assert.deepEqual(markAnswered(file, "[card C1] Merge?\n\nsim"), ["C1"]);
  assert.equal(readdirSync(inbox()).length, 0);
  delete process.env.HC_CARDS_APP_HOME;
});

test("a chat back in another terminal moves its open cards there; a dismissed one stays out", () => {
  const { home, file, env, inbox, post } = setup();
  post({ kind: "decision", title: "A" }, { kind: "decision", title: "B" });
  mkdirSync(join(home, "data", "huddle", "dismissed"), { recursive: true });
  writeFileSync(join(home, "data", "huddle", "dismissed", surfaceId(file, "C2")), "");
  leavePanel(file, ["C2"], env);
  syncPanel(file, { ...env, HC_TERMINAL_ID: "tm2" });
  assert.deepEqual(readdirSync(inbox("tm2")), [`${surfaceId(file, "C1")}.json`]);
  assert.equal(readdirSync(inbox("tm1")).length, 0);
});
