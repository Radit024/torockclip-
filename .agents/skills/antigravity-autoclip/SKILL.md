---
name: antigravity-autoclip
description: Workflow autoclip YouTube video & live stream di workspace D:\Autoclip menggunakan Antigravity sebagai otak pemilihan klip + yt-dlp + faster-whisper (CUDA GPU) + FFmpeg (NVENC). Aktifkan saat user mengirim link YouTube/video lokal untuk dipotong menjadi Shorts, Reels, atau TikTok.
---

# Antigravity Autoclip Workflow (Opsi 1)

Workspace ini memakai `D:\Autoclip\.venv\Scripts\python.exe` (Python 3.12 + PyTorch CUDA + faster-whisper + OpenCV) dan `D:\Autoclip\autoclip.py`.

## Langkah Kerja Standar

0. **Konfirmasi Gaya Klip Wajib di Awal (Sebelum Download/Proses):**
   - Jika user belum menyebutkan gaya edit pada pesan pertamanya, **wajib tanyakan terlebih dahulu** sebelum mulai memproses video:
     > *"Untuk klip ini mau pakai **gaya dengan meme & efek edit (Remotion)** atau **tanpa meme (bersih / cepat)**?"*
   - Pilihan user menentukan jalur render di Langkah 4 dan 5:
     - **Dengan Meme & Efek:** gunakan Remotion (`remotion_render.py`) lengkap dengan `camera_segments`, `bgm_tracks`, `effects` (`meme_popup`, `zoom_punch`, `shake`, `sfx_only`), dan cover PNG otomatis.
     - **Tanpa Meme (Bersih):** gunakan mode cepat FFmpeg NVENC (`autoclip.py cut`) atau Remotion tanpa array `meme_popup`/SFX meme, fokus pada potongan ketat, subtitle rapi, dan cover bersih.

1. **Unduh Video / Tangkap Live (`download`):**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoclip.py download "<URL>" --out D:\Autoclip\projects\<slug>
   ```
   - Untuk YouTube Live yang sedang berjalan, tambahkan `--live-duration <detik>` (dan `--live-from-start` jika ingin mengambil dari awal siaran).
   - Untuk VOD panjang jika user hanya ingin bagian tertentu, gunakan `--start HH:MM:SS --end HH:MM:SS`.

2. **Transkripsi GPU + Deteksi Puncak Suara (`transcribe`):**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoclip.py transcribe D:\Autoclip\projects\<slug>\source.mp4 --out D:\Autoclip\projects\<slug>\work --model large-v3-turbo --language auto
   ```
   - Menghasilkan `work/transcript.json`, `work/transcript.txt`, dan `work/peaks.txt`.

3. **Cek Layout Video (Opsional untuk Gaming/Reaction):**
   - Jika video adalah live gaming/reaction dengan facecam, ekstrak 1 frame lalu inspect dengan `read_file` untuk menentukan koordinat `facecam: {x, y, w, h}`:
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoclip.py inspect-frame D:\Autoclip\projects\<slug>\source.mp4 --at 30 --out D:\Autoclip\projects\<slug>\work\frame.jpg
   ```

4. **Antigravity Memilih Momen Terbaik & Menerapkan Referensi Style:**
   - **Wajib baca referensi style lokal** di `D:\Autoclip\references\style-guide.md` dan `D:\Autoclip\references\style-presets.json` (`nyoman_reaction`, `wielino_gaming`, `wielino_fastcut`) sebelum menyusun `clips.json` dan array `effects`.
   - Baca `work/transcript.txt` dan `work/peaks.txt`.
   - **Wajib patuhi aturan Anti-Menggantung & Konteks Utuh** (`D:\Autoclip\.agents\rules\clip-quality-complete-context.md`):
     - Setiap klip harus dapat dipahami penonton baru tanpa menonton VOD aslinya (**pemicu/konteks wajib ikut masuk**, dilarang mulai tiba-tiba di tengah kalimat atau reaksi tanpa sebab).
     - Setiap klip wajib berakhir **tuntas dengan payoff/hasil yang jelas** (dilarang memotong di tengah kalimat, memotong sebelum hasil aksi/punchline selesai, atau membuat akhir yang menggantung kecuali user meminta format bersambung).
     - Pastikan `start` dan `end` jatuh di batas kalimat alami (cek word timestamp di `work/transcript.json`) dengan ruang napas akhir `0.5–1.2 detik` setelah reaksi/kalimat selesai.
   - Pilih momen terbaik (**wajib 3 detik hook pembuka `0.0s–3.0s`** sesuai `.agents/rules/hook-3-seconds-rule.md`: visual/aksi instan + micro cut-in zoom + teks hook `4–8 kata` anti-spoiler selama `3.0 dtk` di zona aman atas, 0% dead air, konteks jelas -> eskalasi -> payoff tuntas; durasi ideal menyesuaikan preset: 45–75 dtk untuk gaming chaos, 50–150 dtk untuk reaction/story arc, 20–45 dtk untuk fast-cut punchline utuh).
   - Tulis `D:\Autoclip\projects\<slug>\clips.json` berisi `video`, `style` (subtitle bebas wajah & objek inti: adaptif per layout `split_duo=50%`, `blur_fill=70.5%`, `closeup=69%` atau override `captionY` per segmen kamera; tetap di atas UI bawah TikTok `<= 73%`; **1 kata per tampil / word-by-word pop-in** sebagai default `words_per_line: 1`; tanpa hook banner kuning besar kecuali diminta user), dan daftar `clips` (`id`, `title`, `hook`, `start`, `end`, `reframe`, `caption`, `cover`, `camera_segments`, `bgm_tracks`, `effects`).
   - **Wajib sertakan objek `cover` di tiap item klip** sesuai `.agents/rules/cover-thumbnail-hook-rule.md` (`at` = detik ekspresi puncak/klimaks, `mode` = `gaming_split`/`split_duo`/`closeup`/`blur_fill`, `headline` = `3–5` kata maksimal 2 baris yang memancing rasa penasaran tanpa spoiler, `subline` = konteks pendek opsional, `accent_color`, `text_y` di zona aman grid `3:4` & 100% bebas wajah) serta `caption` siap upload TikTok & Reels yang mematuhi standar **Antislop Copywriting** di bawah.
   - **Standar Caption Wajib (`antislop-copywriting` + Strategi 3 Platform):** sebelum menulis `caption` di `clips.json`, `captions.md`, atau `upload_pack.md`, wajib ikuti aturan `C:\Users\daffa\.gemini\config\plugins\antislop\skills\antislop-copywriting\SKILL.md` dan optimasi lintas platform:
     - **Dilarang memakai em dash (`—`) atau double hyphen (`--`)** (R-02). Pakai titik, koma, titik dua, atau tanda kurung.
     - **Dilarang memakai kosakata dan klise AI:** hindari *unlock, elevate, seamless, game-changer, next-level, revolutionary, di era digital, bukan cuma X tapi juga Y, baca lagi, let that sink in, real talk, honestly?, simak selengkapnya*, atau CTA generik.
     - **Nol fakta karangan (R-17, R-36):** seluruh nama, kutipan, angka, dan konteks kejadian wajib berasal langsung dari transkrip atau momen video.
     - **Tanpa ALL CAPS shouting di paragraf caption**, tanpa tanda kutip berlebihan di kata biasa, tanpa deretan kalimat drama staccato buatan, dan tanpa emoji tempelan di awal judul.
     - **Anti-Spoiler (Tahan Punchline di Video):** jangan menulis sinopsis lengkap yang membocorkan ending klip di caption. Tulis setup dan ketegangannya saja agar penonton tetap terdorong menonton sampai habis (*completion rate*).
     - **Gaya Obrolan Gamer Natural (Bukan Laporan Berita):** pakai bahasa santai sehari-hari yang langsung ke momen inti, hindari kalimat kaku seperti berita, dan cukup sebut `@handle` pemilik stream/channel sumber **1 kali secara natural** (jangan mengulang `@handle` dobel di body lalu di baris `Sumber:`). Cek handle resmi per platform di `D:\Autoclip\references\creator-handles.json` (atau `uploader_id` di `source.json` / metadata `yt-dlp`, dilarang mengarang handle):
       - **Tara Arts Game Indonesia:** Instagram `@diwantaraanugrah`, TikTok `@diwantara_anugrah`, YouTube `@taraartsgameindonesia`
       - **Gema Show Indo:** Instagram `@mister_funtastic`, TikTok `@gemashowindo`, YouTube `@GemaShowIndo`
       - **Windah Basudara:** Instagram `@windahbasudara`, TikTok `@windahbasudara14_`, YouTube `@WindahBasudara`
     - **Wajib Bedakan Gaya 3 Platform (Jangan Copy-Paste 100% Sama):**
       - **TikTok:** Ringkas **1–2 kalimat pendek (`<= 220` karakter)** sebelum terpotong tombol `lainnya`, tutup dengan **pemicu debat/pilihan kubu (A vs B) atau pemicu rewatch** (hindari pertanyaan tertutup ya/tidak), + `@handle` TikTok + 4–5 hashtag fokus (tanpa `#reels`/`#shorts`).
       - **Instagram Reels:** 2 kalimat santai yang **relatable dan mudah di-share ke DM teman mabar**, tutup dengan ajakan share/reaksi natural + `@handle` Instagram + 4–5 hashtag fokus (tanpa `#tiktokindonesia`/`#fyp`/`#shorts`).
       - **YouTube Shorts:** Fokus di **Judul `40–58` karakter** (taruh nama kreator + game/kejadian di depan untuk SEO, tidak terpotong di HP); deskripsi 1–2 kalimat konteks jelas untuk SEO 2 baris pertama + `@handle` YouTube + 3–5 hashtag fokus (tanpa `#tiktokindonesia`/`#reels`/`#fyp`).
     - Selalu jalankan loop **Draft -> Audit -> Final** sebelum menyimpan caption.
     - **Sinkron Website (`publisher-web`):** pastikan `captions.md` (di folder output klip bersama `.mp4`) dan `source.json` (di root folder proyek berisi `uploader` dan `uploader_id`) selalu tersedia agar judul, channel, dan caption langsung tampil di website Autoclip Desk.
   - Pilihan `reframe`: `"auto"` (face-centered 9:16), `"center"`, `"fit"` (blur background), `"stack"` (facecam + gameplay), atau `"horizontal"`.

5. **Render Klip + Cover PNG Otomatis (`cut` cepat via FFmpeg NVENC, atau mode styled/meme via Remotion):**
   - **Mode Cepat (FFmpeg NVENC):**
     ```powershell
     D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoclip.py cut D:\Autoclip\projects\<slug>\clips.json --transcript D:\Autoclip\projects\<slug>\work\transcript.json --out D:\Autoclip\projects\<slug>\clips
     ```
     Merender video 1080x1920 dengan `h264_nvenc` (GPU), audio `-14 LUFS`, caption per kata, hook banner, serta `clips/summary.md`.
   - **Mode Styled / Meme Edit + Cover Otomatis (Remotion + HyperFrames Hybrid, Default Preset `aerebusaiii_simple`):**
     - Tambahkan `camera_segments` (mendukung `gaming_split` dengan `splitOrder: "face_top" | "game_top"`, `bottomFit: "cover" | "contain_blur" | "full_exact"`, dan `bottomPan` keyframe halus), `bgm_tracks` (otomatis memakai default `assets/bgm/iwatodai_dorm_reload.mp3` di `-40 dB` / `volume: 0.01` jika dikosongkan), `cover`, dan `effects` (`context_note`, `speaker_avatar`, `motion_gag`, `speed_lines`, `callout_pointer`, `chat_spotlight` dengan `variant: "simple_light"`, `hyperframes_overlay`, `zoom_punch`, `shake`, `meme_popup`, `freeze_dramatic`, `flash_filter`, `sfx_only`) di item klip pada `clips.json` dengan aset dari `D:\Autoclip\remotion-studio\public\assets\` (`catalog.json`).
     - **Jembatan HyperFrames -> Remotion (Transparent GSAP WebM Overlay):** jika ingin memakai animasi GSAP/3D/cutout custom dari HyperFrames di dalam timeline Remotion, render overlay transparannya dengan:
       ```powershell
       python D:\Autoclip\hf_to_remotion.py <folder_proyek_hyperframes> --name <nama_overlay>
       ```
       Lalu pasang hasil `assets/overlays/<nama_overlay>.webm` menggunakan effect `{"type": "hyperframes_overlay", "asset": "assets/overlays/<nama_overlay>.webm", "at": ..., "duration": ...}` di `clips.json`.
     - Render via bridge hybrid (FFmpeg potong cepat + Remotion render MP4 + **Cover PNG otomatis** + `upload_pack.md` berisi video, cover, dan caption siap upload):
       ```powershell
       D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\remotion_render.py D:\Autoclip\projects\<slug>\clips.json --transcript D:\Autoclip\projects\<slug>\work\transcript.json --out D:\Autoclip\projects\<slug>\clips-remotion
       ```
       - Gunakan `--cover-only` jika hanya ingin merender ulang cover PNG (`clip-<id>_<slug>_cover.png`) dalam hitungan detik, atau `--no-cover` untuk menonaktifkan cover.
       - **Watermark Pribadi Nonaktif Secara Default (`watermark_mode: "off"`):** Kedua jalur (`autoclip.py cut` dan `remotion_render.py`) merender video **bersih tanpa watermark Torock** secara default untuk menjaga kelayakan FYP TikTok/Reels. Jika sewaktu-waktu ingin mengaktifkannya lagi, atur `style.watermark_mode` ke `"corner_tl"`, `"corner_tr"`, atau `"anti_reupload"` di `clips.json`.
       - **Performa & Anti-Penuh Disk C (Otomatis Aktif):**
         - Seluruh cache (`HF_HOME`, `PIP_CACHE_DIR`, `UV_CACHE_DIR`, `npm`, temp Remotion) diarahkan ke `D:\Autoclip\.cache\`. Dilarang menumpuk file staging/cache besar di Disk C.
         - `remotion_render.py` otomatis melakukan **staging seek-opt (`-r 30 -g 15 -bf 0`, NVENC `p2`)**, **bundle 1x per batch** (`D:\Autoclip\.cache\remotion-bundle`), **cover PNG lewat frame JPG ekstrak**, `--concurrency=4 --x264-preset=veryfast` (jangan gabungkan `--hardware-acceleration=if-possible` dengan `--x264-preset` di Windows), dan **auto-cleanup** `public/clips/`, `public/assets/staged/`, bundle, serta temp setelah render selesai *(pakai `--keep-staged` hanya saat butuh debug di Remotion Studio)*.
       - **QA Wajib:** Setelah render, selalu cek visual cover PNG dan contact sheet video lewat `read_file` untuk memastikan tidak ada teks/cover yang menutupi wajah atau objek inti.
     - Preview interaktif di browser: `Set-Location D:\Autoclip\remotion-studio; npx.cmd remotion studio`.
   - Jika user sedang mengerjakan kampanye berbayar (Whop / Content Rewards), gunakan skill `ai-clipping-skill` agar aturan disclosure `#ad`, watermark, dan ledger terpenuhi.
