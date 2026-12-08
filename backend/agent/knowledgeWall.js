/** Satu @ di pesan mengunci pencarian knowledge ke satu aplikasi katalog. */

function compact(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function parseAppMention(message, apps = []) {
  const text = String(message || "");
  const match = text.match(/(^|\s)@([A-Za-z0-9][A-Za-z0-9_-]{1,48})/);
  if (!match) {
    return { message: text.trim(), appId: null, appTitle: null, unknown: null };
  }
  const token = match[2];
  const needle = compact(token);
  const app = (apps || []).find((item) => {
    const id = compact(item.id);
    const title = compact(item.title);
    return id === needle || title === needle;
  });
  const cleaned = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`
    .replace(/\s+/g, " ")
    .trim();
  if (!app) {
    return { message: cleaned, appId: null, appTitle: null, unknown: token };
  }
  return {
    message: cleaned,
    appId: String(app.id),
    appTitle: app.title || app.id,
    unknown: null,
  };
}
