import { useEffect, useMemo, useState } from "react";
import { API_BASE } from "../api/http";
import { PUBLIC_API_BASE } from "../lib/publicApi.js";
import { Link } from "../lib/router.jsx";

function hubOrigin() {
  return (API_BASE || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
}

function operations(spec) {
  const rows = [];
  for (const [path, methods] of Object.entries(spec?.paths || {})) {
    for (const [method, op] of Object.entries(methods)) {
      if (!op || typeof op !== "object" || method === "parameters") continue;
      rows.push({
        id: `${method}:${path}`,
        method: method.toUpperCase(),
        path,
        summary: op.summary || `${method.toUpperCase()} ${path}`,
        description: op.description || "",
        tags: op.tags || [],
        params: op.parameters || [],
        body: op.requestBody?.content?.["application/json"]?.schema || null,
      });
    }
  }
  return rows;
}

function curlFor(op, origin) {
  const headerLines = [];
  const hasKey = op.params.some((p) => p.name === "x-api-key");
  if (hasKey) headerLines.push(`  -H "x-api-key: CSIOPEN_…" \\`);
  if (op.method !== "GET") headerLines.push(`  -H "content-type: application/json" \\`);
  let url = `${origin}${op.path.replace("{id}", "SESSION_ID").replace("{no}", "SKU")}`;
  const query = op.params.filter((p) => p.in === "query" && p.required);
  if (query.length) url += (url.includes("?") ? "&" : "?") + query.map((p) => `${p.name}=…`).join("&");
  const body = op.method !== "GET" ? `  -d '{}'` : "";
  return [`curl -s -X ${op.method} "${url}" \\`, ...headerLines, body].filter(Boolean).join("\n");
}

function exampleUrl(op) {
  return curlFor(op, PUBLIC_API_BASE);
}

export default function IntegrasiApiDocs() {
  const origin = hubOrigin();
  const specUrl = `${origin}/api/openapi.json`;
  const swaggerUrl = `${origin}/api/docs`;
  const postmanUrl = `${origin}/api/postman.json`;
  const exampleStatusNav = `${PUBLIC_API_BASE}/api/v1/salesOrder/statusNav?return_value=`;
  const [spec, setSpec] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    let cancel = false;
        fetch(specUrl, { credentials: "include" })
      .then(async (res) => {
        const type = String(res.headers.get("content-type") || "");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (!type.includes("json")) {
          throw new Error("openapi.json tidak JSON — pastikan backend 7047 jalan");
        }
        return res.json();
      })
      .then((data) => {
        if (!cancel) setSpec(data);
      })
      .catch((err) => {
        if (!cancel) setError(err.message || "Gagal memuat OpenAPI");
      });
    return () => {
      cancel = true;
    };
  }, [specUrl]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const map = new Map();
    for (const op of operations(spec)) {
      const blob = `${op.method} ${op.path} ${op.summary}`.toLowerCase();
      if (needle && !blob.includes(needle)) continue;
      const tag = op.tags[0] || "Lain";
      if (!map.has(tag)) map.set(tag, []);
      map.get(tag).push(op);
    }
    return [...map.entries()];
  }, [spec, q]);

  const copy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setError("Gagal copy");
    }
  };

  return (
    <div className="grid gap-6 text-ink">
      <section className="rounded-xl border border-leaf/15 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold">NAV WSNav (POS)</h2>
        <p className="mt-2 text-ink-soft">
          JSON → NAV. Auth <code className="text-ink">x-api-key</code> (scope full) atau JWT. Kredensial org:{" "}
          <code className="text-ink">SOAP_WSNAV_*</code>.
        </p>
        <ul className="mt-3 grid gap-2 font-mono text-xs">
          <li>
            <span className="text-leaf-deep">GET</span> /api/v1/wsnav — daftar kontrak
          </li>
          <li>
            <span className="text-leaf-deep">POST</span> /api/v1/wsnav/ship — tulis ship SO
          </li>
          <li>
            <span className="text-leaf-deep">POST</span> /api/v1/wsnav/cash-receipt — tulis kas
          </li>
          <li>
            <span className="text-leaf-deep">POST</span> /api/v1/wsnav/inventory — baca stok banyak SKU
          </li>
          <li>
            <span className="text-leaf-deep">POST</span> /api/v1/wsnav/shipment-lines — baca SS/…
          </li>
          <li>
            <span className="text-leaf-deep">POST</span> /api/v1/wsnav/undo-shipment — tulis undo baris
          </li>
        </ul>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-paper p-2 text-[11px] text-ink-soft">{`curl -s ${origin}/api/v1/wsnav \\
  -H "x-api-key: CSIOPEN_…"

curl -s ${origin}/api/v1/wsnav/inventory \\
  -H "x-api-key: CSIOPEN_…" \\
  -H "content-type: application/json" \\
  -d '{"locationCode":"OUT1","items":["SKU1","SKU2"]}'`}</pre>
      </section>
      <p className="text-sm text-ink-soft">
        Daftar di bawah digenerate dari route Express yang sedang jalan. Koleksi Postman: unduh JSON lalu Import.
      </p>
      <section className="rounded-xl border border-leaf/15 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold">Key</h2>
        <p className="mt-2 text-ink-soft">
          REST MIDCSI memakai header <code className="text-ink">x-api-key</code> prefix{" "}
          <code className="text-ink">CSIOPEN_</code>. Chatbot staf bukan di sini; itu NexusCore.
        </p>
      </section>
      <div className="flex flex-wrap gap-2 text-sm">
        <a className="hub-btn-ghost" href={swaggerUrl} target="_blank" rel="noreferrer">
          Swagger /docs
        </a>
        <a className="hub-btn-ghost" href={postmanUrl} download="csi-hub.postman_collection.json">
          Unduh Postman JSON
        </a>
        <a className="text-leaf-deep underline" href={specUrl} target="_blank" rel="noreferrer">
          openapi.json
        </a>
      </div>
      <input
        className="hub-input max-w-md"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Cari path, mis. salesOrder, 2fa, product"
      />

      <section className="rounded-xl border border-leaf/15 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold">Base URL</h2>
        <p className="mt-2 text-ink-soft">
          Base URL: <code className="text-ink">{PUBLIC_API_BASE}</code>
          {" "}
          — tanpa <code className="text-ink">/so</code>. Path tetap <code className="text-ink">/api/v1/…</code>
        </p>
        <p className="mt-2 break-all font-mono text-xs text-ink">{exampleStatusNav}</p>
        <p className="mt-2 text-ink-soft">
          Lokal: <code className="text-ink">http://127.0.0.1:7047</code> — tanpa <code className="text-ink">/open</code>.
        </p>
      </section>

      <section className="rounded-xl border border-leaf/15 bg-white p-4 text-sm">
        <h2 className="text-sm font-semibold">Alur</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-soft">
          <li>
            Generate key di tab <Link className="text-leaf-deep underline" to="/integrasi">Kunci</Link>.
          </li>
          <li>
            Panggil REST MIDCSI dengan header <code className="text-ink">x-api-key</code>. Bukan endpoint chat.
          </li>
        </ol>
      </section>

      {error && <p className="text-sm text-accent">{error}</p>}
      {!spec && !error && <p className="text-sm text-ink-soft">Memuat spec…</p>}

      {groups.map(([tag, ops]) => (
        <section key={tag}>
          <h2 className="mb-2 text-sm font-semibold">{tag}</h2>
          <ul className="overflow-hidden rounded-xl border border-leaf/15 bg-white">
            {ops.map((op) => (
              <li key={op.id} className="border-b border-leaf/10 px-3 py-3 last:border-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="rounded bg-leaf/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-leaf-deep">
                    {op.method}
                  </span>
                  <code className="text-xs">{op.path}</code>
                </div>
                <p className="mt-1 text-sm">{op.summary}</p>
                {op.description ? <p className="mt-0.5 text-xs text-ink-soft">{op.description}</p> : null}
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg bg-paper p-2 text-[11px] text-ink-soft">
                  {exampleUrl(op)}
                </pre>
                <button
                  type="button"
                  className="mt-1 text-xs text-leaf-deep"
                  onClick={() => copy(op.id, exampleUrl(op))}
                >
                  {copied === op.id ? "Tersalin" : "Copy curl"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
