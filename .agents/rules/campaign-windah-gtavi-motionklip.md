---
trigger: model_decision
description: Aturan wajib dan daftar aset lokal untuk campaign Motion Klip "Windah GTA VI" (Windah Basudara). Aktifkan setiap kali membuat, mengedit, merender, menulis caption, atau mengunggah klip GTA VI Windah Basudara untuk Motion Klip.
---

# Rules Campaign Motion Klip: Windah GTA VI

Gunakan aturan ini sebagai kontrak wajib setiap kali memproses klip untuk campaign **Windah GTA VI** di Discord Motion Klip (`cmp_44771b76c8`). Pelanggaran salah satu syarat wajib membuat klip tidak lolos payout.

## 1. Sumber Konten & Kelayakan Payout
- **Channel sumber wajib (ONLY):** `https://www.youtube.com/@WindahBasudara`
- **Isi video wajib:** harus menampilkan **Gameplay GTA VI + Windah Basudara** (facecam + layar gameplay terlihat jelas). Boleh momen epic, panik, lucu, atau meme; dilarang reupload mentah tanpa nilai edit/konteks.
- **Periode layak payout:** klip yang diunggah mulai **18 November** hingga budget habis.
- **Reward:** CPM `Rp 6.000` (`Rp 30.000 / 5.000 views`), minimal `5.000 views / video`, maksimal claim `50.000 views / video` (`Rp 300.000`), pembayaran via **Gopay / DANA**.
- **Platform:** TikTok, Instagram Reels, YouTube Shorts (plus X & Threads).
- **Syarat akun Discord:** profil Discord wajib memakai Server Tag **`MKLP`** sebelum claim reward.

## 2. Aset Resmi Lokal (`D:\Autoclip\campaigns\windah-gtavi\assets\`)
Semua aset dari Google Drive brief sudah diunduh lokal dan siap pakai:
- **Template Watermark Resmi (`1080x1920` RGBA):**
  `D:\Autoclip\campaigns\windah-gtavi\assets\watermark\Watermark New Model MotionKlip.png`
- **Video Template Outro Resmi (`4.0 dtk`, `2160x3840` 30fps, H.264 + AAC):**
  `D:\Autoclip\campaigns\windah-gtavi\assets\outro-3s\GTAVI_OutroVideo.mov`
- **Bahan Opsional Chart Watchtime & Peak Views (4 gambar):**
  - `D:\Autoclip\campaigns\windah-gtavi\assets\charts\Most Watched Streamer Gaming.jpeg`
  - `D:\Autoclip\campaigns\windah-gtavi\assets\charts\Most Watched Streamer.jpeg`
  - `D:\Autoclip\campaigns\windah-gtavi\assets\charts\WhatsApp Image 2026-11-21 at 18.10.41.jpeg`
  - `D:\Autoclip\campaigns\windah-gtavi\assets\charts\WhatsApp Image 2026-11-21 at 18.10.412.jpeg`
- **Panduan Penempatan Watermark Resmi (referensi lokal):**
  `D:\Autoclip\campaigns\windah-gtavi\guide\watermark-guide.mp4`

## 3. Aturan Visual: Watermark, Outro, & Posisi Subtitle
1. **Penempatan Watermark Motion Klip (mengacu pada panduan video `ThbIdhbt0M0`):**
   - **Wajib di tengah secara horizontal (`center X`)** dengan skala lebar **`74%`** (`~800px` pada kanvas `1080px`, menyisakan margin aman `140px` di kiri dan kanan).
   - **DILARANG** menaruh watermark mepet pinggir/pojok karena terpotong UI/crop perangkat TikTok.
   - **Posisi vertikal aman (9:16):** area bawah rapi (`Y ≈ 85%–92%` dari atas, `bottom_margin = 140px` pada `apply_campaign_pack.py`), bebas dari aksi utama gameplay di tengah layar sekaligus tetap menyisakan margin bawah `140px` dan margin kiri-kanan `140px` agar aman dari UI TikTok. Simpan salinan raw Remotion (tanpa watermark) di `D:\Autoclip\campaigns\windah-gtavi\raw_cache\` agar penyesuaian posisi watermark bisa diulang dalam hitungan detik tanpa render ulang Remotion.
   - Watermark hanya tampil sepanjang **segmen klip utama** (berhenti sebelum outro).
   - **Larangan Double Watermark:** jangan menumpuk watermark pribadi Torock (`watermark_color.png`) di atas klip campaign Motion Klip (default `watermark_mode: "off"`), supaya video tetap bersih hanya memakai watermark resmi Motion Klip dan tidak memicu filter *watermarked/unoriginal* di TikTok.
2. **Posisi Subtitle (Anti Tabrakan):**
   - Untuk layout `split_duo` (facecam Windah atas, gameplay GTA VI bawah): letakkan subtitle di **tengah (`Y = 50%`)**, bebas dari wajah, bebas dari objek inti gameplay, dan jauh di atas watermark (`Y ≈ 66%–72%`).
   - Untuk layout `blur_fill` / `closeup`: pastikan subtitle tetap di **`Y <= 58%`** agar tidak bertabrakan dengan bar watermark Motion Klip.
3. **Outro Wajib di Akhir Video:**
   - **WAJIB** menempelkan `GTAVI_OutroVideo.mov` tepat di **akhir video** setiap klip.
   - **DILARANG** memotong durasi, mempercepat, atau memberi efek/filter/watermark/subtitle tambahan di atas segmen outro. Pesan dan durasi (`4.0 dtk`) harus tampil utuh dan bersih.
4. **Otomasi Packaging:**
   - Setelah merender klip 9:16 (`1080x1920`) via `autoclip.py` atau `remotion_render.py`, wajib jalankan:
     ```powershell
     D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\campaigns\windah-gtavi\apply_campaign_pack.py "<input_clip.mp4>" --out "<output_final.mp4>"
     ```
   - Lakukan **QA visual wajib** pada 1 frame segmen utama (cek watermark tengah-bawah aman & tidak menimpa subtitle/wajah) dan 1 frame segmen outro (cek outro utuh di akhir video).

## 4. Aturan Caption, Hashtag, & Kepatuhan
- **Urutan Hashtag WAJIB (persis berurutan, tidak boleh diacak atau dikurangi):**
  `#windahbasudara #GTAVI #windahGTAVI #motionklip #ezklip`
- **Tag akun WAJIB sesuai platform (dilarang tertukar):**
  - **TikTok:** `@windahbasudara14_`
  - **Instagram Reels:** `@windahbasudara`
  - **YouTube Shorts:** `@WindahBasudara`
  - Opsional `@rockstargames` jika relevan.
- **Format `captions.md` wajib dipisah per platform:** sediakan blok `**Caption TikTok:**`, `**Caption Instagram Reels:**`, dan `**Caption YouTube Shorts:**` pada setiap klip agar Autoclip Desk otomatis mengisi tag akun yang benar untuk masing-masing platform.
- **Standar Copywriting (`antislop-copywriting`):**
  - Dilarang memakai em dash (`—`) atau double hyphen (`--`).
  - Dilarang klise AI dan klaim/fakta karangan; seluruh kutipan dan konteks kejadian wajib berasal dari momen live stream Windah Basudara.
- **Larangan Mutlak Brief:**
  - Dilarang narasi negatif terhadap pihak/brand lain, manipulasi konteks menyesatkan, isu sensitif, penghinaan, atau SARA.
  - Dilarang duplikasi klip clipper lain atau manipulasi views (bot/ads/paid views).
  - Video yang sudah disubmit **wajib tetap tayang publik** (dilarang hapus, hide, atau private).
