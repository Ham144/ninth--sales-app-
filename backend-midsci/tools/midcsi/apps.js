import HubApp from "../../models/HubApp.model.js";
import HubKnowledgeDoc from "../../models/HubKnowledgeDoc.model.js";

function advisorText(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const ADVISOR_STOPWORDS = new Set([
  "saya",
  "kamu",
  "anda",
  "bisa",
  "dimana",
  "mana",
  "di",
  "ke",
  "dari",
  "untuk",
  "yang",
  "apa",
  "bagaimana",
  "mau",
  "pakai",
  "dengan",
  "ini",
  "itu",
  "ada",
  "tolong",
  "aplikasi",
  "app",
  "ya",
  "kan",
  "nya",
  "dan",
  "atau",
  "pada",
  "saat",
]);

function advisorTokens(value) {
  return [
    ...new Set(
      advisorText(value)
        .split(" ")
        .filter((token) => token.length >= 2 && !ADVISOR_STOPWORDS.has(token)),
    ),
  ];
}

function appScore(app, query, role) {
  const tokens = advisorTokens(query);
  const roleText = advisorText(role);
  const fields = [
    [app.id, 9, "id"],
    [app.title, 9, "nama"],
    [app.description, 3, "deskripsi"],
    [(app.capabilities || []).join(" "), 7, "kemampuan"],
    [(app.useCases || []).join(" "), 7, "kebutuhan"],
    [(app.keywords || []).join(" "), 6, "kata kunci"],
    [(app.audiences || []).join(" "), 4, "pengguna"],
  ];
  let score = tokens.length ? 0 : 1;
  const reasons = new Set();
  const fullQuery = advisorText(query);
  for (const [raw, weight, reason] of fields) {
    const text = advisorText(raw);
    if (!text) continue;
    if (fullQuery && text.includes(fullQuery)) {
      score += weight * 2;
      reasons.add(reason);
    }
    const words = text.split(" ");
    for (const token of tokens) {
      if (words.includes(token)) {
        score += weight;
        reasons.add(reason);
      } else if (token.length >= 4 && text.includes(token)) {
        score += Math.max(1, Math.floor(weight / 2));
        reasons.add(reason);
      }
    }
  }
  if (roleText && (app.audiences || []).some((item) => advisorText(item).includes(roleText))) {
    score += 8;
    reasons.add("role");
  }
  return { score, matchReason: [...reasons] };
}

function advisorClauses(query) {
  const text = String(query || "").trim();
  if (!text) return [];
  const parts = text
    .split(/\s+(?:dan|serta|lalu|kemudian)\s+|[,;?]+\s*/i)
    .map((part) => part.trim())
    .filter((part) => advisorTokens(part).length);
  return parts.length > 1 ? parts : [text];
}

function rankOneQuery(apps, query, role, cap) {
  const ranked = (apps || [])
    .map((app) => ({ app, ...appScore(app, query, role) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (a.app.sortOrder || 0) - (b.app.sortOrder || 0));
  if (!ranked.length) return [];
  const best = ranked[0].score;
  if (best <= 1) return ranked.slice(0, cap);
  const cutoff = Math.max(8, Math.ceil(best * 0.6));
  const close = ranked.filter((entry) => entry.score >= cutoff);
  return (close.length ? close : ranked.slice(0, 1)).slice(0, cap);
}

export function rankHubApps(apps, query, role = "", limit = 5) {
  const cap = Math.min(Math.max(Number(limit) || 5, 1), 8);
  const clauses = advisorClauses(query);
  if (clauses.length <= 1) return rankOneQuery(apps, query, role, cap);
  const merged = new Map();
  for (const clause of clauses) {
    const top = rankOneQuery(apps, clause, role, 2);
    for (const entry of top) {
      const id = entry.app.id;
      const prev = merged.get(id);
      if (!prev || entry.score > prev.score) merged.set(id, entry);
    }
  }
  return [...merged.values()]
    .sort((a, b) => b.score - a.score || (a.app.sortOrder || 0) - (b.app.sortOrder || 0))
    .slice(0, cap);
}

export const appExecutors = {
  async hub_apps(args) {
    const query = String(args.query || "").trim();
    const role = String(args.role || "").trim();
    const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 8);
    const apps = await HubApp.find({ active: true, kind: { $ne: "room" } }).sort({ sortOrder: 1, title: 1 }).lean();
    const ranked = rankHubApps(apps, query, role, limit);
    const appIds = ranked.map((entry) => entry.app.id);
    const docs = appIds.length
      ? await HubKnowledgeDoc.find({ visibility: "internal", appId: { $in: appIds } })
          .select("slug title summary appId appTitle")
          .limit(24)
          .lean()
      : [];
    const mapped = ranked.map(({ app, score, matchReason }) => ({
      id: app.id,
      title: app.title,
      description: app.description,
      url: app.url,
      iconUrl: app.iconUrl || null,
      authRequired: app.authRequired !== false,
      capabilities: app.capabilities || [],
      useCases: app.useCases || [],
      audiences: app.audiences || [],
      limitations: app.limitations || [],
      prerequisites: app.prerequisites || [],
      deepLinks: app.deepLinks || [],
      score,
      matchReason,
      guides: docs
        .filter((doc) => doc.appId === app.id)
        .map((doc) => ({ slug: doc.slug, title: doc.title, summary: doc.summary, appId: doc.appId })),
    }));
    return {
      data: {
        query,
        role: role || null,
        apps: mapped,
        returned: mapped.length,
        note: "title adalah nama resmi aplikasi di katalog. Rekomendasi dari metadata aplikasi dan Knowledge.",
      },
    };
  },
};
