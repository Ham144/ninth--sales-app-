import { MIDCSI_TOOLS, PUBLIC_VISITOR_TOOLS } from "./tools.js";

export function publicRestToolNames() {
  return PUBLIC_VISITOR_TOOLS.map((tool) => tool.name);
}

export function staffRestToolNames() {
  return MIDCSI_TOOLS.map((tool) => tool.name);
}

export const publicChatToolNames = publicRestToolNames;
export const staffChatToolNames = staffRestToolNames;

export function catalogForScope(scope) {
  return scope === "public-catalog" ? publicRestToolNames() : staffRestToolNames();
}

export function sanitizeEnabledTools(scope, names) {
  const allowed = new Set(catalogForScope(scope));
  return [...new Set((Array.isArray(names) ? names : []).map((name) => String(name).trim()).filter(Boolean))].filter(
    (name) => allowed.has(name),
  );
}

export function parseOrigins(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  }
  return String(value || "")
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Allowlist tool untuk REST key CSIOPEN_. JWT staf konsol tidak memakai ini. */
export function toolsForKey(key, tenant) {
  const scope = key?.scope === "public-catalog" ? "public-catalog" : "full";
  const selected = sanitizeEnabledTools(scope, key?.enabledTools);
  if (scope === "public-catalog") {
    const names = new Set(selected.length ? selected : publicRestToolNames());
    return PUBLIC_VISITOR_TOOLS.filter((tool) => names.has(tool.name)).map((tool) => ({ ...tool, enabled: true }));
  }
  if (!selected.length) return [];
  const known = new Map(MIDCSI_TOOLS.map((tool) => [tool.name, tool]));
  const catalog = Array.isArray(tenant?.tools) ? tenant.tools : MIDCSI_TOOLS;
  return catalog
    .filter((tool) => known.has(tool.name) && selected.includes(tool.name) && tool.enabled !== false)
    .map((tool) => ({ ...known.get(tool.name), ...tool, name: tool.name }));
}
