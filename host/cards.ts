// Conversation as cards, switched on per chat: the host adds the post_card MCP server, the rule text and the cards file.
// On when HERDR_CHAT_CARDS_MCP names a server script (override, any Claude chat) or HERDR_CHAT_CARDS=1 (the chat mod's
// config.json `cards: true`) and the chat is not a task worker's (HERDR_CHAT_TASK=1). Paths come from this install, never absolute in a config.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const CARDS_SERVER = join(here, "..", "bin", "hc-cards-mcp.mjs");
export const CARDS_RULE = join(here, "..", "bin", "hc-cards-rule.md");

type Env = Record<string, string | undefined>;

/**
 * Cards for a Claude or Devin chat: the override (HERDR_CHAT_CARDS_MCP), or the config switch (HERDR_CHAT_CARDS=1) on any
 * chat that is not a task worker's (HERDR_CHAT_TASK=1: a Shepherdr task agent, which no herdr-chat host runs today).
 * `role` (an Assistant's) no longer decides: every chat gets cards when the switch is on.
 */
export function cardsOn(env: Env, provider: string, _role?: string): boolean {
  if (provider !== "claude" && provider !== "devin") return false;
  if (env.HERDR_CHAT_CARDS_MCP) return true;
  return env.HERDR_CHAT_CARDS === "1" && env.HERDR_CHAT_TASK !== "1";
}

/** The cards file of a chat: <state dir>/cards/<chat>.jsonl (the dir is made). */
export function cardsFileFor(stateDir: string, chat: string): string {
  const dir = join(stateDir, "cards");
  mkdirSync(dir, { recursive: true });
  return join(dir, `${chat}.jsonl`);
}

/** What the post_card server gets: the cards file, and where the cards panel is (bin/hc-cards-panel.mjs). */
const serverEnv = (env: Env): Record<string, string> =>
  Object.fromEntries(["HC_CARDS_FILE", "HC_CARDS_APP_HOME", "HC_TERMINAL_ID"].flatMap((k) => (env[k] ? [[k, env[k]!]] : [])));

/** The claude flags of a cards chat: the MCP server, its tool allowed, the rule text. [] when off. */
export function cardsArgs(env: Env): string[] {
  const file = env.HC_CARDS_FILE;
  if (!file) return [];
  const script = env.HERDR_CHAT_CARDS_MCP || CARDS_SERVER;
  const cfg = { mcpServers: { cards: { command: process.execPath, args: [script], env: serverEnv(env) } } };
  const rule = existsSync(CARDS_RULE) ? readFileSync(CARDS_RULE, "utf8") : "";
  return ["--mcp-config", JSON.stringify(cfg), "--allowedTools", "mcp__cards__post_card", ...(rule ? ["--append-system-prompt", rule] : [])];
}

/** Devin: the ACP `mcpServers` entry of the post_card server ([] when the chat has no cards file). */
export function cardsAcpServers(env: Env): unknown[] {
  const file = env.HC_CARDS_FILE;
  if (!file) return [];
  const script = env.HERDR_CHAT_CARDS_MCP || CARDS_SERVER;
  return [{ name: "cards", command: process.execPath, args: [script], env: Object.entries(serverEnv(env)).map(([name, value]) => ({ name, value })) }];
}

/** Devin: `--agent-config <file>` carrying the rule text (its mcp_servers are not consumed by Devin yet, so the server goes by ACP). [] when off. */
export function cardsDevinArgs(env: Env): string[] {
  const file = env.HC_CARDS_FILE;
  if (!file || !existsSync(CARDS_RULE)) return [];
  const cfg = file.replace(/\.jsonl$/, "") + ".agent.json";
  writeFileSync(cfg, JSON.stringify({ system_instructions: [readFileSync(CARDS_RULE, "utf8")] }));
  return ["--agent-config", cfg];
}
