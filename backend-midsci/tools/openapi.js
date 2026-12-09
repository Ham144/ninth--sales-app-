const xApiKey = {
  name: "x-api-key",
  in: "header",
  required: true,
  schema: { type: "string", example: "CSIOPEN_…" },
  description: "Key dari halaman Integrasi. Hanya dipakai di server pihak ketiga, bukan di browser.",
};

export const openApi = {
  openapi: "3.0.3",
  info: {
    title: "CSI Hub — API integrasi",
    version: "1.0.0",
    description: [
      "REST dan SOAP MIDCSI. Chat staf bukan milik Hub; NexusCore yang punya pintu chat.",
      "Pihak ketiga: header x-api-key. Katalog publik: GET /api/v1/public/* dengan scope public-catalog atau full.",
    ].join(" "),
  },
  servers: [{ url: "https://s-bit2.muara.co.id/open", description: "Production /open (tanpa /so)" }],
  tags: [
    { name: "Katalog publik", description: "REST read-only, tanpa harga B2B dan angka stok" },
  ],
  components: {
    securitySchemes: {
      apiKey: { type: "apiKey", in: "header", name: "x-api-key" },
    },
  },
  paths: {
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

export function swaggerUiHtml(specUrl = "/api/openapi.json") {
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
