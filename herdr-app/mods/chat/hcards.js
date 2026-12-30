// Conversation as cards (prototype): the assistant writes `<hc card="C12" kind="decision" title="…" from="t7">body</hc>`
// inside its text; the chat draws it as a card. Pure (no Herdr API), tested by tests/host/hcards.test.ts.
// kinds: routine (collapsed, dim), fact, decision (highlighted), result.

export const KINDS = ["routine", "fact", "decision", "result"];
const TAG = /<hc\s+card="([^"]+)"([^>]*)>([\s\S]*?)<\/hc>/g;
const attr = (s, k) => new RegExp(`${k}="([^"]*)"`).exec(s)?.[1] ?? null;

// text → [{type:"text", text} | {type:"card", id, kind, title, from, body}], in order.
export function splitCards(text) {
  const out = [];
  let last = 0;
  for (const m of (text ?? "").matchAll(TAG)) {
    if (m.index > last) out.push({ type: "text", text: text.slice(last, m.index) });
    const kind = KINDS.includes(attr(m[2], "kind")) ? attr(m[2], "kind") : "fact";
    out.push({ type: "card", id: m[1], kind, title: attr(m[2], "title") ?? "", from: attr(m[2], "from"), body: m[3].trim() });
    last = m.index + m[0].length;
  }
  if (last < (text ?? "").length) out.push({ type: "text", text: text.slice(last) });
  return out.filter((p) => p.type === "card" || p.text.trim());
}

// What a reply to a card quotes (the Assistant reads the id and the title).
export const quoteOf = (card) => `[card ${card.id}] ${card.title}`.trim();

// The card ids a message answers. A reply that ends in "?" asks back, so its card stays open. Each `[card C4] title`
// starts that card's reply; a quote with nothing under it shares the next one's. `titleOf(id)`: the quoted title.
export function closedCards(text, titleOf = (_id) => "") {
  // The composer puts what answers its uncommented quotes last, under "General comment:".
  const [quoted, ...rest] = String(text ?? "").split(/\n\s*General comment:/);
  const general = rest.join("\n").trim();
  const parts = quoted.split(/\[card ([^\]]+)\]/);
  const out = [];
  let shared = "";
  for (let i = parts.length - 2; i >= 1; i -= 2) {
    const id = parts[i];
    // The composer numbers several quotes ("Quote 2:"): a reply ends where the next one starts.
    let reply = parts[i + 1].split(/\n\s*Quote \d+:/)[0].trim();
    const title = String(titleOf(id) ?? "").trim();
    if (title && reply.startsWith(title)) reply = reply.slice(title.length);
    reply = reply.replace(/^[\s>]+|[\s>]+$/g, "");
    if (reply) shared = reply;
    if (!(reply || general || shared).endsWith("?")) out.unshift(id);
  }
  return out;
}

// Structured view of a conversation (what a side panel filters): [{id, kind, state, from, title, itemId}], oldest first.
// state: "open" for a decision with no later reply, "answered" once a user message quotes `[card <id>]`, else "info".
// `items`: the chat's timeline items ({id, kind: "user"|"assistant", text}).
export function cardList(items) {
  const out = [];
  for (const it of items ?? []) {
    if (it.kind === "assistant") {
      for (const p of splitCards(it.text)) if (p.type === "card") out.push({ id: p.id, kind: p.kind, state: p.kind === "decision" ? "open" : "info", from: p.from, title: p.title, itemId: it.id });
    } else if (isCardTool(it)) {
      const c = cardOfTool(it);
      if (c) out.push({ id: c.id, kind: c.kind, state: c.state, from: c.from, title: c.title, itemId: it.id });
    } else if (it.kind === "user") {
      for (const id of closedCards(it.text, (id) => out.find((x) => x.id === id)?.title)) { const c = out.find((x) => x.id === id); if (c && c.state === "open") c.state = "answered"; }
    }
  }
  return out;
}

// The cheapest enforcement check: an assistant message that asks the person something but has no card.
// Returns a reason string, or null when it is fine. The same check can run as a Stop hook.
const ASKS = /(\?\s*$)|\b(preciso que voc[eê]|voc[eê] (decide|aprova|escolhe)|posso\b.*\?|devo\b.*\?|aguardo (sua|seu)|needs? your (decision|approval)|do you want|should i|can i)\b/im;
export function missingCard(text) {
  const t = (text ?? "").trim();
  if (!t || t.includes("<hc card=")) return null;
  const last = t.split("\n").filter((l) => l.trim()).pop() ?? "";
  return ASKS.test(last) ? "asks you something in plain text (no card)" : null;
}

// A post_card tool call (the MCP tool of bin/hc-cards-mcp.mjs) as a card: {id, kind, title, body, from, state} or null.
export const isCardTool = (it) => it?.kind === "tool" && /(^|__)post_card$/.test(it.name ?? "");
export function cardOfTool(it) {
  let a; try { a = JSON.parse(it.args || "{}"); } catch { return null; }
  if (!KINDS.includes(a.kind) || !a.title) return null;
  const id = /card (C\d+)/.exec(it.output ?? "")?.[1] ?? `T${it.id.slice(-4)}`;
  return { type: "card", id, kind: a.kind, title: a.title, body: a.body ?? "", from: a.source ?? null, state: a.state ?? (a.kind === "decision" ? "open" : "info") };
}
