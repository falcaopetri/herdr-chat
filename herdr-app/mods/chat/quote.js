// Pure helpers for quote replies (no Herdr API); tested by tests/host/quote.test.ts.

// The text to quote for a TextView selection { text, range? } made in `src`, the Markdown the view was given:
// the source slice of `range` (UTF-16 offsets, markup included), else the rendered `text`. "" when there is nothing.
export function pickQuote(src, sel) {
  if (!sel) return "";
  const r = sel.range;
  if (r && Number.isInteger(r.start) && Number.isInteger(r.end) && r.end > r.start && r.start >= 0 && r.end <= (src ?? "").length) {
    const s = src.slice(r.start, r.end).trim();
    if (s) return s;
  }
  return String(sel.text ?? "").trim();
}

// Adds a quote item { text, ... } to a list, unless its text is empty or already there.
export function addQuote(list, item) {
  return !item?.text || list.some((x) => x.text === item.text) ? list : [...list, item];
}

// One message from quote items [{ text, comment? }] and the main input text (the general comment): each quote numbered,
// as `> ` blockquote lines, then its own comment after a blank line (none: the quote alone); then the general comment.
// No quotes: the text as is.
export function formatQuotes(items, text) {
  if (!items?.length) return text;
  const parts = items.map((it, i) => {
    const q = it.text.split("\n").map((l) => (l ? "> " + l : ">")).join("\n");
    const c = (it.comment ?? "").trim();
    return `Quote ${i + 1}:\n${q}` + (c ? `\n\n${c}` : "");
  });
  if (text.trim()) parts.push(`General comment:\n${text.trim()}`);
  return parts.join("\n\n");
}

// A one-line snippet for a chip.
export const oneLine = (s) => s.replace(/\s+/g, " ").trim();
