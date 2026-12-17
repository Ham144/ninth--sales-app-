import Customer from "../../models/Customer.model.js";
import SalesOrder from "../../models/SalesOrder.model.js";
import Organization from "../../models/Organization.model.js";
import escapeRegex from "../../utils/excapeRegexInject.js";
import { readSalesOrderNavStatus } from "../../utils/salesOrderNavStatus.js";

export function salesOrderLookup(text) {
  const source = String(text || "");
  const csi = source.match(/\bCSI-\d{4}-\d{3,}\b/i);
  const so = source.match(/\bSO\/[A-Z0-9][A-Z0-9./_-]{4,}/i);
  const query = csi ? csi[0].toUpperCase() : so ? so[0] : "";
  if (!query) return null;
  const liveStatus = /^SO\//i.test(query) || /\b(status|nav|kondisi|kirim|picking|resi)\b/i.test(source);
  return { query, liveStatus };
}

function orderDay(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

async function findHubOrders({ searchKey, customerId }) {
  const clauses = [];
  if (customerId) clauses.push({ customer: customerId });
  const key = String(searchKey || "").trim();
  if (key) {
    const escaped = escapeRegex(key);
    const customers = await Customer.find({
      $or: [{ Name: { $regex: escaped, $options: "i" } }, { No: { $regex: escaped, $options: "i" } }],
    })
      .select("_id")
      .limit(20)
      .lean();
    const orConditions = [
      { DocumentNo: { $regex: escaped, $options: "i" } },
      { SalespersonCode: { $regex: escaped, $options: "i" } },
      { ExtDoc: { $regex: escaped, $options: "i" } },
      { SellToCustNo: { $regex: escaped, $options: "i" } },
      { return_value: { $regex: escaped, $options: "i" } },
    ];
    if (customers.length) orConditions.push({ customer: { $in: customers.map((row) => row._id) } });
    clauses.push({ $or: orConditions });
  }
  const filter = clauses.length <= 1 ? clauses[0] || {} : { $and: clauses };
  const total = await SalesOrder.countDocuments(filter);
  const rows = await SalesOrder.find(filter)
    .select(
      "DocumentNo return_value status OrderDate LocationCode RequestDeliveryDate SalesLineTotal ExtDoc Keterangan SalespersonCode appSource SalesLine",
    )
    .populate("customer", "Name No")
    .sort({ createdAt: -1 })
    .limit(key ? 8 : 5)
    .lean();
  const includeLines = Boolean(key) && rows.length <= 2;
  return {
    data: rows.map((row) => ({
      DocumentNo: row.DocumentNo,
      return_value: row.return_value,
      status: row.status,
      OrderDate: orderDay(row.OrderDate),
      LocationCode: row.LocationCode,
      RequestDeliveryDate: orderDay(row.RequestDeliveryDate),
      SalesLineTotal: row.SalesLineTotal,
      ExtDoc: row.ExtDoc || null,
      Keterangan: row.Keterangan || null,
      SalespersonCode: row.SalespersonCode || null,
      appSource: row.appSource || null,
      customerNo: row.customer?.No || null,
      customerName: row.customer?.Name || null,
      ...(includeLines
        ? {
            SalesLine: (row.SalesLine || []).slice(0, 12).map((line) => ({
              LineNo: line.LineNo,
              ItemNo: line.ItemNo,
              Qty: line.Qty,
              UnitPrice: line.UnitPrice,
              LineDiscountAmount: line.LineDiscountAmount,
              PromoCode: line.PromoCode || null,
            })),
          }
        : {}),
    })),
    total,
    returned: rows.length,
    note: "Order yang tersimpan di hub. Bukan resi live NAV.",
  };
}

export function finalizeSalesOrdersResult(
  hub,
  { liveStatus = false, searchKey = "", resolvedReturnValue = null, nav } = {},
) {
  const searched = String(searchKey || "").trim();
  const rows = Array.isArray(hub?.data) ? hub.data : [];
  const found = rows.length > 0;
  const base = {
    ...hub,
    searched: searched || null,
    found,
  };
  if (!found) {
    base.message = searched
      ? `Tidak ada sales order MIDCSI dengan nomor ${searched}.`
      : "Tidak ada sales order MIDCSI yang cocok.";
    base.note =
      "MIDCSI hanya berisi order yang pernah disimpan di sistem ini. Jangan menyimpulkan dokumen itu ada di NAV. Jangan menyamakan dengan invoice lama yang hanya berakhiran angka sama. Status NAV live hanya untuk return_value berbentuk SO/.";
  }
  if (!liveStatus) return base;
  if (nav) return { ...base, resolvedReturnValue: resolvedReturnValue || null, nav };
  if (!found && !/^SO\//i.test(searched)) {
    return {
      ...base,
      nav: {
        checked: false,
        reason:
          "Nomor ini bukan return_value SO/ dan tidak ketemu di hub, jadi status NAV live tidak dicek.",
      },
    };
  }
  return {
    ...base,
    resolvedReturnValue: resolvedReturnValue || null,
    nav: {
      checked: false,
      reason: found
        ? "Order ada di hub tapi belum punya return_value NAV yang bisa dicek."
        : "return_value belum bisa dicek.",
    },
  };
}

export const orderExecutors = {
    async sales_orders(args) {

      const customerNo = String(args.customerNo || "").trim();

      const searchKey = String(args.query || args.searchKey || "").trim();

      if (!customerNo && !searchKey) {

        return { error: "isi query untuk nomor order/invoice, atau customerNo untuk order terakhir satu toko" };

      }

      let customerId = null;

      let key = searchKey;

      if (customerNo) {

        const customer = await Customer.findOne({ No: customerNo }).select("_id").lean();

        if (customer) customerId = customer._id;

        else if (!key) key = customerNo;

        else return { message: "Customer tidak ditemukan", data: [] };

      }

      const hub = await findHubOrders({ searchKey: key, customerId });

      if (!args.liveStatus) return finalizeSalesOrdersResult(hub, { searchKey: key });



      const directReturnValue = /^SO\//i.test(key) ? key : "";

      const resolvedReturnValue = directReturnValue || hub.data?.[0]?.return_value || "";

      if (!resolvedReturnValue || /^pending\b/i.test(resolvedReturnValue)) {

        return finalizeSalesOrdersResult(hub, {

          liveStatus: true,

          searchKey: key,

          resolvedReturnValue: resolvedReturnValue || null,

        });

      }

      const org = await Organization.findOne({}).lean();

      try {

        const { default: redis } = await import("../../utils/redisService.js");

        const nav = await readSalesOrderNavStatus({

          returnValue: resolvedReturnValue,

          org,

          redis,

        });

        return finalizeSalesOrdersResult(hub, {

          liveStatus: true,

          searchKey: key,

          resolvedReturnValue,

          nav,

        });

      } catch (error) {

        return finalizeSalesOrdersResult(hub, {

          liveStatus: true,

          searchKey: key,

          resolvedReturnValue,

          nav: { data: [], error: error?.message || "Gagal membaca status NAV" },

        });

      }

    },

};
