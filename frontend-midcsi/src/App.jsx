import { useEffect } from "react";
import ConsoleShell from "./components/ConsoleShell.jsx";
import { navigate, useRoute } from "./lib/router.jsx";
import IntegrasiPage from "./pages/IntegrasiPage";
import KonfigurasiSoapPage from "./pages/KonfigurasiSoapPage";
import LoginPage from "./pages/LoginPage";
import { authApi } from "./api/authApi";
import { useAuthStore } from "./store/authStore";

function RequireAuth({ user, children }) {
  if (user) return children;

  return (
    <div className="panel">
      <h2>Perlu masuk</h2>
      <p style={{ color: "var(--ink-soft)" }}>Konsol developer MIDCSI. Login LDAP.</p>
      <button className="btn" onClick={() => navigate("/login")}>
        Ke halaman login
      </button>
    </div>
  );
}

function RouteView({ path, user }) {
  if (path.startsWith("/login")) return <LoginPage />;
  if (path === "/" || path === "") return null;
  if (path.startsWith("/konfigurasi-soap") || path.startsWith("/config")) {
    return (
      <RequireAuth user={user}>
        <KonfigurasiSoapPage />
      </RequireAuth>
    );
  }
  return (
    <RequireAuth user={user}>
      <IntegrasiPage />
    </RequireAuth>
  );
}

export default function App() {
  const { path } = useRoute();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const clearSession = useAuthStore((s) => s.clearSession);

  useEffect(() => {
    if (path === "/" || path === "") navigate("/integrasi/api");
  }, [path]);

  useEffect(() => {
    if (path.startsWith("/login")) return undefined;
    if (!useAuthStore.getState().user && !localStorage.getItem("hub_token")) return undefined;
    let cancel = false;
    authApi
      .me()
      .then((data) => {
        if (cancel || !data?.userInfo) return;
        const current = useAuthStore.getState().user;
        if (current?._id && String(current._id) === String(data.userInfo._id)) return;
        setSession(data.userInfo, localStorage.getItem("hub_token") || undefined);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [path, setSession]);

  if (path.startsWith("/login")) {
    return <RouteView path={path} user={user} />;
  }

  return (
    <ConsoleShell user={user} onLogout={clearSession}>
      <RouteView path={path} user={user} />
    </ConsoleShell>
  );
}
