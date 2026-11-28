# Torockclip (Autoclip Workflow & Publisher Desk)

Pipeline otomatisasi pemotongan video dan live stream YouTube menjadi klip vertikal 9:16 dengan akselerasi GPU lokal, dilengkapi dashboard web **Autoclip Desk** untuk mengelola antrean klip dan mengirim atau menjadwalkan unggahan ke **TikTok**, **Instagram Reels**, serta **YouTube Shorts** melalui aggregator API (**WoopSocial** dan **Upload-Post**).

## Struktur Repository

| Path | Peran |
|---|---|
| `autoclip.py` | CLI utama untuk unduh YouTube/Live (`yt-dlp`), transkripsi GPU (`faster-whisper`), deteksi puncak suara/live chat, dan render cepat 9:16 via FFmpeg NVENC. |
| `remotion_render.py` & `remotion-studio/` | Pipeline render bergaya edit dengan meme, efek zoom/shake, subtitle dinamis, BGM, dan generator cover PNG otomatis berbasis Remotion. |
| `publisher-web/backend/` | API server FastAPI + SQLite untuk manajemen akun aggregator, pelacakan status upload, penyematan cover frame pembuka (`0,16 dtk`), antrean klip YouTube, dan endpoint worker laptop. |
| `publisher-web/frontend/` | Antarmuka web React + TypeScript (Vite) dengan Mode Terang dan Mode Gelap, filter kategori channel dan status upload, serta pemeriksa caption Antislop Copywriting. |
| `publisher-web/local_worker.py` | Worker Python di laptop lokal yang terhubung keluar (*outbound*) ke backend VPS untuk mengambil antrean YouTube, memproses dengan GPU lokal, lalu mengunggah klip hasil render balik ke VPS. |
| `references/` | Panduan gaya visual (`style-guide.md`) dan preset edit (`style-presets.json`). |
| `.agents/skills/antigravity-autoclip/` | Instruksi workflow otomatis untuk agen AI (termasuk konfirmasi awal gaya dengan/tanpa meme dan aturan Antislop Copywriting). |

## Alur Kerja Hybrid (VPS + Vercel + Laptop GPU)

```text
[Browser / HP]
      |
      v
[Frontend di Vercel]  --->  [Backend FastAPI + SQLite di VPS (24/7)]
                                   ^                     |
             (ambil antrean &      |                     v
              unggah hasil klip)   |          [WoopSocial / Upload-Post]
                                   |                     |
                         [Laptop Lokal + GPU]            v
                    (yt-dlp, CUDA Whisper,      [TikTok & Instagram Reels]
                     NVENC / Remotion render)
```

Pembagian ini menjaga biaya tetap rendah: VPS murah tanpa GPU cukup menjalankan backend 24/7, sementara unduh YouTube (IP rumahan) dan render berat tetap memakai GPU di laptop lokal Anda.

## Prasyarat Lokal

* Windows 10/11 (atau Linux/macOS) dengan Python 3.12 dan Node.js 20+.
* FFmpeg dan `ffprobe` tersedia di `PATH`.
* GPU NVIDIA (CUDA + NVENC) disarankan untuk transkripsi `faster-whisper` dan render cepat; jika tidak tersedia, sistem otomatis jatuh kembali ke CPU (`libx264`).

## 1. Pipeline CLI Autoclip (Di Laptop Lokal)

1. Unduh video atau rekam live stream YouTube:
   ```powershell
   python autoclip.py download "https://www.youtube.com/watch?v=VIDEO_ID" --out projects/demo
   ```
   Untuk live stream aktif, tambahkan `--live-from-start --live-duration 600`. Untuk VOD panjang, tambahkan `--start 00:10:00 --end 00:30:00`.

2. Transkripsi audio per kata dengan GPU:
   ```powershell
   python autoclip.py transcribe projects/demo/source.mp4 --out projects/demo/work --model large-v3-turbo --language auto
   ```

3. Render klip:
   * **Tanpa Meme (cepat via FFmpeg NVENC):**
     ```powershell
     python autoclip.py cut projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips
     ```
   * **Dengan Meme, Efek & Cover PNG (via Remotion):**
     ```powershell
     python remotion_render.py projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips-remotion
     ```

## 2. Menjalankan Dashboard Web Lokal (`publisher-web`)

1. Instal dependensi backend dan build frontend:
   ```powershell
   pip install -r publisher-web/requirements.txt

   cd publisher-web/frontend
   npm install
   npm run build
   ```

2. Jalankan server lokal:
   ```powershell
   cd ..\
   .\start.ps1
   ```
   Dashboard tersedia di `http://127.0.0.1:8787`.

### Ringkasan Fitur Dashboard
* **Upload Klip:** otomatis memindai klip `.mp4`, cover `.cover.png`, nama channel dari `source.json`, serta caption dari `captions.md` di folder `projects/`. Tersedia filter status (`Semua`, `Belum`, `Sudah`), filter kategori per channel, tombol *Tandai Sudah Upload*, penyematan cover otomatis ke frame pembuka (`0,16 dtk`) agar tampil di grid TikTok dan Instagram, serta pemeriksa/perapi caption sesuai standar Antislop Copywriting.
* **Antrean Klip:** masukkan link video/live YouTube langsung dari browser, pilih gaya edit (*Dengan Meme & Efek* atau *Tanpa Meme*), pantau status online worker laptop dan progres pemrosesan.
* **Riwayat & Jadwal:** memantau status pengiriman per platform (`Diproses`, `Terjadwal`, `Terkirim`, `Gagal`), membuka tautan postingan, dan mengirim ulang platform yang gagal.
* **Akun Terhubung:** mendukung 1 akun (misalnya paket gratis 2 akun di WoopSocial untuk 1 TikTok + 1 Instagram) maupun multi-akun untuk banyak profil/brand.

## 3. Deploy Terpisah: Backend di VPS + Frontend di Vercel

### A. Backend FastAPI di VPS
1. Arahkan DNS **A Record** subdomain Anda (contoh `api.domainkamu.com`) ke IP VPS.
2. Clone repository di VPS lalu jalankan container menggunakan `Dockerfile.backend`:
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
3. Pasang reverse proxy HTTPS di VPS memakai **Caddy** (contoh tersedia di `publisher-web/Caddyfile.example`):
   ```caddyfile
   api.domainkamu.com {
       reverse_proxy 127.0.0.1:8787
   }
   ```
   Jika memakai Nginx, pastikan menambahkan `client_max_body_size 300M;` dan `proxy_read_timeout 600s;`.

### B. Frontend React di Vercel
1. Import repository `Radit024/torockclip-` di Vercel.
2. Atur konfigurasi proyek:
   * **Root Directory:** `publisher-web/frontend`
   * **Framework Preset:** `Vite`
   * **Build Command:** `npm run build`
   * **Output Directory:** `dist`
3. Tambahkan Environment Variable di Vercel:
   * `VITE_API_URL` = `https://api.domainkamu.com` (tanpa garis miring di akhir).
4. Deploy.

### C. Hubungkan Laptop Lokal ke VPS
Jalankan skrip worker di laptop saat Anda ingin memproses antrean YouTube:
```powershell
cd D:\Autoclip\publisher-web
.\start-worker.ps1 -Server https://api.domainkamu.com -Token ganti_token_rahasia
```
Untuk mengirim folder klip hasil render manual (misalnya hasil Remotion) ke VPS sekaligus:
```powershell
.\start-worker.ps1 -Server https://api.domainkamu.com -Token ganti_token_rahasia -SyncDir D:\Autoclip\projects\cIP7foUraNc\clips-remotion
```

## Referensi Variabel Lingkungan Backend

Salin `publisher-web/.env.example` menjadi `.env` saat dibutuhkan:

| Variabel | Fungsi |
|---|---|
| `PORT` | Port server FastAPI (default `8787`). |
| `DASHBOARD_PASSWORD` | Kata sandi login dashboard. Kosongkan untuk akses langsung di lokal, wajib diisi di VPS publik. |
| `WORKER_TOKEN` | Token otorisasi untuk `local_worker.py` agar hanya laptop Anda yang bisa mengambil antrean dan mengunggah klip. |
| `CORS_ORIGINS` | Daftar asal frontend yang diizinkan (pisahkan koma), contoh `https://nama-app.vercel.app`. |
| `COOKIE_SECURE` | Set `true` saat frontend (Vercel HTTPS) dan backend (VPS HTTPS) berada pada domain berbeda. |
| `MAX_UPLOAD_MB` | Batas ukuran maksimal unggahan video dalam MB (default `250`). |
| `AUTOCLIP_DATA_DIR` | Lokasi penyimpanan database SQLite (`publisher.db`) dan folder unggahan. |

## Catatan Keamanan

File database lokal (`publisher-web/data/publisher.db` yang menyimpan API Key aggregator), berkas `.env`, lingkungan `.venv`, `node_modules`, folder proyek video (`projects/`), dan aset media mentah sudah dikecualikan melalui `.gitignore` agar tidak pernah ikut terkirim ke GitHub.
