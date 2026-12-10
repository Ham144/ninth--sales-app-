import { Router } from "express";
import { loadRequestOrganization } from "../utils/resolveRequestOrg.js";
import { publicSoapCatalog } from "../utils/soapCatalog.js";
import {
  createCashReceipt,
  getInventoryMulti,
  getShipmentLines,
  postInvoiceSalesOrder,
  shipSalesOrder,
  undoShipmentLine,
} from "../utils/wsnavClient.js";

const router = Router();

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

router.get("/", (_req, res) => {
  const ops = publicSoapCatalog().filter((row) => row.credentialKey === "SOAP_WSNAV");
  return res.json({
    message: "NAV codeunit WSNav. Auth: x-api-key (full) atau JWT staff.",
    credential: "SOAP_WSNAV_URL / USERNAME / PASSWORD",
    flows: {
      normal: [
        "Step 1 (opsional sebelum ship): POST /api/v1/wsnav/inventory → cek stok banyak SKU",
        "Step 2 (cetak bill / ship): POST /api/v1/wsnav/ship → dapat SO/… dan Sales Shipment SS/…",
        "Step 3 (bayar part 1 - post invoice): POST /api/v1/wsnav/post-invoice (docNo = SO/…) → dapat SI/…",
        "Step 4 (bayar part 2 - jurnal kas): POST /api/v1/wsnav/cash-receipt (SO/… + SI/… + amount + PostingDate DD-MM-YYYY) → transaksi lunas",
      ],
      void: [
        "Void step 1: POST /api/v1/wsnav/shipment-lines (shipmentNo = SS/… dari step 2, bukan SO)",
        "Void step 2: POST /api/v1/wsnav/undo-shipment (per baris aktif: docNo SS/… + lineNo)",
      ],
    },
    endpoints: [
      {
        method: "POST",
        path: "/api/v1/wsnav/ship",
        writes: true,
        body: {
          sellToCustNo: "C001",
          noSeries: "SO",
          locationCode: "OUT1",
          kodeInvoice: "INV-1",
          lines: [{ itemNo: "SKU", qty: 1, unitPrice: 1000 }],
        },
      },
      {
        method: "POST",
        path: "/api/v1/wsnav/post-invoice",
        writes: true,
        body: { docNo: "SO/26/0001" },
      },
      {
        method: "POST",
        path: "/api/v1/wsnav/cash-receipt",
        writes: true,
        body: {
          batchName: "CASH",
          customerNo: "C001",
          documentNo: "SO0001",
          invoiceNo: "SI0001",
          invoiceAmount: 15000,
          balAccountNo: "1100",
        },
      },
      {
        method: "POST",
        path: "/api/v1/wsnav/inventory",
        writes: false,
        body: { locationCode: "OUT1", items: ["SKU1", "SKU2"] },
      },
      {
        method: "POST",
        path: "/api/v1/wsnav/shipment-lines",
        writes: false,
        body: { shipmentNo: "SS/26/0001" },
      },
      {
        method: "POST",
        path: "/api/v1/wsnav/undo-shipment",
        writes: true,
        body: { docNo: "SS/26/0001", lineNo: 10000 },
      },
    ],
    operations: ops,
  });
});

router.post("/ship", (req, res) =>
  withOrg(req, res, (org) => shipSalesOrder({ org, body: req.body || {} })),
);

router.post("/post-invoice", (req, res) =>
  withOrg(req, res, (org) => postInvoiceSalesOrder({ org, body: req.body || {} })),
);

router.post("/cash-receipt", (req, res) =>
  withOrg(req, res, (org) => createCashReceipt({ org, body: req.body || {} })),
);

router.post("/inventory", (req, res) =>
  withOrg(req, res, (org) => getInventoryMulti({ org, body: req.body || {} })),
);

router.post("/shipment-lines", (req, res) =>
  withOrg(req, res, (org) =>
    getShipmentLines({
      org,
      shipmentNo: req.body?.shipmentNo || req.body?.codDocNumber,
    }),
  ),
);

router.post("/undo-shipment", (req, res) =>
  withOrg(req, res, (org) => undoShipmentLine({ org, body: req.body || {} })),
);

export default router;
