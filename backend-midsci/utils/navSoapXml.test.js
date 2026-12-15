import assert from "node:assert/strict";
import test from "node:test";
import {
  NAV_CODEUNIT_NS,
  NAV_SOAP_OPERATIONS,
  NAV_XMLPORTS,
  buildCreateCashRcptJournalXml,
  buildGetInventoryByLocationMultipleXml,
  buildGetSalesShipmentLinesXml,
  buildSalesOrderAutoPostingShipByTypeXml,
  buildSalesOrderAutoPostingShipXml,
  buildSoapXml,
  buildWsPostInvoiceSOXml,
  buildWsUndoShipmentXml,
  formatNavCashRcptPostingDate,
  formatNavOrderDate,
  toNavDocumentNo,
} from "./navSoapXml.js";

test("toNavDocumentNo memotong max 20", () => {
  assert.equal(toNavDocumentNo("SHORT-OK"), "SHORT-OK");
  assert.equal(toNavDocumentNo("ABCDEFGHIJKLMNOPQRSTUVWXYZ"), "GHIJKLMNOPQRSTUVWXYZ");
});

test("tanggal ship YYYY-MM-DD, cash DD-MM-YYYY", () => {
  const d = new Date(2026, 11, 9);
  assert.equal(formatNavOrderDate(d), "2026-12-09");
  assert.equal(formatNavCashRcptPostingDate(d), "09-12-2026");
});

test("SalesOrderAutoPostingShip memakai x50032 dan ExtDoc", () => {
  const xml = buildSalesOrderAutoPostingShipXml({
    header: {
      documentNo: "SO0001",
      sellToCustNo: "C001",
      orderDate: "2026-12-09",
      locationCode: "OUT1",
      noSeries: "SO",
      kodeInvoice: "INV-1",
    },
    lines: [
      {
        documentNo: "SO0001",
        lineNo: 1000,
        itemNo: "SKU1",
        qty: 2,
        unitPrice: 1000,
        lineDiscountAmount: 0,
      },
    ],
  });
  assert.match(xml, /<SalesOrderAutoPostingShip xmlns="urn:microsoft-dynamics-schemas\/codeunit\/WSNav">/);
  assert.match(xml, new RegExp(NAV_XMLPORTS.salesHeader));
  assert.match(xml, /<ExtDoc>INV-1<\/ExtDoc>/);
  assert.match(xml, /<OrderDate>2026-12-09<\/OrderDate>/);
  assert.match(xml, /<ItemNo>SKU1<\/ItemNo>/);
});

test("SalesOrderAutoPostingShipByType memakai x50038 dan Type", () => {
  const xml = buildSalesOrderAutoPostingShipByTypeXml({
    header: {
      documentNo: "CBD123",
      sellToCustNo: "100030",
      orderDate: "",
      locationCode: "",
      noSeries: "SO-PLUIT",
      kodeInvoice: "",
    },
    lines: [
      {
        documentNo: "CBD123",
        lineNo: 1,
        type: 1,
        itemNo: "621.005",
        qty: 1,
        unitPrice: 30000,
        lineDiscountAmount: 0,
      },
      {
        documentNo: "CBD123",
        lineNo: 1000,
        type: 2,
        itemNo: "AN10R200MT",
        qty: 1,
        unitPrice: 1500000,
        lineDiscountAmount: 0,
      },
    ],
  });
  assert.match(xml, /<SalesOrderAutoPostingShipByType xmlns="urn:microsoft-dynamics-schemas\/codeunit\/WSNav">/);
  assert.match(xml, new RegExp(NAV_XMLPORTS.salesHeaderByType));
  assert.match(xml, /<Type>1<\/Type>/);
  assert.match(xml, /<Type>2<\/Type>/);
  assert.match(xml, /<LineNo>1<\/LineNo>/);
  assert.match(xml, /<LineNo>1000<\/LineNo>/);
  assert.doesNotMatch(xml, /x50032/);
});

test("GetSalesShipmentLines memakai cod_DocNumber dan x50031", () => {
  const xml = buildGetSalesShipmentLinesXml({ codDocNumber: "SS/26/0001" });
  assert.match(xml, /<GetSalesShipmentLines xmlns=/);
  assert.match(xml, /<cod_DocNumber>SS\/26\/0001<\/cod_DocNumber>/);
  assert.match(xml, new RegExp(NAV_XMLPORTS.salesShipmentLines));
});

test("WsUndoShipment docNo + lineNo", () => {
  const xml = buildWsUndoShipmentXml({ docNo: "SS/26/0001", lineNo: 10000 });
  assert.match(xml, /<WsUndoShipment xmlns=/);
  assert.match(xml, /<docNo>SS\/26\/0001<\/docNo>/);
  assert.match(xml, /<lineNo>10000<\/lineNo>/);
});

test("CreateCashRcptJournal PostingDate dan x50035", () => {
  const xml = buildCreateCashRcptJournalXml({
    batchName: "CASH",
    postingDate: "09-12-2026",
    documentNo: "SO0001",
    customerNo: "C001",
    customerName: "Toko A",
    invoiceNo: "SI0001",
    invoiceAmount: 15000,
    balAccountNo: "1100",
  });
  assert.match(xml, /<CreateCashRcptJournal xmlns=/);
  assert.match(xml, /<PostingDate>09-12-2026<\/PostingDate>/);
  assert.match(xml, new RegExp(NAV_XMLPORTS.paymentJournal));
  assert.match(xml, /<InvoiceAmount>15000<\/InvoiceAmount>/);
});

test("inventory multi + dispatcher GetStatelessInventory", () => {
  const xml = buildGetInventoryByLocationMultipleXml({
    items: [{ itemNo: "A" }, { itemNo: "B" }],
    locationCode: "OUT1",
  });
  assert.match(xml, /<GetInventoryByLocationMultiple xmlns=/);
  assert.match(xml, new RegExp(NAV_XMLPORTS.inventoryPerLocation));
  assert.equal((xml.match(/<ItemNo>/g) || []).length, 2);

  const alias = buildSoapXml(NAV_SOAP_OPERATIONS.GET_STATELESS_INVENTORY, {
    items: [{ sku: "Z" }],
    locationCode: "OUT1",
  });
  assert.match(alias, /<GetStatelessInventory xmlns=/);
  assert.match(alias, /<ItemNo>Z<\/ItemNo>/);
  assert.match(alias, new RegExp(NAV_CODEUNIT_NS));
});

test("WsPostInvoiceSO docNo via builder dan dispatcher", () => {
  const xml = buildWsPostInvoiceSOXml({ docNo: "SO/26/0001" });
  assert.match(xml, /<WsPostInvoiceSO xmlns="urn:microsoft-dynamics-schemas\/codeunit\/WSNav">/);
  assert.match(xml, /<docNo>SO\/26\/0001<\/docNo>/);

  const viaDispatch = buildSoapXml(NAV_SOAP_OPERATIONS.WS_POST_INVOICE_SO, {
    docNo: "SO/26/0002",
  });
  assert.match(viaDispatch, /<docNo>SO\/26\/0002<\/docNo>/);
});

test("buildSoapXml menolak op asing", () => {
  assert.throws(() => buildSoapXml("UnknownNavOp", {}), /tidak dikenal/);
});
