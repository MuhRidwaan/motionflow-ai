# Laporan Kerja — MotionFlow AI

File ini adalah catatan kerja berkelanjutan (living document).
Setiap sesi pekerjaan menambahkan entri baru di bagian paling atas
(terbaru di atas), memakai format entri yang sama.

Tanggal terakhir diperbarui: 18 Des 2026

Keputusan arah (hasil diskusi owner, 13 Des 2026):
- **Hemat token & budget diutamakan.** API LLM tidak wajib; aplikasi harus tetap bisa menyusun scene otomatis dari ide/naskah yang ditempel (paste) dari luar. LLM provider tetap tersedia tapi opsional eksplisit.
- **Voice tidak bergantung AI berbayar.** Arah yang disepakati: TTS neural gratis di browser (Piper WASM, voice `id_ID`), synth formant lokal hanya fallback terakhir.

---

## Ringkasan Status Saat Ini

| Tahap | Status |
|---|---|
| 1–7 (Dashboard UI s.d. Scene Editor) | COMPLETE |
| 8 — Timeline & Animation | IN PROGRESS (tahap aktif resmi; background scene, gerakan kamera, dan preset animasi baru sudah ditambahkan) |
| 9 — AI Generation | Dikerjakan lebih awal atas persetujuan owner; AI plan multi-provider, paste composer (tanpa LLM), voice Piper, dan variasi background/kamera/animasi karakter sudah ada |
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

### 18 Des 2026 — Durasi scene AI otomatis mengikuti narasi (tidak terpotong)

**Masalah:** Scene hasil generate AI memakai durasi tetap 5 detik. Narasi, caption, dan voiceover yang lebih panjang jadi terpotong atau dipercepat; di mode scene, AI Draft juga tidak bisa memperpanjang durasi scene yang sudah ada. Owner meminta durasi scene baru otomatis saja agar tidak kepotong.

**Akar masalah / analisis:**
- `sceneDurationSeconds` diwajibkan dengan default 5 detik di request AI; engine lokal membuang baris narasi lewat `selectNarrationLines` bila tidak muat, dan caption dipaksa masuk ke jendela 5 detik.
- Composer paste menghitung durasi dari perkiraan bicara tetapi jendela narasi dimulai setelah intro judul, sehingga sisa waktu bicara lebih pendek dari estimasi.
- Durasi audio natural Piper tidak dipakai saat apply; elemen audio di-clamp ke akhir scene sehingga suara terpotong bila lebih panjang dari jendela narasi.
- Mode scene hanya menulis elemen tanpa memperbarui `durationSeconds` scene.

**Perubahan:**
- `src/lib/ai/scene-duration.ts` (baru): helper murni `estimateSpeechWeight`, `estimateSpeechSeconds`, `resolveAutoSceneTiming` (intro judul 0.8–2 dtk + jeda 0.1 dtk + estimasi bicara + ekor 0.4 dtk, minimal 3 dtk, dibulatkan 0.1 dtk), dan `resolveFixedSceneTiming` untuk durasi manual.
- `src/lib/ai/ai-generation.ts`: `sceneDurationSeconds` jadi opsional (tidak ada lagi default 5 dtk); engine lokal memakai durasi otomatis dan mempertahankan semua baris narasi bila durasi tidak ditentukan; helper baru `fitAiSceneToVoiceover` memperpanjang scene, jendela narasi, dan caption/subtitle secara proporsional bila audio hasil TTS lebih panjang dari rencana.
- `src/lib/ai/paste-composer.ts`: memakai helper timing bersama untuk mode auto dan manual; caption/subtitle selalu berada di dalam jendela narasi.
- `src/lib/ai/llm-plan.ts`: prompt & aturan sistem meminta durasi per scene otomatis bila tidak ditentukan; normalisasi output LLM menghitung ulang durasi dari durasi model, akhir elemen terjauh, dan estimasi bicara, lalu menskalakan waktu elemen/narasi agar tidak terpotong. Mode durasi manual tetap seperti sebelumnya.
- `src/lib/ai/apply-ai-plan.ts`: setelah sintesis voiceover, scene di-fit ke durasi audio aktual sebelum elemen & audio dibuat.
- `src/components/dashboard/scene-editor.tsx`: `handleApplyAiScene` memakai durasi target `max(durasi scene sekarang, durasi hasil generate)`, mem-fit ke voiceover, lalu memperpanjang `durationSeconds` lewat `commitChange` (jadi perubahan undoable dan ikut tersimpan saat Save).
- `src/components/dashboard/ai-generation-form.tsx`: mode prompt/paste default ke "Auto · fit narration" (bisa diklik untuk kembali ke input durasi manual); mode scene menampilkan info "Auto · fits narration (current clip Xs, extends if longer)" dan tidak mengirim durasi tetap.
- `tests/ai-duration.test.mjs` (baru): 5 test untuk helper timing auto/fixed.

**Perubahan database:** tidak ada migrasi/skema baru. Field `durationSeconds` yang sudah ada kini diisi hasil durasi otomatis dan bisa diperpanjang saat apply AI Draft.

**Hasil verifikasi:**
- `npx tsc --noEmit`: lolos.
- `npm run lint`: lolos, 0 error, 0 warning.
- `npm run build`: lolos (23 route).
- `node --test tests/ai-duration.test.mjs tests/characters.test.mjs tests/editor-history.test.mjs`: 18/18 lulus.
- Browser testing (localhost:3000):
  - Mode prompt "Create with AI" (provider Gemini aktif): form default menampilkan tombol "Auto · fit narration"; plan preview menghasilkan 3 scene berdurasi 9.7s / 10.3s / 10.8s dengan seluruh caption & jendela narasi muat (tidak ada baris terpotong).
  - "Create project & open" dengan voiceover Piper aktif: project uji tersimpan dengan durasi scene 9.7 / 10.3 / 10.8 dtk; durasi audio aktual 5.78 / 6.29 / 6.20 dtk seluruhnya berada di dalam jendela audio elemen (end 8.73 / 9.48 / 10.15 dtk), caption dan latar preset/kamera ikut tersimpan.
  - Mode Paste text: 5 scene otomatis dengan durasi bervariasi 14.4 / 11.4 / 9.3 / 8.4 / 8.6 dtk; judul, caption, dan jendela voiceover muat penuh tanpa layanan AI. Setelah beralih ke durasi manual 5 dtk lalu Regenerate, semua scene kembali 5 dtk (kompatibilitas mode lama).
  - Mode scene "AI Draft" di editor (scene 9.7 dtk): draft 15 dtk diterapkan → durasi editor naik ke 15 dtk, status "Unsaved changes", 9 layer; satu kali Undo mengembalikan durasi 9.7 dtk dan 5 layer; Redo lalu "Save changes" menyimpan durasi 15 dtk dan 9 elemen ke Dexie. (Catatan: panggilan Gemini kedua timeout lalu otomatis memakai engine lokal; fallback lokal tetap menghasilkan durasi otomatis 15 dtk dengan benar.)
  - Project uji sudah dihapus kembali via UI; data Dexie project uji (scene/element/asset) bersih 0, project `testing` tetap 3 scene dan project `barang bekas` tidak berubah.
  - Tidak ada error console di halaman.
- **Belum diuji:** perpanjangan otomatis `fitAiSceneToVoiceover` oleh audio TTS yang lebih panjang dari jendela narasi belum terpicu di browser (durasi Piper lebih cepat dari estimasi teks); belum ada unit test langsung untuk `fitAiSceneToVoiceover`, normalisasi LLM, dan composer paste. Uji apply dengan voiceover di mode scene juga belum diulang.

**Sisa masalah / langkah berikutnya:**
1. Tambah unit test untuk `fitAiSceneToVoiceover` dan normalisasi durasi output LLM (perlu pemisahan helper murni dari modul yang memakai alias `@/`).
2. Uji ulang voiceover di mode scene dan kasus teks yang sangat panjang hingga mendekati batas `MAX_SCENE_DURATION`.
3. Lanjutkan penutupan Tahap 8 (sinkronisasi caption/audio) dan rencana Tahap 10.

### 18 Des 2026 — Background scene, gerakan kamera, preset animasi, dan variasi AI (Tahap 8/9)

**Masalah:** Video hasil generate terasa kosong karena hanya memakai warna polos dan elemen statis. Owner meminta latar yang nyata, karakter yang bisa zoom in/out dan bergerak seperti animasi umum, serta gerakan kamera.

**Akar masalah / analisis:**
- Scene hanya menyimpan `backgroundColor` solid; belum ada dukungan background preset, gambar, overlay, maupun gerakan kamera.
- Preset animasi lama hanya berisi animasi masuk/keluar singkat (`pop-bounce`, `slide-*`, `zoom-in`, `fade`); belum ada gerakan kontinu sepanjang klip (zoom pulse, pan, float).
- Jalur AI (LLM, fallback lokal, paste composer) belum memilih background, kamera, atau animasi karakter.

**Perubahan:**
- `src/lib/database/types.ts`: tipe `SceneBackgroundMode`, `SceneBackgroundPresetId`, `SceneCameraMotion`; field opsional baru di `Scene` (`backgroundMode`, `backgroundPresetId`, `backgroundAssetId`, `backgroundOverlay`, `cameraMotion`).
- `src/lib/scene-backgrounds.ts` (baru): 13 preset latar (gradient, pattern, ilustrasi SVG: Midnight, Aurora, Sunset, Ocean, Forest, Twilight, Candy, Blueprint grid, Dotted stage, Warm waves, Night city, Classroom, Outer space), daftar mode & kamera, helper resolusi/deskripsi/style preview, dan `evaluateCameraAtTime` (matematika murni untuk zoom in/out, pan kiri/kanan, Ken Burns).
- `src/components/dashboard/scene-background.tsx` (baru): renderer latar (solid/preset/gambar dari OPFS via `useAssetPreviewUrl` + lapisan overlay gelap).
- `src/components/dashboard/scene-editor-canvas.tsx`: memasang `SceneBackground` dan pembungkus transform kamera (`data-canvas-camera`) yang menggerakkan seluruh frame; klik area kosong tetap men-deselect elemen.
- `src/components/dashboard/scene-element-properties.tsx`: `SceneCanvasSettings` diperluas — pilihan mode Solid/Preset/Image, grid 13 preset, pemilih gambar dari Media Library project, slider overlay 0–85%, dan dropdown kamera scene.
- `src/components/dashboard/scene-editor.tsx`: state dokumen editor menyimpan field background/kamera (undo/redo), validasi gambar lewat `verifyImageAssetAvailable`, save/persist ke Dexie, apply AI Draft ikut mengubah background/kamera/animasi, dan preview project meneruskan field baru.
- `src/lib/animation.ts`: preset baru `zoom-out`, `zoom-in-out` (zoom pulse), `pan-left`, `pan-right`, `float`; keyframe kontinu mengisi seluruh durasi klip; ekspor `ANIMATION_PRESET_IDS` + `isAnimationPresetId`.
- `src/lib/editor-history.ts`: `EditorDocument` ditambah field background/kamera opsional.
- `src/lib/database/db.ts`: Dexie versi 5 — backfill scene lama (`backgroundMode: "solid"`, `backgroundOverlay: 0.35`, `cameraMotion: "none"`).
- `src/lib/database/scene-service.ts` & `scene-element-service.ts`: scene baru dapat default; `saveSceneEditor` memvalidasi & menyimpan mode/preset/asset/overlay/kamera (asset gambar divalidasi di luar transaksi Dexie, lalu dicek ulang di dalam transaksi; hanya ID aset yang disimpan, file tetap di OPFS).
- `src/lib/ai/ai-generation.ts`: schema AI menerima `character.animation`, `backgroundPresetId`, `backgroundOverlay`, `cameraMotion`; palette memetakan warna ke preset gelap; helper `resolveAiCameraMotionForScene`; karakter AI otomatis mendapat animasi sesuai tone; kontras teks memakai `baseColor` preset.
- `src/lib/ai/llm-plan.ts`: prompt & normalisasi output LLM untuk field background/kamera/animasi karakter.
- `src/lib/ai/apply-ai-plan.ts` & `paste-composer.ts`: scene hasil AI/paste mendapat preset latar, overlay, kamera, dan animasi karakter; apply menyimpan field baru ke Dexie.
- `src/components/dashboard/scene-list.tsx`: swatch & label latar (nama preset / "Image background" / hex) di daftar scene.
- `src/components/dashboard/scene-project-preview.tsx`: meneruskan field background & kamera ke kanvas preview.

**Perubahan database:** Dexie naik ke versi 5 (tanpa tabel/index baru). Field opsional baru di `scenes`; migrasi mengisi default untuk scene lama tanpa menghapus data. Gambar background hanya disimpan sebagai `backgroundAssetId`; file tetap di OPFS.

**Hasil verifikasi:**
- `npx tsc --noEmit`: lolos.
- `npm run lint`: lolos, 0 error, 0 warning.
- `npm run build`: lolos (23 route).
- `node --test tests/characters.test.mjs tests/editor-history.test.mjs`: 13/13 lulus.
- Browser testing (localhost:3000):
  - Scene lama project `testing` terbuka normal (mode Solid, kamera None, tanpa error console).
  - Mode Preset menampilkan 13 preset; memilih Night city mengubah latar kanvas.
  - Kamera Ken Burns: transform frame berubah selama playback (`translate(1.5%,-1%) scale(1.06)` di awal → `translate(-0.23%,0.15%) scale(1.129)` di ±3,58 dtk).
  - Preset Float pada karakter membuat 6 keyframe (0.00–6.50 dtk); opsi Zoom out, Zoom pulse, Pan left, Pan right, Float tersedia.
  - Mode Image: upload gambar uji ke OPFS, gambar tampil (blob URL, 800 px), overlay diubah 35% → 60%, disimpan, reload tetap tersimpan (mode image, gambar, overlay 60%, kamera pan-right).
  - Preview project menampilkan gambar latar + transform kamera.
  - AI Draft (mode Paste text, tone cinematic): apply menghasilkan preset Midnight, kamera Ken Burns, karakter dengan keyframe baru; satu kali Undo mengembalikan kondisi semula.
  - Daftar scene menampilkan label "Outer space" + swatch bergambar.
  - Project uji sudah dihapus kembali; project `testing` tidak berubah (perubahan uji di-undo sebelum disimpan).
- **Belum diuji:** kasus gambar background dihapus dari Media Library, tampilan rasio 9:16 & 1:1 untuk background/kamera, dan performa editor dengan banyak elemen + kamera aktif. Belum ada unit test khusus untuk `scene-backgrounds.ts`.

**Commit:** `689eb75` — `feat: scene backgrounds, camera motion, animation presets, and AI drafts` (sudah di-push ke `origin/main`).

**Sisa masalah / langkah berikutnya:**
1. Tambah unit test untuk `evaluateCameraAtTime`, resolusi preset/overlay, dan preset animasi baru.
2. Uji kasus tepi: asset gambar dihapus, rasio 9:16 & 1:1, performa banyak elemen.
3. Tutup Tahap 8 (UI easing per keyframe, aksi keyframe, sinkronisasi caption/audio).
4. Lanjut Tahap 9 (regenerate per scene, AI image background) lalu siapkan keputusan arsitektur render untuk Tahap 10.

### 18 Des 2026 — Karakter: 24 cast stickman & RobMotion blocky + filter/pencarian

**Masalah:** Pilihan karakter masih terbatas dan belum ada cara cepat mencari karakter di daftar yang banyak.

**Perubahan:**
- `src/lib/characters.ts` (baru): definisi 24 karakter — 13 gaya stickman (Raka, Nadia, Ridwan, Bimo, Dimas, Sari, Tika, Ayah, Ibu, Pak Guru, Bu Guru, Kakek, Adik) dan 11 gaya blocky ala RobMotion (Fatih, Fatih Kecil, Fatih Tua, Bayi, Murad, Ulama, Vizier, Janissary, Janissary 2, Pelaut, Pengawal), lengkap dengan pose, ekspresi, facing, efek, dan validasi.
- `src/components/dashboard/canvas-character.tsx` & `canvas-blocky-character.tsx` (baru): renderer SVG karakter stickman dan blocky beserta animasi gerak/ekspresi.
- `src/components/dashboard/character-effects.tsx` (baru): efek visual karakter (bohlam, tanda seru, hati, kilau, dll.).
- `src/components/dashboard/characters-view.tsx` (baru) + `src/app/dashboard/characters/page.tsx`: halaman galeri karakter dengan filter/pencarian.
- `src/components/dashboard/scene-element-properties.tsx` & `scene-editor-canvas.tsx`: pilihan karakter di editor memakai katalog baru.
- `src/lib/ai/ai-generation.ts` & `src/lib/ai/llm-plan.ts`: schema, prompt, dan fallback AI memakai 24 karakter tersebut.
- `tests/characters.test.mjs` (baru): test kelengkapan cast, validasi pose/ekspresi/facing/efek, dan determinisme animasi.

**Perubahan database:** tipe `CharacterId` diperluas; tidak ada migrasi Dexie.

**Hasil verifikasi:** `npx tsc --noEmit`, `npm run lint`, `npm run build` lolos; `node --test tests/characters.test.mjs` lulus. Verifikasi browser ulang untuk galeri/pemilihan karakter tidak diulang pada sesi laporan ini (sebelumnya halaman `/dashboard/characters` sudah dibuka di browser).

**Sisa masalah / langkah berikutnya:** tidak ada yang kritis; karakter Inggris untuk naskah Inggris masih memakai voice Indonesia (lihat catatan voice).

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
