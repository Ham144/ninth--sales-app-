import { Link } from "../lib/router.jsx";

export default function IntegrasiApiDocs() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0f172a] px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold tracking-[0.16em] text-teal-400/90 uppercase">
            OpenAPI · Try it out
          </p>
          <p className="mt-0.5 text-sm text-slate-400">
            Ketik path atau nama operasi di kotak <span className="font-semibold text-slate-100">Cari</span>.
            Klik <span className="font-semibold text-slate-100">Authorize</span>, paste{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.75rem] text-teal-200">
              x-api-key
            </code>{" "}
            dari{" "}
            <Link className="text-teal-300 underline decoration-teal-500/40 underline-offset-2 hover:text-teal-200" to="/integrasi">
              Daftar key
            </Link>
            , lalu klik <span className="font-semibold text-slate-100">Authorize</span> di dalam dialog.
            Gembok operasi harus tertutup sebelum Execute.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-white"
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
          >
            Tab baru
          </a>
          <a
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-white"
            href="/api/postman.json"
            download="midcsi.postman_collection.json"
          >
            Postman
          </a>
          <a
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-white"
            href="/api/openapi.json"
            target="_blank"
            rel="noreferrer"
          >
            openapi.json
          </a>
        </div>
      </div>

      <iframe
        title="Swagger API Docs"
        src="/api/docs"
        className="min-h-0 w-full flex-1 rounded-xl border border-white/10 bg-[#0b1220] shadow-[0_20px_60px_rgba(0,0,0,0.35)]"
      />
    </div>
  );
}
