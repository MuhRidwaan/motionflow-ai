# Laporan Kerja — MotionFlow AI

File ini adalah catatan kerja berkelanjutan (living document).
Setiap sesi pekerjaan menambahkan entri baru di bagian paling atas
(terbaru di atas), memakai format entri yang sama.

Tanggal terakhir diperbarui: 13 Des 2026

Keputusan arah (hasil diskusi owner, 13 Des 2026):
- **Hemat token & budget diutamakan.** API LLM tidak wajib; aplikasi harus tetap bisa menyusun scene otomatis dari ide/naskah yang ditempel (paste) dari luar. LLM provider tetap tersedia tapi opsional eksplisit.
- **Voice tidak bergantung AI berbayar.** Arah yang disepakati: TTS neural gratis di browser (Piper WASM, voice `id_ID`), synth formant lokal hanya fallback terakhir.

---

## Ringkasan Status Saat Ini

| Tahap | Status |
|---|---|
| 1–7 (Dashboard UI s.d. Scene Editor) | COMPLETE |
| 8 — Timeline & Animation | IN PROGRESS (tahap aktif resmi) |
| 9 — AI Generation | Dikerjakan lebih awal atas persetujuan owner; jalur AI plan + provider sudah ada dan sudah di-commit/push. Arah berikutnya: mode paste-ide tanpa LLM + voice Piper offline |
| 10 — Video Rendering & Export | NOT STARTED |

Catatan penting lintas sesi:

- Arsitektur local-first: metadata di Dexie/IndexedDB, file media (termasuk WAV voiceover) di OPFS.
- Key AI provider disimpan server-side di `.data/ai-providers.json` (git-ignored); browser hanya melihat versi ter-mask.
- Endpoint `/api/ai/*` belum punya auth/rate limit; aman di localhost, jangan deploy publik dulu.
- Perubahan AI generation multi-provider sudah di-commit dan di-push oleh owner.
- Fallback lokal AI masih template generik (sudah bilingual, Indonesia/Inggris). Rencana: parser paste-ide lokal agar LLM jadi opsional.
- Voiceover kini memakai engine neural Piper di browser (voice `id_ID-news_tts-medium`, MIT, ±63 MB diunduh sekali lalu cache OPFS); fallback: remote endpoint opsional → synth formant lokal. `NEXT_PUBLIC_AI_VOICE_ENDPOINT` tetap didukung sebagai tier tengah.
- Export MP4 dan integrasi n8n belum ada.

---

## Format Entri

```md
### [Tanggal] — [Judul singkat pekerjaan]

**Masalah:** apa yang dilaporkan user / ditemukan.

**Akar masalah / analisis:** diagnosis singkat.

**Perubahan:**
- file/atau modul yang diubah dan alasannya (satu baris per file).

**Perubahan database:** skema/migrasi Dexie jika ada; "tidak ada" jika tidak ada.

**Hasil verifikasi:**
- tsc / lint / build: status.
- Browser testing: apa yang diuji, hasilnya.
- Yang belum diuji: daftar eksplisit.

**Sisa masalah / langkah berikutnya:** daftar.
```

---

## Riwayat Kerja

### 13 Des 2026 — Perbaikan bug runtime Piper: MIME wasm streaming gagal

**Masalah:** Saat voiceover neural dipanggil, muncul runtime error `wasm streaming compile failed: TypeError: Failed to execute 'compile' on 'WebAssembly': Incorrect response MIME type. Expected 'application/wasm'.`

**Akar masalah:** provider fetch custom di `src/lib/ai/piper-tts.ts` mengubah **semua** file yang bukan `.json` menjadi blob URL tanpa `type`. Phonemizer emscripten memuat `piper_phonemize.wasm` melalui provider itu, dan `WebAssembly.instantiateStreaming` menolak blob tanpa MIME `application/wasm`. Blob URL tidak membawa header MIME server, jadi streaming compile selalu gagal di wasm lokal mana pun.

**Perubahan:**
- `src/lib/ai/piper-tts.ts`:
  - Aset runtime lokal (URL relatif `/piper-tts/...`) kini dikembalikan sebagai **URL aslinya**, bukan blob — dilayani Next dengan MIME wasm yang benar; tidak lagi di-cache ganda di OPFS.
  - Blob untuk file remote (model voice `.onnx`, dan wasm/data bila remote) kini dibuat dengan MIME eksplisit: `.wasm` → `application/wasm`, `.onnx`/`.data` → `application/octet-stream` (helper `blobTypeFor`), termasuk saat revive dari cache OPFS.
- Tidak ada perubahan lain; jalur engine/voiceover/Settings tetap.

**Perubahan database:** tidak ada.

**Hasil verifikasi:** `tsc --noEmit`, `lint`, `build`: semua lolos. **Uji ulang di browser oleh owner masih dibutuhkan**: generate voiceover neural (unduhan model pertama) harus kini lolos tahap kompilasi wasm; kalau masih error, kemungkinan berikutnya adalah path aset (`npm run assets:piper`) atau MIME `.wasm` di server dev — kabari saya beserta pesan console baru.



### 13 Des 2026 — Tahap B selesai: Voice neural Piper di browser (suara tidak robot)

**Masalah:** Voiceover masih memakai synth formant sehingga terdengar seperti robot. Owner meminta suara natural tanpa bergantung API berbayar, dan menyetujui eksekusi Tahap B penuh tanpa persetujuan bertahap.

**Akar masalah / analisis:** `NEXT_PUBLIC_AI_VOICE_ENDPOINT` tidak dikonfigurasi dan tidak ada engine TTS neural; satu-satunya jalur suara adalah synth formant buatan sendiri. Riset library: `@diffusionstudio/vits-web` 1.0.3 tidak memuat voice Indonesia sama sekali (union VoiceId dan mirror HF `diffusionstudio/piper-voices` tanpa folder `id/`) → diganti dengan `piper-tts-web` 1.1.2 yang memakai repo voice resmi `rhasspy/piper-voices` (memiliki `id_ID-news_tts-medium`, MIT, onnx 63.219.984 bytes) dan membundel phonemizer WASM sendiri.

**Perubahan:**
- `package.json`: dependency `piper-tts-web@^1.1.2` (menggantikan `@diffusionstudio/vits-web` yang dihapus); script baru `assets:piper`.
- `scripts/copy-piper-assets.mjs` (baru): menyalin wasm runtime (`dist/onnx`, `dist/piper`) dari node_modules ke `public/piper-tts/` supaya asset ±40 MB tidak masuk git; `.gitignore` mengecualikan `/public/piper-tts/`.
- `src/lib/ai/piper-tts.ts` (baru): wrapper engine Piper browser. Dynamic import `piper-tts-web` hanya saat voiceover diminta (bundle editor tidak terbebani); runtime ONNX diarahkan ke basePath `/piper-tts/onnx/` dan phonemizer ke `/piper-tts/piper/`; `numThreads` dipaksa 1 karena aplikasi tidak dilayani dengan header cross-origin isolation (SharedArrayBuffer tidak tersedia); provider fetch sendiri yang mengunduh model voice dari `rhasspy/piper-voices` dan menyimpan bytes + metadata di OPFS (`piper-voices/`) sehingga sesi berikutnya offline; fungsi pendukung `getPiperEngineStatus`, `synthesizePiperPreview`, `deletePiperVoiceCache`, `isPiperVoiceCached` untuk UI Settings; durasi audio dari decode metadata nyata (fallback `generated.duration`).
- `src/types/piper-tts-web.d.ts` (baru): deklarasi modul minimal (library tanpa tipe).
- `src/lib/ai/voiceover.ts`: `VoiceoverEngine` ditambah `"piper"`; urutan engine menjadi **Piper (browser) → remote endpoint opsional → synth formant fallback**; label `getAiVoiceEngineLabel` menjadi "Piper neural voice (free, offline)"; notice jujur menyebut engine yang dipakai dan alasan fallback.
- `src/components/dashboard/voice-engine-settings.tsx` (baru) + `src/app/dashboard/settings/page.tsx`: kartu "Voice engine" di Settings: status cache model, tombol Test voice (sinthesis preview Indonesia + player audio), tombol Remove model (hapus cache OPFS), tanpa menyentuh kartu provider LLM.

**Perubahan database:** tidak ada (WAV tetap ditulis ke OPFS `media/{projectId}/…`, metadata assets di Dexie).

**Hasil verifikasi:**
- `npx tsc --noEmit`: lolos (setelah perbaikan: deklarasi tipe modul, helper iterasi OPFS `FileSystemDirectoryHandle.keys()` yang tidak ada di lib.dom TS).
- `npm run lint`: lolos, 0 warning (setelah perapian 3 warning unused).
- `npm run build`: lolos (23 route; komponen Settings client + dynamic import piper ter-bundel dengan benar).
- `npm run assets:piper`: berhasil menyalin wasm ke `public/piper-tts/`.
- **Belum diuji di browser** (butuh owner): unduh model 63 MB pertama kali saat voiceover pertama, putar hasil neural di editor scene, fallback formant saat offline/model gagal, tombol Test voice / Remove model di Settings. Mesin Piper sendiri belum pernah dijalankan di browser pada sesi ini, jadi klaim kualitas suara menunggu uji owner.

**Sisa masalah / langkah berikutnya:**
1. Browser test owner: `/dashboard/create` → paste/prompt → voiceover aktif → dengar hasil neural (unduhan model pertama ±63 MB); Settings → Voice engine → Test voice.
2. Bila voice `id_ID-news_tts-medium` ternyata kurang bagus: opsi voice Piper Indonesia lain bisa ditambahkan sebagai konstanta voice di `piper-tts.ts` (wrapper sudah menerima `voiceId` custom).
3. Voice Inggris untuk naskah EN belum otomatis (saat ini satu voice Indonesia untuk semua narasi); bisa ditambah pemetaan bahasa→voice nanti.



### 13 Des 2026 — Tahap A selesai: Paste Composer (mode "Paste text", tanpa LLM)

**Masalah:** Aplikasi harus bisa menyusun scene otomatis dari ide/naskah yang ditempel user dari luar, tanpa memakai token LLM (arah hemat budget yang disepakati).

**Akar masalah / analisis:** jalur generate hanya punya mode prompt (remote bila ada key → fallback lokal template). Tidak ada jalur masuk untuk naskah panjang eksternal.

**Perubahan:**
- `src/lib/ai/paste-composer.ts` (baru): composer client-side murni. Membersihkan tag `[...]` dan label pembicara; split kalimat dengan penanganan singkatan (`Mr.`, `07.00`, `dll.`); grup kalimat → scene berurutan tanpa kalimat hilang/dobel; durasi scene dari bobot kata (port `timing.py`); judul scene dari kalimat pertama; elemen title/caption memakai `buildCaptionCuesFromTranscript` yang sudah ada; output `aiGeneratedPlanSchema.parse`.
- `src/lib/ai/ai-generation.ts`: ekspor `limitText`, `toSeconds`, palette menjadi `AI_SCENE_PALETTE` untuk dipakai composer; perilaku lain tidak berubah.
- `src/components/dashboard/ai-generation-form.tsx`: toggle input **Prompt / Paste text**; textarea paste (maks 8000 karakter); scene count & durasi punya mode **Auto** (dari teks) atau manual override; tombol generate memanggil composer lokal tanpa fetch ke `/api/ai/plan`; badge hasil "Composed from pasted text"; tombol generate disable bila teks < 40 karakter.
- `PLAN-PASTE-VOICE.md`: status Tahap A diubah menjadi selesai-implementasi, menunggu verifikasi browser owner.

**Perubahan database:** tidak ada (schema Zod plan, tabel Dexie, jalur apply tidak disentuh).

**Hasil verifikasi:**
- `npx tsc --noEmit`: lolos. `npm run lint`: lolos. `npm run build`: lolos (23 route, tanpa error).
- Uji logika nyata via runner TS sementara (`tsx`, dipasang `--no-save`, file uji sudah dihapus):
  - Naskah banjir Indonesia 9 kalimat → 5 scene; gabungan narasi scene = teks bersih persis (501 = 501 karakter, tanpa kalimat hilang/dobel); tag `[excited]` dan label `A:`/`B:` hilang; singkatan `07.00` dan `Mr.` tetap utuh.
  - Durasi otomatis wajar: 5,9–11 detik/scene (bug awal 45–53 detik karena salah skala bobot→waktu telah diperbaiki: konversi bobot pakai 13 unit bobot/detik ≈ 2,6 kata/detik).
  - Naskah Inggris → judul/summary Inggris, scene otomatis 2.
  - Override manual (`sceneCount 2`, `durasi 8s`) dihormati: 2 scene × 8 detik.
  - Teks terlalu pendek ditolak dengan pesan jelas.
- **Belum diuji di browser** (toggle UI, apply penuh dari paste mode, voiceover dari narasi paste). Jalur apply sudah teruji putaran sebelumnya dengan plan schema sama, tapi alur paste → apply belum diulang lewat UI.

**Sisa masalah / langkah berikutnya:**
1. Owner menjalankan browser test: `/dashboard/create` → mode **Paste text** → tempel naskah → Generate → Apply (buat project + voiceover opsional) → pastikan scene terbuka di editor.
2. Tahap B (voice Piper neural WASM) menunggu persetujuan setelah browser test Tahap A.



### 13 Des 2026 — Penilaian folder `skill/` (4 zip) terhadap roadmap

**Masalah:** Owner menanyakan apakah skill yang dimiliki (folder `skill/`) akan membantu project.

**Akar masalah / analisis:**
- Isi `skill/`: empat pipeline produksi film animasi lengkap untuk agent eksternal — `rid-animations` & `stikman-cerita` (Python + Pillow + ffmpeg, gaya kartun 2D/stikman), `3d-stickman` & `robmotion-by-ridwan-tamami` (Remotion + three.js, stickman 3D / avatar balok). Semua menghasilkan MP4 jadi dari VO + naskah dengan QC still, timing kata, musik/SFX sintesis, QA otomatis.
- **Tidak bisa dipakai sebagai runtime aplikasi** karena berbasis Python/Node CLI + ffmpeg, bertentangan dengan local-first browser MotionFlow. Nilainya ada pada logika dan format yang sudah terbukti, yang portabel ke TypeScript kita.

**Perubahan:** tidak ada perubahan kode; ekstraksi sementara ke `.tmp-skill` untuk inspeksi sudah dihapus.

**Perubahan database:** tidak ada.

**Hasil verifikasi:** pembacaan SKILL.md keempat skill + file kunci (`timing.py` dua versi, `captions.ts`, `transcribe.py`, `audio.py`, referensi naskah dua skill). Belum ada port kode.

**Sisa masalah / langkah berikutnya:**
- Bagian bernilai untuk diport bertahap:
  1. Paste-composer (pekerjaan aktif): aturan pemecah naskah → adegan dari referensi rid/stikman (satu adegan per ide; narasi = potongan naskah persis berurutan; buang tag `[excited]`/`[pause]`) + estimasi durasi dari bobot kata (~2,6 kata/detik) ala `timing.py`.
  2. Caption Studio (Stage 9.1): port `captions.ts` robmotion (engine `wordAt(t)`, merge potongan `-`, map koreksi `fix`) + estimasi waktu kata ala `kata_waktu` (`timing.py` stikman) + dukungan impor `words.json` format faster-whisper (`{w,s,e}`) untuk timing presisi opsional.
  3. Voiceover/musik (masa depan): pola synth musik + SFX + ducking −16 LUFS dari `audio.py` rid-animations dapat diport ke Web Audio (gratis, tanpa API).
  4. Stage 10 nanti: standar QC (stills sheet per shot, QA frame hitam/pop/loudness) sebagai daftar verifikasi render browser.
- Konfirmasi owner masih dibutuhkan: kepemilikan/lisensi kode skill (`rid-animations`, `robmotion`, `stikman-cerita`) — jika milik owner, port logika/kode bebas; jika bukan, hanya port konsep/algoritma.
  - **Terjawab sesi ini:** owner menyatakan skill diperoleh gratis dari sumber resmi dan boleh dipakai. Port logika/kode diperbolehkan.

### 13 Des 2026 — Plan implementasi paste-composer + voice Piper

**Masalah:** Owner meminta plan implementasi sebelum koding, untuk dua arah hemat budget yang sudah disepakati (paste-ide tanpa LLM; voice neural gratis offline).

**Akar masalah / analisis:**
- Inspeksi jalur yang akan disentuh: schema plan (`ai-generation.ts`: `aiGeneratedPlanSchema`, `createLocalAiPlan`, `generateAiPlan`, deteksi bahasa, caption cues), form generate (`ai-generation-form.tsx`: state prompt/tone/sceneCount/durasi/captions/voiceover, mode scene/project/new-project), view create (`ai-create-view.tsx`), jalur apply (`apply-ai-plan.ts`: `applyAiPlanToProject`, `createAiProject`, voiceover ke OPFS + transaksi Dexie).
- Kesimpulan: paste-composer bisa jadi modul client murni yang menghasilkan plan tervalidasi schema sama; UI hanya perlu toggle mode input; apply path & DB tidak perlu diubah.

**Perubahan:** belum ada perubahan kode. Dokumen plan baru dibuat: `PLAN-PASTE-VOICE.md` (Tahap A paste-composer, Tahap B voice Piper neural WASM, urutan eksekusi & rencana verifikasi).

**Perubahan database:** tidak ada (direncanakan pun tidak ada).

**Hasil verifikasi:** peninjauan kode statis jalur generate→apply selesai; plan ditulis berdasarkan implementasi nyata, bukan asumsi.

**Sisa masalah / langkah berikutnya:** implementasi Tahap A sesuai plan, lalu review bersama owner sebelum Tahap B.




### 13 Des 2026 — Analisis voiceover robotik & evaluasi NaturalVoices

**Masalah:** Voiceover hasil generate berbunyi sangat robotik / tidak natural. Owner menyarankan memakai https://github.com/3loi/NaturalVoices agar suara lebih natural. (Sesi ini juga mengonfirmasi perubahan AI generation sebelumnya sudah di-commit dan di-push.)

**Akar masalah / analisis:**
- Jalur voiceover saat ini (`src/lib/ai/voiceover.ts`): `NEXT_PUBLIC_AI_VOICE_ENDPOINT` belum dikonfigurasi, sehingga semua voice jatuh ke synth formant lokal (sawtooth + 3 filter formant, 22.050 Hz) yang memang hanya placeholder deterministik, bukan TTS neural.
- **NaturalVoices (3loi) bukan engine TTS.** Repo itu adalah dataset riset voice conversion (audio podcast MSP-PODCAST ±puluhan GB per batch, plus pipeline label Python: Faster-Whisper, PyAnnote, emosi/gender/umur/SNR). Tidak ada model inferensi text-to-speech yang bisa dipanggil; memakainya berarti melatih model sendiri dengan GPU. Tidak feasible untuk MotionFlow AI.
- Opsi suara natural yang realistis sudah dipetakan (lihat pembahasan sesi ini): TTS neural server-side (Gemini TTS / OpenAI TTS / ElevenLabs multilingual), Piper TTS localhost via `NEXT_PUBLIC_AI_VOICE_ENDPOINT` yang sudah ada (voice `id_ID` resmi), Kokoro di browser (tanpa voice Indonesia), dan Web Speech API (tidak bisa direkam jadi file asset).

**Perubahan:** tidak ada perubahan kode pada sesi ini; analisis dan pemetaan opsi saja.

**Perubahan database:** tidak ada.

**Hasil verifikasi:** tidak ada perubahan kode; sumber eksternal (repo NaturalVoices, opsi Piper WASM browser) diverifikasi lewat fetch/search web.

**Sisa masalah / langkah berikutnya:** keputusan arah hemat-budget dari owner (lihat bagian "Keputusan arah" di atas) menunggu persetujuan implementasi untuk: (1) mode "Tempel ide → auto-compose" tanpa LLM, (2) voice Piper neural WASM di browser sebagai engine utama.

### 13 Des 2026 — Persiapan laporan kerja berkelanjutan

**Masalah:** belum ada satu file laporan yang merangkum seluruh pekerjaan lintas sesi; hanya ada `LAPORAN-AI-GENERATION.md` untuk satu putaran kerja AI generation.

**Akar masalah / analisis:** laporan sebelumnya bersifat sekali-jalan per fitur, tidak ada tempat untuk mencatat masalah baru yang akan dibahas sesi berikutnya.

**Perubahan:**
- Membuat `LAPORAN-KERJA.md` (file ini) sebagai laporan utama lintas sesi.
- Membaca `AGENTS.md`, `LAPORAN-AI-GENERATION.md`, dan `ROADMAP.md` sebagai baseline konteks.

**Perubahan database:** tidak ada.

**Hasil verifikasi:** tidak ada perubahan kode pada sesi ini; hanya penambahan dokumen.

**Sisa masalah / langkah berikutnya:** menunggu daftar masalah dari project owner untuk dikerjakan pada sesi berikutnya.

---

### 13 Des 2026 — (dari LAPORAN-AI-GENERATION.md) AI generation multi-provider

Ringkasan; detail lengkap ada di `LAPORAN-AI-GENERATION.md`.

- Prompt Indonesia (kasus banjir kampung) kini menghasilkan scene Indonesia yang relevan, bukan template campur bahasa.
- Dibangun `/api/ai/plan` (status + generate, Zod di kedua arah), `/api/ai/providers`, `/api/ai/providers/active`, `/api/ai/providers/test`.
- `src/lib/ai/llm-plan.ts`: OpenRouter + Gemini + DeepSeek, rotasi key otomatis, rantai fallback provider, thinking dimatikan untuk Gemini agar cepat.
- `src/lib/ai/provider-store.ts`: key server-side di `.data/ai-providers.json`, maks 6 key per provider, dedupe, prioritas OpenRouter → Gemini → DeepSeek.
- `src/components/dashboard/ai-provider-settings.tsx`: kartu provider di Settings (status, model, key, test, hapus).
- Fallback lokal bilingual menggantikan template lama yang Inggris-saja.
- Voiceover WAV tetap ke OPFS + metadata Dexie.
- Verifikasi: tsc/lint/build lolos; browser testing untuk generate, settings, ganti provider, rotasi key; apply penuh diuji dengan plan mock.
- Sisa: endpoint tanpa auth, apply plan multi-provider belum diulang lewat UI, fallback generik, voice robotik.
