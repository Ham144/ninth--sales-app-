import express from "express";
import "dotenv/config";
import fs from "fs";
import { connectDB } from "./utils/connectDB.js";
import { seedHubKnowledgeIfEmpty } from "./utils/seedHubKnowledge.js";
import { scheduleKnowledgeReindex } from "./utils/knowledgeIndex.js";
import cors from "cors";
import auhtRoutes from "./routes/auth.route.js";
import authenticate from "./middlewares/authenticate.js";
import cookieParser from "cookie-parser";
import path from "path";
import configRoutes from "./routes/config.route.js";
import orgRoutes from "./routes/org.routes.js";
import fileRoutes from "./routes/file.route.js";
import authorize from "./middlewares/authorize.js";
import bulkRoutes from "./routes/bulk.route.js";
import productRoutes from "./routes/product.route.js";
import customerRoutes from "./routes/customer.route.js";
import startCronCustomer from "./utils/cron-customer.js";
import startCronProduct from "./utils/cron-product.js";
import salesOrderRoutes from "./routes/salesOrder.route.js";
import startCronOverdue from "./utils/cron-overdue.js";
import overdueRoutes from "./routes/overdue.route.js";
import locationRoutes from "./routes/Location.route.js";
// import authorizeSupertenant from "./middlewares/authoririzeSupertenant.js";
import integrationRoutes from "./routes/integration.route.js";
import apiKeyAuth, { publicCatalogKeyAuth } from "./middlewares/apiKeyAuth.js";
import userRoutes from "./routes/user.routes.js";
import organizationRoutes from "./routes/organization.route.js";
import salesOrderNav from "./routes/SalesOrderNav.route.js";
import inventoryRoutes from "./routes/inventory.route.js";
import dimensionRoutes from "./routes/dimension.route.js";
import hubRoutes from "./routes/hub.route.js";
import publicCatalogRoutes from "./routes/publicCatalog.route.js";
import { createAgentRouter } from "./agent/routes/chat.route.js";
import { createAppToolsRouter } from "./agent/routes/appTools.route.js";
import { openApi as curatedOpenApi, swaggerUiHtml } from "./agent/openapi.js";
import { openapiFromApp, postmanFromApp } from "./utils/routeCatalog.js";
import { createRedisLimiter } from "./agent/limits.js";
import redisService from "./utils/redisService.js";

const isProduction = process.env.NODE_ENV === "production";
const envOrigins = [process.env.FRONTEND, process.env.BACKEND, process.env.BASE_URL]
  .map((value) => String(value || "").trim().replace(/\/$/, ""))
  .filter(Boolean);
// Vite module scripts send Origin even for same-host /assets/*.js.
const corsOrigin = [
  ...(isProduction
    ? [
        "https://s-bit2.muara.co.id",
        "http://192.168.169.3:7047",
        "http://192.168.169.3",
      ]
    : [
        "http://192.168.169.12:1991",
        "http://192.168.169.12:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://192.168.169.12:7047",
        "http://127.0.0.1:7047",
        "http://localhost:7047",
      ]),
  ...envOrigins,
];

const app = express();

//midlerwares
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));
app.use(cookieParser());
async function corsOriginAllowed(origin) {
  if (!origin) return true;
  if (corsOrigin.includes(origin)) return true;
  try {
    const IntegrationKeyModel = (await import("./models/IntegrationKey.model.js")).default;
    return Boolean(await IntegrationKeyModel.exists({ status: "active", allowedOrigins: origin }));
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      corsOriginAllowed(origin)
        .then((ok) => callback(null, ok ? origin : false))
        .catch(() => callback(null, false));
    },
    credentials: true,
  }),
);

// Serve static files from uploads directory
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

//database
connectDB().then(() =>
  seedHubKnowledgeIfEmpty()
    .then(() => scheduleKnowledgeReindex())
    .catch((error) => console.warn("[rag] seed/index gagal:", error.message)),
);

//routes reusable (jangan dihapus)
app.use("/api/auth", auhtRoutes);
app.use("/api/config", authenticate, authorize, configRoutes);
app.use("/api/org", orgRoutes);
app.use("/api/file", authenticate, fileRoutes);
app.use("/api/bulk", authenticate, authorize, bulkRoutes);
app.use(
  "/api/asThirdParty",
  authenticate,
  // authorizeSupertenant,
  integrationRoutes,
);

//routes project utama
app.use("/api/v1/product", authenticate, productRoutes);
app.use("/api/v1/customer", authenticate, customerRoutes);
// app.use("/api/v1/customer", authenticate, customerDetailExternalRoutes);
app.use("/api/v1/salesOrder", authenticate, salesOrderRoutes);
app.use("/api/v1/salesOrder", authenticate, salesOrderNav);
app.use("/api/v1/overdue", authenticate, overdueRoutes);
app.use("/api/v1/location", authenticate, locationRoutes);
// source of truth endpoint (pakai x-api-key krn Backend to Backend)
app.use("/api/v1/sot/user", apiKeyAuth, userRoutes);
app.use("/api/v1/sot/organization", apiKeyAuth, organizationRoutes);
app.use("/api/v1/inventory", authenticate, inventoryRoutes);
app.use("/api/v1/dimension", authenticate, dimensionRoutes);
// Katalog read-only untuk chatbot B2C. Harga B2B dan angka stok tidak ikut.
app.use("/api/v1/public", publicCatalogKeyAuth, publicCatalogRoutes);
// System Hub: updates + knowledge docs (public read, auth write)
app.use("/api/v1/hub", hubRoutes);
app.use("/api/v1/agent", createAgentRouter({ limiter: createRedisLimiter(redisService) }));
app.use("/api/v1/apps", createAppToolsRouter({ limiter: createRedisLimiter(redisService) }));

app.get("/api/openapi.json", (_req, res) => {
  res.json(openapiFromApp(app, { curated: curatedOpenApi }));
});
app.get("/api/postman.json", (_req, res) => {
  res.json(postmanFromApp(app, { name: "CSI Hub API" }));
});
app.get("/api/docs", (_req, res) => {
  res.type("html").send(swaggerUiHtml("/api/openapi.json"));
});

/**
 * Serve System Hub SPA from ./public (vite build outDir).
 * No nginx required: API + static on the same PORT.
 * Build: `cd frontend && pnpm build` → backend/public
 */
const publicDir = path.join(process.cwd(), "public");
const hubIndex = path.join(publicDir, "index.html");
if (fs.existsSync(hubIndex)) {
  app.use(express.static(publicDir, { index: false, maxAge: isProduction ? "1d" : 0 }));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) {
      return next();
    }
    return res.sendFile(hubIndex);
  });
  console.log("System Hub static UI: enabled (backend/public)");
} else {
  console.log(
    "System Hub static UI: skipped (run `cd frontend && pnpm build` first)",
  );
}

if (process.env.NODE_ENV === "production") {
  startCronCustomer();
  startCronProduct(); //csi+ril
  startCronOverdue();
}

const port = process.env.PORT;
app.listen(port, () => console.log("Server running on port ", port + "✅"));
