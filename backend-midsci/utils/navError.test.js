import assert from "node:assert/strict";
import test from "node:test";
import { extractNavErrorText, humanizeNavError, USER_SALES_ORDER_FAIL } from "./navError.js";

const blob = {
  error: true,
  code: {
    _: "a:Microsoft.Dynamics.Nav.Types.Exceptions.NavCSideValidateTableRelationException",
    $: { "xmlns:a": "urn:microsoft-dynamics-schemas/error" },
  },
  message: {
    _: "The field Sell-to Customer No. of table Sales Header contains a value (I12610) that cannot be found in the related table (Customer).",
    $: { "xml:lang": "en-US" },
  },
};

test("extractNavErrorText membaca fault xml2js", () => {
  assert.match(extractNavErrorText(blob), /I12610/);
});

test("humanizeNavError hanya template end user", () => {
  const text = humanizeNavError(blob);
  assert.equal(text, USER_SALES_ORDER_FAIL);
  assert.equal(text.includes("xmlns"), false);
  assert.equal(text.includes("I12610"), false);
  assert.equal(text.includes("SOAP"), false);
});
