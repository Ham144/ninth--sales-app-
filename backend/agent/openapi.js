const xApiKey = {
  name: "x-api-key",
  in: "header",
  required: true,
  schema: { type: "string", example: "CSIOPEN_…" },
  description: "Key dari halaman Integrasi. Hanya dipakai di server pihak ketiga, bukan di browser.",
};

const chatBearer = [{ chatToken: [] }];

export const openApi = {
  openapi: "3.0.3",
  info: {
    title: "CSI Hub — API integrasi",
    version: "1.0.0",
    description: [
      "Bukan FastAPI: Express tidak menulis spec dari route. Spec ini sumber dokumentasi.",
      "Aplikasi lain / WordPress: x-api-key saja, sama seperti REST. chatToken opsional untuk browser yang tidak boleh pegang key.",
      "Katalog publik: GET /api/v1/public/* dengan x-api-key scope public-catalog atau full.",
    ].join(" "),
  },
  servers: [{ url: "https://s-bit2.muara.co.id/open", description: "Production /open (tanpa /so)" }],
  tags: [
    { name: "Chat", description: "Widget / WordPress / backend lain" },
    { name: "Katalog publik", description: "REST read-only, tanpa harga B2B dan angka stok" },
  ],
  components: {
    securitySchemes: {
      apiKey: { type: "apiKey", in: "header", name: "x-api-key" },
      chatToken: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  paths: {
    "/api/v1/agent/token": {
      post: {
        tags: ["Chat"],
        summary: "Mint chat token (opsional)",
        description: "Tidak wajib. WordPress dan backend lain bisa POST /chat langsung dengan x-api-key. Endpoint ini hanya untuk widget browser.",
        security: [{ apiKey: [] }],
        parameters: [xApiKey],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["visitorId"],
                properties: {
                  visitorId: { type: "string", maxLength: 120, example: "anon-or-user-id" },
                  customerId: { type: "string", maxLength: 80 },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Token chat",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    chatToken: { type: "string" },
                    expiresIn: { type: "integer", example: 900 },
                    tokenType: { type: "string", example: "Bearer" },
                    tools: { type: "array", items: { type: "string" } },
                    allowedOrigins: { type: "array", items: { type: "string" } },
                  },
                },
              },
            },
          },
          401: { description: "Key tidak valid" },
        },
      },
    },
    "/api/v1/agent/chat": {
      post: {
        tags: ["Chat"],
        summary: "Kirim pesan",
        description:
          "Auth: x-api-key (server / plugin) atau Bearer chatToken (browser). Sertakan visitorId jika pakai x-api-key. stream true (default) = SSE.",
        security: [{ apiKey: [] }, { chatToken: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["message"],
                properties: {
                  message: { type: "string", maxLength: 2000 },
                  visitorId: { type: "string", description: "Wajib bila auth x-api-key" },
                  sessionId: { type: "string" },
                  stream: { type: "boolean", default: true },
                  context: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "JSON bila stream=false, atau text/event-stream" },
          401: { description: "Chat token tidak valid" },
          403: { description: "Origin tidak diizinkan" },
        },
      },
    },
    "/api/v1/agent/capabilities": {
      get: {
        tags: ["Chat"],
        summary: "Tool yang aktif untuk token ini",
        security: chatBearer,
        responses: {
          200: {
            description: "Daftar nama tool",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { tools: { type: "array", items: { type: "string" } } },
                },
              },
            },
          },
        },
      },
    },
    "/api/v1/agent/sessions": {
      get: {
        tags: ["Chat"],
        summary: "Daftar sesi visitor",
        security: chatBearer,
        responses: { 200: { description: "sessions[]" } },
      },
    },
    "/api/v1/agent/sessions/{id}": {
      get: {
        tags: ["Chat"],
        summary: "Riwayat satu sesi",
        security: chatBearer,
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "messages" }, 404: { description: "Tidak ditemukan" } },
      },
    },
    "/api/v1/agent/handoff": {
      post: {
        tags: ["Chat"],
        summary: "Eskalasi ke manusia",
        security: chatBearer,
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { sessionId: { type: "string" }, reason: { type: "string" } },
              },
            },
          },
        },
        responses: { 200: { description: "handoffRequested" } },
      },
    },
    "/api/v1/agent/openapi.json": {
      get: {
        tags: ["Chat"],
        summary: "OpenAPI spec (mesin)",
        responses: { 200: { description: "OpenAPI 3 JSON" } },
      },
    },
    "/api/v1/salesOrder/statusNav": {
      get: {
        tags: ["v1 / salesOrder"],
        summary: "Status sales order di NAV",
        description: "x-api-key. Org tidak wajib jika database hanya satu organisasi.",
        security: [{ apiKey: [] }],
        parameters: [
          xApiKey,
          {
            name: "return_value",
            in: "query",
            required: true,
            schema: { type: "string" },
            example: "SO/SMD-25/08-00027",
          },
        ],
        responses: { 200: { description: "data picking/pengiriman NAV" }, 400: { description: "return_value kosong" } },
      },
    },
    "/api/v1/dimension": {
      get: {
        tags: ["v1 / dimension"],
        summary: "Dimensi item NAV",
        description: "x-api-key. SOAP GetItemDimension. Org tidak wajib jika database hanya satu organisasi.",
        security: [{ apiKey: [] }],
        parameters: [
          xApiKey,
          {
            name: "itemNo",
            in: "query",
            required: true,
            schema: { type: "string" },
            example: "007PUNDI",
          },
        ],
        responses: {
          200: {
            description:
              "JSON return_value NAV (panjang, lebar, tinggi, net_weight, gross_weight, unit_volume) plus itemNo",
          },
          400: { description: "itemNo kosong" },
        },
      },
    },
    "/api/v1/public/products": {
      get: {
        tags: ["Katalog publik"],
        summary: "Cari produk publik",
        security: [{ apiKey: [] }],
        parameters: [
          xApiKey,
          { name: "searchKey", in: "query", schema: { type: "string" } },
          { name: "organization", in: "query", schema: { type: "string", enum: ["csi", "ril"], default: "csi" } },
          { name: "skip", in: "query", schema: { type: "integer", default: 0 } },
          { name: "limit", in: "query", schema: { type: "integer", default: 8, maximum: 20 } },
        ],
        responses: { 200: { description: "data[], total, observedAt" } },
      },
    },
    "/api/v1/public/products/{no}": {
      get: {
        tags: ["Katalog publik"],
        summary: "Satu produk publik",
        security: [{ apiKey: [] }],
        parameters: [
          xApiKey,
          { name: "no", in: "path", required: true, schema: { type: "string" } },
          { name: "organization", in: "query", schema: { type: "string", enum: ["csi", "ril"] } },
        ],
        responses: { 200: { description: "data" }, 404: { description: "Tidak ditemukan" } },
      },
    },
    "/api/v1/public/availability": {
      get: {
        tags: ["Katalog publik"],
        summary: "Ketersediaan kasar (tanpa angka stok)",
        security: [{ apiKey: [] }],
        parameters: [
          xApiKey,
          { name: "no", in: "query", required: true, schema: { type: "string" } },
          { name: "organization", in: "query", schema: { type: "string", enum: ["csi", "ril"] } },
        ],
        responses: { 200: { description: "available | unavailable" } },
      },
    },
    "/api/v1/public/locations": {
      get: {
        tags: ["Katalog publik"],
        summary: "Nama lokasi kunjungan",
        security: [{ apiKey: [] }],
        parameters: [xApiKey],
        responses: { 200: { description: "data[].name" } },
      },
    },
    "/api/v1/public/knowledge/search": {
      get: {
        tags: ["Katalog publik"],
        summary: "Cari panduan publik",
        security: [{ apiKey: [] }],
        parameters: [
          xApiKey,
          { name: "q", in: "query", required: true, schema: { type: "string", minLength: 2 } },
          { name: "limit", in: "query", schema: { type: "integer", default: 5, maximum: 8 } },
        ],
        responses: { 200: { description: "cuplikan knowledge visibility=public" } },
      },
    },
  },
};

export function swaggerUiHtml(specUrl = "/api/v1/agent/openapi.json") {
  const src = JSON.stringify(specUrl);
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>CSI Hub API</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css"/>
  <style>body{margin:0} .topbar{display:none}</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: ${src},
      dom_id: "#swagger-ui",
      deepLinking: true,
      persistAuthorization: true,
    });
  </script>
</body>
</html>`;
}
