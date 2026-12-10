import { useEffect, useState } from "react";
import { setAuthToken } from "../api/http";
import { Link, useRoute } from "../lib/router.jsx";

const NAV = [
  { to: "/integrasi/api", label: "Integrasi / API" },
  { to: "/integrasi", label: "Daftar key" },
  { to: "/konfigurasi-soap", label: "Konfigurasi SOAP" },
];

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

function navIsOn(path, to) {
  const hits = NAV.filter(
    (item) => path === item.to || (item.to !== "/" && path.startsWith(`${item.to}/`)),
  ).sort((a, b) => b.to.length - a.to.length);
  return hits[0]?.to === to;
}

export default function ConsoleShell({ children, user, onLogout }) {
  const { path } = useRoute();
  const [navOpen, setNavOpen] = useState(false);
  const isApiStudio =
    path.startsWith("/integrasi/api") ||
    path.startsWith("/keys/api") ||
    path === "/" ||
    path === "";

  useEffect(() => {
    setNavOpen(false);
  }, [path]);

  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const currentLabel = NAV.find((item) => navIsOn(path, item.to))?.label || "Konsol";

  return (
    <div className="grid h-dvh grid-cols-1 overflow-hidden md:grid-cols-[240px_minmax(0,1fr)]">
      <button
        type="button"
        aria-label="Tutup menu"
        className={cx(
          "fixed inset-0 z-[35] hidden border-0 bg-black/50 p-0",
          navOpen && "max-md:block",
        )}
        onClick={() => setNavOpen(false)}
      />
      <aside
        id="console-rail"
        className={cx(
          "flex h-dvh min-h-0 flex-col border-r border-white/10 bg-[#080d18] px-3 py-3 text-[#e2e8f0]",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[min(16rem,86vw)] max-md:shadow-xl max-md:transition-transform",
          navOpen ? "max-md:translate-x-0" : "max-md:-translate-x-full",
        )}
      >
        <div className="mb-5 flex items-center gap-2.5 px-1.5">
          <img src="/favicon.svg" alt="" className="h-9 w-9" />
          <div>
            <p className="text-[0.65rem] font-semibold tracking-[0.14em] text-[#64748b] uppercase">
              MIDCSI
            </p>
            <p className="text-sm font-bold text-white">Konsol developer</p>
          </div>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {NAV.map((item) => {
            const on = navIsOn(path, item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                exact={item.to === "/integrasi"}
                className={cx(
                  "rounded-md px-2.5 py-2 text-[0.86rem] font-medium transition",
                  on
                    ? "bg-teal-700 font-semibold text-white shadow-[0_0_0_1px_rgba(45,212,191,0.25)]"
                    : "text-[#94a3b8] hover:bg-white/5 hover:text-white",
                )}
                onClick={() => setNavOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 pt-2.5">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-1.5 text-[0.8rem] text-[#64748b]">
              <div className="min-w-0 truncate text-[#94a3b8]">
                {user.username || user.name || "User"}
                {user.description ? ` · ${user.description}` : ""}
              </div>
              <button
                className="shrink-0 rounded-md border border-white/10 px-2.5 py-1 text-xs text-[#cbd5e1] hover:bg-white/5"
                type="button"
                onClick={() => {
                  setAuthToken(null);
                  onLogout();
                }}
              >
                Keluar
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn">
              Masuk
            </Link>
          )}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-[#0b1220]">
        <header className="flex items-center gap-2 border-b border-white/10 bg-[#080d18] px-3 py-2 text-[#e2e8f0] md:hidden">
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-md border border-white/15 bg-white/5 text-white"
            aria-label="Buka menu"
            aria-expanded={navOpen}
            aria-controls="console-rail"
            onClick={() => setNavOpen(true)}
          >
            <span className="relative block h-0.5 w-4 rounded-full bg-current before:absolute before:top-[-5px] before:left-0 before:block before:h-0.5 before:w-4 before:rounded-full before:bg-current after:absolute after:top-[5px] after:left-0 after:block after:h-0.5 after:w-4 after:rounded-full after:bg-current" />
          </button>
          <strong className="min-w-0 flex-1 truncate text-[0.95rem] font-bold">
            {currentLabel}
          </strong>
        </header>
        <main
          className={cx(
            "min-h-0 min-w-0 flex-1",
            isApiStudio ? "overflow-hidden p-3 md:p-4" : "overflow-auto bg-[#0b1220] p-4 md:p-7",
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
