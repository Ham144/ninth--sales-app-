import { useEffect, useMemo, useState } from "react";
import { API_BASE } from "../api/http";
import { IntegrationAPI } from "../api/integrationApi";
import { isIT } from "../lib/isIT";
import { navigate } from "../lib/router.jsx";
import { useAuthStore } from "../store/authStore";

const emptyForm = {
  projectName: "",
  appSource: "",
  scope: "public-catalog",
  enabledTools: [],
  allowedOrigins: "",
};

function hubOrigin() {
  return (API_BASE || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
}

function snippetFor(key) {
  const base = hubOrigin();
  const tools = (key.enabledTools || []).join(", ") || "(default katalog publik)";
  return `# Mint token di backend kamu — jangan taruh x-api-key di browser / WordPress frontend.
curl -s ${base}/api/v1/agent/token \\
  -H "content-type: application/json" \\
  -H "x-api-key: ${key.apiKey || "CSIOPEN_…"}" \\
  -d '{"visitorId":"anon-or-user-id"}'

# Lalu chat (browser atau server) memakai chatToken:
curl -s ${base}/api/v1/agent/chat \\
  -H "content-type: application/json" \\
  -H "authorization: Bearer CHAT_TOKEN" \\
  -d '{"message":"halo","stream":false}'

# Tools koneksi ini: ${tools}
# Origin widget: daftarkan domain (https://toko.example) di field Origin.`;
}

export default function ApiKeysPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = isIT(user);
  const [form, setForm] = useState(emptyForm);
  const [catalog, setCatalog] = useState({ public: [], staff: [] });
  const [keys, setKeys] = useState([]);
  const [generated, setGenerated] = useState(null);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);

  const toolOptions = useMemo(
    () => (form.scope === "public-catalog" ? catalog.public : catalog.staff),
    [form.scope, catalog],
  );

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [listRes, catRes] = await Promise.all([IntegrationAPI.list(), IntegrationAPI.catalog().catch(() => null)]);
      setKeys(listRes?.data || []);
      if (catRes?.data) {
        setCatalog({ public: catRes.data.public || [], staff: catRes.data.staff || [] });
        setForm((current) => {
          if (current.enabledTools.length) return current;
          return {
            ...current,
            enabledTools: (catRes.data.public || []).map((tool) => tool.name),
          };
        });
      }
    } catch (err) {
      setError(err.message || "Gagal memuat API keys");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleTool = (name, list, setter) => {
    setter(list.includes(name) ? list.filter((item) => item !== name) : [...list, name]);
  };

  const onScope = (scope) => {
    const options = scope === "public-catalog" ? catalog.public : catalog.staff;
    setForm((current) => ({
      ...current,
      scope,
      enabledTools: scope === "public-catalog" ? options.map((tool) => tool.name) : [],
    }));
  };

  const onGenerate = async (e) => {
    e.preventDefault();
    setError("");
    setCopied("");
    try {
      const res = await IntegrationAPI.generate({
        ...form,
        allowedOrigins: form.allowedOrigins,
        enabledTools: form.enabledTools,
      });
      setGenerated(res?.data || null);
      setForm({
        ...emptyForm,
        enabledTools: catalog.public.map((tool) => tool.name),
      });
      await load();
    } catch (err) {
      setError(err.message || "Gagal generate key");
    }
  };

  const onDelete = async (id) => {
    if (!window.confirm("Hapus API key ini?")) return;
    try {
      await IntegrationAPI.delete(id);
      await load();
    } catch (err) {
      setError(err.message || "Gagal hapus key");
    }
  };

  const saveEdit = async (item) => {
    try {
      await IntegrationAPI.update(item._id, {
        enabledTools: editing.tools,
        allowedOrigins: editing.origins,
      });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.message || "Gagal simpan koneksi");
    }
  };

  const copyText = async (label, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setError("Gagal copy ke clipboard");
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-1 pb-16">
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight">Integration</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-soft">
          Satu key per situs atau layanan. WordPress, React, PHP, atau backend lain memakai HTTP yang sama: mint
          token di <strong>server</strong> dengan <code className="text-ink">x-api-key</code>, lalu chat dengan bearer.
          Tool dipilih di sini, ditegakkan di Hub — bukan di plugin.
        </p>
      </header>

      {error && <p className="mb-3 text-sm text-accent">{error}</p>}

      {generated?.apiKey && (
        <section className="mb-6 rounded-xl border border-leaf/20 bg-white p-4">
          <p className="text-sm font-medium">Key baru — simpan sekarang, tidak ditampilkan ulang.</p>
          <code className="mt-2 block break-all rounded-lg bg-paper px-3 py-2 text-xs">{generated.apiKey}</code>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="hub-btn-ghost" onClick={() => copyText("key", generated.apiKey)}>
              {copied === "key" ? "Tersalin" : "Copy key"}
            </button>
            <button type="button" className="hub-btn-ghost" onClick={() => copyText("snippet", snippetFor(generated))}>
              {copied === "snippet" ? "Tersalin" : "Copy contoh HTTP"}
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg bg-paper p-3 text-xs text-ink-soft">
            {snippetFor(generated)}
          </pre>
        </section>
      )}

      {canManage ? (
        <form onSubmit={onGenerate} className="mb-8 grid gap-4">
          <h2 className="text-sm font-semibold">Generate koneksi</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Project name
              <input
                className="hub-input"
                value={form.projectName}
                onChange={(e) => setForm((s) => ({ ...s, projectName: e.target.value }))}
                required
              />
            </label>
            <label className="grid gap-1 text-sm">
              App source
              <input
                className="hub-input"
                value={form.appSource}
                onChange={(e) => setForm((s) => ({ ...s, appSource: e.target.value }))}
                required
              />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            Scope
            <select className="hub-input" value={form.scope} onChange={(e) => onScope(e.target.value)}>
              <option value="public-catalog">Katalog publik (widget / WordPress / toko)</option>
              <option value="full">Full REST + chat staf (aplikasi internal)</option>
            </select>
          </label>
          <p className="text-xs text-ink-soft">
            {form.scope === "public-catalog"
              ? "Chat hanya boleh tool publik (tanpa harga, stok angka, piutang, SO). REST katalog publik tetap jalan."
              : "Chat memakai tool staf yang kamu centang. Key full tanpa centang = REST saja, chat tanpa tool data."}
          </p>
          <label className="grid gap-1 text-sm">
            Origin browser (satu per baris)
            <textarea
              className="hub-input"
              rows={2}
              placeholder="https://toko.example"
              value={form.allowedOrigins}
              onChange={(e) => setForm((s) => ({ ...s, allowedOrigins: e.target.value }))}
            />
          </label>
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-sm font-semibold">Tool chat</h3>
              <span className="text-xs text-ink-soft">
                {form.enabledTools.length}/{toolOptions.length}
              </span>
            </div>
            <ul className="overflow-hidden rounded-xl border border-leaf/15 bg-white">
              {toolOptions.map((tool) => (
                <li key={tool.name} className="flex items-center gap-3 border-b border-leaf/10 px-3 py-2 last:border-0">
                  <input
                    id={`new-${tool.name}`}
                    type="checkbox"
                    className="h-4 w-4"
                    checked={form.enabledTools.includes(tool.name)}
                    onChange={() =>
                      toggleTool(tool.name, form.enabledTools, (next) => setForm((s) => ({ ...s, enabledTools: next })))
                    }
                  />
                  <label htmlFor={`new-${tool.name}`} className="min-w-0 flex-1 cursor-pointer">
                    <span className="font-mono text-xs">{tool.name}</span>
                    {tool.description ? (
                      <span className="mt-0.5 block truncate text-xs text-ink-soft">{tool.description}</span>
                    ) : null}
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <button className="hub-btn" type="submit">
              Generate
            </button>
          </div>
        </form>
      ) : (
        <p className="mb-6 text-sm text-ink-soft">
          Hanya user IT yang boleh generate / hapus key.
          {!user && (
            <button type="button" className="ml-2 hub-btn-ghost" onClick={() => navigate("/login")}>
              Masuk hub
            </button>
          )}
        </p>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Daftar key</h2>
          <button className="hub-btn-ghost" type="button" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
        <ul className="overflow-hidden rounded-xl border border-leaf/15 bg-white">
          {keys.map((item) => {
            const open = editing?.id === item._id;
            const options = item.scope === "public-catalog" ? catalog.public : catalog.staff;
            return (
              <li key={item._id} className="border-b border-leaf/10 px-3 py-3 last:border-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{item.projectName}</p>
                    <p className="text-xs text-ink-soft">
                      {item.appSource} · {item.scope || "full"} · {item.status} · tools{" "}
                      {(item.enabledTools || []).length || (item.scope === "public-catalog" ? "default publik" : "0")}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="hub-btn-ghost"
                        onClick={() =>
                          setEditing(
                            open
                              ? null
                              : {
                                  id: item._id,
                                  tools: item.enabledTools || [],
                                  origins: (item.allowedOrigins || []).join("\n"),
                                },
                          )
                        }
                      >
                        {open ? "Tutup" : "Tool"}
                      </button>
                      <button type="button" className="text-sm text-accent" onClick={() => onDelete(item._id)}>
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
                {open && (
                  <div className="mt-3 grid gap-3">
                    <textarea
                      className="hub-input"
                      rows={2}
                      value={editing.origins}
                      onChange={(e) => setEditing((s) => ({ ...s, origins: e.target.value }))}
                      placeholder="https://app.example"
                    />
                    <ul className="rounded-lg border border-leaf/10">
                      {options.map((tool) => (
                        <li key={tool.name} className="flex items-center gap-2 border-b border-leaf/10 px-2 py-1.5 last:border-0">
                          <input
                            id={`${item._id}-${tool.name}`}
                            type="checkbox"
                            className="h-4 w-4"
                            checked={editing.tools.includes(tool.name)}
                            onChange={() =>
                              toggleTool(tool.name, editing.tools, (next) => setEditing((s) => ({ ...s, tools: next })))
                            }
                          />
                          <label htmlFor={`${item._id}-${tool.name}`} className="cursor-pointer font-mono text-xs">
                            {tool.name}
                          </label>
                        </li>
                      ))}
                    </ul>
                    <button type="button" className="hub-btn w-fit" onClick={() => saveEdit(item)}>
                      Simpan koneksi
                    </button>
                  </div>
                )}
              </li>
            );
          })}
          {!keys.length && !loading && (
            <li className="px-3 py-4 text-sm text-ink-soft">Belum ada data / belum terotorisasi.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
