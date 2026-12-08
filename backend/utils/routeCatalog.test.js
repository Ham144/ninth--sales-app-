import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { listExpressRoutes, openapiFromApp, postmanFromApp } from "./routeCatalog.js";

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

  const spec = openapiFromApp(app);
  assert.ok(spec.paths["/api/v1/product/getByNo/{no}"].get);
  const postman = postmanFromApp(app);
  assert.equal(postman.info.schema.includes("collection"), true);
  const names = postman.item.flatMap((folder) => folder.item.map((item) => item.name));
  assert.equal(names.some((name) => name.includes("GET /api/v1/product/list")), true);
});
