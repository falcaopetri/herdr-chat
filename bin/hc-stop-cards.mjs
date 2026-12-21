#!/usr/bin/env node
// Claude Code Stop hook for conversation as cards: blocks a turn whose last assistant text asks the person something in
// plain text (no card) and tells the model to use post_card. A no-op unless this is a cards chat: the host puts
// HC_CARDS_FILE in the agent's env only then, so other Claude sessions, workers and other agents are untouched.
// Input (stdin): {transcript_path, stop_hook_active}. Output: nothing (allow) or {"decision":"block","reason":…}.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

if (!process.env.HC_CARDS_FILE) process.exit(0);
const here = dirname(fileURLToPath(import.meta.url));
const { missingCard } = await import(pathToFileURL(join(here, "..", "herdr-app", "mods", "chat", "hcards.js")).href);

let input = "";
for await (const c of process.stdin) input += c;
const ev = JSON.parse(input || "{}");
if (ev.stop_hook_active) process.exit(0); // already retried once: never loop

let text = "";
for (const line of readFileSync(ev.transcript_path, "utf8").split("\n").filter(Boolean).reverse()) {
  let r; try { r = JSON.parse(line); } catch { continue; }
  if (r.type !== "assistant") { if (r.type === "user" && typeof r.message?.content === "string") break; continue; }
  const t = (r.message?.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
  if (t.trim()) { text = t; break; }
}
const why = missingCard(text);
if (why) process.stdout.write(JSON.stringify({ decision: "block", reason: `Your last message ${why}. Post it with the post_card tool (kind decision, a title, the recommendation as body, your source), then continue.` }));
