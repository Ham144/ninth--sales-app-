const jsonBody = (schema, example, description = "") => ({
  required: true,
  description,
  content: {
    "application/json": {
      schema,
      example,
    },
  },
});

const wsnavAuth = {
  tags: ["v1 / wsnav"],
  security: [{ apiKey: [] }],
};

export const openApi = {
  openapi: "3.0.3",
  info: {
    title: "CSI Hub — API integrasi",
    version: "1.0.0",
    description: [
      "REST dan SOAP MIDCSI. Chat staf bukan milik Hub; NexusCore yang punya pintu chat.",
      "Staging http://192.168.169.12:7047 · Production https://s-bit2.muara.co.id/open. Authorize: paste x-api-key.",
    ].join(" "),
  },
  servers: [
    { url: "http://192.168.169.12:7047", description: "Staging" },
    { url: "https://s-bit2.muara.co.id/open", description: "Production" },
  ],
  tags: [
    { name: "Katalog publik", description: "REST read-only, tanpa harga B2B dan angka stok" },
  ],
  components: {
    securitySchemes: {
      apiKey: { type: "apiKey", in: "header", name: "x-api-key" },
    },
  },
  paths: {
    "/api/auth/login/ldap": {
      post: {
        tags: ["auth"],
        summary: "Login LDAP (Active Directory)",
        description: "Login staff dengan username & password AD. Mengembalikan JWT / cookie sesi.",
        security: [],
        requestBody: jsonBody(
          {
            type: "object",
            required: ["username", "password"],
            properties: {
              username: { type: "string", description: "Wajib. Username AD (tanpa domain)" },
              password: { type: "string", format: "password", description: "Wajib. Password AD" },
              captchaToken: { type: "string", description: "Opsional. Turnstile token jika diwajibkan" },
              BYPASS_TURNSTILE_KEY: { type: "string", description: "Opsional. Bypass key Turnstile" },
              BYPASS_OTP_KEY: { type: "string", description: "Opsional. Bypass key OTP" },
            },
          },
          {
            username: "nama.user",
            password: "password-ad",
          },
        ),
        responses: {
          200: { description: "Login berhasil (access_token / userInfo)" },
          400: { description: "username dan password diperlukan" },
          401: { description: "Kredensial LDAP salah" },
        },
      },
    },
    "/api/v1/salesOrder/statusNav": {
      get: {
        tags: ["v1 / salesOrder"],
        summary: "Status sales order di NAV",
        description: "x-api-key. Org tidak wajib jika database hanya satu organisasi.",
        security: [{ apiKey: [] }],
        parameters: [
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
        parameters: [],
        responses: { 200: { description: "data[].name" } },
      },
    },
    "/api/v1/public/knowledge/search": {
      get: {
        tags: ["Katalog publik"],
        summary: "Cari panduan publik",
        security: [{ apiKey: [] }],
        parameters: [
          { name: "q", in: "query", required: true, schema: { type: "string", minLength: 2 } },
          { name: "limit", in: "query", schema: { type: "integer", default: 5, maximum: 8 } },
        ],
        responses: { 200: { description: "cuplikan knowledge visibility=public" } },
      },
    },
    "/api/v1/wsnav": {
      get: {
        ...wsnavAuth,
        summary: "Daftar kontrak & urutan alur WSNav Super POS",
        description: [
          "Tidak memanggil NAV. Auth x-api-key (full) atau JWT staff.",
          "Alur normal (jual → bayar lunas): (1) opsional POST /wsnav/inventory → (2) POST /wsnav/ship (dapat SO/… & SS/…) → (3) POST /wsnav/post-invoice (input SO/…, dapat SI/…) → (4) POST /wsnav/cash-receipt (SO/… + SI/… + amount + PostingDate DD-MM-YYYY).",
          "Alur batal / void (setelah ship): (1) POST /wsnav/shipment-lines (input SS/…, bukan SO) → (2) POST /wsnav/undo-shipment per baris aktif (docNo SS/… + lineNo).",
        ].join(" "),
        responses: { 200: { description: "flows + endpoints + contoh body" } },
      },
    },
    "/api/v1/wsnav/ship": {
      post: {
        ...wsnavAuth,
        summary: "Ship sales order (SalesOrderAutoPostingShip)",
        description: "Menulis ke NAV. OrderDate otomatis diformat YYYY-MM-DD. ExtDoc di XML = kodeInvoice (max 20 char).",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["sellToCustNo", "noSeries", "locationCode", "lines"],
            properties: {
              documentNo: { type: "string", maxLength: 20, description: "Opsional, default dari kodeInvoice (max 20)" },
              kodeInvoice: { type: "string", maxLength: 20, description: "Masuk ke tag ExtDoc NAV (max 20)" },
              sellToCustNo: { type: "string", description: "Wajib. Kode customer NAV" },
              noSeries: { type: "string", description: "Wajib. No. Series SO di NAV" },
              locationCode: { type: "string", description: "Wajib. Kode lokasi/outlet" },
              orderDate: { type: "string", format: "date", description: "YYYY-MM-DD, default hari ini" },
              shiptToCode: { type: "string", description: "Opsional. Ship-to code" },
              dim1: { type: "string", description: "Opsional. Global Dimension 1" },
              customerPriceGrp: { type: "string", description: "Opsional. Customer Price Group" },
              salespersonCode: { type: "string", description: "Opsional. Kode SPG / salesperson (alias: spg)" },
              sellToContact: { type: "string", description: "Opsional. Kontak customer" },
              lines: {
                type: "array",
                minItems: 1,
                description: "Wajib minimal 1 baris item",
                items: {
                  type: "object",
                  required: ["itemNo", "qty", "unitPrice"],
                  properties: {
                    lineNo: { type: "integer", description: "Opsional, default (index+1)*1000" },
                    itemNo: { type: "string", description: "Wajib. SKU / Item No. (alias: sku, No)" },
                    qty: { type: "number", description: "Wajib. Jumlah barang" },
                    unitPrice: { type: "number", description: "Harga satuan (alias: RpHargaDasar atau totalRp/qty)" },
                    lineDiscountAmount: { type: "number", default: 0, description: "Diskon nominal per baris" },
                    promoCode: { type: "string", description: "Opsional. Kode promo" },
                    uom: { type: "string", description: "Opsional. Unit of Measure" },
                    catatan: { type: "string", description: "Opsional. Catatan baris" },
                  },
                },
              },
            },
          },
          {
            sellToCustNo: "C001",
            noSeries: "SO",
            locationCode: "OUT1",
            kodeInvoice: "INV-2026-0001",
            orderDate: "2026-12-10",
            salespersonCode: "SPG1",
            shiptToCode: "",
            dim1: "",
            customerPriceGrp: "",
            sellToContact: "",
            lines: [
              {
                itemNo: "SKU1",
                qty: 2,
                unitPrice: 15000,
                lineDiscountAmount: 0,
                promoCode: "",
                uom: "PCS",
                catatan: "",
              },
            ],
          },
        ),
        responses: { 200: { description: "return_value NAV + header/lines yang dikirim" } },
      },
    },
    "/api/v1/wsnav/post-invoice": {
      post: {
        ...wsnavAuth,
        summary: "Post sales invoice (WsPostInvoiceSO)",
        description:
          "Menulis ke NAV. Step 3 alur normal (bayar part 1): kirim docNo = No. Sales Order (SO/…) hasil dari /wsnav/ship → mengembalikan No. Sales Invoice (SI/…) di returnValue.",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["docNo"],
            properties: {
              docNo: {
                type: "string",
                description: "Wajib. No. Sales Order (SO/…) hasil dari POST /api/v1/wsnav/ship (alias: documentNo, salesOrderNo)",
              },
            },
          },
          { docNo: "SO/26/0001" },
        ),
        responses: { 200: { description: "returnValue (No. Sales Invoice SI/…) + docNo" } },
      },
    },
    "/api/v1/wsnav/cash-receipt": {
      post: {
        ...wsnavAuth,
        summary: "Jurnal kas masuk (CreateCashRcptJournal)",
        description: "Menulis ke NAV. PostingDate otomatis diformat DD-MM-YYYY.",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["batchName", "customerNo", "documentNo", "invoiceNo", "invoiceAmount", "balAccountNo"],
            properties: {
              batchName: { type: "string", description: "Wajib. Nama batch jurnal kas" },
              postingDate: { type: "string", description: "Opsional. DD-MM-YYYY atau ISO date (alias: tanggalBayar), default hari ini" },
              documentNo: { type: "string", maxLength: 20, description: "Wajib. Nomor SO (max 20)" },
              customerNo: { type: "string", description: "Wajib. Kode customer NAV (alias: sellToCustNo)" },
              customerName: { type: "string", description: "Opsional. Nama customer" },
              invoiceNo: { type: "string", description: "Wajib. Nomor Sales Invoice (SI)" },
              invoiceAmount: { type: "number", description: "Wajib. Nominal bayar, dibulatkan Math.round (alias: total)" },
              balAccountNo: { type: "string", description: "Wajib. Balancing Account No." },
            },
          },
          {
            batchName: "CASH",
            postingDate: "10-12-2026",
            documentNo: "SO0001",
            customerNo: "C001",
            customerName: "Toko A",
            invoiceNo: "SI0001",
            invoiceAmount: 15000,
            balAccountNo: "1100",
          },
        ),
        responses: { 200: { description: "return_value NAV + payload yang dikirim" } },
      },
    },
    "/api/v1/wsnav/inventory": {
      post: {
        ...wsnavAuth,
        summary: "Stok banyak item (GetInventoryByLocationMultiple)",
        description: "Baca saja. items bisa array string SKU atau array object { itemNo, locationCode?, quantity? }.",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["locationCode", "items"],
            properties: {
              locationCode: { type: "string", description: "Wajib. Kode lokasi/gudang" },
              items: {
                type: "array",
                minItems: 1,
                description: "Wajib. Daftar SKU (string atau object { itemNo })",
                items: { type: "string" },
              },
            },
          },
          {
            locationCode: "OUT1",
            items: ["SKU1", "SKU2"],
          },
        ),
        responses: { 200: { description: "inventory[] Quantity per SKU" } },
      },
    },
    "/api/v1/wsnav/shipment-lines": {
      post: {
        ...wsnavAuth,
        summary: "Baris sales shipment (GetSalesShipmentLines)",
        description: "Baca saja. Void step 1. shipmentNo wajib No. Sales Shipment (SS/…), bukan DocumentNo SO.",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["shipmentNo"],
            properties: {
              shipmentNo: { type: "string", description: "Wajib. No. Sales Shipment (SS/…), alias: codDocNumber" },
            },
          },
          { shipmentNo: "SS/26/0001" },
        ),
        responses: { 200: { description: "lines + activeLines (qty > 0 yang belum punya koreksi negatif)" } },
      },
    },
    "/api/v1/wsnav/undo-shipment": {
      post: {
        ...wsnavAuth,
        summary: "Undo satu baris shipment (WsUndoShipment)",
        description: "Menulis ke NAV. Void step 2: panggil shipment-lines dulu, lalu undo per activeLine.",
        requestBody: jsonBody(
          {
            type: "object",
            required: ["docNo", "lineNo"],
            properties: {
              docNo: { type: "string", description: "Wajib. No. Sales Shipment (SS/…), alias: shipmentNo" },
              lineNo: { type: "integer", description: "Wajib. LineNo dari GetSalesShipmentLines" },
            },
          },
          { docNo: "SS/26/0001", lineNo: 10000 },
        ),
        responses: { 200: { description: "return_value format DocNo;LineNo;ItemNo;Qty" } },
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
  <style>body{margin:0}</style>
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
