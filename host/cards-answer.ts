// Conversation as cards: when the person's message quotes `[card C4] …`, the card's line in the cards JSONL
// ($HC_CARDS_FILE, written by bin/hc-cards-mcp.mjs) goes from state "open" to "answered", so a side panel can show it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** Card ids a message answers, in order. */
export const quotedCards = (text: string): string[] => [...text.matchAll(/\[card (C\d+)\]/g)].map((m) => m[1]!);

/** Rewrites `file`: each open card in `ids` becomes answered. Returns the ids changed. Never throws (a cards file is optional). */
export function markAnswered(file: string | undefined, ids: string[]): string[] {
  if (!file || !ids.length || !existsSync(file)) return [];
  try {
    const changed: string[] = [];
    const lines = readFileSync(file, "utf8").split("\n").map((l) => {
      if (!l.trim()) return l;
      let c: { id?: string; state?: string };
      try { c = JSON.parse(l); } catch { return l; }
      if (c.id && ids.includes(c.id) && c.state === "open") { changed.push(c.id); return JSON.stringify({ ...c, state: "answered" }); }
      return l;
    });
    if (changed.length) writeFileSync(file, lines.join("\n"));
    return changed;
  } catch { return []; }
}
