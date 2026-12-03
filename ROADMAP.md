# MotionFlow AI — Development Roadmap

## Project Vision

MotionFlow AI adalah browser-based AI video editor dengan pendekatan local-first.

Fokus utama aplikasi:
- Video editing.
- Scene editing.
- Timeline dan animation.
- AI-powered caption generation.
- Animated subtitles.
- AI-assisted content generation.
- Video rendering dan export.

---

## Stage 1 — Dashboard UI
Status: COMPLETE

## Stage 2 — Local Database Dexie
Status: COMPLETE

## Stage 3 — Project Management
Status: COMPLETE

## Stage 4 — Scene Management
Status: COMPLETE

## Stage 5 — Media Upload
Status: COMPLETE

## Stage 6 — Media Library
Status: COMPLETE

## Stage 7 — Scene Editor
Status: COMPLETE

## Stage 8 — Timeline & Animation
Status: IN PROGRESS

Target:
- Timeline tracks.
- Time ruler dan playhead.
- Playback controls.
- Scene duration.
- Element duration.
- Keyframe animation.
- Position, scale, opacity, rotation.
- Interpolation.
- Caption track foundation.
- Sinkronisasi caption dengan timeline.

## Stage 9 — AI Generation
Status: NOT STARTED

### 9.1 Generate Caption / Caption Studio

Fitur inti MotionFlow AI.

Workflow:
1. Import video atau audio.
2. Ekstrak atau proses audio.
3. Speech-to-text menggunakan AI.
4. Generate caption dengan timestamp.
5. Mendukung segmentasi per kalimat dan per kata.
6. Caption editor untuk mengubah teks.
7. Mengatur timing caption.
8. Mengatur font, ukuran, warna, posisi, dan style.
9. Menyediakan preset animasi caption:
   - Pop-up
   - Karaoke
   - Word by Word
   - Highlight
   - Fade In / Fade Out
10. Preview hasil caption.
11. Sinkronisasi caption dengan timeline.

### 9.2 AI Storyboard Generator
- Generate storyboard dari prompt.
- Membuat scene berdasarkan deskripsi.
- Menghasilkan struktur scene yang bisa diedit.

### 9.3 AI Content Generation
- AI text generation.
- AI image generation.
- AI-assisted animation.
- Integrasi AI secara modular.

## Stage 10 — Video Rendering & Export
Status: NOT STARTED

Target:
- Render scene.
- Render keyframe animation.
- Render animated captions.
- Audio/video composition.
- Sinkronisasi audio dan caption.
- Export MP4.
- Pengaturan resolusi.
- Pengaturan FPS.
- Progress rendering.
- Penanganan error dan pembatalan render.

---

## Development Rules

1. Ikuti urutan roadmap.
2. Jangan melompati tahapan tanpa persetujuan.
3. Selesaikan dan verifikasi satu tahap sebelum melanjutkan.
4. Jangan menghapus fitur yang sudah selesai.
5. Pertahankan arsitektur local-first.
6. Gunakan Dexie untuk metadata dan OPFS untuk file media.
7. Jangan menganggap build sukses sebagai bukti fitur sudah berjalan.
8. Lakukan browser testing untuk fitur interaktif.
9. Update status roadmap setiap tahap selesai.
10. Jangan mengubah roadmap tanpa persetujuan project owner.

## Definition of Done

Sebuah tahap dinyatakan selesai apabila:
- Fitur utama sudah diimplementasikan.
- TypeScript lolos.
- ESLint lolos.
- Production build berhasil.
- Browser testing berhasil untuk alur utama.
- Data persistence sudah diverifikasi jika diperlukan.
- Tidak ada bug kritis yang belum diselesaikan.