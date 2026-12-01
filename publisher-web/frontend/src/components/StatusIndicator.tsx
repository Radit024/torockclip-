type Tone = "success" | "warning" | "error" | "info" | "neutral";

const LABELS: Record<string, { label: string; tone: Tone }> = {
  published: { label: "Terkirim", tone: "success" },
  live: { label: "Sedang Live", tone: "success" },
  active: { label: "Aktif", tone: "success" },
  completed: { label: "Siap Upload", tone: "success" },
  connected: { label: "Terhubung", tone: "success" },
  online: { label: "Aktif", tone: "success" },
  scheduled: { label: "Terjadwal", tone: "info" },
  joined: { label: "Diikuti", tone: "info" },
  updated: { label: "Update Baru", tone: "info" },
  processing: { label: "Diproses", tone: "info" },
  queued: { label: "Dalam Antrean", tone: "warning" },
  watching: { label: "Dipantau", tone: "warning" },
  partial: { label: "Sebagian Gagal", tone: "warning" },
  failed: { label: "Gagal", tone: "error" },
  error: { label: "Perlu Diperiksa", tone: "error" },
  offline: { label: "Offline", tone: "neutral" },
  closed: { label: "Tutup", tone: "neutral" },
  cancelled: { label: "Dibatalkan", tone: "neutral" },
  skipped: { label: "Dilewati", tone: "neutral" },
  unchecked: { label: "Belum Diperiksa", tone: "neutral" },
};

export function StatusIndicator({
  state,
  customLabel,
}: {
  state: string;
  customLabel?: string;
}) {
  const info = LABELS[state] || { label: customLabel || state, tone: "neutral" as Tone };
  return (
    <span className={`status-indicator status-${info.tone}`}>
      <span className="status-dot" aria-hidden="true" />
      <span>{customLabel || info.label}</span>
    </span>
  );
}
