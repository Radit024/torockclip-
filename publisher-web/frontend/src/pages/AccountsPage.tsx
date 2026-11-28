import { FormEvent, useState } from "react";
import { AccountProfile, api, ApiError, ProviderName } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { ExternalLinkIcon, RefreshIcon } from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";

interface AccountsPageProps {
  accounts: AccountProfile[];
  onRefreshAccounts: () => Promise<void>;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function AccountsPage({
  accounts,
  onRefreshAccounts,
  onNotify,
}: AccountsPageProps) {
  const [name, setName] = useState("");
  const [provider, setProvider] = useState<ProviderName>("woopsocial");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [externalId, setExternalId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [busyId, setBusyId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AccountProfile | null>(null);

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!name.trim()) {
      setFormError("Berikan nama profil, misalnya Akun Utama atau Brand Gaming.");
      return;
    }
    if (apiKey.trim().length < 6) {
      setFormError("Tempel API Key yang valid dari dashboard WoopSocial atau Upload-Post.");
      return;
    }

    setSubmitting(true);
    try {
      await api.createAccount({
        name: name.trim(),
        provider,
        api_key: apiKey.trim(),
        external_id: externalId.trim(),
        is_default: accounts.length === 0,
      });
      setName("");
      setApiKey("");
      setExternalId("");
      await onRefreshAccounts();
      onNotify("Profil akun berhasil ditambahkan dan diverifikasi", "success");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Verifikasi API Key gagal. Periksa kunci Anda lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSync(acc: AccountProfile) {
    setBusyId(acc.id);
    try {
      await api.syncAccount(acc.id);
      await onRefreshAccounts();
      onNotify(`Koneksi ${acc.name} diperbarui`, "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menyinkronkan profil",
        "error"
      );
    } finally {
      setBusyId("");
    }
  }

  async function handleConnectPlatform(acc: AccountProfile, platform: string) {
    setBusyId(acc.id);
    try {
      const res = await api.getConnectUrl(acc.id, platform);
      window.open(res.url, "_blank", "noopener,noreferrer");
      onNotify(
        "Halaman penghubung akun dibuka di tab baru. Setelah selesai, klik Sinkronkan.",
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError
          ? err.message
          : "Gagal membuat tautan penghubung akun sosial",
        "error"
      );
    } finally {
      setBusyId("");
    }
  }

  async function handleSetDefault(acc: AccountProfile) {
    setBusyId(acc.id);
    try {
      await api.updateAccount(acc.id, { is_default: true });
      await onRefreshAccounts();
      onNotify(`${acc.name} dijadikan profil utama`, "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal mengganti profil utama",
        "error"
      );
    } finally {
      setBusyId("");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await api.deleteAccount(deleteTarget.id);
      await onRefreshAccounts();
      onNotify(`Profil ${deleteTarget.name} dihapus`, "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghapus profil",
        "error"
      );
    } finally {
      setBusyId("");
      setDeleteTarget(null);
    }
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Akun Terhubung</h1>
          <p className="page-subtitle">
            Tambahkan 1 profil untuk penggunaan pribadi atau beberapa profil sekaligus untuk mengelola banyak akun TikTok dan Instagram.
          </p>
        </div>
      </header>

      <div className="accounts-grid">
        <form className="card" onSubmit={handleAddAccount} noValidate>
          <h2 className="card-title">Tambah Profil Aggregator</h2>

          {formError ? (
            <div className="error-banner" role="alert">
              <span style={{ fontSize: "var(--text-ui)" }}>{formError}</span>
            </div>
          ) : null}

          <div className="field-group">
            <span className="section-label">Layanan Aggregator</span>
            <div className="segmented" role="radiogroup" aria-label="Pilih layanan aggregator">
              <button
                type="button"
                role="radio"
                aria-checked={provider === "woopsocial"}
                className={`segmented-option ${provider === "woopsocial" ? "is-active" : ""}`}
                onClick={() => setProvider("woopsocial")}
              >
                WoopSocial
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={provider === "uploadpost"}
                className={`segmented-option ${provider === "uploadpost" ? "is-active" : ""}`}
                onClick={() => setProvider("uploadpost")}
              >
                Upload-Post
              </button>
            </div>
            <p className="field-hint">
              {provider === "woopsocial"
                ? "WoopSocial menyediakan paket gratis untuk 2 akun sosial (pas untuk 1 TikTok dan 1 Instagram)."
                : "Upload-Post mendukung komentar pertama, cover khusus, dan pengiriman ulang otomatis."}
            </p>
          </div>

          <div className="field-group">
            <label htmlFor="acc-name-input" className="section-label">
              Nama Profil
            </label>
            <input
              id="acc-name-input"
              type="text"
              className="input-box"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Channel Gaming Utama"
            />
          </div>

          <div className="field-group">
            <label htmlFor="acc-apikey-input" className="section-label">
              API Key
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="acc-apikey-input"
                type={showKey ? "text" : "password"}
                className="input-box"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Tempel API Key di sini"
                autoComplete="off"
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: "0 14px" }}
                onClick={() => setShowKey((v) => !v)}
              >
                {showKey ? "Tutup" : "Lihat"}
              </button>
            </div>
            <p className="field-hint">
              Kunci disimpan di database server dan tidak pernah dikirim ulang ke browser.
            </p>
          </div>

          <div className="field-group">
            <label htmlFor="acc-ext-input" className="section-label">
              {provider === "woopsocial" ? "Project ID WoopSocial (opsional)" : "Nama Profil Upload-Post (opsional)"}
            </label>
            <input
              id="acc-ext-input"
              type="text"
              className="input-box"
              value={externalId}
              onChange={(e) => setExternalId(e.target.value)}
              placeholder="Kosongkan untuk deteksi otomatis"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Memverifikasi Kunci..." : "Simpan & Verifikasi Akun"}
          </button>
        </form>

        <section aria-label="Daftar profil tersimpan">
          {accounts.length === 0 ? (
            <div className="empty-state">
              <h3>Belum ada profil tersimpan</h3>
              <p>
                Buat akun di WoopSocial atau Upload-Post, salin API Key Anda, lalu tambahkan lewat formulir di sebelah kiri untuk mulai menghubungkan TikTok dan Instagram.
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
                <a
                  href="https://woopsocial.com"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <span>Buka WoopSocial</span>
                  <ExternalLinkIcon />
                </a>
                <a
                  href="https://www.upload-post.com"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <span>Buka Upload-Post</span>
                  <ExternalLinkIcon />
                </a>
              </div>
            </div>
          ) : (
            <div className="list-stack">
              {accounts.map((acc) => {
                const busy = busyId === acc.id;
                return (
                  <article key={acc.id} className="card">
                    <div className="job-card-header">
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{acc.name}</h3>
                          <StatusIndicator state={acc.status} />
                          {acc.is_default ? (
                            <span className="mono-text">Profil utama</span>
                          ) : null}
                        </div>
                        <p className="field-hint" style={{ marginTop: 4 }}>
                          {acc.provider === "woopsocial" ? "WoopSocial" : "Upload-Post"} ·{" "}
                          <span className="mono-text">{acc.api_key_masked}</span>
                          {acc.external_id ? ` · ID: ${acc.external_id}` : ""}
                        </p>
                        {acc.status_message ? (
                          <p style={{ margin: "8px 0 0", fontSize: "var(--text-ui)", color: "var(--text-secondary)" }}>
                            {acc.status_message}
                          </p>
                        ) : null}
                      </div>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm has-leading-icon"
                          onClick={() => handleSync(acc)}
                          disabled={busy}
                        >
                          <RefreshIcon size={16} />
                          <span>Sinkronkan</span>
                        </button>
                        {!acc.is_default ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleSetDefault(acc)}
                            disabled={busy}
                          >
                            Jadikan Utama
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => setDeleteTarget(acc)}
                          disabled={busy}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    <div className="outcome-list">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                        <div style={{ fontSize: "var(--text-ui)" }}>
                          <strong>Akun sosial aktif: </strong>
                          {acc.social_accounts.length > 0
                            ? acc.social_accounts
                                .map((s) => `${s.platform === "tiktok" ? "TikTok" : s.platform === "instagram" ? "Instagram" : s.platform} (${s.handle})`)
                                .join(", ")
                            : "Belum ada akun terhubung"}
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {acc.provider === "woopsocial" ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleConnectPlatform(acc, "tiktok")}
                                disabled={busy}
                              >
                                <span>Tautkan TikTok</span>
                                <ExternalLinkIcon />
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleConnectPlatform(acc, "instagram")}
                                disabled={busy}
                              >
                                <span>Tautkan Instagram</span>
                                <ExternalLinkIcon />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleConnectPlatform(acc, "tiktok")}
                              disabled={busy}
                            >
                              <span>Kelola Akun Sosial</span>
                              <ExternalLinkIcon />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Hapus profil ${deleteTarget?.name || ""}?`}
        description="API Key tersimpan untuk profil ini akan dihapus dari dashboard. Akun TikTok dan Instagram Anda tetap aman di layanan aggregator."
        cancelLabel="Simpan Profil"
        confirmLabel="Hapus Profil"
        destructive
        busy={Boolean(busyId)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
