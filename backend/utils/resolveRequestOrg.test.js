import assert from "node:assert/strict";
import test from "node:test";
import { loadRequestOrganization, loadSoleOrganization } from "./resolveRequestOrg.js";

function orgModel({ count, doc }) {
  return {
    countDocuments: async () => count,
    findOne: async () => doc,
    findById: async (id) => (doc && String(doc._id) === String(id) ? doc : null),
  };
}

test("x-api-key tanpa org memakai satu-satunya organisasi", async () => {
  const sole = { _id: "org1", organizationName: "CSI" };
  const OrgModel = orgModel({ count: 1, doc: sole });
  const result = await loadRequestOrganization({ user: {} }, { OrgModel, UserModel: { findById: async () => null } });
  assert.equal(result.source, "single-org");
  assert.equal(result.orgId, "org1");
  assert.equal(result.org.organizationName, "CSI");
});

test("kalau org lebih dari satu, tidak menebak", async () => {
  const OrgModel = orgModel({ count: 2, doc: { _id: "org1" } });
  const result = await loadRequestOrganization({ user: {} }, { OrgModel, UserModel: { findById: async () => null } });
  assert.equal(result.org, null);
  assert.equal(result.source, null);
});

test("loadSoleOrganization hanya jika count 1", async () => {
  assert.equal(await loadSoleOrganization(orgModel({ count: 0, doc: null })), null);
  assert.equal(await loadSoleOrganization(orgModel({ count: 2, doc: { _id: "a" } })), null);
  const one = await loadSoleOrganization(orgModel({ count: 1, doc: { _id: "a" } }));
  assert.equal(one._id, "a");
});
