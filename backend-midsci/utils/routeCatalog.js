/** Walk Express 4 routers. FastAPI-style catalog without writing each path. */

export const STAGING_API_BASE = "http://192.168.169.12:7047";
export const PUBLIC_API_BASE = "https://s-bit2.muara.co.id/open";

function joinPath(prefix, child) {
  if (!child || child === "/") return prefix || "/";
  const left = String(prefix || "").replace(/\/$/, "");
  const right = String(child).startsWith("/") ? child : `/${child}`;
  const joined = `${left}${right}`.replace(/\/{2,}/g, "/");
  return joined || "/";
}

function mountPath(layer) {
  if (typeof layer.path === "string" && layer.path) return layer.path;
  if (layer.regexp?.fast_slash) return "";
  const source = layer.regexp?.source;
  if (!source || source === "^\\/?(?=\\/|$)") return "";
  const stripped = source
    .replace(/^\^/, "")
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, "")
    .replace(/\(\?=\\\/\|\$\)$/, "")
    .replace(/\\\//g, "/");
  if (!stripped || stripped.includes("(") || stripped.includes("[")) return "";
  return stripped.startsWith("/") ? stripped : `/${stripped}`;
}

function openApiPath(expressPath) {
  return String(expressPath).replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

function walk(stack, prefix, out) {
  if (!Array.isArray(stack)) return;
  for (const layer of stack) {
    if (layer.route) {
      const full = joinPath(prefix, layer.route.path);
      if (!full || full === "*" || full.includes("*")) continue;
      const methods = Object.keys(layer.route.methods || {})
        .filter((method) => method !== "_all")
        .map((method) => method.toUpperCase());
      const middlewares = (layer.route.stack || []).map((item) => item.name).filter(Boolean);
      for (const method of methods) {
        if (method === "HEAD") continue;
        out.push({ method, path: full, openapiPath: openApiPath(full), middlewares });
      }
      continue;
    }
    if ((layer.name === "router" || layer.name === "bound dispatch") && layer.handle?.stack) {
      walk(layer.handle.stack, joinPath(prefix, mountPath(layer)), out);
    }
  }
}

export function listExpressRoutes(app) {
  const stack = app._router?.stack || app.router?.stack || [];
  const out = [];
  walk(stack, "", out);
  const seen = new Set();
  return out.filter((row) => {
    const key = `${row.method} ${row.openapiPath}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function tagFor(path) {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "api" && parts[1] === "v1" && parts[2]) return `v1 / ${parts[2]}`;
  if (parts[0] === "api" && parts[1]) return parts[1];
  return "lain";
}

function authHint(middlewares) {
  const names = new Set(middlewares || []);
  if (names.has("publicCatalogKeyAuth")) {
    return "x-api-key (public-catalog atau full)";
  }
  if (names.has("apiKeyAuth")) return "x-api-key (full, bukan katalog publik)";
  if (names.has("authenticate")) {
    return "x-api-key (full) atau JWT staff";
  }
  if (names.has("requireIT") || names.has("authorize")) {
    return "JWT staff (IT)";
  }
  return "";
}

const WSNAV_SUFFIX_ORDER = [
  "",
  "/inventory",
  "/ship",
  "/ship-by-type",
  "/post-invoice",
  "/cash-receipt",
  "/shipment-lines",
  "/undo-shipment",
];

const BEZTRO_SHIP_EXAMPLE = {
  sellToCustNo: "113285",
  noSeries: "SO-MA",
  locationCode: "R_PRMT",
  kodeInvoice: "INV-test-0001",
  orderDate: "2026-12-10",
  salespersonCode: "APRIYANI",
  shiptToCode: "",
  dim1: "",
  customerPriceGrp: "",
  sellToContact: "",
  lines: [
    {
      itemNo: "007PUNDI",
      qty: 2,
      unitPrice: 0,
      lineDiscountAmount: 0,
      promoCode: "",
      uom: "PCS",
      catatan: "TEST",
    },
  ],
};

const BEZTRO_INVENTORY_EXAMPLE = {
  locationCode: "R_PRMT",
  items: ["HD1172/99"],
};

const BEZTRO_SHIP_BY_TYPE_EXAMPLE = {
  documentNo: "BZ-26-12-0000030",
  kodeInvoice: "BZ-26-12-0000030",
  sellToCustNo: "113285",
  noSeries: "SO-MA",
  locationCode: "R_PRMT",
  salespersonCode: "APRIYANI",
  orderDate: "2026-12-17",
  lines: [
    {
      documentNo: "BZ-26-12-0000030",
      lineNo: 1,
      type: 2,
      itemNo: "HD1172/99",
      qty: 1,
      unitPrice: 344600,
      lineDiscountAmount: 0,
      uom: "PCS",
    },
    {
      documentNo: "BZ-26-12-0000030",
      lineNo: 1000,
      type: 2,
      itemNo: "HD1172/99",
      qty: 1,
      unitPrice: 12000,
      lineDiscountAmount: 0,
      uom: "PCS",
    },
  ],
};

function wsnavRank(openapiPath) {
  const isBeztro = openapiPath.startsWith("/api/v1/wsnav-beztro");
  const suffix = openapiPath.replace(/^\/api\/v1\/wsnav(?:-(?:je|beztro))?/, "");
  const idx = WSNAV_SUFFIX_ORDER.indexOf(suffix);
  return (isBeztro ? 100 : 0) + (idx === -1 ? 99 : idx);
}

export function openapiFromApp(app, { curated, autogen } = {}) {
  const paths = {};
  const rows = listExpressRoutes(app).sort((a, b) => {
    const aWs = a.openapiPath.startsWith("/api/v1/wsnav");
    const bWs = b.openapiPath.startsWith("/api/v1/wsnav");
    if (aWs && bWs) return wsnavRank(a.openapiPath) - wsnavRank(b.openapiPath);
    return 0;
  });
  for (const row of rows) {
    if (row.path === "/api/openapi.json" || row.path === "/api/docs" || row.path === "/api/postman.json") continue;
    const pathKey = row.openapiPath;
    const methodLower = row.method.toLowerCase();
    const isJeWsnav = pathKey.startsWith("/api/v1/wsnav-je");
    const isBeztroWsnav = pathKey.startsWith("/api/v1/wsnav-beztro");
    const baseWsnavKey = isJeWsnav
      ? pathKey.replace("/api/v1/wsnav-je", "/api/v1/wsnav")
      : isBeztroWsnav
        ? pathKey.replace("/api/v1/wsnav-beztro", "/api/v1/wsnav")
        : pathKey;
    const rawCuratedOp =
      curated?.paths?.[pathKey]?.[methodLower] ||
      ((isJeWsnav || isBeztroWsnav) ? curated?.paths?.[baseWsnavKey]?.[methodLower] : undefined);
    const curatedOp =
      rawCuratedOp && (isJeWsnav || isBeztroWsnav)
        ? {
            ...rawCuratedOp,
            tags: [isBeztroWsnav ? "v1 / wsnav-beztro" : "v1 / wsnav-je"],
            summary: rawCuratedOp.summary
              ? `${rawCuratedOp.summary} [${isBeztroWsnav ? "Beztro" : "JE"}]`
              : rawCuratedOp.summary,
            ...(isBeztroWsnav &&
            pathKey === "/api/v1/wsnav-beztro/ship" &&
            rawCuratedOp.requestBody?.content?.["application/json"]
              ? {
                  requestBody: {
                    ...rawCuratedOp.requestBody,
                    content: {
                      ...rawCuratedOp.requestBody.content,
                      "application/json": {
                        ...rawCuratedOp.requestBody.content["application/json"],
                        example: BEZTRO_SHIP_EXAMPLE,
                      },
                    },
                  },
                }
              : {}),
            ...(isBeztroWsnav &&
            pathKey === "/api/v1/wsnav-beztro/ship-by-type" &&
            rawCuratedOp.requestBody?.content?.["application/json"]
              ? {
                  requestBody: {
                    ...rawCuratedOp.requestBody,
                    content: {
                      ...rawCuratedOp.requestBody.content,
                      "application/json": {
                        ...rawCuratedOp.requestBody.content["application/json"],
                        example: BEZTRO_SHIP_BY_TYPE_EXAMPLE,
                      },
                    },
                  },
                }
              : {}),
            ...(isBeztroWsnav &&
            pathKey === "/api/v1/wsnav-beztro/inventory" &&
            rawCuratedOp.requestBody?.content?.["application/json"]
              ? {
                  requestBody: {
                    ...rawCuratedOp.requestBody,
                    content: {
                      ...rawCuratedOp.requestBody.content,
                      "application/json": {
                        ...rawCuratedOp.requestBody.content["application/json"],
                        example: BEZTRO_INVENTORY_EXAMPLE,
                      },
                    },
                  },
                }
              : {}),
          }
        : rawCuratedOp;
    const autoOp = autogen?.paths?.[pathKey]?.[methodLower];
    const params = [...String(row.path).matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => ({
      name: match[1],
      in: "path",
      required: true,
      schema: { type: "string" },
    }));
    const auth = authHint(row.middlewares);
    const isPublicAuth = pathKey.startsWith("/api/auth/") || pathKey.startsWith("/api/org/");
    const usesApiKey = !isPublicAuth && (pathKey.startsWith("/api/v1/") || auth.includes("x-api-key"));
    const hasJsonBody = methodLower === "post" || methodLower === "put" || methodLower === "patch";
    paths[pathKey] = paths[pathKey] || {};
    if (curatedOp) {
      paths[pathKey][methodLower] = curatedOp;
    } else if (autoOp) {
      paths[pathKey][methodLower] = {
        ...autoOp,
        tags: autoOp.tags?.length ? autoOp.tags : [tagFor(row.path)],
        summary: autoOp.summary || `${row.method} ${pathKey}`,
        description: autoOp.description || (auth ? `Auth: ${auth}` : undefined),
        security: usesApiKey ? [{ apiKey: [] }] : [],
      };
    } else {
      paths[pathKey][methodLower] = {
        tags: [tagFor(row.path)],
        summary: `${row.method} ${pathKey}`,
        description: auth ? `Auth: ${auth}` : undefined,
        security: usesApiKey ? [{ apiKey: [] }] : [],
        parameters: params.length ? params : undefined,
        requestBody: hasJsonBody
          ? {
              required: false,
              content: {
                "application/json": {
                  schema: { type: "object", additionalProperties: true },
                  example: {},
                },
              },
            }
          : undefined,
        responses: { 200: { description: "OK" } },
      };
    }
  }
  return {
    openapi: "3.0.3",
    info: {
      title: "MIDCSI API",
      version: "1.0.0",
      description: [
        "Server: Staging http://192.168.169.12:7047 dan Production https://s-bit2.muara.co.id/open.",
        "Klik Authorize → paste x-api-key (CSIOPEN_…) → klik Authorize lagi di dialog. Gembok operasi harus tertutup sebelum Execute.",
        "Cari endpoint di kotak Cari: path, method, summary, atau tag.",
      ].join(" "),
    },
    servers:
      process.env.NODE_ENV === "production"
        ? [
            { url: PUBLIC_API_BASE, description: "Production" },
            { url: STAGING_API_BASE, description: "Staging" },
          ]
        : [
            { url: STAGING_API_BASE, description: "Staging" },
            { url: PUBLIC_API_BASE, description: "Production" },
          ],
    components: {
      securitySchemes: {
        apiKey: {
          type: "apiKey",
          in: "header",
          name: "x-api-key",
          description: "Dari tab Integrasi → Generate. Scope full untuk uji WSNav/REST. Jangan taruh di JS toko.",
        },
      },
    },
    security: [{ apiKey: [] }],
    paths,
  };
}

export function postmanFromApp(app, { name = "MIDCSI API", baseUrl = "{{baseUrl}}", curated } = {}) {
  const groups = new Map();
  for (const row of listExpressRoutes(app)) {
    if (row.path === "/api/openapi.json" || row.path === "/api/docs" || row.path === "/api/postman.json") continue;
    const tag = tagFor(row.path);
    if (!groups.has(tag)) groups.set(tag, []);
    const headers = [];
    const auth = authHint(row.middlewares);
    if (auth.includes("x-api-key")) headers.push({ key: "x-api-key", value: "{{apiKey}}" });
    if (auth.includes("JWT")) headers.push({ key: "Authorization", value: "Bearer {{hubToken}}" });
    if (row.method !== "GET" && row.method !== "DELETE") {
      headers.push({ key: "Content-Type", value: "application/json" });
    }
    groups.get(tag).push({
      name: `${row.method} ${row.path}`,
      request: {
        method: row.method,
        header: headers,
        url: `${baseUrl}${row.path}`,
        body:
          row.method === "GET" || row.method === "DELETE"
            ? undefined
            : {
                mode: "raw",
                raw: JSON.stringify(
                  curated?.paths?.[row.openapiPath]?.[row.method.toLowerCase()]
                    ?.requestBody?.content?.["application/json"]?.example || {},
                  null,
                  2,
                ),
              },
      },
    });
  }
  return {
    info: {
      name,
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
      description: "Auto dari Express. Import: File → Import → Link atau file /api/postman.json",
    },
    variable: [
      { key: "baseUrl", value: PUBLIC_API_BASE },
      { key: "apiKey", value: "CSIOPEN_" },
      { key: "hubToken", value: "" },
    ],
    item: [...groups.entries()].map(([tag, item]) => ({ name: tag, item })),
  };
}
