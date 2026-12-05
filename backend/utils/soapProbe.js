import { getItemDimensionXML } from "../xml.js";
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

  const url = pick(body.url, org?.[`${service}_URL`]);
  const username = pick(body.username, org?.[`${service}_USERNAME`]);
  const password = pick(body.password, org?.[`${service}_PASSWORD`]);
  const soapAction = pick(body.soapAction, org?.[`${service}_SOAPACTION`]);
  const xmlns = pick(body.xmlns, org?.[`${service}_XMLNS`]);

  const missing = [];
  if (!url) missing.push(`${service}_URL`);
  if (!username) missing.push(`${service}_USERNAME`);
  if (!password) missing.push(`${service}_PASSWORD`);
  if (probe.mode !== "get" && !soapAction) missing.push(`${service}_SOAPACTION`);
  if (
    (probe.mode === "readMultiple" || probe.mode === "itemDimension") &&
    !xmlns
  ) {
    missing.push(`${service}_XMLNS`);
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
  } else {
    note =
      "GET endpoint saja. SOAP_TRANSACTION menulis sales order, jadi tester tidak mengirim SalesMobileInsert.";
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
