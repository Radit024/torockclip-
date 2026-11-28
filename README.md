<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img alt="Torockclip: Autoclip Workflow &amp; Publisher Desk" src="docs/assets/banner-light.svg" width="100%" />
  </picture>
</p>

<p align="center">
  <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="FFmpeg NVENC" src="https://img.shields.io/badge/FFmpeg-NVENC_GPU-007808?style=flat-square&logo=ffmpeg&logoColor=white" />
  <img alt="Remotion" src="https://img.shields.io/badge/Remotion-Meme_%26_Cover-0B84F3?style=flat-square" />
  <img alt="Docker" src="https://img.shields.io/badge/Docker-VPS_Ready-2496ED?style=flat-square&logo=docker&logoColor=white" />
</p>

<p align="center">
  <a href="#tampilan-antarmuka">Tampilan Antarmuka</a> ·
  <a href="#arsitektur-hybrid">Arsitektur Hybrid</a> ·
  <a href="#alur-pemotongan--publish">Alur Clipping</a> ·
  <a href="#menjalankan-lokal">Jalankan Lokal</a> ·
  <a href="#deploy-vps--vercel">Deploy VPS + Vercel</a>
</p>

---

**Torockclip** menggabungkan pipeline pemotongan klip vertikal 9:16 berbasis GPU lokal (`yt-dlp`, `faster-whisper` CUDA, FFmpeg NVENC, dan Remotion) dengan website **Autoclip Desk** yang berfokus pada dua peran utama: **Monitor Live Channel YouTube** (24/7 otomatis + notifikasi webhook opsional) dan **Uploader TikTok, Instagram Reels, serta YouTube Shorts** lewat aggregator API (**WoopSocial** dan **Upload-Post**).

> [!TIP]
> Website dirancang ringan untuk berjalan 24/7: **Frontend** di **Vercel**, **Backend + SQLite** di **VPS tanpa GPU** untuk memantau channel YouTube yang sedang live sekaligus menampung dan menjadwalkan upload klip, sementara proses potong & edit video tetap dilakukan di **laptop lokal dengan GPU**.

---

## Tampilan Antarmuka

### Desktop: Studio Upload Klip (Mode Terang)
Tampilan kerja dua kolom dengan sidebar tetap, pratinjau video 9:16 + cover, pemilahan kategori status upload (`Semua`, `Belum`, `Sudah`), kategori otomatis per channel, serta pemeriksa **Antislop Copywriting** secara real-time.

<p align="center">
  <img src="docs/assets/desktop-upload-light.png" alt="Autoclip Desk Desktop: Upload Klip" width="100%" />
</p>

### Responsif Mobile: Mode Gelap & Mode Terang
Seluruh halaman mendukung navigasi bawah 5 tab (`Upload`, `Antrean`, `Riwayat`, `Akun`, `Setelan`) tanpa overflow horizontal sehingga tetap nyaman dioperasikan dari ponsel.

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/assets/mobile-upload-dark.png" alt="Mobile Upload Klip Dark Mode" width="210" />
      <br />
      <sub><strong>Upload Klip (Gelap)</strong><br />Filter status &amp; kategori channel</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/mobile-queue-dark.png" alt="Mobile Antrean Klip Dark Mode" width="210" />
      <br />
      <sub><strong>Antrean Klip (Gelap)</strong><br />Kirim link YouTube ke laptop GPU</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/mobile-accounts-dark.png" alt="Mobile Akun Terhubung Dark Mode" width="210" />
      <br />
      <sub><strong>Akun Terhubung (Gelap)</strong><br />WoopSocial &amp; Upload-Post</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/assets/mobile-settings-light.png" alt="Mobile Pengaturan Light Mode" width="210" />
      <br />
      <sub><strong>Pengaturan (Terang)</strong><br />Tema, bawaan hashtag &amp; privasi</sub>
    </td>
  </tr>
</table>

---

## Arsitektur Hybrid

```mermaid
flowchart LR
    YT_CH["Channel YouTube<br/>(@handle / UC ID)"] -->|"Pindai Live + RSS Feed<br/>(otomatis tiap 5-15 mnt)"| B["Backend FastAPI + SQLite<br/>(VPS Docker + Caddy HTTPS)"]
    B -->|"Notifikasi Live (opsional)"| DC["Discord Webhook"]

    U["Browser / HP"] -->|"HTTPS"| V["Frontend React + Vite<br/>(Vercel)"]
    V -->|"Monitor Live + Uploader<br/>(VITE_API_URL + CORS)"| B

    L["Laptop Lokal (GPU NVIDIA)<br/>autoclip.py + Remotion"] -->|"Unggah / Sync Klip Jadi<br/>(.mp4 + .cover.png + caption)"| B

    B -->|"Semat Cover 0,16 dtk (FFmpeg)<br/>+ Publish / Jadwal"| A["WoopSocial / Upload-Post"]
    A --> TT["TikTok"]
    A --> IG["Instagram Reels"]
    A --> YT["YouTube Shorts"]
```

## Alur Pemotongan & Publish

```mermaid
flowchart TD
    M0["Monitor Live di Website<br/>(Deteksi Channel Sedang Live + VOD Terbaru)"] --> S["Salin Link / Perintah Autoclip di Laptop"]
    S --> Q{"Pilih Gaya Edit Klip"}
    Q -->|"Dengan Meme &amp; Efek"| R1["Remotion Studio<br/>(Popup Meme, Zoom, SFX, Cover PNG)"]
    Q -->|"Tanpa Meme (Bersih)"| R2["FFmpeg NVENC<br/>(Potong Cepat + Subtitle Rapi)"]

    R1 --> M["Upload / Sync Klip ke Dashboard<br/>(Filter Channel + Belum / Sudah Upload)"]
    R2 --> M

    M --> C["Audit &amp; Rapikan Caption<br/>(Standar Antislop Copywriting)"]
    C --> V["Sematkan Cover di Frame 0<br/>(0,16 dtk agar tampil di grid profil)"]
    V --> P["Publish Sekarang / Jadwalkan<br/>(1 Akun atau Multi-Akun)"]
```

---

## Fitur Utama

| Modul | Kemampuan Inti |
|---|---|
| **Monitor Live YouTube** | Tambah channel YouTube via `@handle`, URL, atau Channel ID tanpa API Key. Memindai status **Sedang Live** dan daftar 5 VOD terbaru (RSS resmi YouTube) secara otomatis sesuai interval, lengkap dengan tombol *Salin Link*, *Salin Perintah Clip*, serta notifikasi **Discord Webhook** opsional saat channel mulai live. |
| **Upload Klip** | Membaca klip `.mp4`, cover `.cover.png`, nama channel (`source.json`), dan caption (`captions.md`) dari proyek lokal maupun unggahan/sync ke VPS. Dilengkapi filter `Semua` / `Belum` / `Sudah`, filter kategori per channel, dan tombol *Tandai Sudah Upload*. |
| **Cover Otomatis (`0,16 dtk`)** | Karena API WoopSocial dan TikTok mengambil sampul dari frame pertama (`0 ms`) video, backend otomatis menyisipkan file `.cover.png` selama `0,16 detik` di awal salinan sementara `.mp4` sebelum dikirim tanpa mengubah file asli. |
| **Antislop Copywriting** | Pemeriksa caption real-time untuk mendeteksi em dash, klise AI, ALL CAPS beruntun, dan spam hashtag, lengkap dengan tombol *Rapikan Caption* dan *Draft Antislop*. Aturan yang sama juga aktif pada skill autoclip lokal. |
| **Multi-Akun & Riwayat** | Mulai dari 1 profil gratis (WoopSocial free plan: 1 TikTok + 1 Instagram) atau tambahkan banyak profil sekaligus. Memantau status pengiriman per platform dan menyediakan tombol coba ulang untuk platform yang gagal. |

---

## Struktur Repository

```text
torockclip-/
├── autoclip.py                       # CLI: download, transcribe CUDA, scan-chat, cut NVENC
├── remotion_render.py                # Bridge render Remotion + generator cover PNG
├── remotion-studio/                  # Komposisi React Remotion (subtitle, meme overlay, thumbnail)
├── references/                       # Panduan gaya visual & preset edit lokal
├── docs/assets/                      # Banner SVG adaptif & tangkapan layar antarmuka
├── .agents/skills/antigravity-autoclip/
│   └── SKILL.md                      # Workflow agen (konfirmasi gaya meme + antislop copywriting)
└── publisher-web/
    ├── backend/                      # FastAPI, SQLite, WoopSocial/Upload-Post, cover prep, antislop copy
    ├── frontend/                     # React 19 + TypeScript + Vite + Masterbook Design System
    ├── local_worker.py               # Worker GPU lokal + mode sync folder ke VPS
    ├── Dockerfile                    # Single-container (Frontend + Backend)
    ├── Dockerfile.backend            # Backend ringan khusus VPS (saat Frontend di Vercel)
    ├── Caddyfile.example             # Contoh reverse proxy HTTPS otomatis di VPS
    ├── start.ps1                     # Launcher dashboard lokal Windows
    └── start-worker.ps1              # Launcher Local GPU Worker Windows
```

---

## Menjalankan Lokal

### 1. Pipeline CLI Autoclip
```powershell
# Unduh video atau live YouTube
python autoclip.py download "https://www.youtube.com/watch?v=VIDEO_ID" --out projects/demo

# Transkripsi per kata dengan GPU CUDA
python autoclip.py transcribe projects/demo/source.mp4 --out projects/demo/work --model large-v3-turbo

# Render cepat tanpa meme (FFmpeg NVENC)
python autoclip.py cut projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips

# Atau render dengan meme, efek, dan cover PNG (Remotion)
python remotion_render.py projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips-remotion
```

### 2. Dashboard Web Lokal (`http://127.0.0.1:8787`)
```powershell
pip install -r publisher-web/requirements.txt

cd publisher-web/frontend
npm install
npm run build

cd ..
.\start.ps1
```

---

## Deploy VPS + Vercel

> [!IMPORTANT]
> Saat frontend berada di Vercel (`https://...vercel.app`), backend VPS **wajib memakai HTTPS** dan `COOKIE_SECURE=true` agar browser tidak memblokir request atau cookie sesi login lintas domain.

<details>
<summary><strong>1. Deploy Backend di VPS (Docker + Caddy HTTPS)</strong></summary>

1. Arahkan DNS **A Record** subdomain (misal `api.domainkamu.com`) ke IP VPS Anda.
2. Clone repository dan jalankan container backend dengan `Dockerfile.backend`:
   ```bash
   git clone https://github.com/Radit024/torockclip-.git
   cd torockclip-/publisher-web
   docker build -f Dockerfile.backend -t autoclip-api .

   docker run -d --name autoclip-api --restart unless-stopped \
     -p 127.0.0.1:8787:8787 \
     -e DASHBOARD_PASSWORD=ganti_password_kuat \
     -e WORKER_TOKEN=ganti_token_rahasia \
     -e CORS_ORIGINS=https://nama-app.vercel.app \
     -e COOKIE_SECURE=true \
     -v autoclip_data:/app/data \
     autoclip-api
   ```
3. Pasang **Caddy** menggunakan `publisher-web/Caddyfile.example` untuk HTTPS otomatis tanpa limit upload 1 MB:
   ```caddyfile
   api.domainkamu.com {
       reverse_proxy 127.0.0.1:8787
   }
   ```
   *(Jika memakai Nginx, pastikan atur `client_max_body_size 300M;` dan `proxy_read_timeout 600s;`.)*

</details>

<details>
<summary><strong>2. Deploy Frontend di Vercel</strong></summary>

1. Import repository `Radit024/torockclip-` di dashboard Vercel.
2. Atur pengaturan build:
   * **Root Directory:** `publisher-web/frontend`
   * **Framework Preset:** `Vite`
   * **Build Command:** `npm run build`
   * **Output Directory:** `dist`
3. Tambahkan Environment Variable di Vercel:
   * `VITE_API_URL` = `https://api.domainkamu.com` *(tanpa garis miring di akhir)*
4. Klik **Deploy**.

</details>

<details>
<summary><strong>3. Jalankan Local GPU Worker di Laptop Anda</strong></summary>

Hubungkan laptop lokal ke backend VPS tanpa perlu buka port router di rumah:
```powershell
cd D:\Autoclip\publisher-web
.\start-worker.ps1 -Server https://api.domainkamu.com -Token ganti_token_rahasia
```

Untuk langsung mengunggah folder klip hasil render manual (misalnya hasil Remotion) ke VPS:
```powershell
.\start-worker.ps1 -Server https://api.domainkamu.com -Token ganti_token_rahasia -SyncDir D:\Autoclip\projects\cIP7foUraNc\clips-remotion
```

</details>

<details>
<summary><strong>4. Referensi Variabel Lingkungan Backend</strong></summary>

| Variabel | Fungsi |
|---|---|
| `PORT` | Port server FastAPI (default `8787`). |
| `DASHBOARD_PASSWORD` | Kata sandi login dashboard. Kosongkan untuk lokal, wajib diisi di VPS publik. |
| `WORKER_TOKEN` | Token otorisasi untuk `local_worker.py` agar hanya laptop Anda yang bisa mengambil antrean dan mengunggah klip. |
| `CORS_ORIGINS` | Daftar asal frontend yang diizinkan (pisahkan koma), contoh `https://nama-app.vercel.app`. |
| `COOKIE_SECURE` | Set `true` saat frontend (Vercel HTTPS) dan backend (VPS HTTPS) berada di domain berbeda. |
| `MAX_UPLOAD_MB` | Batas ukuran unggahan video manual dalam MB (default `250`). |
| `AUTOCLIP_DATA_DIR` | Lokasi penyimpanan database SQLite (`publisher.db`) dan unggahan video. |

</details>

---

> [!NOTE]
> **Keamanan Repository:** database lokal (`publisher-web/data/publisher.db` yang menyimpan API Key aggregator), berkas `.env`, lingkungan `.venv`, `node_modules`, folder proyek video (`projects/`), dan aset media mentah dikecualikan melalui `.gitignore` agar tidak pernah ikut terkirim ke GitHub.
