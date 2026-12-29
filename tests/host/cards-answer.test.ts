import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markAnswered, quotedCards } from "../../host/cards-answer.ts";

test("quotedCards finds [card Cn] ids", () => {
  assert.deepEqual(quotedCards("> [card C4] Merge?\n\nsim\n[card C7] x"), ["C4", "C7"]);
  assert.deepEqual(quotedCards("no card here"), []);
});
test("markAnswered flips open cards in the file, only those quoted", () => {
  const f = join(mkdtempSync(join(tmpdir(), "cards-")), "c.jsonl");
  writeFileSync(f, [{ id: "C1", state: "open" }, { id: "C2", state: "open" }, { id: "C3", state: "info" }].map((x) => JSON.stringify(x)).join("\n") + "\n");
  assert.deepEqual(markAnswered(f, "[card C1]\n\nsim\n[card C3]\n\nok"), ["C1"]);
  const st = readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l).state);
  assert.deepEqual(st, ["answered", "open", "info"]);
  assert.deepEqual(markAnswered(undefined, "[card C1] sim"), []);
  assert.deepEqual(markAnswered("/nonexistent/x", "[card C1] sim"), []);
});
