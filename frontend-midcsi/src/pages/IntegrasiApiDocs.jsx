import { Link } from "../lib/router.jsx";

export default function IntegrasiApiDocs() {
  return (
    <div className="flex flex-col gap-3 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-leaf/15 bg-white px-4 py-2.5 text-sm">
        <p className="text-ink-soft">
          Klik <strong className="text-ink">Authorize</strong> lalu paste{" "}
          <code className="text-ink">x-api-key</code> dari{" "}
          <Link className="text-leaf-deep underline" to="/integrasi">
            Kunci
          </Link>
          .
        </p>
        <div className="flex flex-wrap gap-2">
          <a className="hub-btn-ghost" href="/api/docs" target="_blank" rel="noreferrer">
            Buka Tab Baru
          </a>
          <a
            className="hub-btn-ghost"
            href="/api/postman.json"
            download="csi-hub.postman_collection.json"
          >
            Postman
          </a>
          <a className="hub-btn-ghost" href="/api/openapi.json" target="_blank" rel="noreferrer">
            openapi.json
          </a>
        </div>
      </div>

      <iframe
        title="Swagger API Docs"
        src="/api/docs"
        className="h-[calc(100vh-11rem)] w-full rounded-xl border border-leaf/15 bg-white"
      />
    </div>
  );
}
