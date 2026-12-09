import Customer from "../../models/Customer.model.js";
import OverDue from "../../models/OverDue.model.js";
import { runCustomerQuery } from "../customerQuery.js";

export const customerExecutors = {
  async customer_lookup(args) {
    const found = await runCustomerQuery(Customer, args, {
      select:
        "No Name City Phone_No Customer_Price_Group Salesperson_Code Balance Balance_Due Credit_Limit_LCY Blocked Location_Code",
    });
    if (found.error || found.message) return found;
    return {
      data: found.rows,
      total: found.total,
      returned: found.rows.length,
      scope: found.scope,
      note: found.note,
      observedAt: new Date().toISOString(),
    };
  },

  async overdue_lookup(args) {
    const customerNo = String(args.customerNo || "").trim();
    if (!customerNo) {
      const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 10);
      const ranked = await OverDue.aggregate([
        {
          $group: {
            _id: "$customerNo",
            remainingAmount: { $sum: "$remainingAmount" },
            documents: { $sum: 1 },
          },
        },
        { $sort: { remainingAmount: -1 } },
        { $limit: limit },
      ]);
      const nos = ranked.map((row) => String(row._id));
      const customers = await Customer.find({ No: { $in: nos } }).select("No Name City").lean();
      const byNo = new Map(customers.map((row) => [String(row.No), row]));
      return {
        data: ranked.map((row) => {
          const customer = byNo.get(String(row._id));
          return {
            customerNo: row._id,
            name: customer?.Name || null,
            city: customer?.City || null,
            remainingAmount: row.remainingAmount,
            documents: row.documents,
          };
        }),
        note: "Total sisa piutang dari dokumen overdue yang tersimpan. Bukan saldo live NAV.",
      };
    }
    const asNumber = Number(customerNo);
    const match = Number.isFinite(asNumber)
      ? { $or: [{ customerNo: asNumber }, { customerNo }] }
      : { customerNo };
    const rows = await OverDue.find(match).sort({ dueDate: 1 }).limit(20).lean();
    return {
      data: rows.map((row) => ({
        customerNo: row.customerNo,
        documentNo: row.documentNo,
        postingDate: row.postingDate,
        dueDate: row.dueDate,
        remainingAmount: row.remainingAmount,
        salespersonCode: row.salespersonCode,
        blocked: row.blocked,
      })),
      observedAt: new Date().toISOString(),
    };
  },

};
