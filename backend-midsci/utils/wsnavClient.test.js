import assert from "node:assert/strict";
import test from "node:test";
import {
  activeShipmentLines,
  mapCashPayload,
  mapInventoryPayload,
  mapShipByTypePayload,
  mapShipPayload,
  parseWsnavBody,
} from "./wsnavClient.js";

test("mapShipPayload OrderDate YYYY-MM-DD dan lineNo 1000", () => {
  const mapped = mapShipPayload({
    sellToCustNo: "C001",
    noSeries: "SO",
    locationCode: "OUT1",
    kodeInvoice: "INV-1",
    orderDate: new Date(2026, 11, 9),
    lines: [{ itemNo: "SKU", qty: 2, RpHargaDasar: 500 }],
  });
  assert.equal(mapped.header.orderDate, "2026-12-09");
  assert.equal(mapped.header.kodeInvoice, "INV-1");
  assert.equal(mapped.lines[0].lineNo, 1000);
  assert.equal(mapped.lines[0].unitPrice, 500);
});

test("mapShipByTypePayload tidak auto LineNo / OrderDate", () => {
  const mapped = mapShipByTypePayload({
    documentNo: "CBD123",
    sellToCustNo: "100030",
    noSeries: "SO-PLUIT",
    orderDate: "",
    locationCode: "",
    lines: [
      { lineNo: 1, type: 1, itemNo: "621.005", qty: 1, unitPrice: 30000 },
      { lineNo: 1000, type: 2, itemNo: "AN10R200MT", qty: 1, unitPrice: 1500000 },
    ],
  });
  assert.equal(mapped.header.orderDate, "");
  assert.equal(mapped.header.locationCode, "");
  assert.equal(mapped.lines[0].lineNo, 1);
  assert.equal(mapped.lines[0].type, 1);
  assert.equal(mapped.lines[1].lineNo, 1000);
  assert.equal(mapped.lines[1].type, 2);
});

test("mapCashPayload PostingDate DD-MM-YYYY", () => {
  const mapped = mapCashPayload({
    batchName: "CASH",
    customerNo: "C001",
    documentNo: "SO1",
    invoiceNo: "SI1",
    invoiceAmount: 1500.4,
    balAccountNo: "1100",
    postingDate: new Date(2026, 11, 9),
  });
  assert.equal(mapped.postingDate, "09-12-2026");
  assert.equal(mapped.invoiceAmount, 1500);
});

test("mapInventoryPayload terima SKU string", () => {
  const mapped = mapInventoryPayload({ locationCode: "OUT1", items: ["A", "B"] });
  assert.equal(mapped.items.length, 2);
  assert.equal(mapped.items[0].itemNo, "A");
});

test("activeShipmentLines buang yang sudah ada koreksi negatif", () => {
  const active = activeShipmentLines([
    { DocumentNo: "SS/1", LineNo: 10000, No: "SKU", Qty: "2" },
    { DocumentNo: "SS/1", LineNo: 20000, No: "SKU", Qty: "-2" },
    { DocumentNo: "SS/1", LineNo: 30000, No: "OTR", Qty: "1" },
  ]);
  assert.equal(active.length, 1);
  assert.equal(active[0].itemNo, "OTR");
});

test("parseWsnavBody baca return_value dan baris xmlport", () => {
  const parsed = parseWsnavBody({
    Envelope: {
      Body: {
        GetSalesShipmentLines_Result: { return_value: "ok" },
        xML_SSL: {
          SalesShipmentLines: { DocumentNo: "SS/1", LineNo: "10000", Qty: "1" },
        },
      },
    },
  });
  assert.equal(parsed.returnValue, "ok");
  assert.equal(parsed.shipmentLines[0].DocumentNo, "SS/1");
});
