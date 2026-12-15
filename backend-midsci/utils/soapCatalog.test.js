import assert from "node:assert/strict";
import test from "node:test";
import { SOAP_CATALOG, SOAP_WSNAV_CREDENTIAL_KEY, publicSoapCatalog } from "./soapCatalog.js";
import { SOAP_PROBES } from "./soapProbe.js";

test("setiap probe punya deskripsi di catalog", () => {
  for (const id of Object.keys(SOAP_PROBES)) {
    const row = SOAP_CATALOG.find((item) => item.id === id);
    assert.ok(row, `catalog missing ${id}`);
    assert.ok(row.description?.length > 20, id);
    assert.ok(row.title);
  }
});

test("WSNav memakai satu kredensial SOAP_WSNAV_JE", () => {
  const wsnav = SOAP_CATALOG.filter((row) => row.credentialKey === SOAP_WSNAV_CREDENTIAL_KEY);
  assert.deepEqual(
    wsnav.map((row) => row.id),
    [
      "SOAP_SHIP",
      "SOAP_SHIP_BY_TYPE",
      "SOAP_POST_INVOICE",
      "SOAP_CASH_RCPT",
      "SOAP_INVENTORY_MULTI",
      "SOAP_SHIPMENT_LINES",
      "SOAP_UNDO_SHIPMENT",
    ],
  );
  for (const row of wsnav) {
    assert.equal(row.fields.length, 0);
  }
  const published = publicSoapCatalog().find((row) => row.id === "SOAP_SHIP");
  assert.match(published.soapAction, /SalesOrderAutoPostingShip$/);
  const byType = publicSoapCatalog().find((row) => row.id === "SOAP_SHIP_BY_TYPE");
  assert.match(byType.soapAction, /SalesOrderAutoPostingShipByType$/);
});
