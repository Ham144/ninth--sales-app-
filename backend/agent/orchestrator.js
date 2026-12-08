/**
 * Hub turn entry. Production: when AI_SERVICE_URL is set and complete/execute are
 * not injected, the turn runs only in ai-service (Python). The Node loop below
 * remains for unit tests that inject complete/execute — not a staging fallback.
 */
import { exactNeedles } from "../utils/knowledgeIndex.js";
import { aiServiceEnabled, runTurnViaAiService } from "./aiServiceClient.js";
import {
  BUDGET_MESSAGE,
  capabilityReply,
  expandEmptyToolReply,
  isSelfCapabilityQuestion,
  presentReply,
  systemPromptFor,
} from "./guardrails.js";
import { completeChat, normalizeModelMode, openAiTools, resolveLlm, toLlmMessages } from "./llm.js";
import { windowMessages } from "./memory.js";
import {
  actionFromSession,
  activeTools,
  executeTool,
  knowledgePrefetch,
  parseArgs,
  salesOrderLookup,
  wrapToolResult,
} from "./tools.js";

function knowledgeSlugs(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const out = [];
  for (const row of rows) {
    const slug = String(row?.slug || "").trim();
    if (slug && !out.includes(slug)) out.push(slug);
  }
  return out;
}

export function sourceEventsFromTool(name, args = {}, payload = null) {
  if (name === "search_knowledge") {
    const slugs = knowledgeSlugs(payload);
    const rooms = [
      ...new Set(
        [args?.appId, ...(Array.isArray(payload?.data) ? payload.data.map((row) => row?.appId) : [])]
          .map((value) => String(value || "").trim())
          .filter(Boolean),
      ),
    ];
    if (!rooms.length) {
      return [
        {
          type: "tool",
          name,
          appId: "",
          scope: exactNeedles(args?.q).length ? "exact" : "missing",
          slugs,
        },
      ];
    }
    return rooms.map((appId) => ({ type: "tool", name, appId, scope: "room", slugs }));
  }
  if (name === "hub_apps") {
    const apps = payload?.data?.apps || payload?.apps || [];
    return apps
      .map((app) => String(app?.id || "").trim())
      .filter(Boolean)
      .map((appId) => ({ type: "tool", name: "hub_apps", appId, scope: "catalog" }));
  }
  return [{ type: "tool", name, appId: "", scope: "" }];
}

function chunkText(text, size = 48) {
  const chunks = [];
  for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
  return chunks;
}

export async function runTurn({
  tenant,
  session,
  message,
  context = "",
  customerId,
  toolAllowlist,
  limiter,
  fetchImpl,
  complete = completeChat,
  execute = executeTool,
  onEvent,
  env = process.env,
  knowledgeAppId = null,
}) {
  const text = String(message || "").trim();
  if (!text) {
    const error = new Error("message wajib");
    error.status = 400;
    throw error;
  }
  if (text.length > 2000) {
    const error = new Error("message terlalu panjang");
    error.status = 400;
    throw error;
  }

  const budget = tenant.dailyTokenBudget ?? 200000;
  const publicVisitor = tenant.audience === "public";
  const spent = publicVisitor && limiter ? await limiter.getSpent(tenant.slug || tenant._id) : 0;
  session.messages = session.messages || [];
  session.messages.push({
    role: "user",
    content: text,
    context: String(context || "").trim().slice(0, 1200),
    createdAt: new Date().toISOString(),
  });

  if (publicVisitor && spent >= budget) {
    session.messages.push({
      role: "assistant",
      content: BUDGET_MESSAGE,
      createdAt: new Date().toISOString(),
    });
    return {
      reply: BUDGET_MESSAGE,
      toolCallsUsed: [],
      tokensUsed: 0,
      handoffRequested: false,
      budgetExceeded: true,
    };
  }
  
  session.modelMode = normalizeModelMode(session.modelMode);
  const llm = resolveLlm(tenant, env, session.modelMode);
  const completeFn = complete || completeChat;
  const baseExecute = execute || executeTool;
  const executeFn = async (input) => {
    if (knowledgeAppId && input?.tool?.name === "search_knowledge") {
      return baseExecute({
        ...input,
        args: { ...(input.args || {}), appId: knowledgeAppId },
      });
    }
    return baseExecute(input);
  };
  const injected = complete !== completeChat || execute !== executeTool;
  if (aiServiceEnabled(env) && !injected) {
    return runTurnViaAiService({
      tenant,
      session,
      message: text,
      customerId,
      toolAllowlist,
      onEvent,
      env,
      fetchImpl,
      llm,
      knowledgeAppId,
    });
  }
  const tools = activeTools(tenant, customerId, toolAllowlist);
  const maxIter = tenant.maxToolIterations || 4;
  let tokensUsed = 0;
  const toolCallsUsed = [];
  let reply = "";
  let streamedTokens = false;
  const emitToken = onEvent
    ? (text) => {
        const piece = String(text || "");
        if (!piece) return;
        streamedTokens = true;
        onEvent({ type: "token", text: piece });
      }
    : undefined;
  if (isSelfCapabilityQuestion(text)) {
    const reply = capabilityReply(tools);
    session.messages.push({
      role: "assistant",
      content: reply,
      createdAt: new Date().toISOString(),
    });
    for (const piece of chunkText(reply)) emitToken?.(piece);
    return {
      reply,
      toolCallsUsed: [],
      tokensUsed: 0,
      action: null,
      handoffRequested: Boolean(session.handoffRequested),
      budgetExceeded: false,
    };
  }
  const orderLookup = salesOrderLookup(text);
  const orderTool = orderLookup && tools.find((tool) => tool.name === "sales_orders");
  if (orderTool) {
    onEvent?.({ type: "tool", name: "sales_orders" });
    const started = Date.now();
    const result = await executeFn({
      tool: orderTool,
      args: orderLookup,
      customerId,
      fetchImpl,
      upstream: tenant.upstream,
      limiter,
    });
    toolCallsUsed.push({
      name: "sales_orders",
      args: orderLookup,
      latencyMs: Date.now() - started,
      customerInjected: false,
    });
    const callId = "order_lookup";
    session.messages.push({
      role: "assistant",
      content: "",
      toolCalls: [
        {
          id: callId,
          type: "function",
          function: { name: "sales_orders", arguments: JSON.stringify(orderLookup) },
        },
      ],
      createdAt: new Date().toISOString(),
    });
    session.messages.push({
      role: "tool",
      toolCallId: callId,
      toolName: "sales_orders",
      content: wrapToolResult("sales_orders", result.payload),
      createdAt: new Date().toISOString(),
    });
  }

  const knowledgeLookup = !orderLookup ? knowledgePrefetch(text) : null;
  if (knowledgeLookup && knowledgeAppId) knowledgeLookup.appId = knowledgeAppId;
  const knowledgeTool =
    knowledgeLookup && tools.find((tool) => tool.name === "search_knowledge");
  if (knowledgeTool) {
    const started = Date.now();
    const result = await executeFn({
      tool: knowledgeTool,
      args: knowledgeLookup,
      customerId,
      fetchImpl,
      upstream: tenant.upstream,
      limiter,
    });
    for (const event of sourceEventsFromTool("search_knowledge", knowledgeLookup, result?.payload)) {
      onEvent?.(event);
    }
    toolCallsUsed.push({
      name: "search_knowledge",
      args: knowledgeLookup,
      latencyMs: Date.now() - started,
      customerInjected: false,
    });
    const callId = "knowledge_prefetch";
    session.messages.push({
      role: "assistant",
      content: "",
      toolCalls: [
        {
          id: callId,
          type: "function",
          function: { name: "search_knowledge", arguments: JSON.stringify(knowledgeLookup) },
        },
      ],
      createdAt: new Date().toISOString(),
    });
    session.messages.push({
      role: "tool",
      toolCallId: callId,
      toolName: "search_knowledge",
      content: wrapToolResult("search_knowledge", result.payload),
      createdAt: new Date().toISOString(),
    });
  }

  for (let i = 0; i < maxIter; i += 1) {
    const messages = toLlmMessages(
      systemPromptFor(tenant),
      windowMessages(session.messages, tenant.memoryWindowSize || 12),
    );
    let completion;
    try {
      completion = await completeFn({
        ...llm,
        messages,
        tools: openAiTools(tools),
        fetchImpl,
        onToken: emitToken,
      });
    } catch (error) {
      if (!llm.fallbackModel || error.status === 409 || error.status === 503) throw error;
      completion = await completeFn({
        ...llm,
        model: llm.fallbackModel,
        messages,
        tools: openAiTools(tools),
        fetchImpl,
        onToken: emitToken,
      });
    }

    tokensUsed += completion.usage?.total_tokens || 0;
    session.model = completion.model || llm.model;
    const calls = completion.toolCalls || [];
    if (!calls.length) {
      reply = expandEmptyToolReply(
        presentReply(completion.content) || "Saya tidak menemukan jawaban dari data yang tersedia.",
        session.messages,
      );
      session.messages.push({
        role: "assistant",
        content: reply,
        createdAt: new Date().toISOString(),
      });
      if (!streamedTokens) {
        for (const piece of chunkText(reply)) emitToken?.(piece);
      }
      break;
    }

    session.messages.push({
      role: "assistant",
      content: completion.content || "",
      toolCalls: calls,
      createdAt: new Date().toISOString(),
    });

    for (const call of calls) {
      const name = call.function?.name || call.name;
      const tool = tools.find((item) => item.name === name);
      const args = parseArgs(call.function?.arguments ?? call.arguments);
      if (name === "search_knowledge" && knowledgeAppId) args.appId = knowledgeAppId;
      const started = Date.now();
      const result = tool
        ? await executeFn({
            tool,
            args,
            customerId,
            fetchImpl,
            upstream: tenant.upstream,
            limiter,
          })
        : {
            payload: { error: "Tool tidak dikenal" },
            observedAt: new Date().toISOString(),
          };
      for (const event of sourceEventsFromTool(name, args, result?.payload)) onEvent?.(event);
      if (result.handoff) session.handoffRequested = true;
      toolCallsUsed.push({
        name,
        args,
        latencyMs: Date.now() - started,
        customerInjected: Boolean(customerId && tool?.inject),
      });
      session.messages.push({
        role: "tool",
        toolCallId: call.id || `call_${toolCallsUsed.length}`,
        toolName: name,
        content: wrapToolResult(name, result.payload),
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (!reply) {
    reply = "Saya belum bisa menyelesaikan permintaan itu dari data yang tersedia.";
    session.messages.push({
      role: "assistant",
      content: reply,
      createdAt: new Date().toISOString(),
    });
  }

  const action = actionFromSession(session.messages);
  const last = session.messages[session.messages.length - 1];
  const proposedThisTurn = toolCallsUsed.some((call) => call.name === "propose_sales_order");
  if (action && last?.role === "assistant") {
    last.action = action;
    if (proposedThisTurn) {
      reply = "Draf sales order ada di kartu. Periksa lalu tekan Kirim. Belum terkirim ke NAV.";
      last.content = reply;
    }
  }

  if (publicVisitor && limiter) await limiter.addSpent(tenant.slug || tenant._id, tokensUsed);
  return {
    reply,
    toolCallsUsed,
    tokensUsed,
    action,
    handoffRequested: Boolean(session.handoffRequested),
    budgetExceeded: false,
  };
}
