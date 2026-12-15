import { NAV_CODEUNIT_NS, NAV_SOAP_OPERATIONS, defaultSoapAction } from "./navSoapXml.js";

const PAGE_FIELDS = ["URL", "USERNAME", "PASSWORD", "SOAPACTION", "XMLNS"];

/** Kredensial bersama codeunit WSNav. SOAPAction/XMLNS dari kode, bukan org. */
export const SOAP_WSNAV_CREDENTIAL_KEY = "SOAP_WSNAV_JE";

export const SOAP_CATALOG = [
  {
    id: "SOAP_PRODUCT",
    title: "Produk CSI",
    description:
      "ReadMultiple daftar item CSI. Dipakai cron sinkron produk ke hub.",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_PRODUCT",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_PRODUCT_RIL",
    title: "Produk RIL",
    description:
      "ReadMultiple item sumber RIL. Jangan tertukar dengan SOAP_PRODUCT (CSI).",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_PRODUCT_RIL",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_CUSTOMER",
    title: "Customer",
    description: "ReadMultiple master customer NAV. Dipakai cron customer.",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_CUSTOMER",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_TRANSACTION",
    title: "Sales order (insert)",
    description:
      "SalesMobileInsert — menulis sales order ke NAV. Tester hanya GET endpoint, tidak mengirim order.",
    navOp: "SalesMobileInsert",
    credentialKey: "SOAP_TRANSACTION",
    fields: PAGE_FIELDS,
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_PEMBAYARANTERTUNDA",
    title: "Pembayaran tertunda",
    description: "ReadMultiple piutang / overdue per customer (Customer_No).",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_PEMBAYARANTERTUNDA",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_CHECKSTATUSNAV",
    title: "Status dokumen",
    description: "ReadMultiple status dokumen NAV by No. (documentNo wajib saat uji).",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_CHECKSTATUSNAV",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_STOCK",
    title: "Stok bisa dijual",
    description:
      "GetInventoryByLocation — qty tersedia (tidak termasuk reserved).",
    navOp: "GetInventoryByLocation",
    credentialKey: "SOAP_STOCK",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_INVENTORY",
    title: "Inventory gudang",
    description:
      "GetInventoryOnlyByLocation — total di lokasi termasuk yang sudah reserved.",
    navOp: "GetInventoryOnlyByLocation",
    credentialKey: "SOAP_INVENTORY",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_ITEM_DIMENSION",
    title: "Dimensi item",
    description: "GetItemDimension — panjang/lebar/berat/volume satu item.",
    navOp: "GetItemDimension",
    credentialKey: "SOAP_ITEM_DIMENSION",
    fields: PAGE_FIELDS,
    writes: false,
  },
  {
    id: "SOAP_SHIP",
    title: "Ship sales order",
    description:
      "SalesOrderAutoPostingShip — posting + ship SO. OrderDate YYYY-MM-DD. ExtDoc = kode invoice max 20. Tester hanya GET.",
    navOp: NAV_SOAP_OPERATIONS.SALES_ORDER_AUTO_POSTING_SHIP,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_SHIP_BY_TYPE",
    title: "Ship sales order by type",
    description:
      "SalesOrderAutoPostingShipByType — xmlport x50038, tiap baris punya Type. LineNo dari caller (tidak di-auto). Error NAV diteruskan apa adanya.",
    navOp: NAV_SOAP_OPERATIONS.SALES_ORDER_AUTO_POSTING_SHIP_BY_TYPE,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: true,
    tester: "post",
  },
  {
    id: "SOAP_POST_INVOICE",
    title: "Post sales invoice",
    description:
      "WsPostInvoiceSO — post Sales Order (docNo = SO/…) menjadi Sales Invoice (SI/…). Tester hanya GET.",
    navOp: NAV_SOAP_OPERATIONS.WS_POST_INVOICE_SO,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_CASH_RCPT",
    title: "Jurnal kas masuk",
    description:
      "CreateCashRcptJournal — pelunasan SI. PostingDate DD-MM-YYYY. Tester hanya GET.",
    navOp: NAV_SOAP_OPERATIONS.CREATE_CASH_RCPT_JOURNAL,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_INVENTORY_MULTI",
    title: "Stok banyak item",
    description:
      "GetInventoryByLocationMultiple — qty banyak SKU di satu lokasi. GetStatelessInventory alias XML yang sama.",
    navOp: NAV_SOAP_OPERATIONS.GET_INVENTORY_BY_LOCATION_MULTIPLE,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: false,
  },
  {
    id: "SOAP_SHIPMENT_LINES",
    title: "Baris sales shipment",
    description:
      "GetSalesShipmentLines — baca baris SS/… (bukan DocumentNo SO). Void step 1, tidak undo.",
    navOp: NAV_SOAP_OPERATIONS.GET_SALES_SHIPMENT_LINES,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: false,
  },
  {
    id: "SOAP_UNDO_SHIPMENT",
    title: "Undo shipment",
    description:
      "WsUndoShipment — batalkan satu baris shipment (docNo SS/… + lineNo). Tester hanya GET.",
    navOp: NAV_SOAP_OPERATIONS.WS_UNDO_SHIPMENT,
    credentialKey: SOAP_WSNAV_CREDENTIAL_KEY,
    fields: [],
    writes: true,
    tester: "get",
  },
];

export const SOAP_CATALOG_BY_ID = Object.fromEntries(
  SOAP_CATALOG.map((row) => [row.id, row]),
);

export const publicSoapCatalog = () =>
  SOAP_CATALOG.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    navOp: row.navOp,
    credentialKey: row.credentialKey,
    fields: row.fields,
    writes: row.writes,
    tester: row.tester || "post",
    soapAction:
      row.credentialKey === SOAP_WSNAV_CREDENTIAL_KEY
        ? defaultSoapAction(row.navOp)
        : undefined,
    xmlns:
      row.credentialKey === SOAP_WSNAV_CREDENTIAL_KEY
        ? NAV_CODEUNIT_NS
        : undefined,
  }));
