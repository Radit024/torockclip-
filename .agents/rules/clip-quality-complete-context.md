---
trigger: always_on
description: Aturan wajib kualitas pemilihan klip di D:\Autoclip. Melarang keras klip yang menggantung (tanpa penyelesaian/payoff) dan klip tanpa konteks yang membingungkan penonton baru.
---

# Aturan Wajib Pemilihan Klip: Konteks Utuh & Anti-Menggantung

Aturan ini **wajib berlaku setiap kali mencari, memilih timestamp (`start`/`end`), memotong, atau mereview klip** dari VOD, video panjang, maupun live stream di workspace `D:\Autoclip`.

## 1. Dilarang Tanpa Konteks (Self-Contained Context)
- **Uji Penonton Baru:** Penonton yang tidak menonton VOD/live aslinya sama sekali wajib langsung paham dalam 3–5 detik pertama mengenai **siapa yang terlibat, sedang terjadi apa, dan kenapa momen ini menarik/lucu/tegang**.
- **Sertakan Pemicu (Stimulus):** Dilarang memulai klip langsung di tengah tawa, tengah teriakan, atau tengah perdebatan tanpa memperlihatkan penyebabnya. Jika pemicu kejadian ada beberapa detik sebelumnya, mundurkan `start` agar sebab dan akibatnya tersambung jelas.
- **Jangan Bergantung pada Caption:** Konteks utama harus sudah jelas dari visual, audio, dan ucapan di dalam video itu sendiri, bukan baru bisa dipahami setelah membaca caption.
- **Batas Kalimat Pembuka:** Jangan memotong `start` di tengah-tengah kata atau tengah kalimat yang sedang berjalan.

## 2. Dilarang Menggantung (Complete Story Arc & Payoff)
- **Alur Wajib Utuh:** Setiap klip harus punya struktur lengkap: **Konteks/Pemicu -> Kejadian/Eskalasi -> Penyelesaian/Payoff**.
- **Wajib Ada Hasil / Jawaban:**
  - Jika klip diawali pertanyaan, tantangan, taruhan, atau aksi berisiko di game, **akhir klip wajib menunjukkan hasilnya** (berhasil, gagal, mati, menang, kena jumpscare, atau jawaban punchline-nya).
  - Dilarang memotong tepat sebelum kejadian selesai atau membuat *cliffhanger* menggantung (kecuali user secara eksplisit meminta format bersambung seperti Part 1 / Part 2).
- **Batas Kalimat Penutup:** Jangan memotong `end` di tengah kata atau saat kalimat punchline belum selesai. Sisakan ruang napas sekitar `0.5 – 1.2 detik` setelah kata/reaksi penutup selesai agar ending terasa tuntas.

## 3. Gerbang Validasi Wajib Sebelum Menulis `clips.json`
Sebelum menetapkan setiap item klip di `clips.json`, verifikasi 3 pertanyaan ini berdasarkan `work/transcript.txt` dan `work/transcript.json`:
1. **Paham tanpa VOD?** Jika penonton baru menonton klip ini dari detik `0`, apakah konteks kejadiannya langsung jelas? Jika tidak, perlebar konteks di `start` atau **buang kandidat klip**.
2. **Batas potong bersih?** Apakah `start` dimulai pada awal kalimat/aksi dan `end` berhenti setelah kalimat/reaksi selesai sepenuhnya? Jika terpotong di tengah ucapan, geser timestamp berdasarkan word timestamps di `transcript.json`.
3. **Tuntas tanpa menggantung?** Apakah klip berakhir pada payoff/hasil yang jelas? Jika masih menggantung, panjangkan `end` sampai tuntas (boleh potong bagian tengah yang bertele-tele, bukan memotong ending-nya), atau **ganti dengan momen lain yang utuh**.

## 4. Anti-Potong Tengah Kalimat pada Jump-Cut (Cut-to-Cut Hygiene)
- **Wajib gunakan `d:\Autoclip\smart_jumpcut.py`** setiap kali memotong bagian tengah VOD/klip agar tidak ada kata atau kalimat yang terpotong sebelum selesai.
- **Padding napas wajib di tiap sambungan cut:** minimal **`0.22 detik` lead-in** sebelum kata pertama dan minimal **`0.45 detik` tail** sesudah kata terakhir kalimat selesai (jangan pernah memotong pas di ujung timestamp Whisper karena suku kata akhir seperti `-nya`, `mana`, `challenge`, `cok` akan terdengar terpotong).
- **Jangan membuang kalimat tanya/pemicu sebelum jawaban:** jika teman/co-host menjawab sesuatu, pastikan kalimat tanya pemicunya tetap ikut sebelum cut.
- **Audio micro-crossfade wajib (`25 ms`):** setiap sambungan cut-to-cut wajib memakai `acrossfade=d=0.025` agar perpindahan suara halus tanpa bunyi klik atau putus mendadak.
- **Pertahankan jeda pendek (`< 0.85 detik`):** jangan memangkas jeda napas pendek di tengah kalimat/obrolan.
