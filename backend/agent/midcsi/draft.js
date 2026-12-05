import Product from "../../models/product.model.js";
import Customer from "../../models/Customer.model.js";
import escapeRegex from "../../utils/excapeRegexInject.js";
import { productOrganizationQuery } from "../../utils/productOrganization.js";

function tomorrowIso() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function lineQuantity(line) {
  const raw = line?.qty ?? line?.Qty ?? line?.quantity ?? line?.Quantity ?? line?.jumlah ?? line?.Jumlah;
  const n = Number(String(raw ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(9999, Math.round(n));
}

export function statedQuantities(text) {
  const source = String(text || "");
  const found = [];
  const re =
    /(?:\b(?:qty|jumlah|sebanyak|ambil|minta|pesan|order(?:kan)?)\s*[:=]?\s*(\d{1,4})\b|\b(\d{1,4})\s*(?:pcs|buah|unit|btl|box|dus|pack|pak)\b)/gi;
  let match = re.exec(source);
  while (match) {
    const n = Number(match[1] || match[2]);
    if (n >= 1) found.push(n);
    match = re.exec(source);
  }
  return found;
}

export function applyStatedQuantities(args, text) {
  const lines = Array.isArray(args?.lines) ? args.lines : null;
  const stated = statedQuantities(text);
  if (!lines?.length || !stated.length) return args;
  const next = lines.map((line) => ({ ...(line || {}) }));
  if (stated.length === 1) {
    for (const line of next) {
      if (lineQuantity(line) <= 1) line.qty = stated[0];
    }
  } else if (stated.length === next.length) {
    next.forEach((line, index) => {
      line.qty = stated[index];
    });
  }
  return { ...args, lines: next };
}

function productLabel(doc) {
  return String(doc?.Description || doc?.Description_2 || doc?.No || "").trim();
}

async function proposeSalesOrderDraft(args) {
  const missing = [];
  const customerKey = String(args.customerNo || args.customer || "").trim();
  if (customerKey.length < 2) missing.push("customer");
  const rawLines = Array.isArray(args.lines) ? args.lines : [];
  if (!rawLines.length) missing.push("lines");

  let customer = null;
  let candidates = [];
  if (customerKey.length >= 2) {
    const escaped = escapeRegex(customerKey);
    const exact = await Customer.find({ No: { $regex: `^${escaped}$`, $options: "i" } })
      .select("No Name Location_Code")
      .limit(2)
      .lean();
    if (exact.length === 1) {
      customer = exact[0];
    } else {
      candidates = await Customer.find({
        $or: [{ No: { $regex: escaped, $options: "i" } }, { Name: { $regex: escaped, $options: "i" } }],
      })
        .select("No Name Location_Code")
        .limit(8)
        .lean();
      if (candidates.length === 1) customer = candidates[0];
      else if (!candidates.length) missing.push("customer");
      else missing.push("customer");
    }
  }

  const products = [];
  for (const line of rawLines) {
    const no = String(line?.no || line?.No || "").trim();
    const qty = lineQuantity(line);
    if (!no || qty < 1) {
      missing.push(no || "item");
      continue;
    }
    const found = await Product.find({
      $and: [{ No: no }, productOrganizationQuery("csi")],
    })
      .select("No Description Description_2")
      .limit(1)
      .lean();
    if (!found.length) {
      missing.push(no);
      continue;
    }
    products.push({ No: found[0].No, Name: productLabel(found[0]), qty });
  }

  const requestDeliveryDate = String(args.requestDeliveryDate || "").trim() || tomorrowIso();
  const locationCode = String(args.locationCode || customer?.Location_Code || "").trim();
  const keterangan = String(args.keterangan || "").trim();
  const ready = Boolean(customer && products.length && !missing.length);
  return {
    kind: "sales_order_draft",
    ready,
    message: ready
      ? "Draf siap. Staf menekan Kirim di kartu. Belum terkirim ke NAV."
      : "Draf belum lengkap. Jangan bilang order sudah dibuat.",
    missing: [...new Set(missing)],
    candidates: customer ? [] : candidates.map((row) => ({ No: row.No, Name: row.Name })),
    customer: customer ? { No: customer.No, Name: customer.Name, Location_Code: customer.Location_Code } : null,
    products,
    requestDeliveryDate,
    locationCode,
    keterangan,
  };
}

export const draftExecutors = {
  async propose_sales_order(args) {
    return proposeSalesOrderDraft(args);
  },
};
