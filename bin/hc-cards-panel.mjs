// The open-cards panel (the `huddle` mod of the Herdr app, when installed): every open `decision` card of a chat is
// also a question in its inbox, <app home>/data/huddle/terminals/<terminal>/inbox/<surface>.json (herdr-huddle/1).
// The panel answers with `hc send <terminal> "[card C4] title\n\nanswer"`, which closes the card like a reply typed
// in the chat. Without the mod nothing is written. $HC_CARDS_APP_HOME (set by the host) and $HC_TERMINAL_ID say where.
// No dependencies; never throws: the panel is optional, the card is the tool call.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const CATALOG = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

/** One surface per card of a chat: `hc-<chat>-C4`. */
export const surfaceId = (file, id) => `hc-${basename(file, ".jsonl").replace(/[^A-Za-z0-9_-]/g, "_").slice(-60)}-${id}`;

/** Where the panel lives, or null when it is not installed. */
function panel(env) {
  const home = env.HC_CARDS_APP_HOME;
  if (!home || !existsSync(join(home, "mods", "huddle", "mod.json"))) return null;
  return join(home, "data", "huddle");
}

/** The envelope of an open decision: the body, one text field and a Send button (the panel's "quick question"). */
export function envelope(card, terminal, sid) {
  const answer = "q0-other";
  const components = [
    ...(card.body ? [{ id: "body", component: "Text", text: String(card.body) }] : []),
    { id: answer, component: "TextField", label: "Resposta", placeholder: "Termine com ? para perguntar e manter o card aberto", variant: "shortText", value: { "@path": "/answers/0/other" } },
    { id: "submit-label", component: "Text", text: "Enviar" },
    { id: "submit", component: "Button", variant: "primary", child: "submit-label", action: { event: { name: "submit", context: { answers: { "@path": "/answers" } } } },
      "@checks": [{ condition: { "@call": "required", args: { value: { "@path": "/answers/0/other" } } }, message: "Escreva a resposta." }] },
    { id: "actions", component: "Row", justify: "end", children: ["submit"] },
    { id: "root", component: "Column", children: [...(card.body ? ["body"] : []), answer, "actions"] },
  ];
  return {
    protocol: "herdr-huddle/1", surfaceId: sid, terminal, title: card.title, agent: null, source: "mcp", kind: "ask", deliver: "terminal",
    card: { id: card.id }, quick: [{ question: card.title, options: [] }], createdAt: card.at ?? Date.now(), updatedAt: Date.now(),
    messages: [{ version: "1.0", createSurface: { surfaceId: sid, catalogId: CATALOG, components, dataModel: { answers: [{ selected: [], other: "" }] } } }],
  };
}

const inbox = (data, terminal) => join(data, "terminals", terminal, "inbox");

/** Removes the surface from every terminal's inbox but `keep` (a chat restarted in another terminal leaves its old one). */
function remove(data, sid, keep = null) {
  let terminals = [];
  try { terminals = readdirSync(join(data, "terminals")); } catch {}
  for (const t of terminals) if (t !== keep) rmSync(join(inbox(data, t), `${sid}.json`), { force: true });
}

function write(data, terminal, file, card) {
  const sid = surfaceId(file, card.id);
  remove(data, sid, terminal);
  // Dismissed in the panel: it stays out, though the card is still open in the chat.
  if (existsSync(join(data, "dismissed", sid))) return;
  const dir = inbox(data, terminal);
  const path = join(dir, `${sid}.json`);
  if (existsSync(path)) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${path}.tmp`, JSON.stringify(envelope(card, terminal, sid)));
  renameSync(`${path}.tmp`, path);
}

const openDecision = (c) => c?.kind === "decision" && c.state === "open";

/** Puts an open decision card of the cards file `file` in the panel. */
export function toPanel(file, card, env = process.env) {
  try {
    const data = panel(env);
    if (data && env.HC_TERMINAL_ID && openDecision(card)) write(data, env.HC_TERMINAL_ID, file, card);
  } catch {}
}

/** The cards `ids` of `file` were answered: they leave the panel. */
export function leavePanel(file, ids, env = process.env) {
  try {
    const data = panel(env);
    if (data) for (const id of ids) remove(data, surfaceId(file, id));
  } catch {}
}

/** A chat host starting: its open decisions show under this terminal (terminals change with a restart). */
export function syncPanel(file, env = process.env) {
  try {
    if (!file || !existsSync(file)) return;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      let card;
      try { card = JSON.parse(line); } catch { continue; }
      toPanel(file, card, env);
    }
  } catch {}
}
