# Desain Sistem Auto-Edit Video Panjang (~10 Menit) + Export CapCut + Bridge Shorts

**Tanggal:** 2026-11-28
**Workspace:** `D:\Autoclip`
**Status:** Draft spesifikasi untuk review pengguna

---

## 1. Ringkasan & Tujuan

Membangun sistem auto-edit video panjang (`~8 sampai 12 menit`, resolusi `1920x1080` 16:9) untuk rekaman pribadi dengan 2 mode konten:

1. **`talking_head`**: rekaman kamera ke pembicara (edukasi, storytelling, opini) dengan pemangkasan jeda/retake otomatis, framing dinamis, **motion graphics penunjang penjelasan**, B-roll, meme/SFX/BGM, audio mastering, dan subtitle.
2. **`gaming_no_cam`**: rekaman gameplay penuh tanpa facecam dengan 1 track audio campur (mic + suara game), mempertahankan komentar dan momen aksi tinggi sambil memangkas bagian garing (menu, loading, jalan kosong), plus zoom/crop highlight, meme/SFX/BGM, audio mastering, dan subtitle.

Dari 1 file rencana edit kanonik (**`edit_plan.json`**), sistem menghasilkan **3 output terpadu**:
1. **MP4 Final 16:9 Siap Upload** (render cepat via Remotion micro-overlays + FFmpeg NVENC) beserta `subtitles.srt` dan `youtube_pack.md`.
2. **Draft Native CapCut PC** langsung di `D:\CapCut Drafts\<slug>\` (schema plain JSON `191.0.0`, non-destructive, langsung muncul saat CapCut PC dibuka) untuk penyesuaian manual jika diperlukan.
3. **Bridge Klip Shorts 9:16** (`shorts/clips.json`) yang langsung kompatibel dengan pipeline `autoclip.py` dan `remotion_render.py` untuk memotong momen terbaik menjadi Shorts, Reels, atau TikTok.

Pengoperasian tahap pertama dilakukan melalui **Skill Antigravity + CLI (`autoedit.py`)**, dengan seluruh konfigurasi dan rencana edit tersimpan sebagai JSON terstruktur agar mudah dipasangi Web UI lokal di masa depan tanpa mengubah engine inti.

---

## 2. Arsitektur & Struktur Modul

```text
D:\Autoclip\
├── autoedit.py                         # Entrypoint CLI (analyze, preview, render, export-capcut, export-clips)
├── autoedit_lib/
│   ├── __init__.py
│   ├── schema.py                       # Dataclass & validator edit_plan.json + timeline remapper
│   ├── analyzer.py                     # GPU faster-whisper, silence/retake detector, gaming action scorer, face focus
│   ├── overlay_renderer.py             # Remotion micro-overlay renderer (alpha MOV) + hash cache
│   ├── ffmpeg_engine.py                # Trim/concat/zoom, audio mastering, BGM ducking, composite NVENC, ASS subtitle
│   ├── capcut_exporter.py              # Generator draft CapCut PC 191.0.0 + atomic root_meta_info updater
│   └── clips_bridge.py                 # Konverter clip_candidates -> clips.json (9:16 autoclip / remotion_render)
├── remotion-studio/
│   └── src/
│       └── longform/
│           ├── schema.ts               # Zod schema semua tipe micro-overlay 16:9
│           ├── LongformOverlay.tsx     # Router komposisi transparan 1920x1080
│           └── components/
│               ├── ChapterCard.tsx     # Kartu transisi judul bab
│               ├── BulletList.tsx      # Daftar poin bertahap sinkron ucapan
│               ├── StatCounter.tsx     # Animasi count-up angka / persentase / nominal
│               ├── ComparisonCard.tsx  # Perbandingan 2 sisi (A vs B / Sebelum vs Sesudah)
│               ├── ProcessFlow.tsx     # Diagram alur 2-4 langkah dengan sorotan langkah aktif
│               ├── QuoteCallout.tsx    # Definisi istilah / kutipan / kalimat kunci
│               └── BrollFrame.tsx      # Frame presentasi screenshot/gambar/video + label
├── projects/<slug>/
│   ├── source.mp4                      # Video mentah (atau path eksternal di edit_plan.json)
│   ├── broll/                          # Opsional: gambar/video B-roll khusus proyek
│   ├── work/
│   │   ├── transcript.json             # Word-level timestamps (format kompatibel autoclip.py)
│   │   ├── analysis.json               # Hasil lengkap silence, retake, energy, motion, face anchor
│   │   ├── digest.md                   # Ringkasan padat untuk dibaca Antigravity saat menyusun edit_plan.json
│   │   └── contact_sheet.jpg           # Grid thumbnail berkala untuk cek konteks visual
│   ├── edit_plan.json                  # Single source of truth untuk render MP4, CapCut, dan Shorts
│   ├── output/
│   │   ├── overlays/                   # Cache micro-overlay transparan (<sha256_short>.mov)
│   │   ├── final_16x9.mp4              # Video final 1920x1080 siap upload
│   │   ├── preview_720p.mp4            # Hasil fast preview (opsional)
│   │   ├── subtitles.srt               # Subtitle SRT sinkron timeline final
│   │   └── youtube_pack.md             # Judul, deskripsi (anti-slop), YouTube Chapters, rekomendasi frame thumbnail
│   └── shorts/
│       └── clips.json                  # Siap pakai untuk autoclip.py cut / remotion_render.py
├── tests/
│   └── autoedit/                       # Unit test pytest + smoke test end-to-end
└── .agents/skills/antigravity-autoedit/
    └── SKILL.md                        # Panduan workflow otomatis bagi Antigravity
```

### Prinsip Isolasi Modul
* Setiap modul di `autoedit_lib/` memiliki satu tanggung jawab jelas dan berkomunikasi lewat struktur data eksplisit (`schema.py` dan file JSON di disk).
* Tidak ada logika rendering yang bergantung langsung pada detail CapCut, dan tidak ada kode CapCut yang bergantung pada FFmpeg filtergraph.
* Seluruh kode `autoclip.py` dan `remotion_render.py` yang sudah ada tidak diubah perilakunya (tetap 100% kompatibel mundur).

---

## 3. Alur Data & CLI

### Perintah CLI (`autoedit.py`)

1. **`analyze`**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoedit.py analyze <video_path> --mode talking_head|gaming_no_cam --out projects/<slug> [--model large-v3-turbo] [--language id]
   ```
   Menjalankan transkripsi GPU (`faster-whisper`), analisis audio & visual sesuai mode, dan menghasilkan `work/transcript.json`, `work/analysis.json`, `work/digest.md`, serta `work/contact_sheet.jpg`.

2. **Perencanaan oleh Antigravity**
   Antigravity membaca `work/digest.md`, `work/contact_sheet.jpg`, katalog aset `remotion-studio/public/assets/catalog.json`, dan daftar file di `projects/<slug>/broll/`, lalu menulis `projects/<slug>/edit_plan.json`.

3. **`validate`**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoedit.py validate projects/<slug>/edit_plan.json
   ```
   Memverifikasi skema JSON, keberadaan seluruh aset/file sumber, konsistensi rentang waktu, dan mencetak ringkasan estimasi durasi final serta jumlah overlay/cut.

4. **`preview`** (opsional, cepat)
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoedit.py preview projects/<slug>/edit_plan.json [--range 0-90]
   ```
   Merender preview `1280x720` cepat (atau hanya potongan detik tertentu) ke `output/preview_720p.mp4` untuk pengecekan pacing dan motion graphics sebelum render penuh.

5. **`render`**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoedit.py render projects/<slug>/edit_plan.json [--skip-overlays-cache]
   ```
   Merender micro-overlay Remotion yang belum ter-cache, merakit `output/final_16x9.mp4` via FFmpeg NVENC, menulis `output/subtitles.srt`, dan menghasilkan `output/youtube_pack.md`.

6. **`export-capcut`**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoedit.py export-capcut projects/<slug>/edit_plan.json [--capcut-root "D:\CapCut Drafts"] [--draft-name "<nama>"]
   ```
   Menghasilkan folder draft native CapCut PC dan mendaftarkannya ke `root_meta_info.json` secara atomic.

7. **`export-clips`**
   ```powershell
   D:\Autoclip\.venv\Scripts\python.exe D:\Autoclip\autoedit.py export-clips projects/<slug>/edit_plan.json [--source final|raw]
   ```
   Menghasilkan `shorts/clips.json` dan menyalin/memetakan `shorts/transcript.json` yang sesuai agar langsung bisa dirender oleh `autoclip.py cut` atau `remotion_render.py`.

---

## 4. Analisis 2 Mode (`analyzer.py`)

Input rekaman diasumsikan berupa **1 file video (MP4/MKV) dengan 1 track audio campur**.

### 4.1 Mode `talking_head`
* **Word-Level Transcript:** `faster-whisper` (CUDA, `large-v3-turbo`) menghasilkan timestamp per kata dan per segmen.
* **Silence Detection:** FFmpeg `silencedetect` (`noise=-35dB`, `d=0.45`) digabung dengan gap antar kata dari transkrip. Jeda > `0.45 dtk` ditandai sebagai kandidat potong dengan padding natural `0.08 dtk` di awal dan akhir ucapan.
* **Retake / Salah Ngomong Detection:** Mengelompokkan ujaran menjadi kalimat/frasa, lalu menghitung kemiripan token (`SequenceMatcher` / prefix overlap >= `0.62`) dalam jendela mundur `25 detik`. Jika pembicara mengulang awal kalimat yang sama atau berhenti mendadak lalu mengulang lebih lengkap, segmen awal ditandai `flag: "likely_retake"` di `digest.md` sehingga Antigravity memilih take terakhir yang bersih.
* **Face Anchor & Safe Zone:** OpenCV Haar/DNN face detector mengambil sampel 10 frame sepanjang video untuk menghitung bounding box rata-rata wajah (`face_box: {x, y, w, h}`). Titik ini dipakai untuk:
  * Titik fokus punch-in zoom (`focus_x`, `focus_y`).
  * Penentuan sisi aman (kiri atau kanan) bagi motion graphics penunjang penjelasan agar wajah tidak pernah tertutup teks atau kartu.

### 4.2 Mode `gaming_no_cam`
* Karena suara game berjalan terus saat tidak berbicara, analyzer membagi video menjadi bin 1 detik dan menghitung 3 sinyal:
  1. **`speech_score` (`0.0 - 1.0`):** Kepadatan kata dari `faster-whisper` pada bin tersebut.
  2. **`audio_energy_score` (`0.0 - 1.0`):** Normalisasi puncak RMS dan lonjakan dB relatif (menangkap tawa, teriakan, ledakan, tembakan, efek game intens).
  3. **`visual_motion_score` (`0.0 - 1.0`):** Rata-rata perbedaan frame (OpenCV grayscale absdiff pada resolusi downscale `320x180` di 2 fps) untuk membedakan pertarungan/aksi vs menu, loading screen, atau layar statis.
* **Composite Interest Score:** `0.45 * speech_score + 0.30 * audio_energy_score + 0.25 * visual_motion_score`.
* **Segment Classification:** Analyzer mengelompokkan bin berurutan menjadi blok (`commentary`, `action_peak`, `dead_zone`) dan menuliskan ringkasan kronologis ke `work/digest.md` beserta contact sheet frame kunci. Antigravity memakai data ini untuk menjaga alur cerita gameplay yang utuh mendekati target durasi (~10 menit) sambil memotong `dead_zone` yang panjang.

---

## 5. Spesifikasi `edit_plan.json` & Motion Graphics Penunjang

### 5.1 Struktur Kanonik `edit_plan.json`

```json
{
  "version": 1,
  "meta": {
    "slug": "cara-bangun-workflow-ai",
    "title": "Cara Bangun Workflow AI Sendiri",
    "mode": "talking_head",
    "source_video": "D:/Autoclip/projects/cara-bangun-workflow-ai/source.mp4",
    "width": 1920,
    "height": 1080,
    "fps": 30,
    "target_duration_sec": 600,
    "theme": {
      "accent": "#F59E0B",
      "surface": "#14161B",
      "text": "#F8FAFC",
      "font_family": "Plus Jakarta Sans"
    }
  },
  "audio": {
    "noise_reduction": "talking_head_clean",
    "target_lufs": -14.0,
    "bgm_duck_db": -12.0,
    "cut_crossfade_ms": 40
  },
  "subtitles": {
    "mode": "srt_only",
    "style": "clean_youtube",
    "max_words_per_line": 6,
    "highlight_keywords": true
  },
  "chapters": [
    { "id": "ch1", "title": "Kenapa Workflow Manual Bikin Capek", "start_cut_id": "c01" }
  ],
  "cuts": [
    {
      "id": "c01",
      "source_start": 12.4,
      "source_end": 28.9,
      "zoom": 1.0,
      "focus_x": 0.5,
      "focus_y": 0.42,
      "speaker_offset_x": 0.0,
      "speed": 1.0,
      "transition_in": "none",
      "j_cut_sec": 0.0
    }
  ],
  "overlays": [
    {
      "id": "ov_01",
      "type": "bullet_list",
      "at": 18.5,
      "duration": 6.5,
      "position": "right",
      "props": {
        "heading": "3 Masalah Editing Manual",
        "items": [
          { "label": "Potong jeda makan waktu berjam-jam", "at_offset": 0.3 },
          { "label": "Cari B-roll dan SFX berulang", "at_offset": 2.2 },
          { "label": "Repurpose ke Shorts kerja dua kali", "at_offset": 4.1 }
        ]
      }
    }
  ],
  "bgm_tracks": [
    { "asset": "assets/bgm/banter_quirky.wav", "start": 0.0, "end": 185.0, "volume": 0.14, "loop": true }
  ],
  "sfx": [
    { "asset": "assets/sfx/whoosh.wav", "at": 18.4, "volume": 0.75 }
  ],
  "clip_candidates": [
    {
      "id": "01",
      "title": "Kenapa 80% Waktu Edit Habis di Hal Sepele",
      "hook": "Bukan soal skill edit, tapi bagian ini yang paling nyedot waktu.",
      "timeline_start": 15.0,
      "timeline_end": 78.0,
      "reframe": "auto",
      "reason": "Argumen tajam + punchline angka + transisi cepat"
    }
  ]
}
```

> **Catatan Koordinat Waktu & Nilai Enum:**
> * Field `cuts` memakai timestamp relatif terhadap **`source_video`** (`source_start`, `source_end`). Field `overlays`, `bgm_tracks`, `sfx`, dan `clip_candidates` memakai timestamp relatif terhadap **timeline hasil cut (`edited timeline`)** mulai dari `0.0`. `schema.py` menyediakan fungsi pemetaan dua arah (`source_to_edited` dan `edited_to_source`) agar word timestamps transkrip, subtitle, CapCut, dan Shorts selalu presisi hingga milidetik.
> * Nilai `transition_in` pada `cuts` mendukung `"none"` (hard cut default), `"crossfade"` (`0.25 dtk`), dan `"dip_black"` (`0.35 dtk`). Nilai `j_cut_sec` dibatasi `0.0 - 0.30 dtk` (audio cut berikutnya masuk sedikit lebih awal jika `source_start >= j_cut_sec`).
> * Daftar `chapters` otomatis menghasilkan timestamp YouTube Chapters dari waktu mulai `start_cut_id` pada timeline final; overlay `chapter_card` dapat ditempatkan tepat di awal tiap bab.

### 5.2 Suite Motion Graphics Penunjang (`remotion-studio/src/longform/`)
Seluruh komponen didesain bersih, kontras WCAG AA, konsisten terhadap `meta.theme`, dan dirender transparan (`1920x1080`, alpha channel):

| Tipe Overlay | Fungsi Utama | Posisi & Interaksi dengan Pembicara |
|---|---|---|
| `chapter_card` | Pembuka bab / perpindahan bagian besar | Full-frame transparan semi-dim atau lower-band modern (2.5-3.5 dtk) |
| `bullet_list` | Daftar 2-4 poin penjelasan bertahap | Panel sisi `left` atau `right`; mendukung `speaker_offset_x` pada cut agar pembicara bergeser halus ke sisi berlawanan |
| `stat_counter` | Animasi angka/persentase/nominal (count-up) + sublabel konteks | Sisi `left`/`right` atau center-pop singkat (2.5-4.5 dtk) |
| `comparison_card` | Perbandingan visual 2 kolom (A vs B / Lama vs Baru) | Area tengah-bawah atau split bersih di samping pembicara |
| `process_flow` | Diagram alur 2-4 langkah berurutan dengan highlight step aktif | Strip horizontal bawah atau vertikal samping |
| `quote_callout` | Definisi istilah, kutipan kunci, atau catatan singkat | Kartu bersih dengan accent bar kiri, tanpa pill/badge berlebihan |
| `broll_frame` | Menampilkan gambar/screenshot/klip B-roll berbingkai + label sumber | `fullscreen` (100% menutupi video) atau `side_panel` (`left`/`right` di samping pembicara) |
| `meme_popup` | Pop-up meme gambar/GIF/video dari `catalog.json` / `Asset Edit` | `top-right`, `top-left`, `center`, `fullscreen` |
| `freeze_dramatic` | Freeze frame + filter B&W/vignette + teks dramatis | Fullscreen (cocok untuk punchline gaming atau talking head) |

---

## 6. Engine Render Hybrid (`overlay_renderer.py` + `ffmpeg_engine.py`)

### 6.1 Micro-Overlay Renderer (`overlay_renderer.py`)
* Untuk setiap item di `overlays` bertipe Remotion (`chapter_card`, `bullet_list`, `stat_counter`, `comparison_card`, `process_flow`, `quote_callout`, `broll_frame`), engine menghitung `sha256` dari `{type, duration, fps, theme, props}`. (Tipe `meme_popup` dan `freeze_dramatic` ditangani langsung oleh `ffmpeg_engine.py` menggunakan aset media lokal atau filter freeze-frame sehingga tidak membebani Remotion.)
* Jika `output/overlays/<hash>.mov` sudah ada di cache, proses render dilewati.
* Jika belum ada, menjalankan `npx.cmd remotion render LongformOverlay` dengan codec alpha **`prores` (`prores_ks`, profile `4444`, pixel format `yuva444p10le`, container `.mov`)** yang didukung penuh oleh FFmpeg `overlay` filter dan CapCut Desktop (mendukung transparansi alpha tanpa artefak green-screen).
* Rata-rata video 10 menit memiliki 10-20 kartu motion graphics (total ~60 detik konten overlay), sehingga total waktu render Remotion hanya ~20-45 detik (bukan 15-40 menit).

### 6.2 FFmpeg NVENC Compositor (`ffmpeg_engine.py`)
1. **Per-Cut Trim & Framing:** Memotong setiap segmen di `cuts` dengan framing `1920x1080`:
   * Menerapkan `zoom` terpusat pada `(focus_x, focus_y)` dan `speaker_offset_x` (menggeser pembicara saat ada motion graphic sisi kiri/kanan).
   * Menerapkan `speed` (mis. `1.25x` untuk timelapse gaming ringan atau `0.5x` untuk slow-mo highlight).
   * Menggabungkan segmen dengan audio crossfade singkat (`cut_crossfade_ms`, default `40ms`) agar tidak muncul bunyi klik di sambungan cut.
2. **Audio Mastering Adaptif:**
   * Profil `talking_head_clean`: `highpass=f=80`, `afftdn=nf=-22`, `acompressor=threshold=-18dB:ratio=3:attack=5:release=80`.
   * Profil `gaming_balanced`: `highpass=f=60`, `afftdn=nf=-35` (sangat ringan agar suara game natural), `acompressor=threshold=-16dB:ratio=2.5:attack=10:release=120`.
   * **BGM Auto-Ducking:** Memakai FFmpeg `sidechaincompress` dengan track suara utama sebagai sidechain, menurunkan BGM ~10-14 dB saat ucapan aktif dan mengangkat kembali secara halus saat jeda.
   * **SFX Mixing & Loudness:** Menempelkan seluruh SFX via `adelay` + `amix`, lalu finalisasi `loudnorm=I=-14:TP=-1.5:LRA=11`.
3. **Visual Compositing & Subtitles:**
   * Meng-overlay seluruh file `.mov` motion graphics, klip/gambar B-roll, dan meme pop-up dengan `enable='between(t,start,end)'` (batching bertahap jika jumlah overlay > 25 agar panjang filtergraph Windows tetap aman).
   * Menulis `output/subtitles.srt` selalu dari pemetaan ulang word timestamps transkrip terhadap `cuts`.
   * Jika `subtitles.mode == "burn_in"`, men-generate file `.ass` 16:9 dan membakarnya di tahap akhir.
   * Encode final dengan `h264_nvenc` (`-preset p4 -cq 19 -pix_fmt yuv420p -movflags +faststart`), dengan fallback otomatis ke `libx264` (`-preset veryfast -crf 19`) jika NVENC gagal.
4. **Output Pendukung (`youtube_pack.md`):**
   * Otomatis membuat daftar YouTube Chapters (`00:00 ...`, `01:42 ...`), template judul & deskripsi yang mematuhi aturan `antislop-copywriting`, dan mengekstrak 3 frame kandidat thumbnail ke `output/thumbnails/`.

---

## 7. CapCut Desktop Native Exporter (`capcut_exporter.py`)

Mengacu langsung pada struktur draft CapCut PC terpasang di mesin ini (`D:\CapCut Drafts\1114\draft_content.json`, `version: 360000`, `new_version: "191.0.0"`, plain JSON):

### 7.1 Pemetaan Track CapCut
1. **Canvas:** `1920x1080`, `fps` mengikuti `edit_plan.json` (default `30.0`), semua durasi dan offset dalam mikrodetik (`int(round(seconds * 1_000_000))`).
2. **Track 1 (`video`, utama, non-destructive):**
   * `materials.videos` berisi 1 entri yang merujuk langsung ke `source_video` (path memakai forward slash `D:/...`).
   * Setiap cut menjadi 1 segmen dengan `source_timerange: {start, duration}` dan `target_timerange: {start, duration}`, plus `clip.scale` (`x = y = zoom`) dan `clip.transform` (`x`, `y` dari `focus_x`, `focus_y`, `speaker_offset_x`).
3. **Track 2 & 3 (`video`, overlay):**
   * Menampung file `.mov` alpha motion graphics hasil `overlay_renderer.py`, file B-roll, dan file meme pop-up (dipisah ke Track 3 otomatis jika ada 2 overlay yang waktunya bertumpuk).
4. **Track 4 (`audio`, BGM) & Track 5 (`audio`, SFX):**
   * `materials.audios` merujuk langsung ke file BGM/SFX lokal dengan `volume` sesuai `edit_plan.json` dan `audio_fades` halus di awal/akhir track BGM.
5. **Track 6 (`text`, Subtitle):**
   * `materials.texts` berisi segmen subtitle yang dipetakan dari `subtitles.srt` agar teks bisa langsung diedit gaya/font/ukurannya di CapCut PC.

### 7.2 Registrasi Aman ke CapCut PC
* Menulis file minimal wajib di `D:\CapCut Drafts\<draft_name>\`: `draft_content.json`, `draft_meta_info.json`, `draft_cover.jpg` (diambil dari frame pertama atau frame puncak), dan `draft_settings`.
* Sebelum memperbarui `%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\root_meta_info.json`:
  * Mengecek apakah proses `CapCut.exe` sedang berjalan; jika ya, tetap menulis folder draft di `D:\CapCut Drafts\<draft_name>\` dan menampilkan instruksi jelas agar pengguna menutup dan membuka ulang CapCut PC (karena CapCut menimpa `root_meta_info.json` saat tutup jika sedang aktif).
  * Membuat backup `root_meta_info.json.bak` lalu menulis lewat temp file + `os.replace` (atomic write) dan menghindari duplikasi entri jika `draft_name` yang sama diekspor ulang (update in-place).

---

## 8. Bridge ke Autoclip Shorts 9:16 (`clips_bridge.py`)

* Membaca `clip_candidates` dari `edit_plan.json` dan memetakan timestamp ke `output/final_16x9.mp4` (default `--source final`, agar hasil potongan Shorts sudah mewarisi audio mastering, pemangkasan jeda/retake, dan BGM; atau `--source raw` jika ingin re-edit penuh dari video mentah).
* Menghasilkan:
  * `projects/<slug>/shorts/clips.json` sesuai schema `autoclip.py` dan `remotion_render.py` (termasuk field `cover`, `caption`, `camera_segments`, dan `effects` awal).
  * `projects/<slug>/shorts/transcript.json` dengan word-level timestamps yang sudah di-remap ke timeline `final_16x9.mp4`.
* Default framing Shorts otomatis mengikuti mode:
  * `talking_head` -> `reframe: "auto"` / `mode: "closeup"` dengan `focusX/focusY` dari hasil face detection.
  * `gaming_no_cam` -> `reframe: "fit"` / `mode: "blur_fill"` (gameplay 16:9 utuh tajam di tengah + latar blur, tanpa kotak facecam) atau `closeup` pada area aksi.

---

## 9. Error Handling & Strategi Pengujian

### 9.1 Error Handling
* **Pre-Flight Validation (`schema.py`):** Menolak sebelum render jika: file `source_video`/B-roll/asset tidak ditemukan, `source_end <= source_start`, `source_end` melebihi durasi video sumber, `overlay.at` di luar total durasi timeline, atau tipe overlay/properti tidak valid. Semua error dikumpulkan dan ditampilkan sekaligus dengan jalur field spesifik.
* **Encoding Resilience:** Deteksi otomatis dukungan `h264_nvenc`; fallback mulus ke `libx264` dengan log peringatan yang jelas.
* **Remotion Failure Isolation:** Setiap micro-overlay dirender ke file `.tmp.mov` lalu di-rename ke `<hash>.mov` hanya setelah exit code `0` dan file terverifikasi via `ffprobe`, sehingga cache tidak pernah menyimpan file rusak.
* **Filtergraph Batching (Windows):** Membatasi jumlah input FFmpeg per pass (maksimal 20 overlay per pass) agar tidak menabrak batas panjang command line Windows (32KB) atau batas handle file pada video 10+ menit yang padat overlay.

### 9.2 Pengujian (`tests/autoedit/`)
1. **Unit Tests (`pytest`):**
   * `test_schema_and_remap.py`: validasi skema positif/negatif, pemetaan waktu `source <-> edited`, remapping word timestamps untuk subtitle dan Shorts.
   * `test_analyzer.py`: deteksi silence + padding, deteksi retake kalimat berulang, perhitungan composite score mode `gaming_no_cam`.
   * `test_capcut_exporter.py`: verifikasi struktur `draft_content.json` (microseconds, track ordering, non-destructive `source_timerange`, transform zoom, kompatibilitas kunci wajib `191.0.0`) dan keamanan atomic update `root_meta_info.json` pada direktori temporary.
   * `test_clips_bridge.py`: verifikasi konversi `clip_candidates` menjadi `clips.json` dan `transcript.json` yang valid untuk `autoclip.py` / `remotion_render.py`.
2. **Smoke Test End-to-End:**
   * Menggunakan video sintetis 15 detik (`testsrc2` + `sine` tone via FFmpeg) untuk menguji jalur penuh: `validate` -> `render` (dengan 1 motion graphic `bullet_list` + 1 `chapter_card` + BGM + SFX + subtitle) -> `export-capcut` -> `export-clips` -> verifikasi output `ffprobe` (`1920x1080`, durasi sesuai, audio stream valid) dan contact sheet visual via inspeksi gambar.
