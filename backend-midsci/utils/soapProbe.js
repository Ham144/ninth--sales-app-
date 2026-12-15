import { getItemDimensionXML } from "../xml.js";
import {
  SOAP_CATALOG_BY_ID,
  SOAP_WSNAV_CREDENTIAL_KEY,
} from "./soapCatalog.js";
import {
  buildCreateCashRcptJournalXml,
  buildGetInventoryByLocationMultipleXml,
  buildGetSalesShipmentLinesXml,
  buildSalesOrderAutoPostingShipByTypeXml,
  buildSalesOrderAutoPostingShipXml,
  buildWsPostInvoiceSOXml,
  buildWsUndoShipmentXml,
  defaultSoapAction,
} from "./navSoapXml.js";
import { mapCashPayload, mapShipByTypePayload, mapShipPayload } from "./wsnavClient.js";
import { ntlmExchange } from "./soap-util.js";

const MAX_XML = 20000;

const escapeXml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

/**
 * Read-only probes. SOAP_TRANSACTION is a writer (SalesMobileInsert), so the
 * tester only GETs the endpoint and never posts an order.
 */
export const SOAP_PROBES = {
  SOAP_PRODUCT: { mode: "readMultiple" },
  SOAP_PRODUCT_RIL: { mode: "readMultiple" },
  SOAP_CUSTOMER: { mode: "readMultiple" },
  SOAP_PEMBAYARANTERTUNDA: {
    mode: "readMultiple",
    filterField: "Customer_No",
    param: "customerNo",
  },
  SOAP_CHECKSTATUSNAV: {
    mode: "readMultiple",
    filterField: "No",
    param: "documentNo",
    paramRequired: true,
  },
  SOAP_STOCK: { mode: "inventory", operation: "GetInventoryByLocation" },
  SOAP_INVENTORY: { mode: "inventory", operation: "GetInventoryOnlyByLocation" },
  SOAP_ITEM_DIMENSION: { mode: "itemDimension" },
  SOAP_TRANSACTION: { mode: "get" },
  SOAP_SHIP: { mode: "ship" },
  SOAP_SHIP_BY_TYPE: { mode: "shipByType" },
  SOAP_POST_INVOICE: { mode: "postInvoice" },
  SOAP_CASH_RCPT: { mode: "cashRcpt" },
  SOAP_UNDO_SHIPMENT: { mode: "undoShipment" },
  SOAP_SHIPMENT_LINES: { mode: "shipmentLines" },
  SOAP_INVENTORY_MULTI: { mode: "inventoryMulti" },
};

const credentialPrefix = (service, overrideKey) => {
  const base = SOAP_CATALOG_BY_ID[service]?.credentialKey || service;
  if (overrideKey === "SOAP_WSNAV_BEZTRO" && base === SOAP_WSNAV_CREDENTIAL_KEY) {
    return "SOAP_WSNAV_BEZTRO";
  }
  return base;
};

const clip = (text) => {
  const raw = String(text ?? "");
  if (raw.length <= MAX_XML) return { xml: raw, truncated: false };
  return { xml: `${raw.slice(0, MAX_XML)}\n… dipotong`, truncated: true };
};

const readMultipleXml = ({ xmlns, field = "", criteria = "*", setSize = "1" }) =>
  `<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/">
    <Body>
        <ReadMultiple xmlns="${escapeXml(xmlns)}">
            <filter>
                <Field>${escapeXml(field)}</Field>
                <Criteria>${escapeXml(criteria)}</Criteria>
            </filter>
            <bookmarkKey></bookmarkKey>
            <setSize>${escapeXml(setSize)}</setSize>
        </ReadMultiple>
    </Body>
</Envelope>`;

const inventoryXml = ({ operation, itemNo, locationCode }) =>
  `<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/">
    <Body>
        <${operation} xmlns="urn:microsoft-dynamics-schemas/codeunit/WSNav">
            <itemNo>${escapeXml(itemNo)}</itemNo>
            <locationCode>${escapeXml(locationCode)}</locationCode>
            <inventory>0</inventory>
        </${operation}>
    </Body>
</Envelope>`;

const pick = (override, stored) => {
  const value = String(override ?? "").trim();
  if (value) return value;
  return String(stored ?? "").trim();
};

export async function runSoapProbe(org, body = {}) {
  const service = String(body.service || "").trim();
  const probe = SOAP_PROBES[service];
  if (!probe) {
    const error = new Error("Layanan SOAP tidak dikenal");
    error.status = 400;
    throw error;
  }

  const cred = credentialPrefix(service, body.credentialKey);
  const catalog = SOAP_CATALOG_BY_ID[service];
  const url = pick(body.url, org?.[`${cred}_URL`]);
  const username = pick(body.username, org?.[`${cred}_USERNAME`]);
  const password = pick(body.password, org?.[`${cred}_PASSWORD`]);
  const derivedAction =
    catalog?.credentialKey === SOAP_WSNAV_CREDENTIAL_KEY && catalog?.navOp
      ? defaultSoapAction(catalog.navOp)
      : "";
  const soapAction = pick(body.soapAction, org?.[`${cred}_SOAPACTION`] || derivedAction);
  const xmlns = pick(body.xmlns, org?.[`${cred}_XMLNS`]);

  const missing = [];
  if (!url) missing.push(`${cred}_URL`);
  if (!username) missing.push(`${cred}_USERNAME`);
  if (!password) missing.push(`${cred}_PASSWORD`);
  if (probe.mode !== "get" && !soapAction) missing.push(`${cred}_SOAPACTION`);
  if (
    (probe.mode === "readMultiple" || probe.mode === "itemDimension") &&
    !xmlns
  ) {
    missing.push(`${cred}_XMLNS`);
  }
  if (missing.length) {
    const error = new Error(`Konfigurasi belum lengkap: ${missing.join(", ")}`);
    error.status = 400;
    throw error;
  }

  let requestXml = "";
  let note = "ReadMultiple setSize 1. Tidak menulis data ke NAV.";

  if (probe.mode === "readMultiple") {
    const criteria = probe.param
      ? pick(body[probe.param], probe.paramRequired ? "" : "*")
      : "*";
    if (probe.paramRequired && !criteria) {
      const error = new Error(`Isi ${probe.param} untuk uji ${service}`);
      error.status = 400;
      throw error;
    }
    requestXml = readMultipleXml({
      xmlns,
      field: probe.filterField || "",
      criteria: criteria || "*",
      setSize: "1",
    });
  } else if (probe.mode === "inventory") {
    const itemNo = String(body.itemNo || "").trim();
    const locationCode = String(body.locationCode || "").trim();
    if (!itemNo || !locationCode) {
      const error = new Error("Isi itemNo dan locationCode untuk uji stok");
      error.status = 400;
      throw error;
    }
    requestXml = inventoryXml({
      operation: probe.operation,
      itemNo,
      locationCode,
    });
    note = `${probe.operation}. Tidak mengubah stok.`;
  } else if (probe.mode === "itemDimension") {
    const itemNo = String(body.itemNo || "").trim();
    if (!itemNo) {
      const error = new Error("Isi itemNo untuk uji item dimension");
      error.status = 400;
      throw error;
    }
    requestXml = getItemDimensionXML(escapeXml(itemNo), escapeXml(xmlns));
    note = "GetItemDimension. Tidak mengubah data item.";
  } else if (probe.mode === "shipmentLines") {
    const shipmentNo = String(body.shipmentNo || body.documentNo || "").trim();
    if (!shipmentNo) {
      const error = new Error(
        "Isi shipmentNo (No. Sales Shipment SS/…) untuk uji SOAP_SHIPMENT_LINES",
      );
      error.status = 400;
      throw error;
    }
    requestXml = buildGetSalesShipmentLinesXml({ codDocNumber: shipmentNo });
    note =
      "GetSalesShipmentLines. Baca baris shipment; tidak memanggil WsUndoShipment.";
  } else if (probe.mode === "inventoryMulti") {
    const locationCode = String(body.locationCode || "").trim();
    const items = String(body.itemNo || "")
      .split(/[,\s]+/)
      .map((itemNo) => itemNo.trim())
      .filter(Boolean)
      .map((itemNo) => ({ itemNo, locationCode, quantity: 0 }));
    if (!items.length || !locationCode) {
      const error = new Error(
        "Isi itemNo (satu atau lebih, pisah koma) dan locationCode untuk uji SOAP_INVENTORY_MULTI",
      );
      error.status = 400;
      throw error;
    }
    requestXml = buildGetInventoryByLocationMultipleXml({
      items,
      locationCode,
    });
    note = "GetInventoryByLocationMultiple. Tidak mengubah stok.";
  } else if (probe.mode === "ship") {
    let payload = body;
    if (typeof body.payloadJson === "string" && body.payloadJson.trim()) {
      try {
        payload = JSON.parse(body.payloadJson);
      } catch {
        const error = new Error("payloadJson tidak valid untuk SOAP_SHIP");
        error.status = 400;
        throw error;
      }
    }
    requestXml = buildSalesOrderAutoPostingShipXml(mapShipPayload(payload));
    note = "SalesOrderAutoPostingShip — mengirim SOAP POST ke NAV.";
  } else if (probe.mode === "shipByType") {
    let payload = body;
    if (typeof body.payloadJson === "string" && body.payloadJson.trim()) {
      try {
        payload = JSON.parse(body.payloadJson);
      } catch {
        const error = new Error("payloadJson tidak valid untuk SOAP_SHIP_BY_TYPE");
        error.status = 400;
        throw error;
      }
    }
    requestXml = buildSalesOrderAutoPostingShipByTypeXml(mapShipByTypePayload(payload));
    note = "SalesOrderAutoPostingShipByType — mengirim SOAP POST ke NAV (x50038).";
  } else if (probe.mode === "postInvoice") {
    const docNo = String(body.docNo || body.documentNo || "").trim();
    if (!docNo) {
      const error = new Error("Isi docNo (No. Sales Order SO/…) untuk uji SOAP_POST_INVOICE");
      error.status = 400;
      throw error;
    }
    requestXml = buildWsPostInvoiceSOXml({ docNo });
    note = "WsPostInvoiceSO — mengirim SOAP POST ke NAV.";
  } else if (probe.mode === "cashRcpt") {
    let payload = body;
    if (typeof body.payloadJson === "string" && body.payloadJson.trim()) {
      try {
        payload = JSON.parse(body.payloadJson);
      } catch {
        const error = new Error("payloadJson tidak valid untuk SOAP_CASH_RCPT");
        error.status = 400;
        throw error;
      }
    }
    requestXml = buildCreateCashRcptJournalXml(mapCashPayload(payload));
    note = "CreateCashRcptJournal — mengirim SOAP POST ke NAV.";
  } else if (probe.mode === "undoShipment") {
    const docNo = String(body.docNo || body.shipmentNo || body.documentNo || "").trim();
    const lineNo = Number(body.lineNo);
    if (!docNo || !Number.isFinite(lineNo) || lineNo <= 0) {
      const error = new Error("Isi docNo (SS/…) dan lineNo (> 0) untuk uji SOAP_UNDO_SHIPMENT");
      error.status = 400;
      throw error;
    }
    requestXml = buildWsUndoShipmentXml({ docNo, lineNo });
    note = "WsUndoShipment — mengirim SOAP POST ke NAV.";
  } else {
    note =
      "GET endpoint saja. Operasi ini menulis ke NAV (sales order), jadi tester tidak mengirim SOAP body.";
  }

  const response = await ntlmExchange({
    method: probe.mode === "get" ? "get" : "post",
    url,
    username,
    password,
    xml: requestXml,
    SOAPAction: soapAction,
  });

  const clipped = clip(response.body);
  const fault = /<(?:\w+:)?Fault[\s>]/i.test(response.body || "");
  const httpOk =
    Number(response.statusCode) >= 200 && Number(response.statusCode) < 300;

  return {
    service,
    ok: httpOk && !fault && Boolean(String(response.body || "").trim()),
    statusCode: response.statusCode,
    fault,
    truncated: clipped.truncated,
    note,
    requestXml: requestXml ? clip(requestXml).xml : "",
    xml: clipped.xml,
  };
}
