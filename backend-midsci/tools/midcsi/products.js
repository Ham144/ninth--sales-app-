import Product from "../../models/product.model.js";
import Location from "../../models/Location.model.js";
import {
  normalizeProductOrganization,
  productOrganizationQuery,
} from "../../utils/productOrganization.js";
import {
  PUBLIC_PRODUCT_FIELDS,
  availabilityFromProduct,
  stockByLocation,
  toPublicProduct,
} from "../../utils/publicCatalog.js";
import { runProductQuery, productTextQuery } from "../productQuery.js";

export { productTextQuery };

function catalogClause(args) {
  if (!args.organization) return null;
  const organization = normalizeProductOrganization(args.organization);
  if (!organization) return { invalid: true };
  return productOrganizationQuery(organization);
}

function withWeb(doc) {
  const row = toPublicProduct(doc) || {};
  if (doc?.Web !== undefined && doc?.Web !== null) row.Web = doc.Web;
  return row;
}

async function findProducts(args, select, { allowCatalogQuery = true } = {}) {
  return runProductQuery(Product, args, {
    allowCatalogQuery,
    organizationClause: catalogClause(args),
    select,
  });
}

const INTERNAL_PRODUCT_SELECT = [
  ...PUBLIC_PRODUCT_FIELDS,
  "Web",
  "Inv_PRMT",
  "Inv_PLUIT",
  "Inv_MNG2",
  "Inv_BKS",
  "Inv_CKP",
  "Inv_CPDH",
  "Inv_GLD_F",
  "Inv_GLD",
  "Inv_SNTL",
  "Inv_SRNG",
  "Inv_MP",
  "Inv_OFFST",
  "Inv_PKJ",
  "Inv_prmt_OS",
  "Inv_pmrn",
  "Inv_cjrh",
  "Inv_Gab4Loc",
].join(" ");


function orgOf(args) {
  return normalizeProductOrganization(args?.organization) || "csi";
}

export const productExecutors = {
  async search_products(args) {
    const found = await findProducts(args, INTERNAL_PRODUCT_SELECT);
    if (found.error || found.message) return found;
    const stock = args.view === "stock" || found.view === "stock";
    return {
      data: stock ? found.rows.map(stockByLocation) : found.rows.map(withWeb),
      total: found.total,
      returned: found.rows.length,
      scope: found.scope,
      note: found.note,
      observedAt: new Date().toISOString(),
      message: "ok",
    };
  },

  async search_products_public(args) {
    const found = await findProducts(args, PUBLIC_PRODUCT_FIELDS.join(" "), {
      allowCatalogQuery: false,
    });
    if (found.error || found.message) return found;
    return {
      data: found.rows.map(toPublicProduct),
      total: found.total,
      returned: found.rows.length,
      scope: found.scope,
      note: found.note,
      observedAt: new Date().toISOString(),
      message: "ok",
    };
  },

  async product_detail(args) {
    const found = await findProducts({ ...args, no: args.no, limit: 4 }, INTERNAL_PRODUCT_SELECT);
    if (found.error || found.message) return found;
    if (!found.rows.length) return { message: "Produk tidak ditemukan", data: null };
    return {
      data: found.rows.map(withWeb),
      observedAt: new Date().toISOString(),
    };
  },

  async stock_by_location(args) {
    const no = String(args.no || "").trim();
    let found = await findProducts({ ...args, no, limit: 4, view: "stock" }, INTERNAL_PRODUCT_SELECT);
    if (found.error) return found;
    if (!found.rows?.length && no.length >= 3) {
      found = await findProducts(
        { organization: args.organization, searchKey: no, limit: 4, view: "stock" },
        INTERNAL_PRODUCT_SELECT,
      );
    }
    if (found.error || found.message) return found;
    if (!found.rows?.length) return { error: "Produk tidak ditemukan" };
    return {
      data: found.rows.map(stockByLocation),
      observedAt: new Date().toISOString(),
    };
  },

  async product_availability(args) {
    const organization = orgOf(args);
    const product = await Product.findOne({
      $and: [{ No: String(args.no || "") }, productOrganizationQuery(organization)],
    }).lean();
    if (!product) return { error: "Produk tidak ditemukan" };
    return { data: availabilityFromProduct(product) };
  },

  async list_locations() {
    const rows = await Location.find({}).select("name").lean();
    return {
      data: rows.map((row) => ({ name: row.name })),
      observedAt: new Date().toISOString(),
      note: "Nama lokasi di sistem. Bukan kategori dan bukan angka stok.",
    };
  },
};
