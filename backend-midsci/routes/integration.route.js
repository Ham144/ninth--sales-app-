import { Router } from "express";
import IntegrationKeyModel from "../models/IntegrationKey.model.js";
import crypto from "crypto";
import {
  parseOrigins,
  publicChatToolNames,
  sanitizeEnabledTools,
  staffChatToolNames,
} from "../tools/connectionTools.js";
import { MIDCSI_TOOLS, PUBLIC_VISITOR_TOOLS } from "../tools/tools.js";

const router = Router();

function requireIT(req, res) {
  if (req.user?.description != "IT") {
    res.status(403).json({ message: "Only IT can create API key" });
    return false;
  }
  return true;
}

function toolCatalog() {
  const describe = (tools) => tools.map((tool) => ({ name: tool.name, description: tool.description || "" }));
  return {
    public: describe(PUBLIC_VISITOR_TOOLS),
    staff: describe(MIDCSI_TOOLS),
  };
}

router.get("/integration/catalog", async (req, res) => {
  try {
    return res.json({
      data: {
        ...toolCatalog(),
        scopes: {
          "public-catalog": publicChatToolNames(),
          full: staffChatToolNames(),
        },
      },
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }
});

router.get("/integration", async (req, res) => {
  try {
    const safeData = await IntegrationKeyModel.find().select("-apiKey -seen");
    return res.json({ message: "berhasil ambil data", data: safeData });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }
});

router.post("/integration", async (req, res) => {
  const { projectName, appSource, scope } = req.body;
  const keyScope = scope === "public-catalog" ? "public-catalog" : "full";
  try {
    if (!requireIT(req, res)) return;
    const random = crypto.randomBytes(16).toString("hex");
    const xapiKey = "CSIOPEN_" + random;
    const enabledTools = sanitizeEnabledTools(keyScope, req.body?.enabledTools);
    const allowedOrigins = parseOrigins(req.body?.allowedOrigins);

    const data = await IntegrationKeyModel.create({
      apiKey: xapiKey,
      expiredAt: new Date(Date.now() + 3 * 365 * 24 * 60 * 60 * 1000),
      status: "active",
      createdAt: new Date(),
      projectName: projectName,
      appSource: appSource,
      scope: keyScope,
      enabledTools,
      allowedOrigins,
    });

    return res.json({
      data: {
        apiKey: data.apiKey,
        expiredAt: data.expiredAt,
        projectName: data.projectName,
        appSourceTxt: data.appSource,
        scope: data.scope,
        enabledTools: data.enabledTools,
        allowedOrigins: data.allowedOrigins,
      },
    });
  } catch (error) {
    if (error.code == 11000) {
      return res.status(400).json({ message: "Project name already exist" });
    }
    return res.status(500).json({ message: "Internal server error" });
  }
});

router.patch("/integration/:id", async (req, res) => {
  const { id } = req.params;
  try {
    if (!requireIT(req, res)) return;
    const current = await IntegrationKeyModel.findById(id);
    if (!current) return res.status(404).json({ message: "Key tidak ditemukan" });
    const patch = {};
    if (Array.isArray(req.body?.enabledTools)) {
      patch.enabledTools = sanitizeEnabledTools(current.scope, req.body.enabledTools);
    }
    if (req.body?.allowedOrigins != null) {
      patch.allowedOrigins = parseOrigins(req.body.allowedOrigins);
    }
    if (req.body?.status === "active" || req.body?.status === "revoked") {
      patch.status = req.body.status;
    }
    const data = await IntegrationKeyModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).select(
      "-apiKey -seen",
    );
    return res.json({ data });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }
});

router.delete("/integration/:id", async (req, res) => {
  const { id } = req.params;
  try {
    await IntegrationKeyModel.findByIdAndDelete(id);
    return res.json({ message: "berhasil menghapus data" });
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" });
  }
});

export default router;
