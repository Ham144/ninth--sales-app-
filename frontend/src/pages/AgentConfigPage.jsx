import { useEffect, useState } from "react";
import { http } from "../api/http";
import { isIT } from "../lib/isIT";
import { Link } from "../lib/router.jsx";
import { useAuthStore } from "../store/authStore";

const PRESETS = [
  {
    id: "inherit",
    label: "Ikuti .env",
    baseUrl: "",
    models: [],
    hint: "Field model kosong. Chat memakai nilai LLM_* di .env.",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    models: [
      "deepseek/deepseek-v3.2",
      "openai/gpt-4.1-mini",
      "qwen/qwen3-32b",
      "qwen/qwen-plus",
    ],
    hint: "Model memakai id vendor/nama. Key Alibaba tidak berlaku di endpoint ini.",
  },
  {
    id: "alibaba",
    label: "Alibaba Model Studio (Tiongkok)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    models: ["qwen-plus", "qwen-turbo", "qwen-max", "qwen-flash", "qwen3-max"],
    hint: "Endpoint OpenAI-compatible DashScope. Ganti model ke id Qwen; slug OpenRouter tidak dikenali.",
  },
  {
    id: "alibaba-intl",
    label: "Alibaba Model Studio (Internasional)",
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    models: ["qwen-plus", "qwen-turbo", "qwen-max", "qwen-flash", "qwen3-max"],
    hint: "Untuk API key region internasional. Tetap butuh model Qwen, bukan id OpenRouter.",
  },
  {
    id: "custom",
    label: "Endpoint lain",
    baseUrl: "",
    models: [],
    hint: "Base URL harus menyediakan POST /chat/completions dan tool calling bergaya OpenAI.",
  },
];

const SOURCE = {
  saved: "tersimpan",
  env: ".env",
  default: "bawaan",
  none: "tidak ada",
  missing: "belum ada",
};

const empty = {
  systemPrompt: "",
  dailyTokenBudget: 200000,
  handoffWebhookUrl: "",
  allowedOrigins: "",
  baseUrl: "",
  model: "",
  fallbackModel: "",
  apiKey: "",
  hasApiKey: false,
  clearApiKey: false,
  preciseBaseUrl: "",
  preciseModel: "",
  preciseFallbackModel: "",
  preciseApiKey: "",
  preciseHasApiKey: false,
  preciseClearApiKey: false,
  enabledTools: [],
  tools: [],
};

function presetById(id) {
  return PRESETS.find((item) => item.id === id) || PRESETS[0];
}

function providerFromUrl(url) {
  const value = String(url || "");
  if (value.includes("dashscope-intl.aliyuncs.com")) return "alibaba-intl";
  if (value.includes("dashscope.aliyuncs.com")) return "alibaba";
  if (value.includes("openrouter.ai")) return "openrouter";
  if (!value) return "inherit";
  return "custom";
}

function inferProvider(form) {
  if (!form.baseUrl && !form.model && !form.fallbackModel) return "inherit";
  return providerFromUrl(form.baseUrl);
}

function hostOf(url) {
  try {
    const host = new URL(url).host;
    if (host.includes("dashscope")) return "dashscope";
    if (host.includes("aliyuncs")) return "alibaba";
    if (host.includes("openrouter")) return "openrouter";
    if (host.includes("openai.com")) return "openai";
    return host.replace(/^www\./, "");
  } catch {
    return url || "—";
  }
}

function Field({ id, label, hint, children }) {
  return (
    <div className="grid gap-1">
      {label ? (
        <label htmlFor={id} className="text-sm text-ink-soft">
          {label}
        </label>
      ) : null}
      {children}
      {hint ? <p className="text-xs text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export default function AgentConfigPage() {
  const user = useAuthStore((s) => s.user);
  const canEdit = isIT(user);
  const [form, setForm] = useState(empty);
  const [provider, setProvider] = useState("inherit");
  const [modelMode, setModelMode] = useState("preset");
  const [fallbackMode, setFallbackMode] = useState("preset");
  const [effective, setEffective] = useState(null);
  const [effectiveModes, setEffectiveModes] = useState({ fast: null, precise: null });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await http("/api/v1/agent/admin/tenant");
      const data = res?.data || {};
      const next = {
        systemPrompt: data.systemPrompt || "",
        dailyTokenBudget: data.dailyTokenBudget || 200000,
        handoffWebhookUrl: data.handoffWebhookUrl || "",
        allowedOrigins: (data.allowedOrigins || []).join("\n"),
        baseUrl: data.llm?.baseUrl || "",
        model: data.llm?.model || "",
        fallbackModel: data.llm?.fallbackModel || "",
        apiKey: "",
        hasApiKey: Boolean(data.llm?.hasApiKey),
        clearApiKey: false,
        preciseBaseUrl: data.llmModes?.precise?.baseUrl || "",
        preciseModel: data.llmModes?.precise?.model || "",
        preciseFallbackModel: data.llmModes?.precise?.fallbackModel || "",
        preciseApiKey: "",
        preciseHasApiKey: Boolean(data.llmModes?.precise?.hasApiKey),
        preciseClearApiKey: false,
        tools: data.tools || [],
        enabledTools: (data.tools || []).filter((tool) => tool.enabled).map((tool) => tool.name),
      };
      const chosen = inferProvider(next);
      const models = presetById(chosen).models;
      setForm(next);
      setProvider(chosen);
      setModelMode(!next.model || models.includes(next.model) || !models.length ? "preset" : "custom");
      setFallbackMode(
        !next.fallbackModel || models.includes(next.fallbackModel) || !models.length ? "preset" : "custom",
      );
      setEffective(data.effective || data.effectiveModes?.pas || null);
      setEffectiveModes({
        hemat: data.effectiveModes?.hemat || null,
        pas: data.effectiveModes?.pas || data.effective || null,
        kuat: data.effectiveModes?.kuat || null,
      });
    } catch (err) {
      setError(err.message || "Gagal memuat pengaturan agent");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canEdit) load();
    else setLoading(false);
  }, [canEdit]);

  const applyProvider = (id) => {
    const preset = presetById(id);
    setProvider(id);
    setModelMode("preset");
    setFallbackMode("preset");
    setForm((current) => {
      if (id === "inherit") {
        return { ...current, baseUrl: "", model: "", fallbackModel: "" };
      }
      const keepModel = preset.models.includes(current.model);
      const keepFallback = preset.models.includes(current.fallbackModel);
      return {
        ...current,
        baseUrl: id === "custom" ? current.baseUrl : preset.baseUrl,
        model: keepModel ? current.model : preset.models[0] || current.model,
        fallbackModel: keepFallback ? current.fallbackModel : "",
      };
    });
  };

  const toggleTool = (name) => {
    setForm((current) => {
      const has = current.enabledTools.includes(name);
      return {
        ...current,
        enabledTools: has
          ? current.enabledTools.filter((item) => item !== name)
          : [...current.enabledTools, name],
      };
    });
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setOk("");
    const llm = {
      baseUrl: form.baseUrl.trim(),
      model: form.model.trim(),
      fallbackModel: form.fallbackModel.trim(),
    };
    if (form.clearApiKey) llm.apiKey = "";
    else if (form.apiKey.trim()) llm.apiKey = form.apiKey.trim();
    const precise = {
      baseUrl: form.preciseBaseUrl.trim(),
      model: form.preciseModel.trim(),
      fallbackModel: form.preciseFallbackModel.trim(),
    };
    if (form.preciseClearApiKey) precise.apiKey = "";
    else if (form.preciseApiKey.trim()) precise.apiKey = form.preciseApiKey.trim();
    try {
      await http("/api/v1/agent/admin/tenant", {
        method: "PUT",
        body: {
          systemPrompt: form.systemPrompt,
          dailyTokenBudget: Number(form.dailyTokenBudget) || 0,
          handoffWebhookUrl: form.handoffWebhookUrl,
          allowedOrigins: form.allowedOrigins
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
          enabledTools: form.enabledTools,
          llm,
          llmModes: { precise },
        },
      });
      setOk("Pengaturan tersimpan. Chat berikutnya memakai nilai di panel runtime.");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const preset = presetById(provider);
  const modelChoices = preset.models;
  const showModelText = provider === "custom" || modelMode === "custom" || !modelChoices.length;
  const showFallbackText = provider === "custom" || fallbackMode === "custom" || !modelChoices.length;

  if (!canEdit) {
    return (
      <div className="mx-auto max-w-3xl px-1">
        <h1 className="text-xl font-semibold tracking-tight">Pengaturan Agent</h1>
        <p className="mt-1 text-sm text-ink-soft">Hanya user IT yang boleh mengubah model, prompt, kuota, dan tool.</p>
      </div>
    );
  }

  const modeRows = [
    ["hemat", "Hemat"],
    ["pas", "Pas"],
    ["kuat", "Kuat"],
  ]
    .map(([id, title]) => [id, title, effectiveModes[id] || (id === "pas" ? effective : null)])
    .filter(([, , row]) => row);

  return (
    <div className="mx-auto max-w-4xl px-1 pb-16">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Pengaturan Agent</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-soft">
            Mengalahkan <code className="text-ink">LLM_*</code>. Kosong = <code className="text-ink">.env</code>. SOAP/AD/SMTP di{" "}
            <Link className="text-leaf-deep underline" to="/config">
              Konfigurasi
            </Link>
            .
          </p>
        </div>
        {effective && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              effective.ok === false ? "bg-accent/10 text-accent" : "bg-leaf/10 text-leaf-deep"
            }`}
          >
            {effective.ok === false ? "Belum siap" : "Siap"}
          </span>
        )}
      </header>

      {error && <p className="mb-3 text-sm text-accent">{error}</p>}
      {ok && <p className="mb-3 text-sm text-leaf-deep">{ok}</p>}

      {loading ? (
        <p className="text-sm text-ink-soft">Memuat…</p>
      ) : (
        <form onSubmit={save} className="grid gap-8">
          <section>
            <h2 className="mb-2 text-sm font-semibold text-ink">Yang dipakai sekarang</h2>
            {effective?.ok === false ? (
              <p className="text-sm text-ink-soft">{effective.message}</p>
            ) : (
              <ul className="overflow-hidden rounded-xl border border-leaf/15 bg-white">
                {modeRows.map(([id, title, row]) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-leaf/10 px-3 py-2.5 last:border-0"
                  >
                    <span className="w-16 shrink-0 text-sm font-medium">{title}</span>
                    {row.ok === false ? (
                      <span className="min-w-0 flex-1 text-sm text-ink-soft">{row.message || "Belum dikonfigurasi"}</span>
                    ) : (
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="font-medium">{row.model || "—"}</span>
                        <span className="text-ink-soft"> · {hostOf(row.baseUrl)}</span>
                        <span className="text-ink-soft"> · {row.hasApiKey ? "key ada" : "tanpa key"}</span>
                        <span className="text-ink-soft"> · {SOURCE[row.source?.model] || SOURCE[row.source?.baseUrl] || "—"}</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="grid gap-4">
            <h2 className="text-sm font-semibold text-ink">Model</h2>
            <Field id="agent-provider" label="Penyedia" hint={preset.hint}>
              <select
                className="hub-input"
                id="agent-provider"
                value={provider}
                onChange={(event) => applyProvider(event.target.value)}
              >
                {PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            {provider !== "inherit" && (
              <Field id="agent-base" label="Base URL">
                <input
                  className="hub-input"
                  id="agent-base"
                  value={form.baseUrl}
                  onChange={(event) => {
                    const baseUrl = event.target.value;
                    setForm((current) => ({ ...current, baseUrl }));
                    if (provider !== "custom") setProvider(providerFromUrl(baseUrl));
                  }}
                  placeholder={effective?.baseUrl || "https://.../v1"}
                  spellCheck={false}
                />
              </Field>
            )}
            {provider !== "inherit" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <ModelField
                  id="agent-model"
                  label="Model"
                  value={form.model}
                  mode={showModelText ? "custom" : modelMode}
                  choices={modelChoices}
                  placeholder={effective?.model || "qwen-plus"}
                  onMode={setModelMode}
                  onChange={(model) => setForm((current) => ({ ...current, model }))}
                />
                <ModelField
                  id="agent-fallback"
                  label="Cadangan"
                  value={form.fallbackModel}
                  mode={showFallbackText ? "custom" : fallbackMode}
                  choices={modelChoices}
                  placeholder="Kosong = tidak dipakai"
                  allowEmpty
                  onMode={setFallbackMode}
                  onChange={(fallbackModel) => setForm((current) => ({ ...current, fallbackModel }))}
                />
              </div>
            )}
            <Field
              id="agent-key"
              label={form.hasApiKey ? "API key (tersimpan)" : "API key"}
            >
              <input
                className="hub-input"
                id="agent-key"
                type="password"
                value={form.apiKey}
                onChange={(event) =>
                  setForm((current) => ({ ...current, apiKey: event.target.value, clearApiKey: false }))
                }
                placeholder={form.hasApiKey ? "Kosongkan untuk mempertahankan" : "Kosongkan untuk LLM_API_KEY"}
                autoComplete="off"
                disabled={form.clearApiKey}
              />
              {form.hasApiKey && (
                <label className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
                  <input
                    className="h-4 w-4"
                    type="checkbox"
                    checked={form.clearApiKey}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        clearApiKey: event.target.checked,
                        apiKey: event.target.checked ? "" : current.apiKey,
                      }))
                    }
                  />
                  Hapus key, pakai .env
                </label>
              )}
            </Field>
          </section>

          <details className="rounded-xl border border-leaf/15 bg-white p-4">
            <summary className="cursor-pointer text-sm font-semibold">Mode Kuat (opsional)</summary>
            <p className="mt-2 text-sm text-ink-soft">Isi model untuk mengaktifkan Kuat. URL dan key kosong mengikuti Pas.</p>
            <div className="mt-4 grid gap-4">
              <Field id="agent-precise-base" label="Base URL">
                <input
                  className="hub-input"
                  id="agent-precise-base"
                  value={form.preciseBaseUrl}
                  onChange={(event) => setForm((current) => ({ ...current, preciseBaseUrl: event.target.value }))}
                  placeholder="Kosong = Base URL Pas"
                  spellCheck={false}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="agent-precise-model" label="Model">
                  <input
                    className="hub-input"
                    id="agent-precise-model"
                    value={form.preciseModel}
                    onChange={(event) => setForm((current) => ({ ...current, preciseModel: event.target.value }))}
                    placeholder="qwen-max"
                  />
                </Field>
                <Field id="agent-precise-fallback" label="Cadangan">
                  <input
                    className="hub-input"
                    id="agent-precise-fallback"
                    value={form.preciseFallbackModel}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, preciseFallbackModel: event.target.value }))
                    }
                    placeholder="Opsional"
                  />
                </Field>
              </div>
              <Field
                id="agent-precise-key"
                label={form.preciseHasApiKey ? "API key (tersimpan)" : "API key"}
              >
                <input
                  className="hub-input"
                  id="agent-precise-key"
                  type="password"
                  value={form.preciseApiKey}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      preciseApiKey: event.target.value,
                      preciseClearApiKey: false,
                    }))
                  }
                  placeholder={form.preciseHasApiKey ? "Kosongkan untuk mempertahankan" : "Kosong = key Pas"}
                  autoComplete="off"
                  disabled={form.preciseClearApiKey}
                />
                {form.preciseHasApiKey && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
                    <input
                      className="h-4 w-4"
                      type="checkbox"
                      checked={form.preciseClearApiKey}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          preciseClearApiKey: event.target.checked,
                          preciseApiKey: event.target.checked ? "" : current.preciseApiKey,
                        }))
                      }
                    />
                    Hapus key Kuat, pakai key Pas
                  </label>
                )}
              </Field>
            </div>
          </details>

          <section className="grid gap-4">
            <h2 className="text-sm font-semibold text-ink">Batas</h2>
            <Field id="agent-prompt" label="System prompt tambahan">
              <textarea
                className="hub-input min-h-28"
                id="agent-prompt"
                rows={5}
                value={form.systemPrompt}
                onChange={(event) => setForm((current) => ({ ...current, systemPrompt: event.target.value }))}
                placeholder="Kosong = prompt internal"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="agent-budget"
                label="Kuota token harian pengunjung"
                hint="Copilot staf tidak memakai kuota ini."
              >
                <input
                  className="hub-input"
                  id="agent-budget"
                  type="number"
                  min="1"
                  value={form.dailyTokenBudget}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, dailyTokenBudget: event.target.value }))
                  }
                />
              </Field>
              <Field id="agent-hook" label="Webhook handoff">
                <input
                  className="hub-input"
                  id="agent-hook"
                  value={form.handoffWebhookUrl}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, handoffWebhookUrl: event.target.value }))
                  }
                  placeholder="https://..."
                />
              </Field>
            </div>
            <Field id="agent-origins" label="Origin diizinkan, satu per baris">
              <textarea
                className="hub-input"
                id="agent-origins"
                rows={3}
                value={form.allowedOrigins}
                onChange={(event) =>
                  setForm((current) => ({ ...current, allowedOrigins: event.target.value }))
                }
              />
            </Field>
          </section>

          <section>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Tool</h2>
              <span className="text-xs text-ink-soft">
                {form.enabledTools.length}/{form.tools.length}
              </span>
            </div>
            <ul className="overflow-hidden rounded-xl border border-leaf/15 bg-white">
              {form.tools.map((tool) => {
                const on = form.enabledTools.includes(tool.name);
                return (
                  <li key={tool.name} className="flex items-center gap-3 border-b border-leaf/10 px-3 py-2 last:border-0">
                    <input
                      id={`tool-${tool.name}`}
                      type="checkbox"
                      className="h-4 w-4"
                      checked={on}
                      onChange={() => toggleTool(tool.name)}
                    />
                    <label
                      htmlFor={`tool-${tool.name}`}
                      className="min-w-0 flex-1 cursor-pointer font-mono text-xs"
                      title={tool.description || tool.tier || ""}
                    >
                      {tool.name}
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="sticky bottom-0 -mx-1 flex gap-2 border-t border-leaf/10 bg-paper/95 px-1 py-3">
            <button className="hub-btn" type="submit" disabled={saving}>
              {saving ? "Menyimpan" : "Simpan"}
            </button>
            <button className="hub-btn-ghost" type="button" disabled={saving} onClick={() => applyProvider("inherit")}>
              Kosongkan model
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function ModelField({ id, label, value, mode, choices, placeholder, allowEmpty, onMode, onChange }) {
  const known = !value || choices.includes(value);
  return (
    <Field id={id} label={label}>
      {mode === "custom" || !choices.length ? (
        <input
          className="hub-input"
          id={id}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <select
          className="hub-input"
          id={id}
          value={known ? value : "__custom"}
          onChange={(event) => {
            if (event.target.value === "__custom") {
              onMode("custom");
              return;
            }
            onChange(event.target.value);
          }}
        >
          <option value="">{allowEmpty ? "Tidak dipakai" : "Ikuti .env"}</option>
          {choices.map((model) => (
            <option key={model} value={model}>
              {model}
            </option>
          ))}
          <option value="__custom">Ketik sendiri</option>
        </select>
      )}
      {mode === "custom" && choices.length > 0 && (
        <button className="mt-1 text-left text-sm text-leaf-deep" type="button" onClick={() => onMode("preset")}>
          Pilih dari daftar
        </button>
      )}
    </Field>
  );
}
