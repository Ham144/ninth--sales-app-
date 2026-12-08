import { useEffect, useMemo, useState } from "react";
import { PUBLIC_API_BASE } from "../lib/publicApi.js";
import { IntegrationAPI } from "../api/integrationApi";
import { isIT } from "../lib/isIT";
import { Link, navigate, useRoute } from "../lib/router.jsx";
import { useAuthStore } from "../store/authStore";
import IntegrasiApiDocs from "./IntegrasiApiDocs.jsx";

const emptyForm = {
  name: "",
  scope: "public-catalog",
  enabledTools: [],
  allowedOrigins: "",
};

function snippetFor(key) {
  const base = PUBLIC_API_BASE;
  const tools = (key.enabledTools || []).join(", ") || "(default katalog publik)";
  return `# WordPress / app lain: satu header, sama seperti REST. Jangan taruh key di JS browser.
curl -s ${base}/api/v1/agent/chat \\
  -H "content-type: application/json" \\
  -H "x-api-key: ${key.apiKey || "CSIOPEN_…"}" \\
  -d '{"visitorId":"anon-or-user-id","message":"halo","stream":false}'

# Tools koneksi ini: ${tools}
# Origin widget: daftarkan domain di field Origin.`;
}

export default function IntegrasiPage() {
  const { path } = useRoute();
  const docs = path.startsWith("/integrasi/api") || path.startsWith("/keys/api");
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
        projectName: form.name.trim(),
        appSource: form.name.trim(),
        scope: form.scope,
        allowedOrigins: form.allowedOrigins,
        enabledTools: form.scope === "public-catalog" ? [] : form.enabledTools,
      });
      setGenerated(res?.data || null);
      setForm(emptyForm);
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
      const patch = { allowedOrigins: editing.origins };
      if (item.scope !== "public-catalog") patch.enabledTools = editing.tools;
      await IntegrationAPI.update(item._id, patch);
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
        <h1 className="text-xl font-semibold tracking-tight">Integrasi</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-soft">
          Key untuk situs lain. Dokumentasi API untuk Express tidak otomatis seperti FastAPI — spec OpenAPI di Hub.
        </p>
        <nav className="mt-3 flex gap-2 text-sm">
          <Link
            to="/integrasi"
            exact
            className={`rounded-lg px-3 py-1.5 ${docs ? "text-ink-soft" : "bg-leaf/10 font-medium text-leaf-deep"}`}
          >
            Kunci
          </Link>
          <Link
            to="/integrasi/api"
            className={`rounded-lg px-3 py-1.5 ${docs ? "bg-leaf/10 font-medium text-leaf-deep" : "text-ink-soft"}`}
          >
            API
          </Link>
        </nav>
      </header>

      {docs ? (
        <IntegrasiApiDocs />
      ) : (
        <>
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
        </section>
      )}

      {canManage ? (
        <form onSubmit={onGenerate} className="mb-8 grid gap-4">
          <h2 className="text-sm font-semibold">Generate koneksi</h2>
          <label className="grid gap-1 text-sm">
            Nama
            <input
              className="hub-input"
              value={form.name}
              onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
              placeholder="Toko web, WordPress, aplikasi internal"
              required
            />
          </label>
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
          {form.scope === "full" && (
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
                    <label htmlFor={`new-${tool.name}`} className="cursor-pointer font-mono text-xs">
                      {tool.name}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
                      {item.scope === "public-catalog" ? "katalog publik" : "staf"} · {item.status} · tools{" "}
                      {(item.enabledTools || []).length || (item.scope === "public-catalog" ? "bawaan" : "0")}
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
                    {item.scope !== "public-catalog" && (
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
                    )}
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
        </>
      )}
    </div>
  );
}
