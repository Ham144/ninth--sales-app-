import mongoose from "mongoose";
import { MIDCSI_TOOLS } from "../tools.js";

const toolSchema = new mongoose.Schema(
  {
    name: String,
    description: String,
    kind: { type: String, default: "internal" },
    internal: String,
    method: String,
    path: String,
    tier: { type: String, default: "anonymous" },
    enabled: { type: Boolean, default: true },
    cacheTtlSeconds: Number,
    parameters: { type: mongoose.Schema.Types.Mixed },
    responseAllowlist: [String],
    inject: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: false },
);

/** Konfigurasi runtime tool HTTP MIDCSI. Prompt, LLM, dan sesi staf milik NexusCore. */
const agentTenantSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, default: "MIDCSI tools" },
    status: { type: String, enum: ["active", "revoked"], default: "active" },
    audience: { type: String, enum: ["internal", "public"], default: "internal" },
    tools: { type: [toolSchema], default: undefined },
    upstream: {
      baseUrl: { type: String, default: "" },
      apiKey: { type: String, default: "" },
    },
  },
  { timestamps: true },
);

export const MIDCSI_TENANT_DEFAULT = {
  slug: "midcsi",
  name: "MIDCSI tools",
  status: "active",
  audience: "internal",
  tools: MIDCSI_TOOLS,
};

export function toolRuntime(doc) {
  return {
    slug: doc?.slug || MIDCSI_TENANT_DEFAULT.slug,
    audience: doc?.audience || "internal",
    tools: Array.isArray(doc?.tools) ? doc.tools : MIDCSI_TOOLS,
    upstream: doc?.upstream && typeof doc.upstream === "object" ? doc.upstream : undefined,
  };
}

const AgentTenant = mongoose.model("AgentTenant", agentTenantSchema);
export default AgentTenant;
