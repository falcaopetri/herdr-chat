import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARDS_RULE, CARDS_SERVER, cardsArgs, cardsFileFor, cardsOn } from "../../host/cards.ts";

test("cardsOn: Claude and Devin only; the config switch covers every chat but a task worker's; the env var overrides", () => {
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1" }, "claude", "assistant"), true);
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1" }, "claude", undefined), true); // a plain chat (no role) gets cards too
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1", HERDR_CHAT_TASK: "1" }, "claude", undefined), false); // a task worker's chat
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1", HERDR_CHAT_TASK: "1" }, "claude", "assistant"), false);
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1" }, "codex", "assistant"), false);
  assert.equal(cardsOn({}, "claude", "assistant"), false); // default off
  assert.equal(cardsOn({}, "claude", undefined), false);
  assert.equal(cardsOn({ HERDR_CHAT_CARDS_MCP: "/x/s.mjs" }, "claude", undefined), true);
  assert.equal(cardsOn({ HERDR_CHAT_CARDS_MCP: "/x/s.mjs", HERDR_CHAT_TASK: "1" }, "claude", undefined), true); // the override wins
});
test("cardsArgs: nothing without a cards file; else the server from the install, the tool allowed, the rule text", () => {
  assert.deepEqual(cardsArgs({}), []);
  const dir = mkdtempSync(join(tmpdir(), "cards-state-"));
  const file = cardsFileFor(dir, "c-1");
  assert.equal(file, join(dir, "cards", "c-1.jsonl"));
  const a = cardsArgs({ HC_CARDS_FILE: file });
  const cfg = JSON.parse(a[a.indexOf("--mcp-config") + 1]!);
  assert.deepEqual(cfg.mcpServers.cards.args, [CARDS_SERVER]);
  assert.equal(cfg.mcpServers.cards.env.HC_CARDS_FILE, file);
  assert.equal(a[a.indexOf("--allowedTools") + 1], "mcp__cards__post_card");
  assert.match(a[a.indexOf("--append-system-prompt") + 1]!, /post_card/);
  assert.ok(CARDS_RULE.endsWith("bin/hc-cards-rule.md"));
  const o = cardsArgs({ HC_CARDS_FILE: file, HERDR_CHAT_CARDS_MCP: "/over/ride.mjs" });
  assert.deepEqual(JSON.parse(o[o.indexOf("--mcp-config") + 1]!).mcpServers.cards.args, ["/over/ride.mjs"]);
});
test("the Stop hook is a no-op outside a cards chat and blocks a plain-text question inside one", () => {
  const dir = mkdtempSync(join(tmpdir(), "cards-hook-"));
  const tr = join(dir, "t.jsonl");
  writeFileSync(tr, [{ type: "user", message: { role: "user", content: "oi" } }, { type: "assistant", message: { content: [{ type: "text", text: "Posso fazer o merge agora?" }] } }].map((x) => JSON.stringify(x)).join("\n") + "\n");
  const run = (env: Record<string, string>) => spawnSync("node", ["bin/hc-stop-cards.mjs"], { input: JSON.stringify({ transcript_path: tr }), env: { PATH: process.env.PATH!, ...env }, encoding: "utf8" });
  assert.equal(run({}).stdout, "");
  assert.equal(JSON.parse(run({ HC_CARDS_FILE: join(dir, "c.jsonl") }).stdout).decision, "block");
});

test("devin: cardsOn accepts devin, ACP server and agent-config come from the install", async () => {
  const { cardsAcpServers, cardsDevinArgs } = await import("../../host/cards.ts");
  const { mkdtempSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1" }, "devin", "assistant"), true);
  assert.equal(cardsOn({ HERDR_CHAT_CARDS: "1", HERDR_CHAT_TASK: "1" }, "devin", undefined), false);
  assert.deepEqual(cardsAcpServers({}), []);
  assert.deepEqual(cardsDevinArgs({}), []);
  const file = join(mkdtempSync(join(tmpdir(), "hc-")), "c1.jsonl");
  const [srv] = cardsAcpServers({ HC_CARDS_FILE: file }) as any[];
  assert.equal(srv.name, "cards");
  assert.deepEqual(srv.env, [{ name: "HC_CARDS_FILE", value: file }]);
  assert.match(srv.args[0], /bin\/hc-cards-mcp\.mjs$/);
  const [flag, cfg] = cardsDevinArgs({ HC_CARDS_FILE: file });
  assert.equal(flag, "--agent-config");
  assert.match(JSON.parse(readFileSync(cfg!, "utf8")).system_instructions[0], /post_card/);
});

test("post_card server: no cards file is a clear error (Devin runs it globally); a set file gets the card", async () => {
  const { CARDS_SERVER: server } = await import("../../host/cards.ts");
  const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "post_card", arguments: { kind: "fact", title: "t" } } };
  const run = (env: Record<string, string>) => spawnSync(process.execPath, [server], { input: JSON.stringify(call) + "\n", env: { PATH: process.env.PATH!, ...env }, encoding: "utf8" });
  const off = JSON.parse(run({}).stdout);
  assert.equal(off.result.isError, true);
  assert.match(off.result.content[0].text, /HC_CARDS_FILE is not set/);
  const file = join(mkdtempSync(join(tmpdir(), "cards-mcp-")), "c.jsonl");
  const on = JSON.parse(run({ HC_CARDS_FILE: file }).stdout);
  assert.equal(on.result.isError, undefined);
  assert.match(on.result.content[0].text, /^card C1 posted$/);
  assert.equal(JSON.parse(readFileSync(file, "utf8").trim()).title, "t");
});
