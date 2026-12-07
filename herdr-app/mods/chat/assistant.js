// An Assistant's labels (Shepherdr's coordinator, mods/tasks): the chat's host terminal carries them so Shepherdr finds
// its space's Assistant (tasks' launch.py coordinators() and coordinator_in(), the news and the Tasks panel). Pure: no
// Herdr imports, so the host suite tests it (tests/host/assistant.test.ts).

// The bare space id: Shepherdr labels a space by its last path part (`machine/sp1` → `sp1`).
/** @type {(space: any) => string | null} */
export const bareSpace = (space) => (space ? String(space).split("/").pop() : null);

// What the chat is as an Assistant: from its props (a Shepherdr tab), else what its registry entry kept (a reopened
// chat). {role, space, slot}: null where unknown. Without a role there are no Assistant labels at all.
/**
 * @param {any} [props]
 * @param {any} [entry]
 * @returns {{role: string, space: string | null, slot: string | null} | null}
 */
export function assistantOf(props = {}, entry = null) {
  const role = str(props.role) ?? str(entry?.role);
  if (!role) return null;
  return { role, space: bareSpace(str(props.space) ?? str(entry?.space)), slot: str(props.slot) ?? str(entry?.slot) };
}

// The labels the host terminal should carry, as [key, value] pairs (what Shepherdr's chat labels its agent with,
// shepherdr/main.js: herdr.role, herdr.coordinator.space, herdr.chat.slot, herdr.chat.origin).
/**
 * @param {{role: string, space?: string | null, slot?: string | null} | null} a
 * @returns {Array<[string, string]>}
 */
export function assistantLabels(a) {
  if (!a) return [];
  const out = [["herdr.role", a.role]];
  if (a.space) out.push(["herdr.coordinator.space", a.space]);
  if (a.slot) out.push(["herdr.chat.slot", a.slot], ["herdr.chat.origin", `slot:${a.slot}`]);
  return out;
}

// The labels not yet on the terminal (labels: its label map), as [key, value] pairs to write.
/**
 * @param {Record<string, string> | null | undefined} labels
 * @param {Array<[string, string]>} want
 * @returns {Array<[string, string]>}
 */
export function missingLabels(labels, want) {
  return want.filter(([k, v]) => labels?.[k] !== v);
}

// What a chat opens with, from its pane's props (`tab.new {mod: "chat", props}`): the agent and model, the folder. An
// Assistant's settings (Shepherdr's {agent, model, …}) name them when the props don't; `providers`: the agents we know.
/**
 * @param {any} [p]
 * @param {string[]} [providers]
 * @returns {{provider: string | null, model: string | null, cwd: string | null}}
 */
export function openingOf(p = {}, providers = []) {
  const st = p.settings && typeof p.settings === "object" ? p.settings : {};
  const provider = str(p.provider) ?? (providers.includes(st.agent) ? st.agent : null);
  // A model is the chosen agent's: the settings' model only when the settings' agent is the one that opens.
  return {
    provider,
    model: str(p.model) ?? (provider === str(st.agent) ? str(st.model) : null),
    cwd: str(p.cwd) ?? str(p.folder),
  };
}

/** @type {(v: any) => string | null} */
const str = (v) => (v == null || v === "" ? null : String(v).trim() || null);
