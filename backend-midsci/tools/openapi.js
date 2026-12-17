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
    title: "MIDCSI — API integrasi",
    version: "1.0.0",
    description: [
      "REST dan SOAP MIDCSI. Chat staf, katalog aplikasi, dan Knowledge milik NexusCore.",
      "Staging http://192.168.169.12:7047 · Production https://s-bit2.muara.co.id/open. Authorize: paste x-api-key, lalu klik Authorize di dialog. Cari endpoint lewat path, method, summary, atau tag.",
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
    "/api/v1/wsnav": {
      get: {
        ...wsnavAuth,
        summary: "Daftar kontrak & urutan alur WSNav",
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
            sellToCustNo: "104260",
            noSeries: "SO-JE",
            locationCode: "MNG2_JUAL",
            kodeInvoice: "INV-je-test-00001",
            orderDate: "2026-12-10",
            salespersonCode: "RIZKI",
            shiptToCode: "",
            dim1: "",
            customerPriceGrp: "",
            sellToContact: "",
            lines: [
              {
                itemNo: "BL101PL",
                qty: 2,
                unitPrice: 0,
                lineDiscountAmount: 0,
                promoCode: "",
                uom: "PCS",
                catatan: "TEST",
              },
            ],
          },
        ),
        responses: { 200: { description: "return_value NAV + header/lines yang dikirim" } },
      },
    },
    "/api/v1/wsnav/ship-by-type": {
      post: {
        ...wsnavAuth,
        summary: "Ship sales order by type (SalesOrderAutoPostingShipByType)",
        description:
          "Menulis ke NAV via xmlport x50038. Setiap baris wajib Type + LineNo dari caller (tidak di-auto). Field header boleh kosong — error validasi dari NAV diteruskan apa adanya.",
        requestBody: jsonBody(
          {
            type: "object",
            properties: {
              documentNo: { type: "string", description: "DocumentNo header + default line DocumentNo" },
              kodeInvoice: { type: "string", description: "ExtDoc NAV (boleh kosong)" },
              sellToCustNo: { type: "string", description: "Kode customer NAV" },
              noSeries: { type: "string", description: "No. Series SO di NAV" },
              locationCode: { type: "string", description: "Boleh kosong; NAV yang memvalidasi" },
              orderDate: { type: "string", description: "Boleh kosong; tidak diisi otomatis" },
              shiptToCode: { type: "string" },
              dim1: { type: "string" },
              customerPriceGrp: { type: "string" },
              salespersonCode: { type: "string" },
              sellToContact: { type: "string" },
              lines: {
                type: "array",
                description: "Baris SalesLine; LineNo & Type dari caller",
                items: {
                  type: "object",
                  properties: {
                    documentNo: { type: "string" },
                    lineNo: { type: "integer", description: "Wajib dari caller (tidak di-auto)" },
                    type: { type: "integer", description: "Type baris NAV (makna ditentukan NAV)" },
                    itemNo: { type: "string" },
                    qty: { type: "number" },
                    unitPrice: { type: "number" },
                    lineDiscountAmount: { type: "number" },
                    promoCode: { type: "string" },
                    uom: { type: "string" },
                    catatan: { type: "string" },
                  },
                },
              },
            },
          },
          {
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
  <title>MIDCSI API</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css"/>
  <style>
    :root { color-scheme: dark; }
    html, body { margin: 0; background: #0b1220; }
    body { font-family: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif; }
    .swagger-ui { color: #e2e8f0 !important; }
    .swagger-ui .topbar { display: none; }
    .swagger-ui .information-container.wrapper { padding: 1.25rem 1rem 0.5rem; }
    .swagger-ui .info { margin: 0 0 1rem; }
    .swagger-ui .info .title { color: #f8fafc !important; font-size: 1.55rem; }
    .swagger-ui .info .title small.version-stamp { background: #134e4a !important; }
    .swagger-ui .info .title small { background: transparent !important; color: #94a3b8 !important; }
    .swagger-ui .info p,
    .swagger-ui .info li,
    .swagger-ui .info table,
    .swagger-ui .markdown p,
    .swagger-ui .markdown li,
    .swagger-ui .markdown code,
    .swagger-ui .renderedMarkdown p,
    .swagger-ui .renderedMarkdown li,
    .swagger-ui a.nostyle,
    .swagger-ui a.nostyle:visited,
    .swagger-ui .opblock-description-wrapper,
    .swagger-ui .opblock-description-wrapper p,
    .swagger-ui .opblock-external-docs-wrapper p,
    .swagger-ui .response-col_description,
    .swagger-ui .response-col_description *,
    .swagger-ui .parameter__name,
    .swagger-ui .parameter__type,
    .swagger-ui .parameter__in,
    .swagger-ui .parameter__deprecated,
    .swagger-ui label,
    .swagger-ui .tab li,
    .swagger-ui .tab li button.tablinks,
    .swagger-ui .response-col_status,
    .swagger-ui table thead tr td,
    .swagger-ui table thead tr th,
    .swagger-ui table tbody tr td,
    .swagger-ui .model-title,
    .swagger-ui .model,
    .swagger-ui .prop-type,
    .swagger-ui .prop-format,
    .swagger-ui .prop-enum,
    .swagger-ui .servers > label,
    .swagger-ui .servers-title,
    .swagger-ui .loading-container .loading:after {
      color: #e2e8f0 !important;
    }
    .swagger-ui .opblock .opblock-summary-path,
    .swagger-ui .opblock .opblock-summary-path a,
    .swagger-ui .opblock .opblock-summary-path span,
    .swagger-ui .opblock .opblock-summary-path__deprecated {
      color: #f8fafc !important;
    }
    .swagger-ui .opblock .opblock-summary-description {
      color: #94a3b8 !important;
    }
    .swagger-ui .opblock .opblock-summary-operation-id {
      color: #64748b !important;
    }
    .swagger-ui .scheme-container {
      background: #111827 !important;
      box-shadow: none !important;
      border-bottom: 1px solid rgba(148,163,184,.16);
      padding: 0.85rem 0;
    }
    .swagger-ui .btn.authorize {
      background: transparent !important;
      border-color: #2dd4bf !important;
      color: #5eead4 !important;
    }
    .swagger-ui .btn.authorize svg { fill: #5eead4 !important; }
    .swagger-ui .btn {
      background: #1e293b !important;
      border-color: rgba(148,163,184,.28) !important;
      color: #e2e8f0 !important;
      box-shadow: none !important;
    }
    .swagger-ui .btn.execute {
      background: #0f766e !important;
      border-color: #0f766e !important;
      color: #fff !important;
    }
    .swagger-ui .btn.cancel {
      border-color: #f87171 !important;
      color: #fca5a5 !important;
      background: transparent !important;
    }
    .swagger-ui select,
    .swagger-ui input[type=text],
    .swagger-ui input[type=password],
    .swagger-ui input[type=search],
    .swagger-ui input[type=email],
    .swagger-ui input[type=file],
    .swagger-ui textarea,
    .swagger-ui .parameters-col_description input {
      background: #0b1220 !important;
      color: #f1f5f9 !important;
      border: 1px solid rgba(148,163,184,.35) !important;
      border-radius: 8px;
      caret-color: #f1f5f9;
    }
    .swagger-ui .opblock-tag {
      border-bottom: 1px solid rgba(148,163,184,.16) !important;
      color: #f8fafc !important;
    }
    .swagger-ui .opblock-tag small { color: #94a3b8 !important; }
    .swagger-ui .opblock-tag svg { fill: #cbd5e1 !important; }
    .swagger-ui .expand-operation svg { fill: #cbd5e1 !important; }
    .swagger-ui .opblock {
      background: #111827 !important;
      border: 1px solid rgba(148,163,184,.2) !important;
      border-radius: 10px;
      box-shadow: none !important;
      margin: 0 0 0.65rem;
    }
    .swagger-ui .opblock .opblock-summary { border: 0 !important; }
    .swagger-ui .opblock .opblock-summary-method {
      border-radius: 6px;
      min-width: 72px;
      color: #fff !important;
    }
    .swagger-ui .opblock.opblock-get { background: rgba(59,130,246,.12) !important; border-color: rgba(59,130,246,.4) !important; }
    .swagger-ui .opblock.opblock-post { background: rgba(16,185,129,.12) !important; border-color: rgba(16,185,129,.4) !important; }
    .swagger-ui .opblock.opblock-put { background: rgba(245,158,11,.12) !important; border-color: rgba(245,158,11,.4) !important; }
    .swagger-ui .opblock.opblock-delete { background: rgba(239,68,68,.12) !important; border-color: rgba(239,68,68,.4) !important; }
    .swagger-ui .opblock.opblock-patch { background: rgba(168,85,247,.12) !important; border-color: rgba(168,85,247,.4) !important; }
    .swagger-ui .opblock .opblock-section-header {
      background: rgba(15,23,42,.85) !important;
      border-color: rgba(148,163,184,.12) !important;
      box-shadow: none !important;
      color: #e2e8f0 !important;
    }
    .swagger-ui .opblock .opblock-section-header h4,
    .swagger-ui .opblock .opblock-section-header label {
      color: #e2e8f0 !important;
    }
    .swagger-ui .opblock-body pre.microlight,
    .swagger-ui .highlight-code,
    .swagger-ui .microlight {
      background: #020617 !important;
      color: #e2e8f0 !important;
      border-radius: 8px;
    }
    .swagger-ui .responses-inner h4,
    .swagger-ui .responses-inner h5,
    .swagger-ui .response-control-media-type__title,
    .swagger-ui .response-control-media-type__accept-message {
      color: #e2e8f0 !important;
    }
    .swagger-ui .response-col_links { color: #94a3b8 !important; }
    .swagger-ui .model-box,
    .swagger-ui section.models {
      background: #111827 !important;
      border: 1px solid rgba(148,163,184,.2) !important;
      border-radius: 10px;
    }
    .swagger-ui section.models h4,
    .swagger-ui section.models.is-open h4 {
      border-color: rgba(148,163,184,.16) !important;
      color: #f1f5f9 !important;
    }
    .swagger-ui .dialog-ux .modal-ux {
      background: #0f172a !important;
      border: 1px solid rgba(148,163,184,.28) !important;
      color: #e2e8f0 !important;
      border-radius: 12px;
    }
    .swagger-ui .dialog-ux .modal-ux-header {
      border-bottom: 1px solid rgba(148,163,184,.16) !important;
    }
    .swagger-ui .dialog-ux .modal-ux-header h3,
    .swagger-ui .dialog-ux .modal-ux-content h4,
    .swagger-ui .dialog-ux .modal-ux-content p,
    .swagger-ui .dialog-ux label,
    .swagger-ui .auth-container,
    .swagger-ui .auth-container h4,
    .swagger-ui .auth-container p,
    .swagger-ui .auth-container label,
    .swagger-ui .auth-container code {
      color: #e2e8f0 !important;
    }
    .swagger-ui .wrapper { max-width: 1180px; }
    .swagger-ui .filter-container { display: none !important; }
    .midcsi-op-search {
      max-width: 1180px;
      margin: 0 auto;
      padding: 0.85rem 1.25rem 0.25rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
    }
    .midcsi-op-search label {
      font-size: 0.78rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #94a3b8;
    }
    .midcsi-op-search input {
      flex: 1 1 280px;
      min-width: 220px;
      background: #0b1220;
      color: #f1f5f9;
      border: 1px solid rgba(148,163,184,.35);
      border-radius: 8px;
      padding: 0.55rem 0.75rem;
      font: inherit;
    }
    .midcsi-op-search input:focus {
      outline: 2px solid rgba(45,212,191,.45);
      outline-offset: 1px;
      border-color: #2dd4bf;
    }
    .midcsi-op-search-count {
      font-size: 0.8rem;
      color: #94a3b8;
    }
    .midcsi-op-search-empty {
      display: none;
      max-width: 1180px;
      margin: 0 auto 1rem;
      padding: 0 1.25rem;
      color: #94a3b8;
    }
    .swagger-ui .copy-to-clipboard button { background: #1e293b !important; }
    .swagger-ui .arrow { fill: #cbd5e1 !important; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script>
    function opHaystack(opblock, tagText) {
      return [
        tagText,
        opblock.id,
        (opblock.querySelector(".opblock-summary-method") || {}).textContent,
        (opblock.querySelector(".opblock-summary-path") || {}).textContent,
        (opblock.querySelector(".opblock-summary-description") || {}).textContent,
        (opblock.querySelector(".opblock-summary-operation-id") || {}).textContent,
      ].join(" ").toLowerCase();
    }

    function applyOpSearch(query) {
      const q = String(query || "").trim().toLowerCase();
      let shown = 0;
      let total = 0;
      document.querySelectorAll(".opblock-tag-section").forEach((section) => {
        const tagText = ((section.querySelector(".opblock-tag") || {}).textContent || "");
        let visibleInTag = 0;
        section.querySelectorAll(".opblock").forEach((opblock) => {
          total += 1;
          const match = !q || opHaystack(opblock, tagText).includes(q);
          opblock.style.display = match ? "" : "none";
          if (match) {
            visibleInTag += 1;
            shown += 1;
          }
        });
        section.style.display = !q || visibleInTag ? "" : "none";
        if (q && visibleInTag) {
          const tagBtn = section.querySelector(".opblock-tag");
          const expanded = tagBtn && tagBtn.getAttribute("aria-expanded") !== "false";
          if (tagBtn && expanded === false) tagBtn.click();
        }
      });
      const count = document.getElementById("midcsi-op-search-count");
      const empty = document.getElementById("midcsi-op-search-empty");
      if (count) count.textContent = q ? shown + " / " + total + " endpoint" : total + " endpoint";
      if (empty) empty.style.display = q && shown === 0 ? "block" : "none";
    }

    function installOpSearch() {
      if (document.getElementById("midcsi-op-search")) {
        applyOpSearch(document.getElementById("midcsi-op-search").value);
        return;
      }
      const wrap = document.createElement("div");
      wrap.className = "midcsi-op-search";
      wrap.innerHTML = '<label for="midcsi-op-search">Cari</label>'
        + '<input id="midcsi-op-search" type="search" placeholder="path, method, summary, tag — contoh: ship-by-type" autocomplete="off" />'
        + '<span id="midcsi-op-search-count" class="midcsi-op-search-count"></span>';
      const empty = document.createElement("p");
      empty.id = "midcsi-op-search-empty";
      empty.className = "midcsi-op-search-empty";
      empty.textContent = "Tidak ada endpoint yang cocok.";
      const host = document.querySelector(".swagger-ui .information-container")
        || document.querySelector(".swagger-ui");
      if (!host || !host.parentNode) return;
      host.parentNode.insertBefore(wrap, host.nextSibling);
      host.parentNode.insertBefore(empty, wrap.nextSibling);
      const input = document.getElementById("midcsi-op-search");
      input.addEventListener("input", () => applyOpSearch(input.value));
      document.addEventListener("keydown", (event) => {
        if (event.key === "/" && document.activeElement !== input && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
          event.preventDefault();
          input.focus();
        }
      });
      applyOpSearch("");
    }

    window.ui = SwaggerUIBundle({
      url: ${src},
      dom_id: "#swagger-ui",
      deepLinking: true,
      persistAuthorization: true,
      docExpansion: "list",
      defaultModelsExpandDepth: -1,
      displayRequestDuration: true,
      tryItOutEnabled: true,
      filter: false,
      onComplete: function () {
        installOpSearch();
      },
    });
  </script>
</body>
</html>`;
}
