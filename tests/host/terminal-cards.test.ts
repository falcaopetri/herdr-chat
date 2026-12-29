// The host terminal is what the official phone app shows: a post_card must print as the card, not as `post_card ✓`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expandCardReply } from "../../host/cards-answer.ts";
import { Terminal } from "../../host/terminal.ts";
import { Timeline, toWire } from "../../host/timeline.ts";
import { cardList } from "../../herdr-app/mods/chat/hcards.js";
import { startHost, idle } from "./harness.ts";

/** A finished post_card item as the host builds it (args pretty-printed and cut at 4 KB), for Claude and Devin alike. */
function toolItem(args: object, output = "card C4 posted", name = "mcp__cards__post_card", isError = false) {
  const tl = new Timeline("/");
  tl.apply({ type: "tool_started", callId: "t1", name, args });
  tl.apply({ type: "tool_ended", callId: "t1", name, args, output, isError, result: {} });
  return toWire(tl.items[0]!);
}

function printed(...items: ReturnType<typeof toolItem>[]): string {
  let out = "";
  new Terminal({ write: (s: string) => ((out += s), true) } as any, null, "claude").observe(items);
  return out.replace(/\r/g, "");
}

test("an open decision prints id, kind, title, body and how to answer", () => {
  const it = toolItem({ kind: "decision", title: "Posso fazer o merge?", body: "CI verde.\n2 arquivos." });
  assert.equal(printed(it), "── C4 · Decisão ──\nPosso fazer o merge?\nCI verde.\n2 arquivos.\nPara responder, digite: C4 sua resposta\n");
});

test("other kinds, and a decision that is not open, have no answer line; no body is fine", () => {
  assert.equal(printed(toolItem({ kind: "result", title: "Feito" })), "── C4 · Resultado ──\nFeito\n");
  assert.equal(printed(toolItem({ kind: "fact", title: "F", body: "b" })), "── C4 · Fato ──\nF\nb\n");
  assert.equal(printed(toolItem({ kind: "routine", title: "R" })), "── C4 · Rotina ──\nR\n");
  assert.doesNotMatch(printed(toolItem({ kind: "decision", title: "D", state: "done" })), /responder/);
});

test("control characters in a card never reach the terminal", () => {
  assert.doesNotMatch(printed(toolItem({ kind: "fact", title: "a\u001b[2Jb", body: "c\u0007\r\nd" })).replace(/\n/g, ""), /[\u0000-\u001f]/);
});

test("a failed post_card, one without a card id and every other tool keep the short line", () => {
  assert.equal(printed(toolItem({ kind: "fact", title: "t" }, "title is required", undefined, true)), "· mcp cards · post_card ✗\n");
  assert.equal(printed(toolItem({ kind: "fact", title: "t" }, "ok")), "· mcp cards · post_card ✓\n");
  assert.equal(printed(toolItem({ command: "ls" }, "card C4 posted", "Bash")), "· Bash ls ✓\n");
});

test("a card over 4 KB: from the cards file by id, else from the whole fields; never the broken JSON", () => {
  const body = "linha longa ".repeat(600);
  const it = toolItem({ kind: "decision", title: "Grande?", body });
  assert.throws(() => JSON.parse((it as any).args), "the args really are cut");
  const file = join(mkdtempSync(join(tmpdir(), "cards-")), "c.jsonl");
  const was = process.env.HC_CARDS_FILE;
  try {
    process.env.HC_CARDS_FILE = file;
    writeFileSync(file, JSON.stringify({ id: "C4", kind: "decision", title: "Grande?", body, state: "answered" }) + "\n");
    assert.equal(printed(it), `── C4 · Decisão ──\nGrande?\n${body.trim()}\nPara responder, digite: C4 sua resposta\n`);
    // Another chat's file (a session reopened elsewhere) has another C4: not used.
    writeFileSync(file, JSON.stringify({ id: "C4", kind: "fact", title: "Outro", body: "x", state: "info" }) + "\n");
    const fallback = "── C4 · Decisão ──\nGrande?\n(texto longo demais para o terminal: ver no desktop)\nPara responder, digite: C4 sua resposta\n";
    assert.equal(printed(it), fallback);
    delete process.env.HC_CARDS_FILE;
    assert.equal(printed(it), fallback);
    // Not even the title is whole: the short line.
    assert.equal(printed(toolItem({ kind: "fact", body, title: "depois" })), "· mcp cards · post_card ✓\n");
  } finally {
    if (was === undefined) delete process.env.HC_CARDS_FILE;
    else process.env.HC_CARDS_FILE = was;
  }
});

test("printing leaves the items as they were (the desktop chat draws from them)", () => {
  const it = toolItem({ kind: "decision", title: "D" });
  const before = structuredClone(it);
  printed(it);
  assert.deepEqual(it, before);
});

test("C4 sim: only an open card of this chat, with an answer after it", () => {
  const file = join(mkdtempSync(join(tmpdir(), "cards-")), "c.jsonl");
  writeFileSync(file, [{ id: "C4", title: "Merge?", state: "open" }, { id: "C5", title: "x", state: "answered" }].map((x) => JSON.stringify(x)).join("\n") + "\n");
  for (const t of ["C4 sim", "c4: sim", "  C4, sim"]) assert.equal(expandCardReply(t, file), "[card C4] Merge?\n\nsim");
  for (const t of ["C4", "C5 sim", "C9 sim", "C4sim", "o C4 sim", "[card C4] sim"]) assert.equal(expandCardReply(t, file), t);
  assert.equal(expandCardReply("C4 sim", undefined), "C4 sim");
  const items = [toolItem({ kind: "decision", title: "Merge?" }), { id: "u", kind: "user", text: expandCardReply("C4 sim", file) }];
  assert.equal(cardList(items).find((c: any) => c.id === "C4")?.state, "answered");
});

test("typed in the host terminal: C4 sim and [card C5] answer their cards; another sender's message does not", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "cards-")), "c.jsonl");
  writeFileSync(file, ["C4", "C5", "C6"].map((id) => JSON.stringify({ id, title: `T ${id}`, state: "open" })).join("\n") + "\n");
  const h = await startHost({ name: "card-reply", speed: 4, env: { HC_CARDS_FILE: file } });
  try {
    const c = h.client;
    await c.waitFor(idle, 10_000);
    const send = async (line: string, n: number) => {
      h.writeStdin(`\u001b[200~${line}\u001b[201~\r`);
      await c.waitFor((x) => idle(x) && x.items.filter((i) => i.kind === "user").length === n, 5000, line);
      return c.items.filter((i) => i.kind === "user")[n - 1].text;
    };
    assert.equal(await send("C4 sim", 1), "[card C4] T C4\n\nsim");
    assert.equal(await send("[card C5] não", 2), "[card C5] não");
    assert.equal(await send('<hc from="t7">C6 sim</hc>', 3), "C6 sim");
    const states = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l).state);
    assert.deepEqual(states, ["answered", "answered", "open"]);
  } finally {
    await h.stop();
  }
});
