import assert from "node:assert/strict";
import test from "node:test";
import { requestorLookup } from "./salesOrderRequestor.js";

test("id Mongo tetap dipakai bila valid", () => {
  const id = "656f1c2e8c1b2a3d4e5f6789";
  assert.deepEqual(requestorLookup({ _id: id, username: "andi" }), { by: "id", id });
});

test("token NexusCore tanpa id Mongo dicari lewat username", () => {
  assert.deepEqual(
    requestorLookup({ sub: "fe3dddcbca86437793b1361c0b5e215e", username: "Andi" }),
    { by: "username", username: "andi" },
  );
});

test("tanpa id dan username tidak ada requestor", () => {
  assert.equal(requestorLookup({ description: "IT" }), null);
});
