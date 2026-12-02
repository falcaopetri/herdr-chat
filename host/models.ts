// The model a caller named for a new chat (a pane's `model` prop, `serve --model`), as the agent knows it.
import type { AgentModel } from "./providers/types.ts";

/** Case, spaces, dots and underscores don't count: "Claude Opus 4.6" is "claude-opus-4-6". */
const loose = (s: string): string => s.toLowerCase().replace(/[\s._]+/g, "-");

/**
 * `want` as the {provider, id} to set: a model's "provider/id" or id as written, else the one model whose id,
 * "provider/id" or display name reads the same. Never a guess between two. No match: `want` as given (split at its
 * first "/"), for the agent to take or refuse (Claude Code takes aliases it doesn't list).
 */
export function matchModel(models: AgentModel[], want: string): { provider: string; id: string } {
  const one = (found: AgentModel[]) => (found.length === 1 ? found[0]! : null);
  const w = loose(want);
  const m =
    one(models.filter((x) => `${x.provider}/${x.id}` === want)) ??
    one(models.filter((x) => x.id === want)) ??
    one(models.filter((x) => [x.id, `${x.provider}/${x.id}`, x.name].some((s) => loose(s) === w)));
  if (m) return { provider: m.provider, id: m.id };
  const slash = want.indexOf("/");
  return slash > 0 ? { provider: want.slice(0, slash), id: want.slice(slash + 1) } : { provider: "", id: want };
}
