---
trigger: always_on
---

# Aturan Wajib Hook 3 Detik Awal (`0.0s – 3.0s`) untuk Retensi & Views

Setiap klip baru di workspace `D:\Autoclip` (baik lewat **HyperFrames**, **Remotion Studio**, maupun **FFmpeg**) **wajib memiliki Hook 3 Detik pertama (`0.0s – 3.0s`)** untuk mengunci perhatian penonton saat scroll TikTok, Instagram Reels, dan YouTube Shorts:

## 1. Visual & Audio Langsung Menarik di Detik `0.0`
- **Nol basa-basi / nol dead air:** Detik `0.0s` wajib langsung menampilkan aksi, pertanyaan pemicu, ekspresi kaget/penasaran, atau potongan *cold-open teaser* (`1.5–3.0 dtk`) dari momen paling bikin penasaran sebelum masuk ke alur cerita.
- **Gerakan pengunci mata (`0.0s – 0.3s`):** Wajib ada *micro cut-in zoom* (`1.06 -> 1.00`, ease-out `0.25–0.30 dtk`) pada kamera pembuka agar frame pertama terasa hidup, tidak statis.

## 2. Teks Hook 3 Detik (`0.1s – 3.0s`)
- **Durasi ketat `3.0 detik`** (muncul di `0.1s`, hilang mulus di `3.0s`).
- **Panjang ringkas (`4–8 kata`):** Sekali lirik langsung paham taruhannya / rasa penasarannya.
- **Anti-Spoiler (Pancing Rasa Penasaran):** Jangan membocorkan ending atau punchline di hook 3 detik. Tampilkan konflik/pertanyaannya saja (contoh: *"Baru tamat GTA 6, ternyata ada menu cheat resmi?!"* atau *"Nyari cheat kebal GTA 6, endingnya malah..."*).
- **Gaya Visual Bersih:**
  - Di gaya default **`aerebusaiii_simple`** (HyperFrames & Remotion): pakai **`context_note`** (`*...*`, huruf putih tebal `Nunito 900` dengan outline gelap + `filter: drop-shadow`) di zona aman atas (`Y ≈ 6%` / `top: 104px`, di atas kepala streamer, aman dari UI atas TikTok/Reels).
  - Boleh pakai `micro_title` atau `HookBanner` (`hook_duration: 3.0`) jika tema klip lebih cocok dengan judul headline tegas, selama tidak menutupi wajah.
- **Bahasa Alami (Anti-Slop):** Dilarang memakai klikbait klise AI (*"Gak nyangka banget!"*, *"Tonton sampai habis!"*, *"Bikin melongo!"*) atau tanda baca em dash.

## 3. Checklist Cepat Sebelum Render
1. Apakah penonton yang baru scroll langsung paham konflik/kejadiannya dalam **3 detik pertama**?
2. Apakah teks hook aktif tepat selama **`~3.0 detik`** (`0.1s – 3.0s`) lalu hilang bersih agar layar lega?
3. Apakah punchline/ending masih terjaga (tidak dibocorkan di hook) sehingga penonton terdorong menonton sampai tuntas?
