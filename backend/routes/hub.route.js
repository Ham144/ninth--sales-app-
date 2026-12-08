import { Router } from "express";
import HubKnowledgeDoc from "../models/HubKnowledgeDoc.model.js";
import HubApp from "../models/HubApp.model.js";
import { seedHubKnowledgeIfEmpty } from "../utils/seedHubKnowledge.js";
import { seedHubAppsIfEmpty } from "../utils/seedHubApps.js";
import {
  indexFieldsBestEffort,
  removeKnowledgeVectors,
  retrieveKnowledge,
  scheduleKnowledgeReindex,
  withoutEmbeddings,
} from "../utils/knowledgeIndex.js";
import multer from "multer";
import authenticate from "../middlewares/authenticate.js";
import requireIT from "../middlewares/requireIT.js";
import { DocumentDraftError, fileToDraft } from "../utils/documentDraft.js";
import {
  MAX_KNOWLEDGE_IMPORT_BYTES,
  KnowledgeValidateError,
  assertKnowledgeDoc,
} from "../utils/knowledgeValidate.js";

const router = Router();

let seeded = false;
const ensureSeed = async () => {
  if (seeded) return;
  await Promise.all([seedHubKnowledgeIfEmpty(), seedHubAppsIfEmpty()]);
  seeded = true;
  scheduleKnowledgeReindex();
};

const writeGate = [authenticate, requireIT];

const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_KNOWLEDGE_IMPORT_BYTES, files: 1 },
});

const importDocument = (req, res) => {
  fileUpload.single("file")(req, res, async (err) => {
    if (err) {
      const mb = Math.round(MAX_KNOWLEDGE_IMPORT_BYTES / (1024 * 1024));
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? `Berkas lebih dari ${mb} MB. Knowledge curated — potong berkas.`
          : err.message || "Upload gagal";
      return res.status(400).json({ message });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ message: "Berkas wajib" });
    const name = file.originalname || "dokumen.txt";
    try {
      const draft = await fileToDraft(file.buffer, { fileName: name, mime: file.mimetype });
      return res.json({ message: "draft", data: draft });
    } catch (error) {
      const status =
        error instanceof DocumentDraftError ? error.status || 400 : error.status || 500;
      return res.status(status).json({ message: error.message });
    }
  });
};

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || `doc-${Date.now()}`;

const escapeRegex = (value) =>
  String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// -------- Apps --------
router.get("/apps", async (req, res) => {
  try {
    await ensureSeed();
    const includeInactive = String(req.query.all || "") === "1";
    const query = includeInactive ? {} : { active: true };
    const data = await HubApp.find(query)
      .sort({ sortOrder: 1, title: 1 })
      .lean();
    return res.json({ message: "ok", data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.post("/apps", ...writeGate, async (req, res) => {
  try {
    const body = req.body || {};
    const id = slugify(body.id || body.title);
    const kind = body.kind === "room" ? "room" : "app";
    if (!body.title || (kind === "app" && !body.url)) {
      return res.status(400).json({ message: "title dan url wajib" });
    }
    const created = await HubApp.create({
      id,
      title: body.title,
      description: body.description || "",
      kind,
      url: kind === "room" ? "" : body.url,
      iconUrl: body.iconUrl || null,
      capabilities: body.capabilities || [],
      useCases: body.useCases || [],
      audiences: body.audiences || [],
      keywords: body.keywords || [],
      limitations: body.limitations || [],
      prerequisites: body.prerequisites || [],
      deepLinks: body.deepLinks || [],
      support: body.support || "",
      authRequired: kind === "room" ? false : body.authRequired !== false,
      sortOrder: Number.isFinite(body.sortOrder) ? body.sortOrder : 0,
      active: body.active !== false,
    });
    return res.status(201).json({ message: "created", data: created });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "id aplikasi sudah dipakai" });
    }
    return res.status(500).json({ message: error.message });
  }
});

router.put("/apps/:id", ...writeGate, async (req, res) => {
  try {
    const body = { ...(req.body || {}) };
    delete body._id;
    delete body.__v;
    // keep stable slug id unless explicitly changing via body.id (rare)
    if (body.id) body.id = slugify(body.id);
    const updated = await HubApp.findOneAndUpdate(
      { id: req.params.id },
      body,
      { new: true, runValidators: true },
    );
    if (!updated) return res.status(404).json({ message: "not found" });
    return res.json({ message: "updated", data: updated });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "id aplikasi sudah dipakai" });
    }
    return res.status(500).json({ message: error.message });
  }
});

router.delete("/apps/:id", ...writeGate, async (req, res) => {
  try {
    const deleted = await HubApp.findOneAndDelete({ id: req.params.id });
    if (!deleted) return res.status(404).json({ message: "not found" });
    return res.json({ message: "deleted" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// -------- Knowledge docs (howto + technical, RAG corpus) --------
router.get("/docs", async (req, res) => {
  try {
    await ensureSeed();
    const { docType, search = "", tag, appId } = req.query;
    const query = {};
    if (docType) query.docType = docType;
    const appKey = appId || tag;
    if (appKey) {
      query.$or = [{ tags: String(appKey) }, { appId: String(appKey) }];
    }
    if (search) query.$text = { $search: String(search) };
    const data = await HubKnowledgeDoc.find(query)
      .select("-chunks.embedding")
      .sort({ updatedAt: -1 })
      .lean();
    return res.json({ message: "ok", data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/docs/by-id/:id", async (req, res) => {
  try {
    const data = await HubKnowledgeDoc.findById(req.params.id)
      .select("-chunks.embedding")
      .lean();
    if (!data) return res.status(404).json({ message: "not found" });
    return res.json({ message: "ok", data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/docs/:slug", async (req, res) => {
  try {
    await ensureSeed();
    const data = await HubKnowledgeDoc.findOne({ slug: req.params.slug })
      .select("-chunks.embedding")
      .lean();
    if (!data) return res.status(404).json({ message: "not found" });
    return res.json({ message: "ok", data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.post("/docs/import", ...writeGate, importDocument);
router.post("/docs/import-pdf", ...writeGate, importDocument);

router.post("/docs", ...writeGate, async (req, res) => {
  try {
    const body = { ...(req.body || {}) };
    if (body.appId) body.tags = [String(body.appId).trim()];
    else body.tags = Array.isArray(body.tags) ? body.tags : [];
    if (body.visibility !== "public" && body.visibility !== "internal") {
      body.visibility = body.docType === "howto" ? "public" : "internal";
    }
    const { warnings } = assertKnowledgeDoc(body);
    const titleKey = String(body.title || "").trim();
    const sameTitle = titleKey
      ? await HubKnowledgeDoc.find({
          title: { $regex: `^${escapeRegex(titleKey)}$`, $options: "i" },
        })
          .select("_id slug title")
          .lean()
      : [];
    if (sameTitle.length > 1) {
      return res.status(409).json({
        message:
          "Beberapa knowledge memakai judul ini. Buka yang lama lalu Simpan, atau ganti judul. Jangan dobel — AI bisa baca dua fakta berlawanan.",
      });
    }
    if (sameTitle.length === 1) {
      const current = await HubKnowledgeDoc.findById(sameTitle[0]._id).lean();
      const merged = { ...current, ...body, slug: current.slug };
      const indexed = await indexFieldsBestEffort(merged);
      if (indexed.indexError) {
        warnings.push(
          `Knowledge tersimpan. Indeks AI belum siap (${indexed.indexError}). Akan dicoba ulang.`,
        );
        scheduleKnowledgeReindex();
      }
      delete indexed.indexError;
      Object.assign(body, indexed);
      delete body._id;
      delete body.__v;
      const updated = await HubKnowledgeDoc.findByIdAndUpdate(current._id, body, {
        new: true,
        runValidators: true,
      });
      return res.json({
        message: "updated",
        replaced: true,
        data: withoutEmbeddings(updated),
        warnings,
      });
    }
    if (!body.slug) {
      body.slug = `${body.docType}-${slugify(body.title)}-${Date.now().toString(36)}`;
    }
    const indexed = await indexFieldsBestEffort(body);
    if (indexed.indexError) {
      warnings.push(
        `Knowledge tersimpan. Indeks AI belum siap (${indexed.indexError}). Akan dicoba ulang.`,
      );
      scheduleKnowledgeReindex();
    }
    delete indexed.indexError;
    Object.assign(body, indexed);
    const created = await HubKnowledgeDoc.create(body);
    return res.status(201).json({
      message: "created",
      data: withoutEmbeddings(created),
      warnings,
    });
  } catch (error) {
    if (error instanceof KnowledgeValidateError) {
      return res.status(error.status || 400).json({ message: error.message });
    }
    return res.status(error.status || 500).json({ message: error.message });
  }
});

router.put("/docs/:id", ...writeGate, async (req, res) => {
  try {
    const body = { ...(req.body || {}) };
    delete body._id;
    delete body.__v;
    delete body.chunks;
    delete body.hasEmbeddings;
    delete body.embeddingModel;
    if (body.appId) body.tags = [String(body.appId).trim()];
    else if (body.tags && !Array.isArray(body.tags)) body.tags = [];
    const current = await HubKnowledgeDoc.findById(req.params.id).lean();
    if (!current) return res.status(404).json({ message: "not found" });
    const merged = { ...current, ...body };
    const { warnings } = assertKnowledgeDoc(merged);
    const indexed = await indexFieldsBestEffort(merged);
    if (indexed.indexError) {
      warnings.push(
        `Knowledge tersimpan. Indeks AI belum siap (${indexed.indexError}). Akan dicoba ulang.`,
      );
      scheduleKnowledgeReindex();
    }
    delete indexed.indexError;
    Object.assign(body, indexed);
    const updated = await HubKnowledgeDoc.findByIdAndUpdate(req.params.id, body, {
      new: true,
      runValidators: true,
    });
    if (!updated) return res.status(404).json({ message: "not found" });
    return res.json({ message: "updated", data: withoutEmbeddings(updated), warnings });
  } catch (error) {
    if (error instanceof KnowledgeValidateError) {
      return res.status(error.status || 400).json({ message: error.message });
    }
    return res.status(error.status || 500).json({ message: error.message });
  }
});

router.delete("/docs/:id", ...writeGate, async (req, res) => {
  try {
    const deleted = await HubKnowledgeDoc.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "not found" });
    await removeKnowledgeVectors(deleted.slug);
    return res.json({ message: "deleted" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/rag/search", async (req, res) => {
  try {
    await ensureSeed();
    const q = String(req.query.q || "").trim();
    const limit = Math.min(parseInt(req.query.limit, 10) || 8, 30);
    if (!q) return res.status(400).json({ message: "q wajib" });
    const visibility = String(req.query.visibility || "");
    const result = await retrieveKnowledge({
      q,
      top_k: limit,
      visibility: visibility === "public" || visibility === "internal" ? visibility : undefined,
    });
    return res.json({
      message: "ok",
      query: q,
      mode: result.mode,
      data: result.data,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
