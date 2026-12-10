import { Router } from "express";
import { loadRequestOrganization } from "../utils/resolveRequestOrg.js";
import { readItemDimension } from "../utils/itemDimension.js";

const router = Router();

router.get("/", async (req, res) => {
  const itemNo = String(req.query.itemNo || req.query.No || "").trim();
  try {
    if (!itemNo) {
      return res.status(400).json({
        error: true,
        message: "itemNo harus diisi",
      });
    }
    const { org, orgId, source } = await loadRequestOrganization(req);
    if (!org) {
      return res.status(404).json({
        error: true,
        message: "Organisasi tidak ditemukan",
        orgId,
        source,
      });
    }
    const result = await readItemDimension({ itemNo, org });
    return res.json(result);
  } catch (error) {
    const rawMessage = error?.message;
    const message =
      typeof rawMessage === "string" && rawMessage && rawMessage !== "[object Object]"
        ? rawMessage
        : typeof rawMessage === "object" && rawMessage
          ? JSON.stringify(rawMessage)
          : "Internal server error";
    return res.status(error?.status || 500).json({
      error: true,
      message,
      missingFields: error?.missingFields,
    });
  }
});

export default router;
