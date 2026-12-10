import xml2js from "xml2js";
import { getItemDimensionXML } from "../xml.js";
import { fetchData } from "./soap-util.js";
import { extractNavErrorText } from "./navError.js";
import {
  getMissingConfigFields,
  SOAP_ITEM_DIMENSION_CONFIG_FIELDS,
} from "./orgConfigFields.js";

const escapeXml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

function unwrap(node) {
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
}

export function parseItemDimensionBody(parsed) {
  const fault = parsed?.Envelope?.Body?.Fault;
  if (fault) {
    // xml2js sering beri faultstring sebagai { _: "...", $: { "xml:lang": "en" } }
    // — new Error(object) jadi message "[object Object]".
    const faultText =
      extractNavErrorText(fault) ||
      extractNavErrorText(fault?.faultstring) ||
      "SOAP Fault tanpa pesan";
    const error = new Error(faultText);
    error.status = 502;
    error.code =
      extractNavErrorText(fault?.faultcode) ||
      (typeof fault?.faultcode === "string" ? fault.faultcode : null);
    throw error;
  }
  const body = parsed?.Envelope?.Body || {};
  const result =
    body.GetItemDimension_Result ||
    body.GetItemDimensionResult ||
    body.GetItemDimension_Result1;
  if (result == null) {
    return { data: unwrap(body), note: "NAV tidak mengirim GetItemDimension_Result" };
  }
  const plain = unwrap(result);
  if (plain && typeof plain === "object" && "return_value" in plain) {
    return { data: decodeReturnValue(plain.return_value) };
  }
  return { data: decodeReturnValue(plain) };
}

export function decodeReturnValue(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (trimmed[0] !== "{" && trimmed[0] !== "[") return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

export async function readItemDimension({ itemNo, org }) {
  const no = String(itemNo || "").trim();
  if (!no) {
    const error = new Error("itemNo harus diisi");
    error.status = 400;
    throw error;
  }
  if (!org) {
    const error = new Error("Organisasi tidak ditemukan");
    error.status = 404;
    throw error;
  }
  const missingFields = getMissingConfigFields(org, SOAP_ITEM_DIMENSION_CONFIG_FIELDS);
  if (missingFields.length) {
    const error = new Error("Konfigurasi SOAP ITEM_DIMENSION tidak lengkap");
    error.status = 500;
    error.missingFields = missingFields;
    throw error;
  }

  const raw = await fetchData({
    xml: getItemDimensionXML(escapeXml(no), escapeXml(org.SOAP_ITEM_DIMENSION_XMLNS)),
    username: org.SOAP_ITEM_DIMENSION_USERNAME,
    password: org.SOAP_ITEM_DIMENSION_PASSWORD,
    url: org.SOAP_ITEM_DIMENSION_URL,
    SOAPAction: org.SOAP_ITEM_DIMENSION_SOAPACTION,
  });
  if (!raw) {
    const error = new Error("Response kosong dari NAV");
    error.status = 502;
    throw error;
  }

  let parsed;
  try {
    parsed = await xml2js.parseStringPromise(raw, {
      explicitArray: false,
      trim: true,
      tagNameProcessors: [xml2js.processors.stripPrefix],
    });
  } catch (cause) {
    const error = new Error(`Gagal parse XML response: ${cause?.message || cause}`);
    error.status = 502;
    throw error;
  }

  const parsedBody = parseItemDimensionBody(parsed);
  const data = parsedBody.data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return { itemNo: no, ...data };
  }
  return { itemNo: no, data };
}
