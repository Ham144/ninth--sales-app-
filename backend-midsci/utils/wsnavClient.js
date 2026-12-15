import xml2js from "xml2js";
import { ntlmExchange } from "./soap-util.js";
import { getMissingConfigFields } from "./orgConfigFields.js";
import {
  NAV_SOAP_OPERATIONS,
  buildCreateCashRcptJournalXml,
  buildGetInventoryByLocationMultipleXml,
  buildGetSalesShipmentLinesXml,
  buildSalesOrderAutoPostingShipByTypeXml,
  buildSalesOrderAutoPostingShipXml,
  buildWsPostInvoiceSOXml,
  buildWsUndoShipmentXml,
  defaultSoapAction,
  formatNavCashRcptPostingDate,
  formatNavOrderDate,
  toNavDocumentNo,
} from "./navSoapXml.js";

export const SOAP_WSNAV_CONFIG_FIELDS = [
  "SOAP_WSNAV_JE_URL",
  "SOAP_WSNAV_JE_USERNAME",
  "SOAP_WSNAV_JE_PASSWORD",
];

const asList = (value) => {
  if (value == null || value === "") return [];
  return Array.isArray(value) ? value : [value];
};

const unwrap = (node) => {
  if (node == null) return node;
  if (typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(unwrap);
  if (Object.keys(node).length === 1 && node._ != null) return node._;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$") continue;
    out[key] = unwrap(value);
  }
  return out;
};

const collectTag = (node, tag, out = []) => {
  if (node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collectTag(item, tag, out);
    return out;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === tag) {
      for (const item of asList(value)) out.push(unwrap(item));
    } else {
      collectTag(value, tag, out);
    }
  }
  return out;
};

const findReturnValue = (node) => {
  if (node == null || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findReturnValue(item);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if ("return_value" in node) return unwrap(node.return_value);
  for (const value of Object.values(node)) {
    const found = findReturnValue(value);
    if (found !== undefined) return found;
  }
  return undefined;
};

export function parseWsnavBody(parsed) {
  const fault = parsed?.Envelope?.Body?.Fault;
  if (fault) {
    const rawMsg = fault?.faultstring?._ ?? unwrap(fault?.faultstring);
    const msg =
      typeof rawMsg === "string"
        ? rawMsg
        : rawMsg != null
          ? JSON.stringify(rawMsg)
          : "SOAP Fault tanpa pesan";
    const error = new Error(msg);
    error.status = 502;
    error.code = fault?.faultcode?._ ?? unwrap(fault?.faultcode) ?? null;
    throw error;
  }
  const body = parsed?.Envelope?.Body || {};
  return {
    returnValue: findReturnValue(body),
    shipmentLines: collectTag(body, "SalesShipmentLines"),
    inventory: collectTag(body, "InventoryPerLocation"),
  };
}

export function activeShipmentLines(lines = []) {
  const rows = lines.map((line) => ({
    ...line,
    qty: Number(line.Qty ?? line.qty ?? 0),
    lineNo: line.LineNo ?? line.lineNo,
    itemNo: line.No ?? line.itemNo,
    documentNo: line.DocumentNo ?? line.documentNo,
  }));
  const negatives = new Set(
    rows
      .filter((line) => line.qty < 0)
      .map((line) => `${line.documentNo}:${line.itemNo}`),
  );
  return rows.filter(
    (line) => line.qty > 0 && !negatives.has(`${line.documentNo}:${line.itemNo}`),
  );
}

async function parseRawXml(raw) {
  return xml2js.parseStringPromise(raw, {
    explicitArray: false,
    trim: true,
    tagNameProcessors: [xml2js.processors.stripPrefix],
  });
}

export async function callWsnav({ org, operationKey, xml, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const fields = [
    `${credentialPrefix}_URL`,
    `${credentialPrefix}_USERNAME`,
    `${credentialPrefix}_PASSWORD`,
  ];
  const missing = getMissingConfigFields(org, fields);
  if (missing.length) {
    const error = new Error(
      `${credentialPrefix} belum diisi (URL / USERNAME / PASSWORD) di Konfigurasi`,
    );
    error.status = 400;
    error.missingFields = missing;
    throw error;
  }
  const { statusCode, body: raw } = await ntlmExchange({
    method: "post",
    xml,
    username: org[`${credentialPrefix}_USERNAME`],
    password: org[`${credentialPrefix}_PASSWORD`],
    url: org[`${credentialPrefix}_URL`],
    SOAPAction: defaultSoapAction(operationKey),
    timeoutMs: 30000,
  });
  if (!raw) {
    const hint =
      statusCode === 401
        ? ` — cek ${credentialPrefix}_USERNAME / ${credentialPrefix}_PASSWORD`
        : statusCode === 404
          ? ` — cek ${credentialPrefix}_URL`
          : "";
    const error = new Error(
      `Response kosong dari NAV (HTTP ${statusCode ?? "unknown"}${hint})`,
    );
    error.status = 502;
    error.navStatusCode = statusCode;
    throw error;
  }
  let parsed;
  try {
    parsed = await parseRawXml(raw);
  } catch (cause) {
    const error = new Error(`Gagal parse XML NAV: ${cause?.message || cause}`);
    error.status = 502;
    throw error;
  }
  const data = parseWsnavBody(parsed);
  return { operationKey, ...data };
}

export function mapShipPayload(body = {}) {
  const headerIn = body.header || body;
  const linesIn = Array.isArray(body.lines) ? body.lines : [];
  const sellToCustNo = String(headerIn.sellToCustNo || "").trim();
  const noSeries = String(headerIn.noSeries || "").trim();
  const locationCode = String(headerIn.locationCode || "").trim();
  if (!sellToCustNo || !noSeries || !locationCode) {
    const error = new Error("Wajib: sellToCustNo, noSeries, locationCode");
    error.status = 400;
    throw error;
  }
  if (!linesIn.length) {
    const error = new Error("lines tidak boleh kosong");
    error.status = 400;
    throw error;
  }
  const kodeInvoice = toNavDocumentNo(
    headerIn.kodeInvoice || headerIn.extDoc || headerIn.documentNo,
  );
  const documentNo = toNavDocumentNo(headerIn.documentNo || kodeInvoice);
  const header = {
    documentNo,
    sellToCustNo,
    shiptToCode: headerIn.shiptToCode || "",
    orderDate: formatNavOrderDate(headerIn.orderDate || headerIn.createdAt),
    locationCode,
    dim1: headerIn.dim1 || "",
    customerPriceGrp: headerIn.customerPriceGrp || "",
    salespersonCode: headerIn.salespersonCode || headerIn.spg || "",
    sellToContact: headerIn.sellToContact || "",
    noSeries,
    kodeInvoice,
  };
  const lines = linesIn.map((line, index) => {
    const qty = Number(line.qty ?? line.Qty ?? 0);
    const totalRp = Number(line.totalRp ?? 0);
    const unitPrice =
      line.unitPrice ??
      line.RpHargaDasar ??
      (qty ? totalRp / qty : 0);
    return {
      documentNo,
      lineNo: line.lineNo ?? (index + 1) * 1000,
      itemNo: line.itemNo || line.sku || line.No,
      qty,
      unitPrice,
      lineDiscountAmount: line.lineDiscountAmount ?? 0,
      promoCode: line.promoCode || "",
      uom: line.uom || line.UoM || "",
      catatan: line.catatan || "",
    };
  });
  return { header, lines };
}

export function mapCashPayload(body = {}) {
  const batchName = String(body.batchName || "").trim();
  const customerNo = String(body.customerNo || body.sellToCustNo || "").trim();
  const documentNo = toNavDocumentNo(body.documentNo);
  const invoiceNo = String(body.invoiceNo || "").trim();
  const balAccountNo = String(body.balAccountNo || "").trim();
  if (!batchName || !customerNo || !documentNo || !invoiceNo || !balAccountNo) {
    const error = new Error(
      "Wajib: batchName, customerNo, documentNo, invoiceNo, balAccountNo",
    );
    error.status = 400;
    throw error;
  }
  const amount = Number(body.invoiceAmount ?? body.total);
  if (!Number.isFinite(amount)) {
    const error = new Error("invoiceAmount wajib angka");
    error.status = 400;
    throw error;
  }
  return {
    batchName,
    postingDate: formatNavCashRcptPostingDate(body.postingDate || body.tanggalBayar),
    documentNo,
    customerNo,
    customerName: body.customerName || "",
    invoiceNo,
    invoiceAmount: Math.round(amount),
    balAccountNo,
  };
}

export function mapInventoryPayload(body = {}) {
  const locationCode = String(body.locationCode || "").trim();
  const rawItems = Array.isArray(body.items)
    ? body.items
    : String(body.itemNo || "")
        .split(/[,\s]+/)
        .filter(Boolean);
  const items = rawItems
    .map((item) =>
      typeof item === "string"
        ? { itemNo: item, locationCode, quantity: 0 }
        : {
            itemNo: item.itemNo || item.sku,
            locationCode: item.locationCode || locationCode,
            quantity: item.quantity ?? 0,
          },
    )
    .filter((item) => item.itemNo);
  if (!locationCode || !items.length) {
    const error = new Error("Wajib: locationCode dan items / itemNo");
    error.status = 400;
    throw error;
  }
  return { items, locationCode };
}

export async function shipSalesOrder({ org, body, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const payload = mapShipPayload(body);
  const xml = buildSalesOrderAutoPostingShipXml(payload);
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.SALES_ORDER_AUTO_POSTING_SHIP,
    xml,
    credentialPrefix,
  });
  return { ...result, header: payload.header, lines: payload.lines };
}

/** Bus/driver only: no auto LineNo, no inventing empty header values, no required-field gate. NAV errors bubble. */
export function mapShipByTypePayload(body = {}) {
  const headerIn = body.header || body;
  const linesIn = Array.isArray(body.lines) ? body.lines : [];
  const documentNo = String(headerIn.documentNo ?? "").trim();
  const kodeInvoice = String(
    headerIn.kodeInvoice ?? headerIn.extDoc ?? "",
  ).trim();
  const header = {
    documentNo,
    sellToCustNo: String(headerIn.sellToCustNo ?? "").trim(),
    shiptToCode: String(headerIn.shiptToCode ?? ""),
    orderDate: String(headerIn.orderDate ?? ""),
    locationCode: String(headerIn.locationCode ?? ""),
    dim1: String(headerIn.dim1 ?? ""),
    customerPriceGrp: String(headerIn.customerPriceGrp ?? ""),
    salespersonCode: String(headerIn.salespersonCode ?? headerIn.spg ?? ""),
    sellToContact: String(headerIn.sellToContact ?? ""),
    noSeries: String(headerIn.noSeries ?? "").trim(),
    kodeInvoice,
  };
  const lines = linesIn.map((line) => ({
    documentNo: String(line.documentNo ?? documentNo),
    lineNo: line.lineNo ?? "",
    type: line.type ?? line.Type ?? "",
    itemNo: line.itemNo || line.sku || line.No || "",
    qty: line.qty ?? line.Qty ?? "",
    unitPrice: line.unitPrice ?? line.RpHargaDasar ?? "",
    lineDiscountAmount: line.lineDiscountAmount ?? "",
    promoCode: line.promoCode || "",
    uom: line.uom || line.UoM || "",
    catatan: line.catatan || "",
  }));
  return { header, lines };
}

export async function shipSalesOrderByType({
  org,
  body,
  credentialPrefix = "SOAP_WSNAV_JE",
}) {
  const payload = mapShipByTypePayload(body);
  const xml = buildSalesOrderAutoPostingShipByTypeXml(payload);
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.SALES_ORDER_AUTO_POSTING_SHIP_BY_TYPE,
    xml,
    credentialPrefix,
  });
  return { ...result, header: payload.header, lines: payload.lines };
}

export async function postInvoiceSalesOrder({ org, body = {}, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const docNo = String(body.docNo || body.documentNo || body.salesOrderNo || "").trim();
  if (!docNo) {
    const error = new Error("Wajib: docNo (No. Sales Order SO/… hasil dari /wsnav/ship)");
    error.status = 400;
    throw error;
  }
  const xml = buildWsPostInvoiceSOXml({ docNo });
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.WS_POST_INVOICE_SO,
    xml,
    credentialPrefix,
  });
  return { ...result, docNo };
}

export async function createCashReceipt({ org, body, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const payload = mapCashPayload(body);
  const xml = buildCreateCashRcptJournalXml(payload);
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.CREATE_CASH_RCPT_JOURNAL,
    xml,
    credentialPrefix,
  });
  return { ...result, payload };
}

export async function getInventoryMulti({ org, body, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const payload = mapInventoryPayload(body);
  const xml = buildGetInventoryByLocationMultipleXml(payload);
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.GET_INVENTORY_BY_LOCATION_MULTIPLE,
    xml,
    credentialPrefix,
  });
  return { ...result, locationCode: payload.locationCode };
}

export async function getShipmentLines({ org, shipmentNo, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const codDocNumber = String(shipmentNo || "").trim();
  if (!codDocNumber) {
    const error = new Error("shipmentNo wajib (No. Sales Shipment SS/…)");
    error.status = 400;
    throw error;
  }
  const xml = buildGetSalesShipmentLinesXml({ codDocNumber });
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.GET_SALES_SHIPMENT_LINES,
    xml,
    credentialPrefix,
  });
  const lines = result.shipmentLines;
  return {
    ...result,
    shipmentNo: codDocNumber,
    lines,
    activeLines: activeShipmentLines(lines),
  };
}

export async function undoShipmentLine({ org, body, credentialPrefix = "SOAP_WSNAV_JE" }) {
  const docNo = String(body.docNo || body.shipmentNo || "").trim();
  const lineNo = body.lineNo;
  if (!docNo || lineNo == null || lineNo === "") {
    const error = new Error("Wajib: docNo (SS/…) dan lineNo");
    error.status = 400;
    throw error;
  }
  const xml = buildWsUndoShipmentXml({ docNo, lineNo });
  const result = await callWsnav({
    org,
    operationKey: NAV_SOAP_OPERATIONS.WS_UNDO_SHIPMENT,
    xml,
    credentialPrefix,
  });
  return { ...result, docNo, lineNo };
}
