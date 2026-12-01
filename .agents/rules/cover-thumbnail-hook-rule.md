---
trigger: always_on
---

# Aturan Wajib Cover / Thumbnail High-CTR (`AutoclipThumbnail`)

Setiap cover PNG yang dibuat untuk klip TikTok, Instagram Reels, dan YouTube Shorts di workspace `D:\Autoclip` **wajib mengikuti standar hook visual berikut**:

## 1. Frame Puncak Emosi + Pemicu Jelas
- Pilih timestamp `cover.at` pada detik **ekspresi puncak streamer** (kaget, bingung, melongo, nunjuk layar, atau tertawa lepas), **bukan** frame diam/netral atau mata tertutup.
- Pada mode `gaming_split`, pastikan panel gameplay menampilkan **objek pemicu secara jelas** (gunakan `bottomFocusX` dan `bottomZoom` terarah agar teks/objek utama game tidak terpotong dan bebas duplikat facecam/QR OBS).

## 2. Headline Ringkas `3–5 Kata` (Curiosity Gap, Anti-Spoiler)
- Panjang maksimal **3–5 kata** dan maksimal **2 baris** agar huruf tetap besar dan langsung terbaca saat diperkecil di grid profil `3×3` HP.
- Pancing rasa penasaran (*"kok bisa?"*, *"hasilnya gimana?"*), **jangan membocorkan punchline/ending** dan jangan menulis kalimat panjang ala judul berita.
- Contoh kuat: `MENU CHEAT GTA 6 KEBUKA!`, `CHEAT KEBAL GAK ADA?!`, `CUMA KEBUKA 1 MOBIL?!`.
- `subline` bersifat opsional dan ringkas (maksimal `3–5 kata` penguat konteks). Dilarang memakai klikbait klise AI atau karakter em dash.

## 3. Zona Aman Grid Profil `3:4` & Anti-Tutup Wajah
- Karena grid profil TikTok dan Reels memotong cover `9:16` menjadi **`3:4` di bagian tengah**, posisikan teks utama (`text_y`) di **zona aman tengah (`38% – 58%`)**:
  - `gaming_split` (`face_top`, 36/64): `text_y` di **`38 – 42`** (tepat di garis pemisah bawah dagu streamer).
  - `gaming_split` (`game_top`, 50/50) atau `split_duo`: `text_y` di **`48 – 52`**.
  - `closeup`: `text_y` di **`66 – 70`** (di area dada, tidak menutupi dagu/wajah dan masih masuk crop `3:4`).
- Dilarang keras menempatkan headline di atas wajah streamer atau terlalu dekat ke tepi atas (`< 18%`) maupun tepi bawah (`> 74%`).

## 4. Kontras Tinggi & 1 Fokus Visual Bersih
- Gunakan warna kontras terang (**kuning `#FFD43B`**, **putih `#FFFFFF`**, atau **merah/hijau aksen** sesuai tema) dengan outline gelap tebal dan shadow kuat agar langsung terbaca dalam `< 1 detik`.
- Fokus pada **1 objek visual utama** saja; jangan menumpuk banyak stiker meme agar cover tidak penuh/berantakan saat tampil kecil di HP.

## 5. QA Wajib Sebelum Selesai
- Setiap cover PNG yang selesai dirender wajib dilihat lewat `read_file` dan lolos uji cepat:
  1. Wajah & ekspresi streamer 100% bebas dari teks?
  2. Teks utama terbaca jelas jika dibayangkan seukuran jempol di HP?
  3. Objek gameplay jelas (tidak terpotong/tidak ada duplikat facecam/QR)?
