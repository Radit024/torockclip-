# Autoclip Desk

Dashboard web untuk mengunggah dan menjadwalkan klip video vertikal 9:16 ke **TikTok**, **Instagram Reels**, dan **YouTube Shorts** melalui aggregator API (**WoopSocial** dan **Upload-Post**), lengkap dengan **Antrean Klip YouTube (VPS + Local GPU Worker)** dan standar **Antislop Copywriting**.

## Fitur Utama
- **Antrean Klip YouTube (VPS -> Laptop GPU):** pilih gaya edit (**Dengan Meme & Efek** atau **Tanpa Meme**), tempel link video/live YouTube di website, lalu laptop lokal mengunduh dan merender dengan GPU (CUDA + NVENC / Remotion) dan mengirim hasilnya balik ke VPS.
- **Kategori Status Upload & Channel:** pemilahan otomatis klip `Semua` / `Belum` / `Sudah` di-upload, kategori otomatis per channel, dan tanda manual *Sudah Upload*.
- **Cover Sampul Otomatis (TikTok & Instagram):** menyematkan file `.cover.png` selama `0,16 detik` di frame pertama salinan video sementara agar tampil sebagai sampul grid profil pada WoopSocial / TikTok / Instagram Reels.
- **Antislop Copywriting:** pemeriksa caption real-time, perapi 1 klik, dan pembuat draft bersih berbasis fakta video.

## Menjalankan Lokal (Windows)
```powershell
cd D:\Autoclip\publisher-web\frontend
npm.cmd install
npm.cmd run build

cd D:\Autoclip\publisher-web
.\start.ps1
```
Buka `http://127.0.0.1:8787`.

## Deploy Terpisah: Backend di VPS + Frontend di Vercel (Direkomendasikan)

### 1. Deploy Backend di VPS
1. Arahkan DNS A Record subdomain (misal `api.domainkamu.com`) ke IP VPS.
2. Build image backend ringan dari `Dockerfile.backend`:
   ```bash
   cd publisher-web
   docker build -f Dockerfile.backend -t autoclip-api .
   docker run -d --name autoclip-api --restart unless-stopped \
     -p 127.0.0.1:8787:8787 \
     -e DASHBOARD_PASSWORD=password_kuat_anda \
     -e WORKER_TOKEN=token_rahasia_laptop \
     -e CORS_ORIGINS=https://nama-app.vercel.app \
     -e COOKIE_SECURE=true \
     -v autoclip_data:/app/data \
     autoclip-api
   ```
3. Pasang **Caddy** menggunakan contoh di `Caddyfile.example` agar HTTPS otomatis aktif tanpa limit upload 1 MB.

### 2. Deploy Frontend di Vercel
1. Import repository GitHub ke Vercel.
2. Atur **Root Directory** ke `publisher-web/frontend` (Framework: `Vite`, Output: `dist`).
3. Tambahkan Environment Variable di Vercel:
   - `VITE_API_URL` = `https://api.domainkamu.com`
4. Klik **Deploy**.

### 3. Jalankan Local GPU Worker di Laptop Anda
```powershell
cd D:\Autoclip\publisher-web
.\start-worker.ps1 -Server https://api.domainkamu.com -Token token_rahasia_laptop
```
Atau untuk sync folder klip hasil render manual (misal Remotion) ke VPS:
```powershell
.\start-worker.ps1 -Server https://api.domainkamu.com -Token token_rahasia_laptop -SyncDir D:\Autoclip\projects\cIP7foUraNc\clips-remotion
```
