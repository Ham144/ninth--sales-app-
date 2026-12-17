import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { listExpressRoutes, openapiFromApp, postmanFromApp } from "./routeCatalog.js";
import { openApi } from "../tools/openapi.js";

test("walker membaca nested router tanpa tulis path manual", () => {
  const nested = express.Router();
  nested.get("/list", (_req, res) => res.json({ ok: true }));
  nested.get("/getByNo/:no", (_req, res) => res.json({ no: _req.params.no }));
  nested.post("/new", (_req, res) => res.json({ ok: true }));
  const app = express();
  app.use("/api/v1/product", nested);
  const rows = listExpressRoutes(app);
  const keys = rows.map((row) => `${row.method} ${row.openapiPath}`);
  assert.equal(keys.includes("GET /api/v1/product/list"), true);
  assert.equal(keys.includes("GET /api/v1/product/getByNo/{no}"), true);
  assert.equal(keys.includes("POST /api/v1/product/new"), true);

  const spec = openapiFromApp(app, {
    curated: {
      paths: {
        "/api/v1/product/new": {
          post: {
            requestBody: {
              content: { "application/json": { example: { sku: "X" } } },
            },
          },
        },
      },
    },
  });
  assert.ok(spec.paths["/api/v1/product/getByNo/{no}"].get);
  assert.deepEqual(
    spec.paths["/api/v1/product/new"].post.requestBody.content["application/json"].example,
    { sku: "X" },
  );
  const postman = postmanFromApp(app, {
    curated: {
      paths: {
        "/api/v1/product/new": {
          post: {
            requestBody: {
              content: { "application/json": { example: { sku: "X" } } },
            },
          },
        },
      },
    },
  });
  const newReq = postman.item
    .flatMap((folder) => folder.item)
    .find((item) => item.name === "POST /api/v1/product/new");
  assert.equal(JSON.parse(newReq.request.body.raw).sku, "X");
  assert.equal(postman.info.schema.includes("collection"), true);
  const names = postman.item.flatMap((folder) => folder.item.map((item) => item.name));
  assert.equal(names.some((name) => name.includes("GET /api/v1/product/list")), true);
});

test("contoh ship-by-type JE dan Beztro mengikuti template masing-masing", () => {
  const app = express();
  const je = express.Router();
  je.post("/ship-by-type", (_req, res) => res.json({}));
  const beztro = express.Router();
  beztro.post("/ship-by-type", (_req, res) => res.json({}));
  app.use("/api/v1/wsnav-je", je);
  app.use("/api/v1/wsnav-beztro", beztro);

  const spec = openapiFromApp(app, { curated: openApi });
  const jeExample =
    spec.paths["/api/v1/wsnav-je/ship-by-type"].post.requestBody.content["application/json"].example;
  const beztroExample =
    spec.paths["/api/v1/wsnav-beztro/ship-by-type"].post.requestBody.content["application/json"]
      .example;

  assert.deepEqual(jeExample, {
    documentNo: "CBD123",
    sellToCustNo: "100030",
    noSeries: "SO-PLUIT",
    kodeInvoice: "",
    orderDate: "",
    locationCode: "",
    salespersonCode: "",
    shiptToCode: "",
    dim1: "",
    customerPriceGrp: "",
    sellToContact: "",
    lines: [
      {
        documentNo: "CBD123",
        lineNo: 1,
        type: 1,
        itemNo: "621.005",
        qty: 1,
        unitPrice: 30000.0,
        lineDiscountAmount: 0.0,
        promoCode: "",
        uom: "",
        catatan: "",
      },
      {
        documentNo: "CBD123",
        lineNo: 1000,
        type: 2,
        itemNo: "AN10R200MT",
        qty: 1,
        unitPrice: 1500000.0,
        lineDiscountAmount: 0.0,
        promoCode: "",
        uom: "",
        catatan: "",
      },
    ],
  });
  assert.deepEqual(beztroExample, {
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
  });
});

test("contoh inventory Beztro mengikuti template R_PRMT / HD1172/99", () => {
  const app = express();
  const je = express.Router();
  je.post("/inventory", (_req, res) => res.json({}));
  const beztro = express.Router();
  beztro.post("/inventory", (_req, res) => res.json({}));
  app.use("/api/v1/wsnav-je", je);
  app.use("/api/v1/wsnav-beztro", beztro);

  const spec = openapiFromApp(app, { curated: openApi });
  assert.deepEqual(
    spec.paths["/api/v1/wsnav-beztro/inventory"].post.requestBody.content["application/json"].example,
    { locationCode: "R_PRMT", items: ["HD1172/99"] },
  );
  assert.deepEqual(
    spec.paths["/api/v1/wsnav-je/inventory"].post.requestBody.content["application/json"].example,
    { locationCode: "OUT1", items: ["SKU1", "SKU2"] },
  );
});
