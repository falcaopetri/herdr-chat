#!/usr/bin/env node
// A stdio MCP server with one tool, post_card: the agent posts a card of the conversation (kind, title, body, source, state).
// The tool call is the card: validated here, appended to $HC_CARDS_FILE (JSONL, a side panel can read it) and answered with its id.
// No dependencies: newline-delimited JSON-RPC 2.0.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { toPanel } from "./hc-cards-panel.mjs";

const FILE = process.env.HC_CARDS_FILE || "";
const KINDS = ["routine", "fact", "decision", "result"];
const STATES = ["info", "open", "answered", "done"];
const TOOL = {
  name: "post_card",
  description: "Post a card to the person's conversation. Use it for anything they must decide (kind decision), know (fact), or that finished (result), and for routine approvals (routine). Do not write such things as plain text.",
  inputSchema: {
    type: "object",
    properties: {
      kind: { enum: KINDS }, title: { type: "string", description: "One line." }, body: { type: "string" },
      source: { type: "string", description: "The task or agent it comes from, e.g. t5." }, state: { enum: STATES },
    },
    required: ["kind", "title"],
  },
};
const nextId = () => `C${(FILE && existsSync(FILE) ? readFileSync(FILE, "utf8").split("\n").filter(Boolean).length : 0) + 1}`;
const send = (o) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...o }) + "\n");

export function postCard(a) {
  // No cards file: this server runs outside a cards chat (Devin registers it globally), so say so instead of a silent no-op.
  if (!FILE) return { error: "post_card works only in a herdr-chat cards chat (HC_CARDS_FILE is not set); this card was not posted" };
  if (!KINDS.includes(a?.kind)) return { error: `kind must be one of ${KINDS.join(", ")}` };
  if (!a.title || typeof a.title !== "string") return { error: "title is required" };
  const card = { id: nextId(), kind: a.kind, title: a.title, body: a.body ?? "", source: a.source ?? null, state: a.state ?? (a.kind === "decision" ? "open" : "info"), at: Date.now() };
  appendFileSync(FILE, JSON.stringify(card) + "\n");
  toPanel(FILE, card);
  return { card };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createInterface({ input: process.stdin }).on("line", (line) => {
    let m; try { m = JSON.parse(line); } catch { return; }
    if (m.method === "initialize") send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "cards", version: "0.1.0" } } });
    else if (m.method === "tools/list") send({ id: m.id, result: { tools: [TOOL] } });
    else if (m.method === "tools/call") {
      const r = postCard(m.params?.arguments);
      send({ id: m.id, result: r.error ? { isError: true, content: [{ type: "text", text: r.error }] } : { content: [{ type: "text", text: `card ${r.card.id} posted` }] } });
    } else if (m.id !== undefined) send({ id: m.id, error: { code: -32601, message: "method not found" } });
  });
}
