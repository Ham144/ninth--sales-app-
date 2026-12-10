import assert from "node:assert/strict";
import test from "node:test";
import { parseItemDimensionBody } from "./itemDimension.js";

test("parse GetItemDimension_Result return_value", () => {
  const parsed = {
    Envelope: {
      Body: {
        GetItemDimension_Result: { return_value: "DIM-A|DIM-B" },
      },
    },
  };
  assert.equal(parseItemDimensionBody(parsed).data, "DIM-A|DIM-B");
});

test("parse JSON di return_value", () => {
  const parsed = {
    Envelope: {
      Body: {
        GetItemDimension_Result: {
          return_value:
            '{"panjang":0,"lebar":0,"tinggi":0,"net_weight":8,"gross_weight":7,"unit_volume":0.0475}',
        },
      },
    },
  };
  assert.deepEqual(parseItemDimensionBody(parsed).data, {
    panjang: 0,
    lebar: 0,
    tinggi: 0,
    net_weight: 8,
    gross_weight: 7,
    unit_volume: 0.0475,
  });
});

test("SOAP fault dilempar", () => {
  assert.throws(
    () =>
      parseItemDimensionBody({
        Envelope: { Body: { Fault: { faultstring: "item missing" } } },
      }),
    /item missing/,
  );
});

test("SOAP faultstring object dari xml2js tidak jadi [object Object]", () => {
  assert.throws(
    () =>
      parseItemDimensionBody({
        Envelope: {
          Body: {
            Fault: {
              faultcode: { _: "soap:Server", $: { "xmlns:a": "urn:x" } },
              faultstring: {
                _: "The Item EMM20K18GW does not exist.",
                $: { "xml:lang": "en" },
              },
            },
          },
        },
      }),
    (err) => {
      assert.equal(err.status, 502);
      assert.match(err.message, /EMM20K18GW does not exist/);
      assert.doesNotMatch(err.message, /\[object Object\]/);
      return true;
    },
  );
});
