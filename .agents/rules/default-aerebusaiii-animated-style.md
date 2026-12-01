---
trigger: always_on
---

# Aturan Wajib Gaya Edit Default (`aerebusaiii_simple`) + Aset Animasi Unik per Klip

Kecuali user secara eksplisit meminta gaya polos tanpa stiker atau gaya khusus lain (misalnya editan meme `Asset Edit`), **setiap klip baru di workspace `D:\Autoclip`** wajib dibuat dengan paket gaya **`aerebusaiii_simple` penuh** seperti standar klip demo dan batch Tara Arts GTA 6:

## 1. Paket Struktur Visual, Kamera, Subtitle, & Audio Wajib
- **Layout & Kamera (Anti-16:9 Letterbox / Anti-Blur Kosong):**
  - Default memakai `gaming_split` (`splitOrder: "face_top"`, `bottomFit: "cover"`, `bottomZoom: 1.0`, rasio **36% facecam `692px` atas + 64% gameplay `1228px` bawah** penuh sampai tepi bawah). Dilarang memakai `contain_blur` (area blur kosong di bawah) kecuali diminta eksplisit oleh user.
  - **Rumus Wajib Kamera Gameplay (`bottomPan` — Wajib Dipatuhi di Setiap Klip):**
    - **`bottomZoom` wajib `1.0`** pada layar menu/UI lebar (jangan menaikkan ke `1.06–1.08` karena mempersempit bidang baca teks).
    - **Arti koordinat `x`** (otomatis dibatasi sebelum area facecam/QR OBS `cleanW` sehingga 0% duplikat facecam/QR):
      - **`x: 0.0`** = pinggir **kiri penuh** (daftar menu/cheat kiri, notifikasi kiri atas, grid 3×3 kiri).
      - **`x: 0.45 – 0.55`** = **tengah** (aksi karakter gameplay di tengah layar).
      - **`x: 1.0`** = pinggir **kanan penuh bersih** sebelum facecam OBS (panel deskripsi kanan, kartu/menu sisi kanan).
    - **Wajib pola `HOLD -> PAN cepat (0.6 – 0.8 dtk)` memakai pasangan keyframe:** untuk menahan kamera tetap fokus di satu sisi lalu meluncur halus ke sisi lain, selalu tulis 2 keyframe berurutan bernilai `x` sama sebagai batas `HOLD`, diikuti keyframe tujuan berjarak `0.6 – 0.8 dtk` (contoh: `{"at": 0.0, "x": 0.0}, {"at": 23.0, "x": 0.0}, {"at": 23.7, "x": 1.0}, {"at": 25.5, "x": 1.0}, {"at": 26.2, "x": 0.0}`).
    - **Dilarang keras** memasang keyframe renggang berjarak 20–30 detik (`0s -> 24s -> 55s`) atau membuat `x` hanya mengambang di tengah `0.35–0.44` sepanjang video, karena kamera akan melayang tanpa arah dan memotong UI kiri maupun kanan.
    - **Wajib inspeksi storyboard sumber (`fps=1/3`) sebelum menulis `bottomPan`** agar setiap detik pan sinkron persis dengan layar yang sedang dilihat/dibaca streamer.
  - Mode `splitOrder: "game_top"` (`50/50` gameplay atas + reaksi besar bawah) boleh dipakai jika momen lebih cocok menempatkan gameplay di atas.
  - Wajib diselingi transisi **`facecam_closeup`** (`zoom: 1.04–1.06`) pada momen reaksi/punchline penting dan ending (`captionY: 66–71`), disertai `speed_lines` (`1.5–2.0 dtk`) sebelum klimaks/transisi akhir bila cocok, serta micro cut-in zoom pembuka (`1.06 -> 1.00`, `0.25–0.30 dtk`).
- **Subtitle (`simple_clean` — Wajib Konsisten Pixel-Exact):**
  - Font: `Nunito 900`, lowercase natural, **`2–4 kata/burst`** (frasa pendek alami, boleh hingga 5 kata pendek agar kalimat cepat tidak terpotong kaku), ukuran **`62px`** (canvas `1080×1920`), `line-height: 1.12`, tanpa kotak background.
  - Outline & Shadow: **`-webkit-text-stroke: 15px #FFFFFF`** + `paint-order: stroke fill` + **wajib `filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.42))`**. **Dilarang** mengganti `filter: drop-shadow` dengan `text-shadow` karena membuat pinggiran putih subtitle kusam/redup.
  - Warna pembicara konsisten:
    - Host: **`#34A853`** (hijau).
    - Teman / co-host 1: **`#E64980`** (pink) via `speaker_ranges`, wajib dipasangkan dengan pop-up **`speaker_avatar`** (cutout bundar `146px`, border putih `8px`, glow pink, animasi bobbing) di **sisi kanan atas subtitle (`side: "right"`, `xPercent: 79`, `yPercent: 25–29`)** agar tidak menutupi dagu/mulut host.
    - Tamu / co-host 2: **`#22B8CF`** (cyan).
  - Posisi Y subtitle konsisten: `gaming_split face_top` di **`captionY: 35`** (di area dada/baju streamer, bebas wajah & bebas tab menu atas), `gaming_split game_top` di **`captionY: 50`**, `facecam_closeup` di **`captionY: 66–71`**, dan saat `motion_gag` ber-backdrop penuh di **`captionY: 72–76`**.
- **Tampilan Bersih, Micro-Tag, & Zona Aman Platform:**
  - `progress_bar: false` dan `watermark_mode: "off"` (kecuali campaign khusus seperti Motion Klip Windah).
  - Selain Hook 3 Detik awal, boleh memakai **micro-tag miring `*...*`** (`context_note`, `33–34px`) di momen lucu tengah/ending untuk menguatkan konteks secara ringkas (mis. `*cuma 1 yang kebuka*`, `*scroll sampai bawah tetap zonk*`).
  - Semua elemen teks, `context_note`, dan kartu `chat_spotlight` wajib berada di zona aman TikTok/Reels/Shorts (`top >= 104px` / `Y >= 5.5%`, `bottom <= 78%`).
- **Audio Mix & Engine Hybrid (Remotion + HyperFrames):**
  - Loudness akhir **`-17.0` s/d `-18.0 LUFS`**; BGM default `Iwatodai Dorm` (`assets/bgm/iwatodai_dorm_reload.mp3`) tepat di **`-40 dB`** (`volume: 0.01`) + fade-out `0.8s`; SFX lembut **`0.22–0.32`** (pakai `pop.wav`, `whoosh.wav`, `punch_impact.mp3`; hindari `pop_cute.mp3` yang memiliki jeda hening `0–0.6s` di awal).
  - Gunakan **Remotion Studio (`remotion_render.py`)** sebagai jalur produksi standar (+ Cover PNG otomatis), atau **HyperFrames** (`hyperframes render --quality looks`) untuk klip/motion grafis GSAP super fluid, serta jembatan `python D:\Autoclip\hf_to_remotion.py` untuk memasang transparent WebM overlay via `hyperframes_overlay`.
- **Wajib Selaras dengan 4 Aturan Permanen Lainnya:**
  1. Hook 3 Detik Awal (`0.0s–3.0s`) anti-spoiler -> `.agents/rules/hook-3-seconds-rule.md`.
  2. Konteks utuh, anti-menggantung, & wajib `smart_jumpcut.py` (`lead-pad 0.22s`, `tail-pad 0.45–0.48s`, `acrossfade 25 ms`) -> `.agents/rules/clip-quality-complete-context.md`.
  3. Cover PNG High-CTR (ekspresi puncak, headline `3–5` kata anti-spoiler, zona aman crop `3:4`) -> `.agents/rules/cover-thumbnail-hook-rule.md`.
  4. BGM Default `Iwatodai Dorm` `-40 dB` -> `.agents/rules/default-bgm-policy.md`.

## 2. Aturan Wajib Aset Animasi Simpel & Unik Tiap Klip (Anti-Duplikat)
- **Wajib Ada Elemen Animasi Simpel (`2–4` momen per klip):**
  - Gunakan stiker vektor animasi 2-fase bergaya **die-cut putih tebal + outline `#1E293B` + warna flat cerah + animasi spring** (`motion_gag`), dipadukan secukupnya dengan panah merah mantul (`callout_pointer`), kartu info putih bersih (`chat_spotlight` dengan `variant: "simple_light"`), garis kecepatan anime (`speed_lines`), dan catatan miring singkat (`context_note`).
  - Dilarang memakai kotak meme gambar persegi panjang yang kaku/kasar kecuali diminta eksplisit oleh user.
- **Wajib Berbeda di Setiap Klip (Zero Reuse dalam 1 Batch/Proyek):**
  - **Dilarang keras** mengulang preset stiker `motion_gag` utama yang sama pada dua klip berbeda dalam satu batch/proyek.
  - Setiap klip wajib memiliki **stiker animasi utama yang spesifik menggambarkan momen/konteks klip itu sendiri** (contoh: gedung roboh -> stiker gedung miring + jumper; helikopter meledak -> stiker helikopter + stempel; dapat uang -> kantong uang `$`; nama developer Indo -> bendera Merah Putih; cheat mobil -> mini-car masuk brankas `SPAWN VEHICLE`).
  - Jika belum ada preset yang pas di `remotion-studio/src/components/MotionGagOverlay.tsx` atau preset yang cocok sudah terpakai di klip lain dalam batch yang sama, **wajib tambahkan preset SVG vektor animasi baru** di `MotionGagOverlay.tsx` + `schema.ts` (atau pakai `custom_asset` vektor/PNG transparan khusus yang baru) agar setiap klip terasa segar dan custom-made.
- **Posisi Aman & Tidak Mengganggu:**
  - Stiker tidak boleh menutupi wajah streamer atau teks penting gameplay.
  - Untuk `motion_gag` ber-backdrop penuh (`brick_wall` atau `prop_snap`), wajib geser subtitle ke zona aman bawah (`captionY: 72` s/d `76`).

## 3. Gerbang Validasi Wajib Sebelum Render & Selesai
1. **Audit Unik Aset:** Sebelum render batch, periksa semua `clips_*.json` dan pastikan **tidak ada preset `motion_gag` utama yang dipakai berulang** antar klip dalam proyek yang sama.
2. **Typecheck (Jika Menambah Preset Baru):** Jalankan `npx tsc --noEmit` di `D:\Autoclip\remotion-studio` setiap kali menambah komponen stiker baru.
3. **QA Visual Stiker:** Ambil frame sampel pada detik tepat saat stiker animasi muncul di tiap klip lalu inspeksi lewat `read_file` untuk memastikan posisi rapi, terbaca jelas, dan tidak menabrak wajah/subtitle.
