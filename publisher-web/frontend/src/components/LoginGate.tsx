import { FormEvent, useState } from "react";
import { api, ApiError } from "../api/client";

export function LoginGate({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!password.trim()) {
      setError("Masukkan kata sandi dashboard terlebih dahulu.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await api.login(password);
      onSuccess();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal masuk. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <section className="card" style={{ width: "100%", maxWidth: 420 }}>
        <h1 className="page-title" style={{ fontSize: 24 }}>
          Masuk ke Autoclip Desk
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 24 }}>
          Dashboard ini dilindungi kata sandi untuk penggunaan website publik.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <label htmlFor="dashboard-password" className="section-label">
              Kata Sandi Dashboard
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="dashboard-password"
                type={showPassword ? "text" : "password"}
                className={`input-box ${error ? "has-error" : ""}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: "0 14px" }}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              >
                {showPassword ? "Tutup" : "Lihat"}
              </button>
            </div>
            {error ? <p className="field-error">{error}</p> : null}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 8 }}
            disabled={submitting}
          >
            {submitting ? "Memeriksa..." : "Masuk Dashboard"}
          </button>
        </form>
      </section>
    </main>
  );
}
