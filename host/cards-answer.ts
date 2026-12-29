// Conversation as cards: when the person's message quotes `[card C4] …`, the card's line in the cards JSONL
// ($HC_CARDS_FILE, written by bin/hc-cards-mcp.mjs) goes from state "open" to "answered", so a side panel can show it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { leavePanel } from "../bin/hc-cards-panel.mjs";
import { closedCards } from "../herdr-app/mods/chat/hcards.js";

/** Card ids a message answers, in order. */
export const quotedCards = (text: string): string[] => [...text.matchAll(/\[card (C\d+)\]/g)].map((m) => m[1]!);

/**
 * Rewrites `file`: each open card that the person's message `text` answers becomes answered and leaves the cards panel.
 * A reply ending in "?" keeps its card open. Returns the ids changed. Never throws (a cards file is optional).
 */
export function markAnswered(file: string | undefined, text: string): string[] {
  const quoted = quotedCards(text);
  if (!file || !quoted.length || !existsSync(file)) return [];
  const ids = closedCards(text, (id: string) => readCard(file, id)?.title ?? "");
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
    leavePanel(file, changed);
    return changed;
  } catch { return []; }
}

type Card = { id?: string; kind?: string; title?: string; body?: string; state?: string };

/** The card `id` of the cards file, or null (no file, no such card). Never throws. */
export function readCard(file: string | undefined, id: string): Card | null {
  if (!file || !existsSync(file)) return null;
  try {
    for (const l of readFileSync(file, "utf8").split("\n")) {
      if (!l.trim()) continue;
      try {
        const c: Card = JSON.parse(l);
        if (c.id === id) return c;
      } catch {}
    }
  } catch {}
  return null;
}

/**
 * The short answer typed in the host's terminal (the phone has no Reply button): `C4 sim` → `[card C4] <title>`, then `sim`.
 * Only when C4 is an open card of this chat; anything else is returned as it was.
 */
export function expandCardReply(text: string, file: string | undefined): string {
  const m = /^\s*c(\d+)\b[\s:,.-]*([\s\S]*)$/i.exec(text);
  if (!m || !m[2]!.trim()) return text;
  const card = readCard(file, `C${m[1]}`);
  if (card?.state !== "open") return text;
  return `[card ${card.id}] ${card.title ?? ""}\n\n${m[2]!.trim()}`;
}
