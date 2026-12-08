#!/usr/bin/env node
/**
 * Baca judul Knowledge di Mongo yang di-point oleh backend/.env.
 * Tidak menulis. Contoh: node scripts/peek-knowledge.mjs supplier
 */
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, "backend/.env") });

const needle = String(process.argv[2] || "").trim();
const uri = process.env.MONGO_URI;
if (!uri) {
  console.error("MONGO_URI kosong di backend/.env");
  process.exit(1);
}

await mongoose.connect(uri);
const col = mongoose.connection.collection("hubknowledgedocs");
const filter = needle
  ? {
      $or: [
        { title: new RegExp(needle, "i") },
        { searchText: new RegExp(needle, "i") },
        { slug: new RegExp(needle, "i") },
        { appId: new RegExp(needle, "i") },
        { appTitle: new RegExp(needle, "i") },
      ],
    }
  : {};
const total = await col.countDocuments();
const rows = await col
  .find(filter, { projection: { title: 1, slug: 1, appId: 1, appTitle: 1, hasEmbeddings: 1, visibility: 1 } })
  .sort({ updatedAt: -1 })
  .limit(40)
  .toArray();
console.log(`koleksi hubknowledgedocs: ${total} dokumen`);
console.log(needle ? `cocok "${needle}": ${rows.length}` : `terbaru: ${rows.length}`);
for (const row of rows) {
  console.log(
    `- ${row.title}  slug=${row.slug}  app=${row.appId || "-"} (${row.appTitle || "-"})  embed=${row.hasEmbeddings}  vis=${row.visibility}`,
  );
}
await mongoose.disconnect();
