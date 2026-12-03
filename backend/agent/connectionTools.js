import { MIDCSI_TOOLS, PUBLIC_VISITOR_TOOLS } from "./tools.js";

export function publicChatToolNames() {
  return PUBLIC_VISITOR_TOOLS.map((tool) => tool.name);
}

export function staffChatToolNames() {
  return MIDCSI_TOOLS.map((tool) => tool.name);
}

export function catalogForScope(scope) {
  return scope === "public-catalog" ? publicChatToolNames() : staffChatToolNames();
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

/** Tool defs for a third-party chat key. Hub staff JWT does not use this. */
export function toolsForKey(key, tenant) {
  const scope = key?.scope === "public-catalog" ? "public-catalog" : "full";
  const selected = sanitizeEnabledTools(scope, key?.enabledTools);
  if (scope === "public-catalog") {
    const names = new Set(selected.length ? selected : publicChatToolNames());
    return PUBLIC_VISITOR_TOOLS.filter((tool) => names.has(tool.name)).map((tool) => ({ ...tool, enabled: true }));
  }
  if (!selected.length) return [];
  const catalog = Array.isArray(tenant?.tools) ? tenant.tools : MIDCSI_TOOLS;
  return catalog.filter((tool) => selected.includes(tool.name) && tool.enabled !== false);
}
