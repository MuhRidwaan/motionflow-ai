# Plan — Mode "Tempel Ide" (Paste Composer) + Voice Natural Hemat Budget

Tanggal: 13 Des 2026 · Status Tahap A: **SELESAI DIIMPLEMENTASI** (tsc/lint/build lolos; uji logika composer lolos; browser test oleh owner menunggu) · Status Tahap B: **SELESAI DIIMPLEMENTASI** (tsc/lint/build lolos; uji browser suara neural oleh owner menunggu)

Prinsip: hemat token LLM dan tanpa biaya API. Local-first tetap dipertahankan
(Dexie untuk metadata, OPFS untuk file). Skill folder `skill/` boleh dipakai
bebas (sumber resmi owner) sebagai referensi logika.

---

## Tahap A — Paste Composer (konten dari teks tempel, tanpa LLM)

### Tujuan

User bisa menempelkan ide/naskah/artikel panjang dari luar, lalu aplikasi
menyusunnya otomatis menjadi plan scene yang valid dan bisa di-apply seperti
hasil AI. Jalur LLM tidak dipanggil sama sekali di mode ini.

### Aturan yang diport dari skill (sudah terbukti di pipeline film)

Dari referensi naskah rid-animations & stikman-cerita:

1. Naskah dipecah per ide/kalimat → satu scene per ide (durasi wajar 2–8 detik).
2. `narasi` tiap scene = potongan teks naskah **persis, urut, tanpa ada
   kalimat hilang atau dobel** (aturan zero-prompt kedua skill).
3. Tag non-teks seperti `[excited]`, `[short pause]`, `[laughter]` dibuang
   otomatis sebelum pemecahan.
4. Kalau ada label pembicara (`A:`, `B:`, `Nama:`), label dibuang; konten tetap
   masuk narasi berurutan.

Dari `timing.py` (kedua versi):

5. Estimasi durasi bicara dari bobot kata:
   `bobot = panjang kata + 1 + (3 bila diakhiri , ; : ) + (6 bila diakhiri . ? !)`
   dengan laju acuan ±2,6 kata/detik → durasi scene minimal 3 detik.
6. Durasi scene = dari bobot narasinya sendiri (bukan dipaksa rata), lalu
   di-clamp ke batas schema (`0.5 .. MAX_SCENE_DURATION`).
7. Judul scene = kalimat pertama scene yang dipangkas ≤ 120 karakter (tanpa
   mengulang seluruh naskah).

### Desain teknis

File baru: `src/lib/ai/paste-composer.ts` (client-safe, murni TypeScript,
tanpa dependency baru):

- `composePlanFromPastedText(input): AiGeneratedPlan`
- Input: `{ text, sceneCount?, sceneDurationSeconds?, includeCaptions,
  includeVoiceover, tone? }`.
- Langkah:
  1. Normalisasi whitespace + buang tag `[...]` + buang label pembicara.
  2. Deteksi bahasa memakai `detectNarrativeLanguage` yang sudah ada
     (Indonesia menang seri/unknown).
  3. Pecah teks jadi kalimat (pemisah `.` `?` `!` + newline paragraf; perlaku
     khusus singkatan umum ID/EN seperti `dkk.`, `dll.`, `dsb.`, `Mr.`, `dll`
     agar tidak terpotong salah).
  4. Grup kalimat → jumlah scene sesuai `sceneCount` (default: dihitung otomatis
     dari total durasi teks, di-clamp 1..`AI_GENERATION_MAX_SCENES`).
  5. Durasi tiap scene dihitung dari bobot kata grup (aturan 5–6), opsi manual
     `sceneDurationSeconds` tetap dipakai bila user mengisi (untuk konsistensi
     dengan form yang ada).
  6. Bangun elemen memakai helper yang sudah ada di `ai-generation.ts`
     (`buildCaptionCuesFromTranscript`, palette, `limitText`, pola window
     title/narration seperti `createLocalAiPlan`) — tidak menduplikasi logika
     caption timing.
  7. Narasi scene = potongan naskah persis (aturan 2), dipangkas batas schema
     (600 karakter, `limitText`).
  8. Return plan yang sudah lewat `aiGeneratedPlanSchema.parse` (jalur apply
     yang ada sudah memvalidasi ulang — tetap dipertahankan).
- Schema Zod **tidak berubah**; tabel Dexie **tidak berubah**; jalur
  `applyAiPlanToProject`/`createAiProject` **tidak disentuh**.

Perubahan UI: `src/components/dashboard/ai-generation-form.tsx`:

- Tambah toggle mode input: **Prompt** (perilaku sekarang) vs **Tempel
  naskah/ide** (paste mode).
- Paste mode: textarea besar (rows lebih tinggi, maxLength ±8000 karakter),
  tombol generate memanggil `composePlanFromPastedText` langsung di client —
  **tanpa fetch ke `/api/ai/plan`**, tanpa probe status engine wajib.
- Scene count & durasi di paste mode: default "auto" (dihitung dari teks),
  tetap bisa dioverride manual.
- Label engine hasil: `Composed locally from pasted text` (bukan "Local
  fallback"), badge terpisah supaya user tidak mengira ini LLM.
- Mode prompt tetap seperti sekarang (remote bila terkonfigurasi → fallback
  lokal).

Perubahan kecil: `src/lib/ai/ai-generation.ts` — hanya ekspor helper yang
diperlukan paste-composer bila belum diekspor (`limitText`, palette, deteksi
bahasa sudah ekspor sebagian). Tidak ada refactor besar.

### Non-goal Tahap A

- Tidak menambah tombol "perbaiki dengan AI" (opsi nanti bila diminta).
- Tidak mengubah halaman Settings/provider.
- Tidak menyentuh roadmap resmi lain (Stage 8 tetap tahap aktif resmi).

### Verifikasi Tahap A

- `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- Uji unit manual via browser (dijalankan owner/agent bersama):
  1. Tempel naskah Indonesia multi-paragraf → plan scene berurutan, narasi
     persis, tanpa kalimat hilang.
  2. Tempel naskah berlabel pembicara + tag `[pause]` → label/tag hilang,
     isi utuh.
  3. Tempel naskah Inggris → bahasa caption/judul ikut Inggris.
  4. Scene count "auto" vs override manual → durasi masuk akal (±2,6 kata/dtk).
  5. Apply → project baru dengan scene/elemen/voiceover; data pengguna lama
     tidak berubah.
- Catat hasil di `LAPORAN-KERJA.md`.

---

## Tahap B — Voice natural gratis (Piper TTS neural di browser)

### Tujuan

Voiceover berbunyi neural, gratis, offline, tanpa key, tetap disimpan sebagai
WAV di OPFS (schema tidak berubah).

### Desain teknis

1. Engine TTS neural Piper (voice Indonesia `id_ID`, model ONNX ±60 MB, lisensi
   MIT) berjalan di browser lewat ONNX Runtime Web/WASM (paket loader paling
   minim yang tersedia; hindari dependency tambahan lain).
2. Unduh model sekali saat fitur voiceover dipakai; simpan model di cache
   browser/OPFS khusus (`media/voices/...`) supaya session berikutnya tidak
   unduh ulang; UI Settings menampilkan status unduhan + tombol hapus cache.
3. Urutan engine voice di `src/lib/ai/voiceover.ts`:
   **Piper (browser) → remote endpoint (bila dikonfigurasi) → synth formant
   lokal (fallback terakhir)**. `generateVoiceoverClip` tetap satu pintu;
   tipe `VoiceoverEngine` ditambah nilai `"piper"`; notice jujur menyebut
   engine yang dipakai.
4. Durasi clip dari durasi audio hasil Piper nyata (decode WAV/PCM di browser),
   bukan estimasi; window narration tetap dari plan.
5. Label engine (`getAiVoiceEngineLabel`) menyesuaikan: `Piper neural voice
   (offline)` dsb.
6. Fallback formant dipertahankan apa adanya (sudah cukup sebagai jaring
   pengaman offline tanpa model).

### Risiko & mitigasi

- Ukuran WASM/model besar → unduh lazy + progress + cache; tidak membebani
  first-load aplikasi.
- Kompatibilitas browser (WASM threads) → cek fitur saat runtime; gagal →
  fallback formant, notice jelas.
- Kualitas voice `id_ID` Piper → diuji langsung; bila ternyata buruk, opsi
  berikutnya: voice Piper `id_ID` varian lain / mesin alternatif gratis;
  keputusan dicatat di laporan.

### Verifikasi Tahap B

- `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- Browser: generate voiceover dengan Piper → file WAV tersimpan di OPFS,
  metadata `assets` benar, durasi sesuai audio; putar hasil di editor scene.
- Mode offline/no-model → jatuh ke synth formant dengan notice benar.
- Tidak ada perubahan data pengguna lama.

---

## Urutan eksekusi

1. Tahap A dulu (risiko kecil, nilai langsung untuk hemat token).
2. Review bersama owner (demo paste → apply).
3. Tahap B (voice Piper) setelah A stabil.
4. Setiap tahap: laporkan file yang diubah, hasil verifikasi, dan update
  `LAPORAN-KERJA.md` + status roadmap bila relevan.
