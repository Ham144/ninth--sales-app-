import { useEffect, useState } from "react";
import { PUBLIC_API_BASE } from "../lib/publicApi.js";
import { IntegrationAPI } from "../api/integrationApi";
import { isIT } from "../lib/isIT";
import { Link, navigate, useRoute } from "../lib/router.jsx";
import { useAuthStore } from "../store/authStore";
import IntegrasiApiDocs from "./IntegrasiApiDocs.jsx";

const emptyForm = {
  name: "",
  scope: "public-catalog",
  allowedOrigins: "",
};

function snippetFor(key) {
  const base = PUBLIC_API_BASE;
  return `curl -s ${base}/api/v1/salesOrder/statusNav?return_value=SO/… \\
  -H "x-api-key: ${key.apiKey || "CSIOPEN_…"}"`;
}

export default function IntegrasiPage() {
  const { path } = useRoute();
  const keysOnly = path === "/integrasi" || path === "/keys" || path.startsWith("/integrasi/keys");
  const docs = !keysOnly;
  const user = useAuthStore((s) => s.user);
  const canManage = isIT(user);
  const [form, setForm] = useState(emptyForm);
  const [keys, setKeys] = useState([]);
  const [generated, setGenerated] = useState(null);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const listRes = await IntegrationAPI.list();
      setKeys(listRes?.data || []);
    } catch (err) {
      setError(err.message || "Gagal memuat API keys");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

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
        enabledTools: [],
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
      await IntegrationAPI.update(item._id, { allowedOrigins: editing.origins });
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

  if (docs) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <IntegrasiApiDocs />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-1 pb-16 text-slate-200">
      <header className="mb-6">
        <p className="text-[0.65rem] font-semibold tracking-[0.16em] text-teal-400/90 uppercase">
          Integrasi
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-white">Daftar key</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Generate / kelola <code className="text-teal-200">x-api-key</code> untuk Try it out di Swagger.
        </p>
        <nav className="mt-3 flex gap-2 text-sm">
          <Link
            to="/integrasi/api"
            className="rounded-lg px-3 py-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            API
          </Link>
          <Link
            to="/integrasi"
            exact
            className="rounded-lg bg-teal-700/30 px-3 py-1.5 font-medium text-teal-200"
          >
            Kunci
          </Link>
        </nav>
      </header>

      <>
          {error && <p className="mb-3 text-sm text-amber-400">{error}</p>}

          {generated?.apiKey && (
            <section className="mb-6 rounded-xl border border-teal-500/25 bg-[#111827] p-4">
              <p className="text-sm font-medium text-white">Key baru — simpan sekarang, tidak ditampilkan ulang.</p>
              <code className="mt-2 block break-all rounded-lg bg-[#0b1220] px-3 py-2 font-mono text-xs text-teal-200">
                {generated.apiKey}
              </code>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                  onClick={() => copyText("key", generated.apiKey)}
                >
                  {copied === "key" ? "Tersalin" : "Copy key"}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                  onClick={() => copyText("snippet", snippetFor(generated))}
                >
                  {copied === "snippet" ? "Tersalin" : "Copy contoh HTTP"}
                </button>
              </div>
            </section>
          )}

          {canManage ? (
            <form
              onSubmit={onGenerate}
              className="mb-8 grid gap-4 rounded-xl border border-white/10 bg-[#111827] p-4"
            >
              <h2 className="text-sm font-semibold text-white">Generate koneksi</h2>
              <label className="grid gap-1 text-sm text-slate-300">
                Nama
                <input
                  className="rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2 text-slate-100 outline-none focus:border-teal-500/50"
                  value={form.name}
                  onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Aplikasi pemanggil REST"
                  required
                />
              </label>
              <label className="grid gap-1 text-sm text-slate-300">
                Scope
                <select
                  className="rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2 text-slate-100 outline-none focus:border-teal-500/50"
                  value={form.scope}
                  onChange={(e) => setForm((s) => ({ ...s, scope: e.target.value }))}
                >
                  <option value="public-catalog">Katalog publik</option>
                  <option value="full">REST penuh</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm text-slate-300">
                Origin CORS (satu per baris)
                <textarea
                  className="rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2 text-slate-100 outline-none focus:border-teal-500/50"
                  rows={2}
                  placeholder="https://app.example"
                  value={form.allowedOrigins}
                  onChange={(e) => setForm((s) => ({ ...s, allowedOrigins: e.target.value }))}
                />
              </label>
              <div>
                <button
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600"
                  type="submit"
                >
                  Generate
                </button>
              </div>
            </form>
          ) : (
            <p className="mb-6 text-sm text-slate-400">
              Hanya user IT yang boleh generate / hapus key.
              {!user && (
                <button
                  type="button"
                  className="ml-2 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
                  onClick={() => navigate("/login")}
                >
                  Masuk
                </button>
              )}
            </p>
          )}

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Daftar key</h2>
              <button
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                type="button"
                onClick={load}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            <ul className="overflow-hidden rounded-xl border border-white/10 bg-[#111827]">
              {keys.map((item) => {
                const open = editing?.id === item._id;
                return (
                  <li key={item._id} className="border-b border-white/5 px-3 py-3 last:border-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-white">{item.projectName}</p>
                        <p className="text-xs text-slate-400">
                          {item.scope === "public-catalog" ? "katalog publik" : "REST penuh"} · {item.status}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                            onClick={() =>
                              setEditing(
                                open
                                  ? null
                                  : {
                                      id: item._id,
                                      origins: (item.allowedOrigins || []).join("\n"),
                                    },
                              )
                            }
                          >
                            {open ? "Tutup" : "Origin"}
                          </button>
                          <button
                            type="button"
                            className="text-sm text-rose-400 hover:text-rose-300"
                            onClick={() => onDelete(item._id)}
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </div>
                    {open && (
                      <div className="mt-3 grid gap-3">
                        <textarea
                          className="rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2 text-slate-100 outline-none focus:border-teal-500/50"
                          rows={2}
                          value={editing.origins}
                          onChange={(e) => setEditing((s) => ({ ...s, origins: e.target.value }))}
                          placeholder="https://app.example"
                        />
                        <button
                          type="button"
                          className="w-fit rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600"
                          onClick={() => saveEdit(item)}
                        >
                          Simpan
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
              {!keys.length && !loading && (
                <li className="px-3 py-4 text-sm text-slate-400">Belum ada data / belum terotorisasi.</li>
              )}
            </ul>
          </section>
      </>
    </div>
  );
}
