# Playbook Pengelolaan Akun Klip (TikTok, Instagram Reels, YouTube Shorts)

Dokumen operasional untuk mengelola akun klip **baru (fase seeding 0–30 hari)** dengan fokus konten **80% Gaming + 20% Campuran** dan target produksi **minimal 5 klip per hari** menggunakan pipeline `D:\Autoclip`.

---

## 1. Aturan Kritis Akun Baru (Hari 1–30)

1. **Jangan Upload Beruntun (Anti-Spam Filter):**
   - Pada akun baru (< 14 hari), mengunggah 5 video dalam jarak 15–30 menit berisiko memicu filter spam (views macet di 0–200).
   - **Wajib beri jarak minimal 2–3 jam** antar upload di setiap platform. Gunakan fitur *Schedule* bawaan (TikTok Studio, Meta Business Suite, YouTube Studio) bila ingin menyiapkan sekaligus.
2. **Kunci Sinyal Niche 80/20:**
   - Algoritma akun baru butuh sinyal konsisten untuk tahu siapa audiens yang tepat.
   - Jaga rasio **4 klip Gaming (80%) + 1 klip Campuran/Reaction (20%)** per hari selama 30 hari pertama agar FYP/Shorts Feed terkunci di audiens gamer Indonesia.
3. **Warm-Up & Interaksi Jam Pertama:**
   - Lakukan interaksi organik 10–15 menit/hari di konten gaming/clipper lokal (tonton sampai habis, like, komentar relevan).
   - **Balas komentar di 60 menit pertama** setelah upload (terutama TikTok & Reels). Komentar awal yang memicu balasan sangat mendorong *engagement velocity*.
4. **Nol Watermark Platform Lain:**
   - Upload file bersih hasil render langsung dari `D:\Autoclip` ke ketiga platform (jangan download ulang dari TikTok lalu reupload ke Reels/Shorts).

---

## 2. Sistem Produksi 5 Klip/Hari Tanpa Burnout (Model Tiered 2 + 3)

Agar target 5 klip/hari tetap konsisten dan kualitas terjaga, bagi produksi menjadi 2 tier:

| Tier | Kuota/Hari | Jalur Render `D:\Autoclip` | Durasi Ideal | Fokus Konten |
|---|---|---|---|---|
| **Tier A (Hero Clip)** | **2 klip** | `remotion_render.py` (full style: `camera_segments`, `bgm_tracks`, meme/SFX, cover PNG) | **45 – 90 dtk** | Momen klimaks, story arc utuh, gaming chaos, reaction kuat, atau klip campaign |
| **Tier B (Fast-Cut)** | **3 klip** | `autoclip.py cut` (FFmpeg NVENC cepat) atau Remotion tanpa meme berat | **20 – 45 dtk** | 1 punchline cepat: jumpscare, rage quit, blunder, quote lucu, reaksi spontan |

### Tips Efisiensi Bahan
- **Panen Massal per VOD:** Dari 1 live stream atau VOD panjang, sekali `transcribe` di GPU bisa menghasilkan **3–5 klip sekaligus** dalam 1 file `clips.json`.
- **Standar Audio & Visual:** Target `-14 LUFS`, peak maksimal `-1 dBFS`, 0% *dead air*, hook langsung masuk di `0.0 – 2.5 detik`, dan subtitle bebas wajah sesuai `D:\Autoclip\references\style-guide.md`.

---

## 3. Jadwal Slot Upload Harian Optimal (WIB)

Berikan jarak **2–3 jam** antar upload pada akun baru, dan usahakan **upload/schedule 10–15 menit lebih awal** sebelum jam puncak agar sistem sempat mengindeks video dan audio.

### A. Ringkasan Jam Puncak per Platform (Audiens Indonesia / Gaming & Hiburan)
| Platform | Hari Terkuat | Jam Puncak Utama (WIB) | Karakter Khusus |
|---|---|---|---|
| **TikTok** | Selasa – Kamis, Sabtu – Minggu | `12:00–14:00`, `16:00–18:00`, `19:00–22:30` | Trafik gaming kuat sampai `23:00 WIB` |
| **Instagram Reels** | Selasa – Kamis | `11:30–13:30`, `17:30–19:30`, `20:00–21:30` | Lonjakan sore menjelang magrib & malam (Minggu biasanya lebih lambat) |
| **YouTube Shorts** | Kamis – Sabtu | `12:00–13:30`, `16:00–19:00`, `19:30–21:30` | Jumat sore (`16:00–19:00`) dan akhir pekan sangat kuat untuk hiburan/gaming |

### B. Jadwal Praktis 5 Slot / Hari (WIB)

#### Hari Kerja (Senin – Jumat)
| Slot | TikTok | IG Reels | YouTube Shorts | Tier & Jenis Klip |
|---|---|---|---|---|
| **Slot 1** | `11:45` | `11:45` | `12:00` | Tier B (Fast-Cut 20–35 dtk): Gaming lucu/kaget (istirahat siang) |
| **Slot 2** | `14:30` | `14:30` | `15:00` | Tier B (Fast-Cut 25–45 dtk): Banter mabar / blunder singkat |
| **Slot 3 (Prime 1)** | `17:00` | `17:30` | `17:00` | **Tier A (Hero Remotion):** Gaming chaos / klip unggulan (pulang sekolah/kerja) |
| **Slot 4 (Prime 2)** | `19:45` | `19:45` | `19:30` | **Tier A (Hero Remotion):** Klip paling kuat hari ini (puncak malam) |
| **Slot 5** | `22:15` | `21:30` | `21:30` | Tier B (Fast-Cut 20–45 dtk): Campuran 20% / horor / hiburan malam |

#### Akhir Pekan (Sabtu – Minggu)
| Slot | TikTok | IG Reels | YouTube Shorts | Tier & Jenis Klip |
|---|---|---|---|---|
| **Slot 1** | `09:30` | `10:00` | `09:30` | Tier B (Fast-Cut): Pagi santai akhir pekan |
| **Slot 2** | `12:30` | `12:30` | `12:30` | Tier B (Fast-Cut): Siang hari |
| **Slot 3 (Prime 1)** | `15:45` | `16:00` | `16:00` | **Tier A (Hero Remotion):** Gaming sore akhir pekan (trafik naik lebih awal) |
| **Slot 4 (Prime 2)** | `19:30` | `19:30` | `19:30` | **Tier A (Hero Remotion):** Puncak malam |
| **Slot 5** | `22:00` | `21:30` | `21:30` | Tier B (Fast-Cut): Campuran / horor / mabar malam |

*(Catatan: Gunakan jadwal ini sebagai patokan 14–30 hari pertama. Setelah 20–30 video tayang, koreksi jamnya berdasarkan grafik "Follower Activity / When your viewers are on YouTube" di analytics masing-masing akun.)*

---

## 4. Aturan Packaging & Caption Berbeda per Platform

Gunakan satu master video bersih, tetapi **wajib bedakan copywriting & hashtag tiap platform** (patuh aturan `antislop-copywriting`: bahasa obrolan gamer natural, nol em dash, nol kosakata AI, **anti-spoiler punchline**, dan cukup sebut `@handle` sumber 1 kali tanpa dobel kredit):

### A. TikTok
- **Kunci Algoritma:** Retensi 3 detik pertama, *completion rate*, *rewatch*, komentar & share di 1 jam pertama.
- **Cover:** Wajib aman di crop profil `3:4` (`Y = 18%–80%`), headline **2–4 kata** punchy, bebas wajah.
- **Caption:** Ringkas **1–2 kalimat (`<= 220` karakter)** tanpa bocorkan ending + **pemicu debat pilihan kubu (A vs B) atau rewatch trigger** (hindari pertanyaan ya/tidak) + tag `@handle` TikTok + **4–5 hashtag fokus** (tanpa `#reels`/`#shorts`).

### B. Instagram Reels
- **Kunci Algoritma:** **Shares (kirim ke DM/Story)**, *saves*, dan rata-rata durasi tonton.
- **Cover:** Pastikan teks headline tetap terbaca penuh saat terpotong persegi (`1:1`) / `4:5` di grid profil IG.
- **Caption:** 2 kalimat santai yang **relatable dan memancing share ke teman mabar** + tag `@handle` Instagram + **4–5 hashtag fokus** (tanpa `#tiktokindonesia`/`#fyp`/`#shorts`).

### C. YouTube Shorts
- **Kunci Algoritma:** Rasio **Viewed vs Swiped Away** (2–3 detik pertama), *Average Percentage Viewed (APV)*, dan **SEO Judul**.
- **Judul (`40–58` karakter):** Wajib jelas menyebut **Nama Kreator + Game/Konteks + Kejadian** di bagian depan agar tidak terpotong di layar HP dan mudah masuk pencarian.
- **Deskripsi:** Isi 2 baris pertama dengan konteks kejadian lengkap untuk SEO + tag `@handle` YouTube + **3–5 hashtag fokus** (tanpa `#tiktokindonesia`/`#reels`/`#fyp`).

### Daftar Handle Kreator
Selalu cek dan perbarui `D:\Autoclip\references\creator-handles.json` sebelum menulis caption agar tagging akurat di ketiga platform.

---

## 5. Target KPI Realistis Fase Awal (Hari 1–30)

Jangan langsung mematok angka akun besar. Fokuskan evaluasi pada metrik kualitas konten berikut:

| Platform | Metrik Utama | Target Sehat (Akun Baru) | Tanda Harus Diperbaiki |
|---|---|---|---|
| **TikTok** | Retensi Detik ke-3 | `>= 65%` | `< 55%` (hook 0–2.5 dtk terlalu lambat/basa-basi) |
| **TikTok** | Completion Rate (Full Watch) | `>= 40%` (klip <35 dtk) / `>= 25%` (klip 45–75 dtk) | `< 15%` (tengah klip membosankan atau kepanjangan) |
| **YouTube Shorts** | Viewed vs Swiped Away | `>= 70% Viewed` | `< 60% Viewed` (frame awal/hook tidak langsung menarik) |
| **YouTube Shorts** | Avg. Percentage Viewed | `>= 85–100%+` (<35 dtk) / `>= 70%` (45–60 dtk) | `< 60%` (ada *dead air* atau ending menggantung) |
| **Instagram Reels** | Watch Time & Shares | Avg watch `>= 70%` durasi + rasio share terus naik | Watch time rendah & 0 share (kurang *relatable*) |

---

## 6. Rutinitas Audit Mingguan (Setiap Hari Minggu)

1. Kumpulkan data 7 hari terakhir (atau kirim screenshot Analytics TikTok, IG Insights, dan YouTube Studio ke Antigravity).
2. Catat di `D:\Autoclip\docs\weekly-analytics-log.md`:
   - **Top 5 Klip Terbaik:** catat kreator, game/topik, durasi, Tier A/B, dan pola hook detik 0–3.
   - **Bottom 5 Klip Terlemah:** identifikasi titik drop (apakah di detik 1–3, di tengah, atau judul/cover kurang kuat).
3. Terapkan **Aturan Double Down & Cut**:
   - Perbanyak 2x lipat pola kreator, game, dan gaya hook dari Top 5 di minggu berikutnya.
   - Hentikan atau ubah pola hook/durasi dari Bottom 5 yang retensinya terus di bawah target.
4. Gunakan skill pendamping saat audit:
   - `/agency-tiktok-strategist` untuk evaluasi pola hook, komentar, dan eksperimen konten TikTok/Reels.
   - `/agency-video-optimization-specialist` untuk audit judul Shorts, konsep cover/thumbnail, dan bedah grafik retensi YouTube Studio.
   - `/agency-short-video-editing-coach` jika ditemukan masalah teknis (audio kurang jelas, pacing terasa lambat, atau kualitas visual turun saat export).
