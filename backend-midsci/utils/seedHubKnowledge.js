import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import HubKnowledgeDoc from "../models/HubKnowledgeDoc.model.js";
import { connectDB } from "./connectDB.js";

const __filename = fileURLToPath(import.meta.url);

/** Seed howto yang dulu di-generate. Jangan diisi lagi. */
const GENERATED_GUIDE_SLUGS = [
  "internal-cek-stok",
  "internal-cari-customer",
  "internal-baca-piutang",
  "internal-buat-sales-order",
  "internal-sales-order-status-nav",
  "internal-tambah-dokumentasi-hub",
  "internal-pilih-aplikasi",
  "internal-scan-invoice",
  "internal-scan-invoice-ril",
];

export async function seedHubKnowledgeIfEmpty() {
  const howtoVisibility = await HubKnowledgeDoc.updateMany(
    {
      docType: "howto",
      $or: [{ visibility: { $exists: false } }, { visibility: null }],
    },
    { $set: { visibility: "internal" } },
  );
  const technicalVisibility = await HubKnowledgeDoc.updateMany(
    {
      docType: "technical",
      $or: [{ visibility: { $exists: false } }, { visibility: null }],
    },
    { $set: { visibility: "internal" } },
  );
  const visibilityUpdates =
    (howtoVisibility.modifiedCount || 0) +
    (technicalVisibility.modifiedCount || 0);
  if (visibilityUpdates) {
    console.log(`HubKnowledgeDoc visibility backfill: ${visibilityUpdates}`);
  }

  const removed = await HubKnowledgeDoc.deleteMany({ slug: { $in: GENERATED_GUIDE_SLUGS } });
  if (removed.deletedCount) {
    console.log(`Hapus knowledge template: ${removed.deletedCount}`);
    try {
      const { removeKnowledgeVectors } = await import("./knowledgeIndex.js");
      await Promise.all(GENERATED_GUIDE_SLUGS.map((slug) => removeKnowledgeVectors(slug)));
    } catch (error) {
      console.warn("[rag] hapus vektor template gagal:", error.message);
    }
  }
}

// CLI: node utils/seedHubKnowledge.js
const isCli = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isCli) {
  await connectDB();
  await seedHubKnowledgeIfEmpty();
  await mongoose.disconnect();
  process.exit(0);
}
