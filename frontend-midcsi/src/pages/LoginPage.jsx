import { useState } from "react";
import { authApi } from "../api/authApi";
import { setAuthToken } from "../api/http";
import { navigate } from "../lib/router.jsx";
import { useAuthStore } from "../store/authStore";

export default function LoginPage() {
  const setSession = useAuthStore((s) => s.setSession);
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const orgs = await authApi.searchOrgs("*");
      const orgId = orgs?.data?.[0]?._id;
      if (!orgId) throw new Error("Organisasi belum terdaftar di server.");
      const res = await authApi.loginLdap({
        username: form.username,
        password: form.password,
        selectedOrg: orgId,
      });
      const user = res?.data || res?.user || null;
      const token = res?.access_token || null;
      setAuthToken(token);
      setSession(user, token);
      navigate("/integrasi/api");
    } catch (err) {
      setError(err.message || "Login gagal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          <div>
            <strong>MIDCSI</strong>
            <span>Konsol developer · LDAP</span>
          </div>
        </div>
        <header className="page-head" style={{ marginBottom: "1.25rem" }}>
          <h1>Masuk</h1>
          <p>Daftar key CSIOPEN_, dokumentasi API, dan SOAP.</p>
        </header>
        {error && <div className="alert error">{error}</div>}
        <form className="panel login-form" onSubmit={onSubmit}>
          <div className="field">
            <label>Username</label>
            <input
              autoFocus
              autoComplete="username"
              value={form.username}
              onChange={(e) => setForm((s) => ({ ...s, username: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label>Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))}
              required
            />
          </div>
          <div className="actions">
            <button className="btn" type="submit" disabled={loading} style={{ width: "100%" }}>
              {loading ? "Masuk…" : "Masuk"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
