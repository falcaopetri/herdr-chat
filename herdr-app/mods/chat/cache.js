// The prompt cache of an agent's API: how long it stays warm after a request. The lifetime is the agent's
// (capabilities.promptCacheTtlMs, from its adapter); null: unknown, no chip.

/**
 * ms left of the cache after the last finished assistant item (<= 0: cold), or null: no lifetime or no finished
 * reply yet. It counts from when the last request began, the request that refreshed the cache: the item's `ts`,
 * or that of the thinking right before it (the same model call). (Its `durationMs` is the whole run's, carried
 * over tool calls: not an end time.)
 */
export function cacheLeft(items, ttlMs, now = Date.now()) {
  if (ttlMs == null) return null;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.kind !== "assistant" || it.streaming || it.ts == null) continue;
    let start = it.ts;
    for (let j = i - 1; j >= 0 && items[j].kind === "thinking" && items[j].parent === it.parent; j--) start = items[j].ts;
    return start + ttlMs - now;
  }
  return null;
}

/** "4:32" while warm, "cold" after. */
export function cacheLabel(leftMs) {
  const sec = Math.ceil(leftMs / 1000);
  return sec > 0 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : "cold";
}

/**
 * The footer's cache chip, or null when it isn't drawn: the footer draws it and the second tick re-renders on it,
 * so both agree. Not at the xs and sm tiers (no room), in a subagent's view, or while a run is on (its requests
 * keep the cache warm; the countdown starts again when it ends).
 */
export function cacheChip(v, tier, now = Date.now()) {
  if (tier === "xs" || tier === "sm" || v.sub || v.store.working()) return null;
  const ttlMs = v.store.state.capabilities?.promptCacheTtlMs ?? null;
  const left = cacheLeft(v.store.items, ttlMs, now);
  if (left == null) return null;
  const sec = Math.max(0, Math.ceil(left / 1000));
  return { sec, warm: sec > 0, label: cacheLabel(left), ttlMs };
}
