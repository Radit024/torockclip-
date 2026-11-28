# Autoclip Desk Design Direction

## Identity
- **Product:** Autoclip Desk, workspace operasional untuk mengirim dan menjadwalkan video vertikal 9:16 ke TikTok dan Instagram Reels melalui aggregator API (WoopSocial dan Upload-Post).
- **Wordmark:** Tipografi polos `Autoclip Desk` tanpa ikon buatan yang diasumsikan (R-23).
- **Dials:** ENERGY 2 (operasional tenang dengan kontras jelas) / RHYTHM 2 (struktur dua kolom di studio upload, daftar operasional di riwayat & akun) / MOTION 1 (transisi fungsional 150ms saja, berhenti pada `prefers-reduced-motion`).

## Color Tokens (Calibrated, Zero Pure RGB)
- **Light Mode (default):**
  - Base Canvas: `#F7F6F2` (Warm Paper)
  - Elevated Surface / Cards: `#FFFFFF` dengan hairline border `1px` `#E2DFD7`
  - Primary Ink: `#1F2328` (15.8:1 pada `#FFFFFF`, 14.6:1 pada `#F7F6F2`)
  - Secondary Ink: `#545D68` (6.68:1 pada `#FFFFFF`)
  - Primary Accent: `#B83E1D` Terracotta dengan teks `#FFFFFF` (5.61:1)
  - Input Border: `#76726A` (4.79:1 pada `#FFFFFF`)
- **Dark Mode (toggle penuh):**
  - Elevation Ramp (Lighter means higher): `#121212` (canvas) -> `#1E1E1E` (card) -> `#272727` (topbar/sidebar active) -> `#383838` (modal)
  - Dimmed White Inks: `#E4E4E7` (13.1:1 pada `#1E1E1E`), `#A1A1AA` (6.5:1)
  - Desaturated Primary Accent: `#F0835E` dengan teks `#181210` (7.16:1)
  - Input Border: `#787880` (3.81:1 pada `#1E1E1E`)
- **Semantic Status (polos tanpa pill pastel):**
  - Success: `#157347` (Light) / `#4ADE80` (Dark)
  - Warning: `#9A5B06` (Light) / `#FBBF24` (Dark)
  - Error: `#B92B19` (Light) / `#F87171` (Dark)
  - Info: `#175CD3` (Light) / `#60A5FA` (Dark)

## Typography
- **Primary Sans:** `Plus Jakarta Sans` (400 Regular, 600 SemiBold, 700 Bold) dipilih karena keterbacaan kuat pada huruf Latin dan teks bahasa Indonesia.
- **Technical Mono:** `IBM Plex Mono` khusus durasi video, ukuran file, dan timestamp jadwal.
- **Type Scale (5 langkah):** `28px` / `20px` / `16px` / `14px` / `12px`.

## Spatial & Component Discipline
- Grid spasi `4pt/8pt` (`4, 8, 12, 16, 24, 32`).
- Concentric Inner Radius: kartu `16px` dengan padding `16px` memakai radius dalam `8px` (`16 - 8`) pada input/media.
- Target sentuh minimal `44x44px` di semua kontrol interaktif.
- Status non-interaktif ditampilkan dengan titik geometris `6px` + teks semantik polos (tanpa background pill pastel).
- Kontrol `< 5` pilihan memakai Segmented Control / Radio Cards, bukan dropdown.
