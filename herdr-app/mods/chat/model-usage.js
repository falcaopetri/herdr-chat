// The model picker's order: enabled models first, then the ones picked most often (count in prefs.modelUses, keyed
// "provider/id"), then the agent's own order. A model never picked keeps its place after the picked ones. No imports:
// it runs in the app and in Node alike (tests/host/model-usage.test.ts).

/** The models in picker order. `uses` maps "provider/id" to a count; a missing key is 0. Stable: ties keep the agent's order. */
export function rankModels(models, uses = {}) {
  const count = (m) => uses[`${m.provider}/${m.id}`] ?? 0;
  return models
    .map((m, i) => ({ m, i }))
    .sort((a, b) =>
      Number(Boolean(b.m.enabled)) - Number(Boolean(a.m.enabled))
      || count(b.m) - count(a.m)
      || a.i - b.i)
    .map((x) => x.m);
}

/** The uses after one more pick of `key` (a new object; the old one is not changed). */
export function countUse(uses = {}, key) {
  return { ...uses, [key]: (uses[key] ?? 0) + 1 };
}

/** Two copies of the counts (two chats open, each with its own copy) merged by the larger count per key: counts only grow. */
export function mergeUses(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, n);
  return out;
}
