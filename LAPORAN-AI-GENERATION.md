# Laporan AI Generation — MotionFlow AI

Tanggal: 13 Des 2026 · Repo: `motionflow-ai` (Next.js 16.5, React 19.3, Dexie 4, Zod 4, GSAP 3)
Status: perubahan ada di working tree, **belum di-commit**.

## 1. Masalah

Prompt `Buatkan saya ide untuk cuaca hujan yang membuat kampung terkena banjir`
dulu menghasilkan scene ngaco (`A closer look · Buatkan saya ide untuk cuaca hujan...`),
campur bahasa Inggris–Indonesia, dan mengulang prompt mentah. Selain itu hanya
tersedia satu provider, sehingga kuota gratis cepat habis.

## 2. Akar Masalah

1. **Tidak ada LLM sama sekali.** "AI" lama hanya template deterministik di `src/lib/ai/ai-generation.ts`.
2. Cleaner prompt hanya bahasa Inggris (`make/create/...`), perintah Indonesia lolos utuh.
3. Template narasi 100% Inggris.
4. Subjek = potongan prompt mentah 60 karakter, jadi judul mengulang prompt.
5. Tidak ada API key/endpoint LLM; key di `NEXT_PUBLIC_*` tidak aman.

## 3. Solusi yang Dibangun

### a. LLM lewat server, multi-provider (OpenRouter / Gemini / DeepSeek)
- `src/app/api/ai/plan/route.ts`
  - `GET` → status engine aktif: `{ configured, provider, model }` tanpa membocorkan key.
  - `POST` → validasi request (Zod) → pilih provider aktif → panggil API → normalisasi → validasi plan (Zod).
  - Error: 400 request invalid, 401 key ditolak, 422 plan tidak valid, 502 provider gagal, 503 belum ada key.
- `src/lib/ai/llm-plan.ts`
  - Provider OpenRouter (default `deepseek/deepseek-chat`) dan DeepSeek memakai format OpenAI `chat/completions`.
  - Provider Gemini memakai `models/{model}:generateContent` dengan header `x-goog-api-key`,
    `responseMimeType: application/json`, dan `systemInstruction`.
  - Gemini diberi `thinkingConfig.thinkingBudget: 0` karena output JSON tidak butuh reasoning panjang;
    jika model menolak konfigurasi itu, request diulang tanpa thinking config.
  - **Rotasi key:** jika key kena 401/402/403/429/5xx, key berikutnya untuk provider itu dicoba otomatis.
  - **Rantai provider:** provider aktif → provider lain yang punya key (OpenRouter/Gemini/DeepSeek) →
    baru template lokal. Jadi Gemini 503 "high demand" tidak langsung merusak cerita.
  - Timeout 60s/percobaan (client 90s), JSON mode, prompt sistem: output JSON, **bahasa mengikuti prompt**, dilarang menyalin prompt mentah.
  - Hint bahasa hanya dikirim bila yakin; prompt ambigu seperti `kopi` diserahkan ke model agar tidak dipaksa Inggris.
  - Normalisasi respons: scene berlebih dipotong, durasi dipaksa sesuai request, waktu di-clamp,
    warna/placement invalid diganti, key asing dibuang, window voiceover diambil dari window caption.
  - Tidak ada eksekusi kode model; hanya data tervalidasi.

### b. Penyimpanan key & pemilih provider (Settings)
- `src/lib/ai/provider-store.ts` (server-only)
  - Key disimpan di `.data/ai-providers.json` (git-ignored, plaintext di mesin lokal).
  - Maksimal 6 key per provider; duplikat otomatis di-dedupe.
  - Key dari `.env.local` tetap didukung dan muncul sebagai entri `.env` (tidak bisa dihapus dari UI).
  - Browser hanya menerima hint ter-mask (`••••aUmg`); key mentah tidak pernah dikirim balik.
  - `active` provider disimpan di store; jika kosong, urutan prioritas OpenRouter → Gemini → DeepSeek.
- Route baru:
  - `GET/POST/DELETE /api/ai/providers` → daftar, simpan key/model, hapus key.
  - `POST /api/ai/providers/active` → pilih provider aktif.
  - `POST /api/ai/providers/test` → cek key lewat endpoint `/models` (tanpa memakai kuota generation).
- `src/components/dashboard/ai-provider-settings.tsx` + halaman `/dashboard/settings`
  - Kartu per provider: status (Active/Ready/No key), input model, input key (password), daftar key ter-mask,
    tombol Save / Use this provider / Test key / hapus key.
  - Setelah perubahan, cache probe engine di client di-invalidate (`invalidateAiPlanEngineStatus`).

### c. Fallback lokal bilingual
Aktif otomatis jika tidak ada key / provider gagal / schema gagal.
- Deteksi bahasa (Indonesia vs Inggris).
- Membersihkan perintah ID & EN: `buatkan`, `bikinkan`, `jelaskan`, `ide untuk`, `make/create`, dll.
- Deteksi intent: `kenapa`, `cara`, `apa itu`, `manfaat`, `tips`, `panduan`, `why`, `how`, `what`, dll.
- Subjek dipotong di kata sambung (`yang`, `agar`, `karena`, ...) → tidak mengulang prompt.
- 7 set narasi Indonesia + Inggris, 5 beat, dipilih sesuai jumlah scene.

### d. UI generator
- Label engine nyata: `Google Gemini (gemini-flash-latest)`, `OpenRouter (deepseek/deepseek-chat)`, atau `Local draft engine (offline)`.
- Hook `src/hooks/use-ai-plan-engine.ts` (probe sekali per sesi, di-invalidate setelah Settings berubah).
- Timeout klien 60s (lebih longgar dari server 45s).

### e. Voiceover (sudah ada, tetap dipakai)
- Narasi → audio WAV; remote TTS opsional (`NEXT_PUBLIC_AI_VOICE_ENDPOINT`), fallback synth lokal (formant 22.050 Hz).
- File di OPFS: `media/{projectId}/{assetId}.wav`; metadata di tabel `assets` Dexie (tanpa blob besar).
- Rollback file jika penulisan metadata/apply gagal.

## 4. Skema Zod (ringkas)

- **Element:** `type text|caption`, `text 1..2000`, `placement title|subtitle|caption`, `startSeconds/endSeconds >= 0`, minimal tampil 0.2s, `animationStyle` opsional, strict.
- **Scene:** `title 1..120`, `summary <= 600`, `durationSeconds 0.5..MAX`, `backgroundColor #rrggbb`, `narration <= 600`, window narasi opsional, `elements <= 12`, strict; elemen tidak boleh melewati durasi scene.
- **Plan:** `title 1..120`, `summary <= 1000`, `scenes 1..5`, strict.
- **Request:** `prompt 3..2000`, `tone clear|energetic|cinematic`, `sceneCount 1..5`, `sceneDurationSeconds 0.5..MAX`, `includeCaptions`, `includeVoiceover`, strict.
- **Provider settings:** `provider` enum, `apiKey 8..512` tanpa spasi, `model 1..120` (`A-Za-z0-9._:/-`).

## 5. Hasil Pengujian

| Uji | Hasil |
|---|---|
| `npx tsc --noEmit` | Lulus |
| `npm run lint` | Lulus |
| `npm run build` | Lulus; 4 route AI dynamic, tanpa warning |
| GET `/api/ai/plan` | `{configured:true, provider:"Google Gemini", model:"gemini-flash-latest"}` |
| GET `/api/ai/providers` | 3 provider; OpenRouter dari `.env`, Gemini dari Settings, DeepSeek kosong |
| Simpan key Gemini via API | Tersimpan di `.data/ai-providers.json`, otomatis aktif |
| POST `/api/ai/providers/test` (Gemini) | `ok:true`, key diterima |
| **Gemini asli** (prompt banjir, 3 scene) | 3 scene Indonesia × 5s, caption selaras, judul `Bencana Banjir di Perkampungan` |
| **Rotasi key** (key palsu di urutan pertama + key valid kedua) | Key palsu 401 → otomatis lanjut key valid → plan berhasil |
| Hapus key | Key palsu terhapus, tersisa 1 key valid, provider tetap aktif |
| Browser: halaman Settings | 3 kartu render, tanpa error console |
| Browser: Test key Gemini | Menampilkan `••••aUmg: OK` |
| Browser: ganti provider | OpenRouter ⇄ Gemini; status `/api/ai/plan` berubah seketika |
| Browser: `/dashboard/create` | Label `Google Gemini (gemini-flash-latest)` |
| **Bug ditemukan:** Gemini 503 "high demand" saat generate | Dulu langsung jatuh ke template generik; sekarang fallback otomatis ke OpenRouter dan cerita tetap relevan |
| **Bug ditemukan:** prompt `kopi` | Dulu keluar cerita bahasa Inggris; sekarang hint bahasa tidak memaksa English → hasil Indonesia |
| **Bug ditemukan:** prompt teknis `mesin diesel 4 tak` | Dulu timeout 45s; thinking dimatikan + timeout 60s → 4 scene Indonesia dalam ~30s |
| Fallback provider dipaksa (model Gemini dibuat invalid) | 15s, OpenRouter menulis cerita banjir yang benar |
| Browser: generate lewat UI | `Remote AI`, 3 scene / 9 elemen, notice menyebut provider sebenarnya, 0 error console |
| Captions off (5 scene × 8s) | Elemen `text:subtitle`, cerita Indonesia relevan, tanpa caption |
| Apply penuh (mock, sebelumnya) | 3 scene, 9 elemen, 3 audio `1.4–5s`, 3 file WAV OPFS |
| Cleanup | Project uji dihapus; project pengguna (`hujan`, `cuaca hujan`) tidak disentuh |

## 6. Batasan

1. Apply plan ke project lewat UI tidak diulang khusus pada putaran multi-provider ini; jalur apply sudah diuji penuh dengan plan mock (schema sama).
2. Endpoint `/api/ai/*` **belum ada auth/rate limit**. Di localhost aman; jangan deploy publik sebelum ditambahkan.
3. Key disimpan plaintext di `.data/ai-providers.json` (git-ignored). Gunakan env var bila tidak ingin key di disk.
4. Pada hosting read-only (mis. Vercel), simpan key lewat env var; penulisan `.data` akan gagal.
5. Fallback lokal tetap template generik (meski sudah Indonesia).
6. Voice lokal robotik (bukan TTS neural).
7. Belum ada export MP4 / n8n (di luar scope).

## 7. Cara Memakai

Buka **Dashboard → Settings → AI providers**:
1. Paste key (OpenRouter / Gemini / DeepSeek) → Save. Bisa beberapa key per provider.
2. Klik **Use this provider** untuk memilih engine aktif.
3. Klik **Test key** untuk memastikan key diterima.
4. Ganti nama model di kolom Model bila ingin model lain (mis. `gemini-3.5-flash`).

Alternatif env var di `.env.local`:
```
OPENROUTER_API_KEY=
GEMINI_API_KEY=
DEEPSEEK_API_KEY=
```
Restart `npm run dev`. Tanpa key sama sekali, aplikasi memakai fallback lokal.

## 8. File Penting

```
src/app/api/ai/plan/route.ts                 (status + generate)
src/app/api/ai/providers/route.ts            (list/save/remove key)
src/app/api/ai/providers/active/route.ts     (pilih provider)
src/app/api/ai/providers/test/route.ts       (tes key)
src/lib/ai/llm-plan.ts                       (OpenRouter + Gemini + DeepSeek, rotasi key)
src/lib/ai/provider-store.ts                 (server-side store, mask, prioritas)
src/lib/ai/ai-generation.ts                  (bilingual + probe + invalidate)
src/lib/ai/apply-ai-plan.ts                  (apply/new-project + voiceover)
src/lib/ai/voiceover.ts                      (TTS lokal/remote)
src/lib/ai/voiceover-asset.ts                (OPFS + Dexie)
src/hooks/use-ai-plan-engine.ts              (probe engine)
src/components/dashboard/ai-provider-settings.tsx
src/components/dashboard/ai-generation-form.tsx
src/components/dashboard/ai-create-view.tsx
src/app/dashboard/settings/page.tsx
src/app/dashboard/create/page.tsx
.env.example
.data/ai-providers.json                      (git-ignored, runtime)
```

## 9. Aturan Kerja

- Gunakan `npm`, bukan pnpm.
- Local-first: metadata Dexie, file media OPFS.
- Jangan reset/hapus data pengguna.
- Validasi semua output AI dengan Zod; tanpa eksekusi kode arbitrer.
- Key API hanya di server; browser hanya menerima hint ter-mask.
- Tidak ada commit otomatis.
