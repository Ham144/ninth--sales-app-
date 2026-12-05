import { publicKnowledgeFilter } from "../../utils/publicCatalog.js";
import { retrieveKnowledge, TOP_K } from "../../utils/knowledgeIndex.js";
import { salesOrderLookup } from "./orders.js";

export function knowledgePrefetch(text) {
  const source = String(text || "").trim();
  if (!source || salesOrderLookup(source)) return null;
  const email = source.match(/\b[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}\b/i);
  if (email) return { q: email[0] };
  if (
    /\bE0\d{3,}\b/i.test(source) ||
    /\b(npwp|bcc|non[\s-]?pkp|acquisition_date|acquisition_value|asset_name|asset_no|asset_condition|akuisisi|inventaris)\b/i.test(
      source,
    )
  ) {
    return { q: source.slice(0, 240) };
  }
  return null;
}
function knowledgePayload(result, q) {
  const mode = result?.mode || "vector";
  return {
    query: q,
    mode,
    observedAt: new Date().toISOString(),
    data: (result?.data || []).map((doc) => ({
      slug: doc.slug,
      title: doc.title,
      visibility: doc.visibility,
      score: Number(Number(doc.score || 0).toFixed(4)),
      text: String(doc.text || "").slice(0, 1200),
    })),
    note: "Cuplikan panduan dari retrieval semantik (embedding wajib).",
  };
}

export const knowledgeExecutors = {
  async search_knowledge(args) {
    const q = String(args.q || "").trim();
    if (q.length < 2) return { error: "q minimal 2 karakter" };
    try {
      return knowledgePayload(await retrieveKnowledge({ q, top_k: TOP_K }), q);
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
      return knowledgePayload(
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
