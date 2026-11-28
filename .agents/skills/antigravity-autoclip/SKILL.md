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
   - Pilih momen terbaik (cold-open hook 0–2.5 detik tanpa basa-basi, 0% dead air, eskalasi + punchline/payoff jelas; durasi ideal menyesuaikan preset: 45–75 dtk untuk gaming chaos, 50–150 dtk untuk reaction/story arc).
   - Tulis `D:\Autoclip\projects\<slug>\clips.json` berisi `video`, `style` (subtitle bebas wajah & objek inti: adaptif per layout `split_duo=50%`, `blur_fill=70.5%`, `closeup=69%` atau override `captionY` per segmen kamera; tetap di atas UI bawah TikTok `<= 73%`; 1–3 kata per burst; tanpa hook banner kuning besar kecuali diminta user), dan daftar `clips` (`id`, `title`, `hook`, `start`, `end`, `reframe`, `caption`, `cover`, `camera_segments`, `bgm_tracks`, `effects`).
   - **Wajib sertakan objek `cover` di tiap item klip** (`at` = detik ekspresi puncak/klimaks, `mode` = `split_duo`/`closeup`/`blur_fill`, `headline` = 2–4 kata super punchy, `subline` = konteks pendek opsional, `accent_color`, `text_y` bebas wajah & aman di crop 3:4 profil TikTok) serta `caption` siap upload TikTok & Reels yang mematuhi standar **Antislop Copywriting** di bawah.
   - **Standar Caption Wajib (`antislop-copywriting`):** sebelum menulis `caption` di `clips.json`, `captions.md`, atau `upload_pack.md`, wajib ikuti aturan `C:\Users\daffa\.gemini\config\plugins\antislop\skills\antislop-copywriting\SKILL.md`:
     - **Dilarang memakai em dash (`—`) atau double hyphen (`--`)** (R-02). Pakai titik, koma, titik dua, atau tanda kurung.
     - **Dilarang memakai kosakata dan klise AI:** hindari *unlock, elevate, seamless, game-changer, next-level, revolutionary, di era digital, bukan cuma X tapi juga Y, baca lagi, let that sink in, real talk, honestly?, simak selengkapnya*, atau CTA generik.
     - **Nol fakta karangan (R-17, R-36):** seluruh nama, kutipan, angka, dan konteks kejadian wajib berasal langsung dari transkrip atau momen video.
     - **Tanpa ALL CAPS shouting di paragraf caption**, tanpa tanda kutip berlebihan di kata biasa, tanpa deretan kalimat drama staccato buatan, dan tanpa emoji tempelan di awal judul.
     - **Gaya manusia dan spesifik:** langsung masuk ke momen inti (sebut pelakunya dan kejadian spesifiknya), variasikan panjang kalimat agar enak dibaca keras, akhiri dengan 1 pertanyaan relevan yang memicu diskusi + **wajib selalu tag akun (`@handle`) pemilik stream/channel sumber** (ambil dari `uploader_id` di `source.json` atau metadata `yt-dlp`, jangan mengarang handle) + 4–5 hashtag fokus (tanpa spam).
     - Selalu jalankan loop **Draft -> Audit -> Final** sebelum menyimpan caption.
     - **Sinkron Website (`publisher-web`):** pastikan `captions.md` (di folder output klip bersama `.mp4`) dan `source.json` (di root folder proyek berisi `uploader` dan `uploader_id`) selalu tersedia agar judul, channel, dan caption langsung tampil di website Autoclip Desk.
   - Pilihan `reframe`: `"auto"` (face-centered 9:16), `"center"`, `"fit"` (blur background), `"stack"` (facecam + gameplay), atau `"horizontal"`.

5. **Render Klip + Cover PNG Otomatis (`cut` cepat via FFmpeg NVENC, atau mode styled/meme via Remotion):**
   - **Mode Cepat (FFmpeg NVENC):**
     ```powershell
     D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoclip.py cut D:\Autoclip\projects\<slug>\clips.json --transcript D:\Autoclip\projects\<slug>\work\transcript.json --out D:\Autoclip\projects\<slug>\clips
     ```
     Merender video 1080x1920 dengan `h264_nvenc` (GPU), audio `-14 LUFS`, caption per kata, hook banner, serta `clips/summary.md`.
   - **Mode Styled / Meme Edit + Cover Otomatis (Remotion):**
     - Tambahkan `camera_segments`, `bgm_tracks`, `cover`, dan `effects` (`zoom_punch`, `shake`, `chat_spotlight`, `meme_popup`, `freeze_dramatic`, `flash_filter`, `sfx_only`) di item klip pada `clips.json` dengan aset dari `D:\Autoclip\remotion-studio\public\assets\` (`catalog.json`).
     - Render via bridge hybrid (FFmpeg potong cepat + Remotion render MP4 + **Cover PNG otomatis** + `upload_pack.md` berisi video, cover, dan caption siap upload):
       ```powershell
       D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\remotion_render.py D:\Autoclip\projects\<slug>\clips.json --transcript D:\Autoclip\projects\<slug>\work\transcript.json --out D:\Autoclip\projects\<slug>\clips-remotion
       ```
       - Gunakan `--cover-only` jika hanya ingin merender ulang cover PNG (`clip-<id>_<slug>_cover.png`) dalam hitungan detik, atau `--no-cover` untuk menonaktifkan cover.
       - **QA Wajib:** Setelah render, selalu cek visual cover PNG dan contact sheet video lewat `read_file` untuk memastikan tidak ada teks/cover yang menutupi wajah atau objek inti.
     - Preview interaktif di browser: `Set-Location D:\Autoclip\remotion-studio; npx.cmd remotion studio`.
   - Jika user sedang mengerjakan kampanye berbayar (Whop / Content Rewards), gunakan skill `ai-clipping-skill` agar aturan disclosure `#ad`, watermark, dan ledger terpenuhi.
