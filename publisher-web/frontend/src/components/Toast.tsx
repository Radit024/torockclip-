import { useEffect } from "react";

export interface ToastMessage {
  id: number;
  text: string;
  tone: "success" | "error" | "info";
}

export function Toast({
  toast,
  onClose,
}: {
  toast: ToastMessage | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onClose, 4200);
    return () => window.clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div className="toast-container" role="status" aria-live="polite">
      <div className="toast-card">
        <span
          className={`status-dot status-${toast.tone}`}
          style={{
            background:
              toast.tone === "success"
                ? "var(--status-success)"
                : toast.tone === "error"
                ? "var(--status-error)"
                : "var(--status-info)",
          }}
          aria-hidden="true"
        />
        <span>{toast.text}</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ minHeight: 32, padding: "4px 8px", marginLeft: "auto" }}
          onClick={onClose}
          aria-label="Tutup notifikasi"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
