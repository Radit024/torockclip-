<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img alt="Torockclip: pemotong klip vertikal 9:16 dan dashboard publisher" src="docs/assets/banner-light.svg" width="1200" height="320" />
  </picture>
</p>

<p align="center">
  <a href="#antarmuka">Antarmuka</a> ·
  <a href="#cara-kerja">Cara kerja</a> ·
  <a href="#jalankan-lokal">Jalankan lokal</a> ·
  <a href="#deploy-vps-dan-vercel">Deploy VPS dan Vercel</a> ·
  <a href="#struktur-folder">Struktur folder</a>
</p>

Torockclip memisahkan pekerjaan berat video dan pekerjaan operasional harian ke dua tempat berbeda. Di laptop lokal ber-GPU NVIDIA, skrip CLI (`autoclip.py` dan `remotion_render.py`) mengunduh video atau siaran langsung YouTube, menyalin transkrip per kata dengan `faster-whisper`, lalu merender klip 9:16 melalui FFmpeg NVENC atau Remotion.

Di sisi web, Autoclip Desk berjalan 24/7 tanpa GPU: frontend React berada di Vercel dan backend FastAPI + SQLite berada di VPS. Server memantau channel YouTube yang sedang live, menyimpan klip siap unggah, lalu mengirim atau menjadwalkannya ke TikTok, Instagram Reels, dan YouTube Shorts lewat WoopSocial atau Upload-Post.

## Antarmuka

### Desktop (mode terang)

Halaman Upload Klip memakai tata letak dua kolom: pratinjau video 9:16 beserta daftar klip di sebelah kiri, lalu formulir akun tujuan, platform, caption, dan pemeriksa antislop di sebelah kanan.

<p align="center">
  <img src="docs/assets/desktop-upload-light.png" alt="Halaman Upload Klip Autoclip Desk di desktop mode terang" width="100%" />
</p>

### Mobile (mode gelap dan terang)

Antarmuka mobile menumpuk kartu secara vertikal tanpa gulir horizontal. Saat ini navigasi utama menggunakan lima tab: `Upload`, `Live`, `Riwayat`, `Akun`, dan `Setelan`.

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/assets/mobile-upload-dark.png" alt="Halaman Upload Klip di layar mobile mode gelap" width="240" />
      <br />
      <sub><strong>Upload Klip (gelap)</strong><br />Filter status upload dan kategori channel</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/mobile-accounts-dark.png" alt="Halaman Akun Terhubung di layar mobile mode gelap" width="240" />
      <br />
      <sub><strong>Akun Terhubung (gelap)</strong><br />Koneksi API WoopSocial dan Upload-Post</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/mobile-settings-light.png" alt="Halaman Pengaturan di layar mobile mode terang" width="240" />
      <br />
      <sub><strong>Pengaturan (terang)</strong><br />Pilihan tema, hashtag bawaan, dan privasi</sub>
    </td>
  </tr>
</table>

<sub>Catatan: tangkapan layar di atas diambil sebelum tab `Live` (Monitor Live YouTube) menggantikan tab `Antrean` pada versi terbaru `App.tsx`.</sub>

## Cara kerja

```mermaid
flowchart LR
    YT_CH["Channel YouTube<br/>(@handle / UC ID)"] -->|"Pindai Live + RSS"| VPS["Backend FastAPI + SQLite<br/>(VPS Docker + Caddy)"]
    VPS -->|"Webhook opsional"| DC["Discord"]

    LAPTOP["Laptop GPU Lokal<br/>(autoclip.py / Remotion)"] -->|"Sync .mp4 + cover + captions.md"| VPS
    USER["Browser / HP"] -->|"HTTPS"| WEB["Frontend React + Vite<br/>(Vercel)"]
    WEB -->|"API + cookie sesi"| VPS

    VPS -->|"Semat cover 0,16 dtk (FFmpeg)"| AGG["WoopSocial / Upload-Post"]
    AGG --> TT["TikTok"]
    AGG --> IG["Instagram Reels"]
    AGG --> YT["YouTube Shorts"]
```

| Bagian | Cara kerja |
|---|---|
| **Monitor Live YouTube** | Menerima `@handle`, URL channel, atau Channel ID (`UC...`) tanpa API Key YouTube. Backend mengecek halaman `/live` dan RSS feed resmi YouTube secara berkala, menampilkan lima video terbaru, dan dapat mengirim notifikasi ke Discord Webhook saat channel mulai siaran. |
| **Upload klip dan filter channel** | Membaca file `.mp4`, gambar cover (`_cover.png` atau `.cover.png`), nama channel dari `source.json`, serta caption dari `captions.md`. Anda dapat menyaring daftar berdasarkan status (`Semua`, `Belum`, `Sudah`), kategori channel, atau menandai klip secara manual. |
| **Cover otomatis 0,16 detik** | WoopSocial dan TikTok memakai frame pertama video (`0 ms`) sebagai sampul grid profil. Saat mengirim klip yang punya cover PNG, backend membuat salinan sementara `.mp4` dengan gambar cover selama 0,16 detik di awal video tanpa mengubah file asli di disk. |
| **Pemeriksa caption antislop** | Memeriksa draf caption secara langsung terhadap em dash, frasa promosi generik, deretan huruf kapital, dan spam hashtag. Tersedia tombol perapian otomatis dan pembuatan draf dari judul serta nama channel. |
| **Multi-akun dan riwayat kirim** | Mendukung satu akun gratis WoopSocial maupun beberapa profil sekaligus. Halaman Riwayat mencatat status pengiriman per platform dan menyediakan tombol coba ulang jika salah satu platform gagal. |

## Jalankan lokal

Kebutuhan dasar: Python 3.12, Node.js, FFmpeg di `PATH`, serta GPU NVIDIA (untuk transkripsi CUDA dan encoding NVENC).

### 1. Potong klip dari CLI

```powershell
# Unduh video atau siaran langsung YouTube
python autoclip.py download "https://www.youtube.com/watch?v=VIDEO_ID" --out projects/demo

# Transkripsi audio per kata memakai GPU CUDA
python autoclip.py transcribe projects/demo/source.mp4 --out projects/demo/work --model large-v3-turbo

# Render cepat tanpa meme (FFmpeg NVENC)
python autoclip.py cut projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips

# Atau render dengan overlay meme, efek, dan cover PNG (Remotion)
python remotion_render.py projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips-remotion
```

### 2. Jalankan dashboard web lokal

```powershell
pip install -r publisher-web/requirements.txt

cd publisher-web/frontend
npm install
npm run build

cd ..
.\start.ps1
```

Buka `http://127.0.0.1:8787` di browser.

## Deploy VPS dan Vercel

> [!IMPORTANT]
> Saat frontend berjalan di Vercel (`https://...vercel.app`), backend VPS wajib memakai HTTPS dan `COOKIE_SECURE=true`. Tanpa keduanya, browser menolak cookie sesi login lintas domain.

<details>
<summary><strong>1. Deploy backend di VPS (Docker dan Caddy HTTPS)</strong></summary>

1. Arahkan DNS `A Record` subdomain (misalnya `api.domainkamu.com`) ke IP VPS.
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
3. Pasang Caddy memakai contoh di `publisher-web/Caddyfile.example` untuk HTTPS otomatis tanpa batas upload 1 MB:
   ```caddyfile
   api.domainkamu.com {
       reverse_proxy 127.0.0.1:8787
   }
   ```
   Jika memakai Nginx, atur `client_max_body_size 300M;` dan `proxy_read_timeout 600s;`.

</details>

<details>
<summary><strong>2. Deploy frontend di Vercel</strong></summary>

1. Impor repository `Radit024/torockclip-` di dashboard Vercel.
2. Isi pengaturan build:
   - Root Directory: `publisher-web/frontend`
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. Tambahkan environment variable `VITE_API_URL` berisi `https://api.domainkamu.com` (tanpa garis miring di akhir).
4. Jalankan deploy.

</details>

<details>
<summary><strong>3. Sinkronkan klip dari laptop lokal ke VPS</strong></summary>

Jalankan `start-worker.ps1` di laptop lokal untuk terhubung outbound ke backend VPS tanpa membuka port router:

```powershell
cd D:\Autoclip\publisher-web
.\start-worker.ps1 -Server https://api.domainkamu.com -Token ganti_token_rahasia
```

Untuk langsung mengunggah folder klip hasil render (misalnya keluaran Remotion) ke VPS:

```powershell
.\start-worker.ps1 -Server https://api.domainkamu.com -Token ganti_token_rahasia -SyncDir D:\Autoclip\projects\NAMA_PROYEK\clips-remotion
```

</details>

<details>
<summary><strong>4. Variabel lingkungan backend</strong></summary>

| Variabel | Fungsi |
|---|---|
| `PORT` | Port server FastAPI (bawaan `8787`). |
| `DASHBOARD_PASSWORD` | Kata sandi login dashboard. Kosongkan untuk pemakaian lokal, wajib diisi di VPS publik. |
| `WORKER_TOKEN` | Token otorisasi untuk `local_worker.py` agar hanya laptop Anda yang dapat mengunggah klip atau mengambil tugas. |
| `CORS_ORIGINS` | Daftar origin frontend yang diizinkan, dipisahkan koma (contoh `https://nama-app.vercel.app`). |
| `COOKIE_SECURE` | Set `true` ketika frontend dan backend berjalan di domain HTTPS yang berbeda. |
| `SESSION_SECRET` | Kunci penandatangan cookie sesi (opsional; otomatis diturunkan dari password atau dibuat acak jika kosong). |
| `MAX_UPLOAD_MB` | Batas ukuran unggahan video manual dalam MB (bawaan `250`). |
| `AUTOCLIP_DATA_DIR` | Lokasi folder penyimpanan database SQLite (`publisher.db`) dan file unggahan. |

</details>

## Struktur folder

```text
torockclip-/
├── autoclip.py                       # CLI: download, transcribe CUDA, inspect-frame, scan-chat, cut NVENC
├── remotion_render.py                # Bridge render Remotion + pembuat cover PNG
├── remotion-studio/                  # Komposisi React Remotion (subtitle, overlay meme, cover)
├── references/                       # Preset gaya visual dan catatan edit lokal
├── docs/assets/                      # Banner SVG adaptif dan tangkapan layar antarmuka
├── .agents/skills/antigravity-autoclip/
│   └── SKILL.md                      # Panduan agen untuk pemotongan klip dan copywriting antislop
└── publisher-web/
    ├── DESIGN.md                     # Token warna, tipografi, dan aturan komponen Autoclip Desk
    ├── backend/                      # FastAPI, SQLite, live monitor, WoopSocial/Upload-Post, cover prep, antislop copy
    ├── frontend/                     # React 19 + TypeScript + Vite
    ├── local_worker.py               # Worker GPU lokal dan mode sync folder ke VPS
    ├── Dockerfile                    # Satu container (frontend + backend)
    ├── Dockerfile.backend            # Backend saja untuk VPS (frontend di Vercel)
    ├── Caddyfile.example             # Contoh reverse proxy HTTPS dengan Caddy
    ├── start.ps1                     # Skrip jalankan dashboard lokal di Windows
    └── start-worker.ps1              # Skrip jalankan local worker di Windows
```

File `.gitignore` mengecualikan database lokal (`publisher-web/data/publisher.db` yang menyimpan API Key), file `.env*`, `.venv/`, `node_modules/`, folder `projects/`, dan media mentah agar tidak ikut masuk ke repository Git.
