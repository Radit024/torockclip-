import { useCallback, useEffect, useState } from "react";
import { AccountProfile, api, AppSettings, AuthStatus, WorkerStatus } from "./api/client";
import {
  AccountsIcon,
  HistoryIcon,
  QueueIcon,
  SettingsIcon,
  SunMoonIcon,
  UploadIcon,
} from "./components/Icons";
import { LoginGate } from "./components/LoginGate";
import { Toast, ToastMessage } from "./components/Toast";
import { AccountsPage } from "./pages/AccountsPage";
import { ClippingQueuePage } from "./pages/ClippingQueuePage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UploadStudioPage } from "./pages/UploadStudioPage";

type PageKey = "upload" | "queue" | "history" | "accounts" | "settings";

function getInitialTheme(): "light" | "dark" {
  try {
    const saved = window.localStorage.getItem("autoclip_desk_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore
  }
  return "light";
}

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(getInitialTheme);
  const [page, setPage] = useState<PageKey>("upload");
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [accounts, setAccounts] = useState<AccountProfile[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [projectsDir, setProjectsDir] = useState("");
  const [passwordProtected, setPasswordProtected] = useState(false);
  const [workerTokenConfigured, setWorkerTokenConfigured] = useState(false);
  const [workers, setWorkers] = useState<WorkerStatus[]>([]);
  const [localAvailable, setLocalAvailable] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem("autoclip_desk_theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const notify = useCallback((text: string, tone: "success" | "error" | "info") => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    const [accRes, setRes] = await Promise.all([api.listAccounts(), api.getSettings()]);
    setAccounts(accRes.accounts);
    setSettings(setRes.settings);
    setProjectsDir(setRes.projects_dir);
    setPasswordProtected(setRes.password_protected);
    setWorkerTokenConfigured(setRes.worker_token_configured);
    setWorkers(setRes.workers || []);
    setLocalAvailable(setRes.local_projects_available);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const status = await api.authStatus();
      setAuth(status);
      if (status.authenticated) {
        await loadWorkspaceData();
      }
    } catch {
      setAuth({
        auth_required: false,
        authenticated: true,
        local_projects_available: false,
        max_upload_mb: 250,
      });
    }
  }, [loadWorkspaceData]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  async function handleLogout() {
    await api.logout();
    setAuth((prev) => (prev ? { ...prev, authenticated: false } : prev));
  }

  if (!auth) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
        <p style={{ color: "var(--text-secondary)", fontSize: "var(--text-ui)" }}>
          Memuat Autoclip Desk...
        </p>
      </main>
    );
  }

  if (auth.auth_required && !auth.authenticated) {
    return (
      <LoginGate
        onSuccess={async () => {
          await checkAuth();
          notify("Berhasil masuk", "success");
        }}
      />
    );
  }

  const navItems: Array<{ key: PageKey; label: string; shortLabel: string }> = [
    { key: "upload", label: "Upload Klip", shortLabel: "Upload" },
    { key: "queue", label: "Antrean Klip", shortLabel: "Antrean" },
    { key: "history", label: "Riwayat & Jadwal", shortLabel: "Riwayat" },
    { key: "accounts", label: "Akun Terhubung", shortLabel: "Akun" },
    { key: "settings", label: "Pengaturan", shortLabel: "Setelan" },
  ];

  function renderNavIcon(key: PageKey, active: boolean) {
    if (key === "upload") return <UploadIcon filled={active} />;
    if (key === "queue") return <QueueIcon filled={active} />;
    if (key === "history") return <HistoryIcon filled={active} />;
    if (key === "accounts") return <AccountsIcon filled={active} />;
    return <SettingsIcon filled={active} />;
  }

  return (
    <div className="app-shell">
      <header className="mobile-topbar">
        <div>
          <div className="brand-wordmark">Autoclip Desk</div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          aria-label={theme === "light" ? "Ubah ke mode gelap" : "Ubah ke mode terang"}
        >
          <SunMoonIcon dark={theme === "dark"} />
          <span>{theme === "light" ? "Gelap" : "Terang"}</span>
        </button>
      </header>

      <aside className="sidebar" aria-label="Navigasi utama">
        <div className="sidebar-inner">
          <div className="brand-block">
            <p className="brand-wordmark">Autoclip Desk</p>
            <p className="brand-caption">TikTok &amp; Instagram Publisher</p>
          </div>

          <nav className="nav-list">
            {navItems.map((item) => {
              const active = page === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`nav-item ${active ? "is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setPage(item.key)}
                >
                  {renderNavIcon(item.key, active)}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <button
              type="button"
              className="nav-item"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            >
              <SunMoonIcon dark={theme === "dark"} />
              <span>{theme === "light" ? "Mode Gelap" : "Mode Terang"}</span>
            </button>
            {auth.auth_required ? (
              <button type="button" className="nav-item" onClick={handleLogout}>
                <span>Keluar Sesi</span>
              </button>
            ) : null}
          </div>
        </div>
      </aside>

      <main className="main-area">
        {page === "upload" ? (
          <UploadStudioPage
            accounts={accounts}
            settings={settings}
            maxUploadMb={auth.max_upload_mb}
            onGoToAccounts={() => setPage("accounts")}
            onPublished={() => setPage("history")}
            onNotify={notify}
          />
        ) : null}

        {page === "queue" ? (
          <ClippingQueuePage
            onGoToUpload={() => setPage("upload")}
            onNotify={notify}
          />
        ) : null}

        {page === "history" ? (
          <HistoryPage
            accounts={accounts}
            onGoToUpload={() => setPage("upload")}
            onNotify={notify}
          />
        ) : null}

        {page === "accounts" ? (
          <AccountsPage
            accounts={accounts}
            onRefreshAccounts={loadWorkspaceData}
            onNotify={notify}
          />
        ) : null}

        {page === "settings" ? (
          <SettingsPage
            theme={theme}
            onChangeTheme={setTheme}
            settings={settings}
            passwordProtected={passwordProtected}
            workerTokenConfigured={workerTokenConfigured}
            workers={workers}
            projectsDir={projectsDir}
            localAvailable={localAvailable}
            onSettingsSaved={setSettings}
            onNotify={notify}
          />
        ) : null}
      </main>

      <nav className="mobile-bottom-nav" aria-label="Navigasi seluler">
        {navItems.map((item) => {
          const active = page === item.key;
          return (
            <button
              key={item.key}
              type="button"
              className={`mobile-nav-btn ${active ? "is-active" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => setPage(item.key)}
            >
              {renderNavIcon(item.key, active)}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export default App;
