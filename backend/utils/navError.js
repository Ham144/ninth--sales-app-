export const USER_SALES_ORDER_FAIL =
  "Sales order tidak terkirim. Hubungi tim terkait.";

function xmlText(node, depth = 0) {
  if (node == null || depth > 8) return "";
  if (typeof node === "string") {
    const trimmed = node.trim();
    if (!trimmed) return "";
    if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && trimmed.length < 8000) {
      try {
        return xmlText(JSON.parse(trimmed), depth + 1) || trimmed;
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (typeof node !== "object") return String(node);
  if (typeof node._ === "string" && node._.trim()) return xmlText(node._, depth + 1);
  for (const key of ["message", "faultstring", "Message", "detail"]) {
    if (node[key] != null) {
      const inner = xmlText(node[key], depth + 1);
      if (inner) return inner;
    }
  }
  return "";
}

export function extractNavErrorText(result) {
  return xmlText(result);
}

export function humanizeNavError(result) {
  const raw = extractNavErrorText(result);
  if (raw) console.error("[salesOrder NAV]", raw);
  return USER_SALES_ORDER_FAIL;
}
