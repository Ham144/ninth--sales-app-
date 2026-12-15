import { Router } from "express";
import { loadRequestOrganization } from "../utils/resolveRequestOrg.js";
import { publicSoapCatalog } from "../utils/soapCatalog.js";
import {
  createCashReceipt,
  getInventoryMulti,
  getShipmentLines,
  postInvoiceSalesOrder,
  shipSalesOrder,
  shipSalesOrderByType,
  undoShipmentLine,
} from "../utils/wsnavClient.js";

async function withOrg(req, res, run) {
  try {
    const { org, orgId } = await loadRequestOrganization(req);
    if (!org) {
      return res.status(404).json({ message: "Organisasi tidak ditemukan", orgId });
    }
    const data = await run(org);
    return res.json({ message: "OK", data });
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Gagal memanggil NAV WSNav",
      missingFields: error.missingFields,
    });
  }
}

export function createWsnavRouter({
  credentialPrefix = "SOAP_WSNAV_JE",
  basePath = "/api/v1/wsnav",
} = {}) {
  const router = Router();

  router.get("/", (_req, res) => {
    const ops = publicSoapCatalog().filter((row) => row.credentialKey === "SOAP_WSNAV_JE");
    return res.json({
      message: "NAV codeunit WSNav. Auth: x-api-key (full) atau JWT staff.",
      credential: `${credentialPrefix}_URL / USERNAME / PASSWORD`,
      flows: {
        normal: [
          `Step 1 (opsional sebelum ship): POST ${basePath}/inventory → cek stok banyak SKU`,
          `Step 2 (cetak bill / ship): POST ${basePath}/ship → dapat SO/… dan Sales Shipment SS/…`,
          `Step 3 (bayar part 1 - post invoice): POST ${basePath}/post-invoice (docNo = SO/…) → dapat SI/…`,
          `Step 4 (bayar part 2 - jurnal kas): POST ${basePath}/cash-receipt (SO/… + SI/… + amount + PostingDate DD-MM-YYYY) → transaksi lunas`,
        ],
        void: [
          `Void step 1: POST ${basePath}/shipment-lines (shipmentNo = SS/… dari step 2, bukan SO)`,
          `Void step 2: POST ${basePath}/undo-shipment (per baris aktif: docNo SS/… + lineNo)`,
        ],
      },
      operations: ops,
    });
  });

  router.post("/ship", (req, res) =>
    withOrg(req, res, (org) => shipSalesOrder({ org, body: req.body || {}, credentialPrefix })),
  );

  router.post("/ship-by-type", (req, res) =>
    withOrg(req, res, (org) =>
      shipSalesOrderByType({ org, body: req.body || {}, credentialPrefix }),
    ),
  );

  router.post("/post-invoice", (req, res) =>
    withOrg(req, res, (org) =>
      postInvoiceSalesOrder({ org, body: req.body || {}, credentialPrefix }),
    ),
  );

  router.post("/cash-receipt", (req, res) =>
    withOrg(req, res, (org) =>
      createCashReceipt({ org, body: req.body || {}, credentialPrefix }),
    ),
  );

  router.post("/inventory", (req, res) =>
    withOrg(req, res, (org) =>
      getInventoryMulti({ org, body: req.body || {}, credentialPrefix }),
    ),
  );

  router.post("/shipment-lines", (req, res) =>
    withOrg(req, res, (org) =>
      getShipmentLines({
        org,
        shipmentNo: req.body?.shipmentNo || req.body?.codDocNumber,
        credentialPrefix,
      }),
    ),
  );

  router.post("/undo-shipment", (req, res) =>
    withOrg(req, res, (org) =>
      undoShipmentLine({ org, body: req.body || {}, credentialPrefix }),
    ),
  );

  return router;
}

export default createWsnavRouter();
