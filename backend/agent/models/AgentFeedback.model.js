import mongoose from "mongoose";

const sourceSchema = new mongoose.Schema(
  {
    name: String,
    appId: String,
    scope: String,
    slugs: [String],
  },
  { _id: false },
);

const agentFeedbackSchema = new mongoose.Schema(
  {
    sessionId: { type: String, default: "" },
    userId: String,
    username: String,
    question: { type: String, required: true },
    reply: { type: String, required: true },
    note: { type: String, default: "" },
    sources: { type: [sourceSchema], default: [] },
    status: { type: String, enum: ["open", "reviewed"], default: "open" },
  },
  { timestamps: true },
);

const AgentFeedback = mongoose.model("AgentFeedback", agentFeedbackSchema);
export default AgentFeedback;
