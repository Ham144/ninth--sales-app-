import { useEffect, useRef, useState } from "react";
import { agentJson, chatToken, clearChatToken } from "../api/agentApi";
import { API_BASE } from "../api/http";
import { hubApi } from "../api/hubApi";
import { SalesOrderDraft } from "../components/SalesOrderDraft.jsx";
import { renderReply } from "../lib/renderReply.jsx";
import { navigate } from "../lib/router.jsx";
import { useChatStore } from "../store/chatStore";
import { useAuthStore } from "../store/authStore";

const PROMPTS = [
  "Cari produk kipas angin yang murah berkwalitas",
  "Piutang customer",
  "apa aplikasi pembuat SO",
  "Customer dengan piutang terbesar",
  "tolong cek invoice ini",
  "Apa update terbaru aplikasi CSI super pos",
  "mau mencatat barang masuk dari invoice RIL, pakai aplikasi apa",
  "cara buat promo di app csi super pos",
  "cara menggunakan stok opname gimana",
];

const TOOL_LABEL = {
  search_products: "Mencari produk",
  product_detail: "Membuka detail produk",
  stock_by_location: "Membaca stok per lokasi",
  customer_lookup: "Mencari customer",
  overdue_lookup: "Membaca piutang",
  sales_orders: "Membaca sales order",
  hub_apps: "Mencari aplikasi dan panduan",
  list_locations: "Membuka daftar lokasi",
  search_knowledge: "Membaca panduan internal",
  propose_sales_order: "Menyiapkan draf sales order",
};

const STATUS_LABEL = {
  done: "selesai",
  pending: "pending",
  failed: "gagal",
  cancelled: "batal",
};

function presentReply(text) {
  return String(text || "")
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, "")
    .replace(/Data ini diperbarui pada\s*\.?\s*/gi, "")
    .replace(/Silakan hubungi lokasi yang sesuai untuk informasi lebih lanjut\.?\s*/gi, "")
    .replace(/\blokasi walk-in\b/gi, "lokasi")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function plainPreview(text) {
  return presentReply(text)
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .slice(0, 90);
}

function ToolIcon({ name }) {
  const common = {
    viewBox: "0 0 16 16",
    width: "15",
    height: "15",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.4",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };
  if (name === "search_products" || name === "customer_lookup") {
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="4.2" />
        <path d="M10.2 10.2 13 13" />
      </svg>
    );
  }
  if (name === "stock_by_location" || name === "list_locations") {
    return (
      <svg {...common}>
        <path d="M8 1.6 13.2 4.2 8 6.8 2.8 4.2 8 1.6Z" />
        <path d="M2.8 4.2v7.2L8 14.2l5.2-2.8V4.2" />
        <path d="M8 6.8v7.4" />
      </svg>
    );
  }
  if (name === "overdue_lookup" || name === "sales_orders") {
    return (
      <svg {...common}>
        <path d="M4 2.2h6.2L13 5v8.8H4V2.2Z" />
        <path d="M10.2 2.2V5H13" />
        <path d="M6 8.2h5M6 10.6h3.4" />
      </svg>
    );
  }
  if (name === "search_knowledge" || name === "product_detail") {
    return (
      <svg {...common}>
        <path d="M3 2.4h7.2A2.2 2.2 0 0 1 12.4 4.6V14H5.2A2.2 2.2 0 0 1 3 11.8V2.4Z" />
        <path d="M6 5.4h4.2M6 8h4.2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="8" cy="8" r="5.2" />
      <path d="M8 5.2v3.1l2 1.2" />
    </svg>
  );
}

function greet(name) {
  const hour = new Date().getHours();
  const hello =
    hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
  return name ? `${hello}, ${name}` : hello;
}

function AppGlyph({ app }) {
  const letter = (app.title || "?").slice(0, 1).toUpperCase();
  const box = "h-9 w-9 shrink-0 rounded-xl border border-leaf/15 bg-white object-cover";
  if (app.iconUrl) {
    return <img className={box} src={app.iconUrl} alt="" />;
  }
  return (
    <span className={`${box} grid place-items-center font-display text-sm text-leaf-deep`}>{letter}</span>
  );
}

export default function PlaygroundPage() {
  const user = useAuthStore((state) => state.user);
  const activeId = useChatStore((state) => state.activeId);
  const nonce = useChatStore((state) => state.nonce);
  const [apps, setApps] = useState([]);
  // const [updates, setUpdates] = useState([]);
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState("");
  const [input, setInput] = useState("");
  const [toolsUsed, setToolsUsed] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinned, setPinned] = useState("");
  const [modelMode, setModelMode] = useState("pas");
  const [modelModes, setModelModes] = useState([]);
  const [canSelectModel, setCanSelectModel] = useState(false);
  const abortRef = useRef(null);
  const ignoreNext = useRef(false);
  const turnRef = useRef(0);
  const box = useRef(null);

  useEffect(() => {
    let cancel = false;
    Promise.all([
      hubApi.listApps().catch(() => ({ data: [] })),
      // hubApi.listUpdates().catch(() => ({ data: [] })),
    ]).then(([appRes]) => {
      if (cancel) return;
      setApps((appRes?.data || []).filter((app) => app.active !== false && app.url));
      // setUpdates(
      //   (updateRes?.data || []).filter((entry) => !["pending", "failed"].includes(entry.status)).slice(0, 12),
      // );
    });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setModelModes([]);
      setCanSelectModel(false);
      setModelMode("pas");
      return undefined;
    }
    let cancel = false;
    agentJson("/api/v1/agent/model-modes")
      .then((data) => {
        if (cancel) return;
        const modes = (data.modes || []).filter((mode) => mode.available !== false);
        setModelModes(modes);
        setCanSelectModel(Boolean(data.canSelect) && modes.length > 1);
        setModelMode((current) => (modes.some((mode) => mode.id === current) ? current : "pas"));
      })
      .catch(() => {
        if (cancel) return;
        setModelModes([]);
        setCanSelectModel(false);
        setModelMode("pas");
      });
    return () => {
      cancel = true;
    };
  }, [user]);

  useEffect(() => {
    if (ignoreNext.current) {
      ignoreNext.current = false;
      return undefined;
    }
    abortRef.current?.abort();
    turnRef.current += 1;
    setBusy(false);
    if (!activeId) {
      setMessages([]);
      setSessionId("");
      setToolsUsed([]);
      setPinned("");
      setError("");
      return undefined;
    }
    let cancel = false;
    agentJson(`/api/v1/agent/sessions/${activeId}`)
      .then((data) => {
        if (cancel) return;
        setSessionId(String(data.sessionId || activeId));
        setMessages(data.messages || []);
        setModelMode(data.modelMode === "kuat" || data.modelMode === "precise" ? "kuat" : data.modelMode === "hemat" ? "hemat" : "pas");
        setToolsUsed([]);
        setError("");
      })
      .catch((err) => {
        if (!cancel) setError(err.message || "Percakapan tidak bisa dibuka");
      });
    return () => {
      cancel = true;
    };
  }, [activeId, nonce]);

  const sendText = async (raw) => {
    const message = String(raw || "").trim();
    if (!message || busy) return;
    if (!user) {
      navigate("/login");
      return;
    }
    setError("");
    setBusy(true);
    setInput("");
    setToolsUsed([]);
    if (box.current) box.current.style.height = "auto";
    setMessages((rows) => [
      ...rows,
      { role: "user", content: message },
      { role: "assistant", content: "", pending: true },
    ]);
    const turn = ++turnRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let token = await chatToken();
      let response = await fetch(`${API_BASE}/api/v1/agent/chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message,
          context: pinned || undefined,
          sessionId: sessionId || undefined,
          modelMode,
          stream: true,
        }),
      });
      if (response.status === 401) {
        clearChatToken();
        token = await chatToken();
        response = await fetch(`${API_BASE}/api/v1/agent/chat`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message,
            context: pinned || undefined,
            sessionId: sessionId || undefined,
            modelMode,
            stream: true,
          }),
        });
      }
      if (!response.ok || !response.body) {
        const failed = await response.json().catch(() => ({}));
        throw new Error(failed.message || `HTTP ${response.status}`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let draft = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        if (turn !== turnRef.current) return;
        for (const part of parts) {
          const eventName = part.match(/^event: (.+)$/m)?.[1];
          const dataLine = part.match(/^data: (.+)$/m)?.[1];
          if (!dataLine) continue;
          const data = JSON.parse(dataLine);
          if (eventName === "tool") {
            setToolsUsed((names) => [...names, data.name].filter(Boolean));
          }
          if (eventName === "token") {
            draft += data.text || "";
            const snapshot = draft;
            setMessages((rows) => {
              const next = [...rows];
              const last = next[next.length - 1];
              if (last?.role === "assistant" && last.pending) {
                next[next.length - 1] = { role: "assistant", content: snapshot, pending: true };
              } else {
                next.push({ role: "assistant", content: snapshot, pending: true });
              }
              return next;
            });
          }
          if (eventName === "done") {
            const id = String(data.sessionId || "");
            setSessionId(id);
            if (id && useChatStore.getState().activeId !== id) {
              ignoreNext.current = true;
              useChatStore.getState().openSession(id);
            }
            useChatStore.getState().touchList();
            setMessages((rows) => {
              const next = [...rows];
              const last = next[next.length - 1];
              const action = data.action || null;
              if (last?.role === "assistant") {
                next[next.length - 1] = {
                  role: "assistant",
                  content: data.reply || last.content,
                  action,
                };
              } else if (data.reply || action) {
                next.push({ role: "assistant", content: data.reply || "", action });
              }
              return next;
            });
          }
          if (eventName === "error") throw new Error(data.message || "Agent gagal");
        }
      }
    } catch (err) {
      if (turn !== turnRef.current) return;
      if (err?.name === "AbortError") {
        setMessages((rows) => {
          const next = [...rows];
          const last = next[next.length - 1];
          if (last?.pending) next[next.length - 1] = { role: "assistant", content: last.content };
          return next;
        });
      } else {
        setError(err.message || "Gagal mengirim pesan");
      }
    } finally {
      if (turn === turnRef.current) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    sendText(input);
  };

  const empty = messages.length === 0;
  const name = user?.name || user?.username || "";

  const openApp = (url) => window.open(url, "_blank", "noopener,noreferrer");

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      {!empty && apps.length > 0 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-leaf/10 bg-white/70 px-4 py-2" aria-label="Aplikasi">
          {apps.map((app) => (
            <button
              key={app.id}
              type="button"
              title={app.description || app.title}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-leaf/15 bg-white px-2.5 py-1 text-sm text-ink"
              onClick={() => openApp(app.url)}
            >
              <AppGlyph app={app} />
              <span>{app.title}</span>
            </button>
          ))}
        </div>
      )}
      <div className={`min-h-0 flex-1 overflow-y-auto${empty ? "" : " thread live"}`}>
        {empty ? (
          <div className="mx-auto flex w-full max-w-2xl flex-col px-6 py-10">
            <p className="m-0 text-xs font-bold tracking-[0.14em] text-leaf uppercase">
              Copilot internal
            </p>
            <h1 className="mt-2 font-display text-3xl leading-tight text-ink">{greet(name)}</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Stok per lokasi, harga Web, customer toko, piutang, dan order terakhir.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {PROMPTS.slice(0, 6).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="rounded-full border border-leaf/15 bg-white px-3 py-1.5 text-left text-sm text-ink hover:border-leaf/40"
                  onClick={() => sendText(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
            {apps.length > 0 && (
              <div className="mt-8">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h2 className="m-0 font-sans text-xs font-bold tracking-wide text-ink-soft uppercase">
                    Aplikasi
                  </h2>
                  <button type="button" className="text-sm text-leaf-deep" onClick={() => navigate("/apps")}>
                    Semua
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {apps.slice(0, 8).map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-leaf/15 bg-white px-3 py-2 text-left hover:border-leaf/35"
                      onClick={() => openApp(app.url)}
                    >
                      <AppGlyph app={app} />
                      <span className="min-w-0">
                        <strong className="block truncate text-sm font-semibold">{app.title}</strong>
                        <span className="block truncate text-xs text-ink-soft">{app.description || ""}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* {updates.length > 0 && (
              <div className="welcome-block">
                <div className="welcome-label">
                  <h2>Cek update terbaru aplikasi CSI&RIL</h2>
                  <button type="button" className="text-link" onClick={() => navigate("/updates")}>
                    Semua update
                  </button>
                </div>
                <div className="news-list">
                  {updates.map((entry, index) => (
                    <button
                      key={entry.id || entry._id}
                      type="button"
                      className="news-line"
                      onClick={() => navigate("/updates")}
                    >
                      <span className="news-rank">{index + 1}.</span>
                      <strong>{entry.projectTitle}</strong>
                      <span className="news-task">{entry.task}</span>
                      <span className={`news-status status-${entry.status || "pending"}`}>
                        {STATUS_LABEL[entry.status] || entry.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )} */}
          </div>
        ) : (
          <>
          <div className="thread-spacer" />
          <div className="thread-col">
            {messages.map((item, index) => {
              if (item.role === "assistant" && !item.pending && !presentReply(item.content) && !item.action) return null;
              const latestUser = messages.findLastIndex((row) => row.role === "user");
              const showSteps = busy && item.role === "user" && index === latestUser;
              const lastAssistant = messages.findLast((row) => row.role === "assistant");
              const waitingOnTools =
                Boolean(lastAssistant?.pending) && !String(lastAssistant?.content || "").trim();
              const steps = toolsUsed.length ? toolsUsed : ["prepare"];
              return (
                <div key={`${item.role}-${index}`}>
                  <div className={`turn ${item.role}`}>
                    {item.role === "assistant" ? (
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-leaf text-[11px] font-bold text-white" aria-hidden="true">
                        C
                      </span>
                    ) : null}
                    <div
                      className={`chat-bubble ${item.role}${item.pending ? " pending" : ""}${
                        item.role === "assistant" && pinned && presentReply(item.content) === pinned ? " pinned" : ""
                      }`}
                    >
                      {item.role === "assistant" && item.pending && !String(item.content || "").trim() ? (
                        <span className="thinking" aria-label="Menyusun jawaban">
                          <span />
                          <span />
                          <span />
                        </span>
                      ) : item.role === "assistant" ? (
                        <>
                          {item.action?.kind === "sales_order_draft"
                            ? null
                            : presentReply(item.content)
                              ? renderReply(presentReply(item.content))
                              : null}
                          {item.action?.kind === "sales_order_draft" ? (
                            <SalesOrderDraft
                              action={item.action}
                              disabled={busy}
                              onOutcome={(result) => {
                                if (result?.ok) return;
                                setMessages((rows) => [
                                  ...rows,
                                  {
                                    role: "assistant",
                                    content: result.message || "Sales order tidak terkirim. Hubungi tim terkait.",
                                  },
                                ]);
                              }}
                            />
                          ) : null}
                        </>
                      ) : (
                        item.content
                      )}
                      {item.pending && String(item.content || "").trim() ? <span className="caret" /> : null}
                    </div>
                    {item.role === "assistant" && !item.pending ? (
                      <button
                        type="button"
                        className={`pin-side${pinned && presentReply(item.content) === pinned ? " on" : ""}`}
                        aria-pressed={Boolean(pinned && presentReply(item.content) === pinned)}
                        title="Tandai sebagai konteks"
                        onClick={() => {
                          const text = presentReply(item.content);
                          setPinned((current) => (current === text ? "" : text));
                        }}
                      >
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                          <path
                            d="M6.2 1.8h3.6l.4 3.2 2.2 1.3v1.4H9.2L8.6 14 7.4 8.7H3.6V7.3l2.2-1.3.4-4.2Z"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.3"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                  {showSteps && (
                    <div className="tool-log" aria-live="polite">
                      {steps.map((name, step) => {
                        const active = step === steps.length - 1 && waitingOnTools;
                        const label = name === "prepare" ? "Menyusun jawaban" : TOOL_LABEL[name] || name;
                        return (
                          <div key={`${name}-${step}`} className={`tool-step${active ? " live" : " done"}`}>
                            {active ? <span className="tool-spin" /> : <ToolIcon name={name} />}
                            <span>{label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </>
        )}
      </div>
      <div className="shrink-0 border-t border-leaf/10 bg-paper/90 px-4 py-3">
        {error ? (
          <div className="mx-auto mb-2 max-w-2xl rounded-lg border border-accent/30 bg-white px-3 py-2 text-sm text-accent">
            {error}
          </div>
        ) : null}
        {user ? (
          <form
            className="mx-auto flex max-w-2xl flex-col gap-2 rounded-2xl border border-leaf/20 bg-white px-4 py-3 shadow-md"
            onSubmit={onSubmit}
          >
            {pinned ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-paper px-2 py-1 text-xs text-ink-soft">
                <span className="truncate">{plainPreview(pinned)}</span>
                <button type="button" className="px-1" onClick={() => setPinned("")} aria-label="Lepas tanda">
                  ×
                </button>
              </div>
            ) : null}
            {canSelectModel ? (
              <label className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                <span>Mode</span>
                <select
                  className="rounded-md border border-leaf/20 bg-white px-2 py-1 text-sm text-ink"
                  value={modelMode}
                  disabled={busy}
                  title={modelModes.find((mode) => mode.id === modelMode)?.description || ""}
                  onChange={(event) => setModelMode(event.target.value)}
                >
                  {modelModes.map((mode) => (
                    <option
                      key={mode.id}
                      value={mode.id}
                      disabled={mode.available === false}
                      title={mode.description}
                    >
                      {mode.model ? `${mode.label} · ${mode.model}` : mode.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="flex items-end gap-2">
              <textarea
                ref={box}
                rows={1}
                value={input}
                placeholder="Tanya stok, harga Web, piutang, atau order"
                className="max-h-40 min-h-11 flex-1 resize-none border-0 bg-transparent py-2 text-sm text-ink outline-none"
                onChange={(event) => {
                  setInput(event.target.value);
                  event.target.style.height = "auto";
                  event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`;
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendText(input);
                  }
                }}
              />
              {busy ? (
                <button
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-white"
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Berhenti"
                >
                  <span className="block h-3 w-3 rounded-sm bg-white" />
                </button>
              ) : (
                <button
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf text-white disabled:opacity-40"
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Kirim"
                >
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                    <path
                      d="M8 12.8V3.2M4 7.1 8 3.2l4 3.9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              )}
            </div>
          </form>
        ) : (
          <button
            className="mx-auto block rounded-xl bg-leaf px-4 py-2.5 text-sm font-medium text-paper"
            type="button"
            onClick={() => navigate("/login")}
          >
            Masuk untuk bertanya
          </button>
        )}
      </div>
    </div>
  );
}
