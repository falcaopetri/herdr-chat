// A Claude transcript longer than the read window: the chat shows the newest
// turns, not the oldest (ChmaraX/herdr-chat#110).
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readTranscript } from "../../host/providers/claude/sessions.ts";

test("claude: a transcript over 32 MiB is read from its end", () => {
  const dir = mkdtempSync(join(tmpdir(), "pich-long-transcript-"));
  const file = join(dir, "long.jsonl");
  const filler = "x".repeat(1024 * 1024);
  const lines = Array.from({ length: 40 }, (_, n) => JSON.stringify({ n, filler }));
  writeFileSync(file, lines.join("\n") + "\n");
  try {
    const got = readTranscript(file).map((r) => (r as { n?: number }).n);
    assert.equal(got.at(-1), 39, "the newest record is there");
    assert.equal(got.includes(0), false, "the oldest is outside the window");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
