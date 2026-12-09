import mongoose from "mongoose";
import Org from "../models/Organization.model.js";
import UserRefrensi from "../models/User.model.js";

export const resolveOrgId = (orgRef) => {
  if (!orgRef) return null;

  if (typeof orgRef === "string" && mongoose.isValidObjectId(orgRef)) {
    return orgRef;
  }

  if (orgRef instanceof mongoose.Types.ObjectId) {
    return String(orgRef);
  }

  if (typeof orgRef === "object" && orgRef._id) {
    return String(orgRef._id);
  }

  return null;
};

export const loadRequestOrganization = async (req, { OrgModel = Org, UserModel = UserRefrensi } = {}) => {
  if (req.user?._id) {
    const found = UserModel.findById(req.user._id);
    const requestor =
      found && typeof found.populate === "function" ? await found.populate("org") : await found;
    if (requestor?.org) {
      return {
        orgId: String(requestor.org._id || requestor.org),
        org: requestor.org,
        source: "user.populate",
      };
    }
  }

  const orgId = resolveOrgId(req.user?.org);
  if (orgId) {
    const org = await OrgModel.findById(orgId);
    if (org) {
      return {
        orgId,
        org,
        source: "token.org",
      };
    }
  }

  const sole = await loadSoleOrganization(OrgModel);
  if (sole) {
    return {
      orgId: String(sole._id),
      org: sole,
      source: "single-org",
    };
  }

  return {
    orgId: null,
    org: null,
    source: null,
  };
};

/** Multi-tenant sudah dibatalkan. Kalau DB cuma satu org, integrasi x-api-key tidak wajib kirim org. */
export async function loadSoleOrganization(OrgModel = Org) {
  const count = await OrgModel.countDocuments();
  if (count !== 1) return null;
  return OrgModel.findOne();
}
