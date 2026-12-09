import HubKnowledgeDoc from "../../models/HubKnowledgeDoc.model.js";
import { publicKnowledgeFilter } from "../../utils/publicCatalog.js";
import { retrieveKnowledge, TOP_K } from "../../utils/knowledgeIndex.js";
import { salesOrderLookup } from "./orders.js";

const IMAGE_MD = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g;

export function markdownImages(text) {
  const out = [];
  const seen = new Set();
  const source = String(text || "");
  IMAGE_MD.lastIndex = 0;
  let match;
  while ((match = IMAGE_MD.exec(source))) {
    const url = String(match[2] || "").trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ alt: String(match[1] || "").trim(), url });
  }
  return out;
}

export function knowledgeRooms(rows) {
  const byId = new Map();
  for (const row of rows || []) {
    const appId = String(row.appId || "").trim() || "(tanpa ruang)";
    const score = Number(row.score || 0);
    const current = byId.get(appId) || {
      appId: appId === "(tanpa ruang)" ? "" : appId,
      appTitle: String(row.appTitle || "").trim() || appId,
      score: 0,
      docs: [],
    };
    current.score = Math.max(current.score, score);
    const title = String(row.title || "").trim();
    if (title && !current.docs.includes(title)) current.docs.push(title);
    if (row.appTitle) current.appTitle = String(row.appTitle).trim();
    byId.set(appId, current);
  }
  const rooms = [...byId.values()].sort((a, b) => b.score - a.score);
  if (rooms.length < 2) return { ambiguous: false, rooms };
  const best = rooms[0].score;
  const close = rooms.filter((room) => room.score >= best * 0.72 || best - room.score <= 0.12);
  return { ambiguous: close.length >= 2, rooms };
}

export function knowledgePrefetch(text) {
  const source = String(text || "").trim();
  if (!source || salesOrderLookup(source)) return null;
  const email = source.match(/\b[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}\b/i);
  if (email) return { q: email[0] };
  if (
    /\bE0\d{3,}\b/i.test(source) ||
    /\b(npwp|bcc|non[\s-]?pkp|acquisition_date|acquisition_value|asset_name|asset_no|asset_condition|akuisisi|inventaris)\b/i.test(
      source,
    ) ||
    /\b(instruksi|intruksi|prosedur|\bsop\b|panduan|how\s*to|dokumentasi kerja)\b/i.test(source)
  ) {
    return { q: source.slice(0, 240) };
  }
  return null;
}
async function knowledgePayload(result, q) {
  const rows = result?.data || [];
  const slugs = [...new Set(rows.map((row) => String(row.slug || "").trim()).filter(Boolean))];
  let stored = [];
  if (slugs.length) {
    try {
      stored = await HubKnowledgeDoc.find({ slug: { $in: slugs } })
        .select("slug content appId appTitle")
        .lean();
    } catch {
      stored = [];
    }
  }
  const bySlug = new Map(stored.map((doc) => [doc.slug, doc]));
  const data = rows.map((doc) => {
    const full = bySlug.get(doc.slug);
    const images = markdownImages(`${doc.text || ""}\n${full?.content || ""}`).slice(0, 8);
    const text = String(doc.text || "").slice(0, 1200);
    const missing = images.filter((image) => !text.includes(image.url));
    const extra = missing.length
      ? `\n\nGambar:\n${missing.map((image) => `![${image.alt}](${image.url})`).join("\n")}`
      : "";
    return {
      slug: doc.slug,
      title: doc.title,
      appId: doc.appId || full?.appId || "",
      appTitle: doc.appTitle || full?.appTitle || "",
      visibility: doc.visibility,
      score: Number(Number(doc.score || 0).toFixed(4)),
      images,
      text: `${text}${extra}`.slice(0, 2800),
    };
  });
  const { ambiguous, rooms } = knowledgeRooms(data);
  return {
    query: q,
    mode: result?.mode || "vector",
    observedAt: new Date().toISOString(),
    data,
    rooms,
    ambiguous,
    note: ambiguous
      ? "Beberapa ruang Knowledge cocok. Jangan gabungkan prosedur. Sebutkan ruang itu dan minta staf pilih dengan @id."
      : "Cuplikan panduan. Salin baris gambar markdown ![alt](url) ke jawaban jika relevan.",
  };
}

export const knowledgeExecutors = {
  async search_knowledge(args) {
    const q = String(args.q || "").trim();
    const appId = String(args.appId || args.app_id || "").trim();
    if (q.length < 2) return { error: "q minimal 2 karakter" };
    try {
      return await knowledgePayload(await retrieveKnowledge({ q, top_k: TOP_K, appId: appId || undefined }), q);
    } catch (error) {
      return {
        error: error.message || "RAG embedding gagal",
        query: q,
        message: "Knowledge semantik tidak tersedia sampai embedding dikonfigurasi dan index ulang.",
      };
    }
  },

  async search_public_knowledge(args) {
    const q = String(args.q || "").trim();
    if (q.length < 2) return { error: "q minimal 2 karakter" };
    try {
      return await knowledgePayload(
        await retrieveKnowledge({
          q,
          top_k: TOP_K,
          visibility: publicKnowledgeFilter().visibility,
        }),
        q,
      );
    } catch (error) {
      return {
        error: error.message || "RAG embedding gagal",
        query: q,
        message: "Knowledge semantik tidak tersedia sampai embedding dikonfigurasi dan index ulang.",
      };
    }
  },

};
